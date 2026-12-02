// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ExternalIntegration } from "@/api/types";
import { renderWithProviders, type RenderOptions } from "@/__tests__/support/renderWithProviders";
import { ExternalIntegrationsSection } from "@/features/community/admin/ExternalIntegrationsSection";
import { qk } from "@/queries/keys";

const integration: ExternalIntegration = {
  id: "i1",
  communityId: "c1",
  displayName: "Receiver",
  logoUrl: "https://example.test/logo.png",
  description: "Analyze recordings",
  externalReferenceLabel: "Project ID",
  events: ["recording.ready"],
  enabledForNewEvents: true,
  isActive: false,
};
const endpoint = "https://example.test/hook";
const setup = (overrides: NonNullable<RenderOptions["api"]>["externalIntegrations"] = {}) =>
  renderWithProviders(<ExternalIntegrationsSection communityId="c1" />, {
    api: {
      externalIntegrations: {
        list: async () => [],
        getWebhookUrl: async () => endpoint,
        ...overrides,
      },
    },
  });
const openAdd = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Add integration" }));
  return screen.findByRole("dialog", { name: "Add integration" });
};
const fillRequired = async () => {
  await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "  Receiver  ");
  await userEvent.type(screen.getByRole("textbox", { name: "Webhook URL (https)" }), endpoint);
};
const save = () => userEvent.click(screen.getByRole("button", { name: "Save" }));

