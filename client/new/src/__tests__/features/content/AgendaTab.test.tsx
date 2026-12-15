// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AgendaActions } from "@/features/content/AgendaTab";
import { AgendaTab } from "@/features/content/AgendaTab";
import { typeMarkdown } from "@/__tests__/support/markdownField";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";

function noopActions(over: Partial<AgendaActions> = {}): AgendaActions {
  return {
    save: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    reorder: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

describe("AgendaTab", () => {
  it("says there is no agenda when it has no items and cannot be edited", () => {
    renderWithProviders(<AgendaTab items={[]} canEdit={false} actions={noopActions()} />);
    expect(screen.getByText("There is no agenda for this event.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add agenda item" })).not.toBeInTheDocument();
  });

  it("lists the agenda's steps", () => {
    renderWithProviders(
      <AgendaTab
        items={[
          { id: "a1", type: "text", title: "Welcome", content: "Hi" },
          { id: "a2", type: "text", title: "Wrap up", content: "Bye" },
        ]}
        canEdit={false}
        actions={noopActions()}
      />,
    );
    expect(screen.getByRole("heading", { name: "Welcome" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Wrap up" })).toBeInTheDocument();
  });

  it("renders the 'above' content ahead of the agenda", () => {
    renderWithProviders(
      <AgendaTab items={[]} canEdit={false} actions={noopActions()} above={<p>Survey questions</p>} />,
    );
    expect(screen.getByText("Survey questions")).toBeInTheDocument();
  });

  it("lets an editor add a new, unsaved step", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AgendaTab items={[]} canEdit actions={noopActions()} />);

    await user.click(screen.getByRole("button", { name: "Add agenda item" }));

    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    // Only one unsaved step may be in progress at a time.
    expect(screen.queryByRole("button", { name: "Add agenda item" })).not.toBeInTheDocument();
  });

  it("drops an unsaved step without calling remove", async () => {
    const user = userEvent.setup();
    const actions = noopActions();
    renderWithProviders(<AgendaTab items={[]} canEdit actions={actions} />);

    await user.click(screen.getByRole("button", { name: "Add agenda item" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(actions.remove).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Add agenda item" })).toBeInTheDocument();
  });

  it("saves a new step via actions.save", async () => {
    const user = userEvent.setup();
    const actions = noopActions();
    renderWithProviders(<AgendaTab items={[]} canEdit actions={actions} />);

    await user.click(screen.getByRole("button", { name: "Add agenda item" }));
    await user.type(screen.getByLabelText("Title"), "New step");
    await typeMarkdown(user, screen.getByLabelText("Content"), "Some content");
    await user.click(screen.getByRole("button", { name: "Save Agenda Item" }));

    expect(actions.save).toHaveBeenCalledWith(expect.objectContaining({ title: "New step", content: "Some content" }));
  });

  it("reorders steps by moving one down", async () => {
    const user = userEvent.setup();
    const actions = noopActions();
    renderWithProviders(
      <AgendaTab
        items={[
          { id: "a1", type: "text", title: "First", content: "x" },
          { id: "a2", type: "text", title: "Second", content: "y" },
        ]}
        canEdit
        actions={actions}
      />,
    );

    const firstItem = screen.getByRole("heading", { name: "First" }).closest("li")!;
    await user.click(within(firstItem).getByRole("button", { name: "Move down" }));

    expect(actions.reorder).toHaveBeenCalledWith(["a2", "a1"]);
  });

  it("removes a saved step via actions.remove", async () => {
    const user = userEvent.setup();
    const actions = noopActions();
    renderWithProviders(
      <AgendaTab items={[{ id: "a1", type: "text", title: "Welcome", content: "Hi" }]} canEdit actions={actions} />,
    );

    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await user.click(screen.getByRole("button", { name: "Delete Agenda Item" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(actions.remove).toHaveBeenCalledWith("a1");
  });

  it("offers 'Clear all' only when there is something to clear, and calls actions.clear when confirmed", async () => {
    const user = userEvent.setup();
    const actions = noopActions();
    const { rerender } = renderWithProviders(<AgendaTab items={[]} canEdit actions={actions} />);
    expect(screen.queryByRole("button", { name: "Clear all" })).not.toBeInTheDocument();

    rerender(
      <AgendaTab items={[{ id: "a1", type: "text", title: "Welcome", content: "Hi" }]} canEdit actions={actions} />,
    );
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(actions.clear).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Agenda items were removed")).toBeInTheDocument();
  });

  it("duplicates a step as a new unsaved copy", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <AgendaTab items={[{ id: "a1", type: "text", title: "Welcome", content: "Hi" }]} canEdit actions={noopActions()} />,
    );

    await user.click(screen.getByRole("button", { name: "Duplicate Item" }));

    expect(await screen.findByText("Agenda item was duplicated!")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Welcome" })).toHaveLength(2);
  });
});