describe("ExternalIntegrationsSection", () => {
  it("lists metadata and status without reading the private endpoint", async () => {
    const { api } = setup({ list: async () => [integration] });
    const card = await screen.findByRole("article", { name: "Receiver" });
    expect(within(card).getByText("Inactive")).toBeInTheDocument();
    expect(within(card).getByText("Analyze recordings")).toBeInTheDocument();
    expect(within(card).getByText(/A recording is ready/)).toBeInTheDocument();
    expect(card.querySelector("img")).toHaveAttribute("src", integration.logoUrl);
    expect(api.externalIntegrations.list).toHaveBeenCalledWith("c1");
    expect(api.externalIntegrations.getWebhookUrl).not.toHaveBeenCalled();
  });

  it("surfaces list failures and allows retry", async () => {
    let failed = true;
    setup({ list: async () => { if (failed) throw new Error("Cannot load integrations"); return []; } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot load integrations");
    failed = false;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No integrations yet.")).toBeInTheDocument();
  });

  it("saves all fields and shows a one-time secret without caching it", async () => {
    const user = userEvent.setup();
    const { api, queryClient } = setup({ upsert: async () => ({ integrationId: "new", secret: "one-time-secret" }) });
    await openAdd();
    await fillRequired();
    await user.type(screen.getByRole("textbox", { name: "Logo URL (https)" }), "https://example.test/logo.png");
    await user.type(screen.getByRole("textbox", { name: "Short description" }), "  Analyze recordings  ");
    await user.type(screen.getByRole("textbox", { name: "Label for the per-event reference (optional)" }), "  Project ID  ");
    await user.click(screen.getByRole("checkbox", { name: "A transcript is ready" }));
    await user.click(screen.getByRole("switch", { name: "Turn on for new events by default" }));
    await user.click(screen.getByRole("switch", { name: "Active" }));
    await save();
    expect(await screen.findByRole("dialog", { name: "Signing secret" })).toHaveTextContent("one-time-secret");
    expect(api.externalIntegrations.upsert).toHaveBeenCalledWith({
      communityId: "c1",
      displayName: "Receiver",
      logoUrl: "https://example.test/logo.png",
      description: "Analyze recordings",
      webhookUrl: endpoint,
      externalReferenceLabel: "Project ID",
      events: ["recording.ready"],
      enabledForNewEvents: true,
      isActive: false,
    });
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Signing secret" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy secret" }));
    expect(await navigator.clipboard.readText()).toBe("one-time-secret");
    await waitFor(() => expect(api.externalIntegrations.list).toHaveBeenCalledTimes(2));
    expect(JSON.stringify(queryClient.getMutationCache().getAll().map((m) => m.state.data))).not.toContain("one-time-secret");
    expect(queryClient.getQueryData(qk.externalIntegrations("c1"))).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByText("one-time-secret")).not.toBeInTheDocument());
  });

  it("validates required fields, HTTPS URLs, and at least one event", async () => {
    const { api } = setup();
    await openAdd();
    await save();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Please fix the following errors:");
    expect(within(alert).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Name is required.",
      "Webhook URL is required.",
    ]);
    await fillRequired();
    await userEvent.clear(screen.getByRole("textbox", { name: "Webhook URL (https)" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Webhook URL (https)" }), "http://example.test");
    await save();
    expect(screen.getByRole("alert")).toHaveTextContent("Webhook URL must be a valid HTTPS URL without credentials.");
    expect(within(screen.getByRole("alert")).getAllByRole("listitem")).toHaveLength(1);
    await userEvent.clear(screen.getByRole("textbox", { name: "Webhook URL (https)" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Webhook URL (https)" }), endpoint);
    await userEvent.type(screen.getByRole("textbox", { name: "Logo URL (https)" }), "not-a-url");
    await save();
    expect(screen.getByRole("alert")).toHaveTextContent("Logo URL must be a valid HTTPS URL without credentials.");
    await userEvent.clear(screen.getByRole("textbox", { name: "Logo URL (https)" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "A recording is ready" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "A transcript is ready" }));
    await save();
    expect(screen.getByRole("alert")).toHaveTextContent("Select at least one event to send.");
    expect(api.externalIntegrations.upsert).not.toHaveBeenCalled();
  });

  it("lists all failures together without duplicating missing and invalid URL errors", async () => {
    const { api } = setup();
    await openAdd();
    await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "   ");
    await userEvent.type(screen.getByRole("textbox", { name: "Webhook URL (https)" }), "http://example.test");
    await userEvent.type(screen.getByRole("textbox", { name: "Logo URL (https)" }), "not-a-url");
    await userEvent.click(screen.getByRole("checkbox", { name: "A recording is ready" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "A transcript is ready" }));
    await save();
    expect(within(screen.getByRole("alert")).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Name is required.",
      "Webhook URL must be a valid HTTPS URL without credentials.",
      "Logo URL must be a valid HTTPS URL without credentials.",
      "Select at least one event to send.",
    ]);
    expect(api.externalIntegrations.upsert).not.toHaveBeenCalled();
  });

  it("enforces the backend's text limits in the form", async () => {
    setup();
    await openAdd();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveAttribute("maxlength", "80");
    expect(screen.getByRole("textbox", { name: "Short description" })).toHaveAttribute("maxlength", "500");
    expect(screen.getByRole("textbox", { name: "Label for the per-event reference (optional)" })).toHaveAttribute("maxlength", "60");
  });

  it("loads the private endpoint before editing and preserves the integration ID", async () => {
    const { api } = setup({ list: async () => [integration], upsert: async () => ({ integrationId: integration.id }) });
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await screen.findByRole("dialog", { name: "Edit integration" });
    expect(api.externalIntegrations.getWebhookUrl).toHaveBeenCalledWith("c1", "i1");
    expect(screen.getByRole("textbox", { name: "Webhook URL (https)" })).toHaveValue(endpoint);
    expect(screen.getByRole("textbox", { name: "Label for the per-event reference (optional)" })).toHaveValue("Project ID");
    expect(screen.getByRole("switch", { name: "Active" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "A transcript is ready" })).not.toBeChecked();
    await userEvent.clear(screen.getByRole("textbox", { name: "Short description" }));
    await save();
    await waitFor(() => expect(api.externalIntegrations.upsert).toHaveBeenCalledWith(expect.objectContaining({
      integrationId: "i1", webhookUrl: endpoint, description: "", events: ["recording.ready"],
    })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("does not open an empty editor when the endpoint cannot be read", async () => {
    setup({ list: async () => [integration], getWebhookUrl: async () => { throw new Error("Endpoint denied"); } });
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Endpoint denied");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the form open with the server error on a failed save", async () => {
    setup({ upsert: async () => { throw new Error("Private webhook targets are not allowed"); } });
    await openAdd();
    await fillRequired();
    await save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Private webhook targets are not allowed");
    expect(screen.getByRole("dialog", { name: "Add integration" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("  Receiver  ");
  });

  it("blocks closing and duplicate saves while a one-time secret is pending", async () => {
    let finish!: (value: { integrationId: string; secret: string }) => void;
    const { api } = setup({ upsert: () => new Promise((resolve) => { finish = resolve; }) });
    await openAdd();
    await fillRequired();
    await save();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Name" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await userEvent.keyboard("{Escape}");
    const form = screen.getByRole("dialog", { name: "Add integration" });
    fireEvent.submit(form.querySelector("form")!);
    await userEvent.click(form.parentElement!);
    expect(form).toBeInTheDocument();
    expect(api.externalIntegrations.upsert).toHaveBeenCalledTimes(1);
    await act(async () => finish({ integrationId: "i1", secret: "created-secret" }));
    expect(await screen.findByRole("dialog", { name: "Signing secret" })).toHaveTextContent("created-secret");
  });

  it("requires confirmation to rotate a secret and shows the replacement once", async () => {
    const { api } = setup({ list: async () => [integration], rotateSecret: async () => "replacement-secret" });
    await userEvent.click(await screen.findByRole("button", { name: "Rotate secret" }));
    const confirm = await screen.findByRole("dialog");
    expect(confirm).toHaveTextContent("The current secret stops working right away");
    expect(api.externalIntegrations.rotateSecret).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole("button", { name: "Rotate secret" }));
    expect(await screen.findByRole("dialog", { name: "Signing secret" })).toHaveTextContent("replacement-secret");
    expect(api.externalIntegrations.rotateSecret).toHaveBeenCalledWith("c1", "i1");
  });

  it("only deletes after confirmation and refreshes the list", async () => {
    let deleted = false;
    const { api } = setup({
      list: async () => deleted ? [] : [integration],
      delete: async () => { deleted = true; },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Delete integration" }));
    let confirm = await screen.findByRole("dialog");
    expect(confirm).toHaveTextContent("Delete Receiver?");
    await userEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(api.externalIntegrations.delete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete integration" }));
    confirm = await screen.findByRole("dialog");
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete integration" }));
    expect(await screen.findByText("No integrations yet.")).toBeInTheDocument();
    expect(api.externalIntegrations.delete).toHaveBeenCalledWith("c1", "i1");
  });

  it.each(["rotate", "delete"] as const)("surfaces %s failures", async (kind) => {
    setup({
      list: async () => [integration],
      rotateSecret: async () => { throw new Error("Operation failed"); },
      delete: async () => { throw new Error("Operation failed"); },
    });
    const label = kind === "rotate" ? "Rotate secret" : "Delete integration";
    await userEvent.click(await screen.findByRole("button", { name: label }));
    const confirm = await screen.findByRole("dialog");
    await userEvent.click(within(confirm).getByRole("button", { name: label }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Operation failed");
    expect(screen.queryByRole("dialog", { name: "Signing secret" })).not.toBeInTheDocument();
  });
});
