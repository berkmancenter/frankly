// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PrePostCard } from "@/api/types";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { PrePostTab } from "@/features/content/PrePostTab";

const filledCard = (over: Partial<PrePostCard> = {}): PrePostCard => ({
  headline: "Welcome!",
  message: "Thanks for joining.",
  links: [],
  ...over,
});

const emptyCard: PrePostCard = { headline: "", message: "", links: [] };

describe("PrePostTab (viewer, not editable)", () => {
  it("shows only the cards that have content", () => {
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit={false} onSave={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Welcome!" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Post-event" })).not.toBeInTheDocument();
  });

  it("shows nothing at all when neither card has content", () => {
    renderWithProviders(<PrePostTab pre={undefined} post={undefined} canEdit={false} onSave={vi.fn()} />);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders extra children ahead of the cards", () => {
    renderWithProviders(
      <PrePostTab pre={undefined} post={undefined} canEdit={false} onSave={vi.fn()}>
        <p>Prerequisite</p>
      </PrePostTab>,
    );
    expect(screen.getByText("Prerequisite")).toBeInTheDocument();
  });
});

describe("PrePostTab (editor)", () => {
  it("offers to add a pre-event and a post-event card when neither exists", () => {
    renderWithProviders(<PrePostTab pre={undefined} post={undefined} canEdit onSave={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Add Pre-event" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Post-event" })).toBeInTheDocument();
  });

  it("creates an empty card and opens it for editing when 'Add' is pressed", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<PrePostTab pre={undefined} post={undefined} canEdit onSave={onSave} />);

    await user.click(screen.getByRole("button", { name: "Add Pre-event" }));

    expect(onSave).toHaveBeenCalledWith("pre", emptyCard);
  });

  it("starts a freshly created card in edit mode", () => {
    renderWithProviders(<PrePostTab pre={emptyCard} post={undefined} canEdit onSave={vi.fn()} />);
    expect(screen.getByLabelText("Enter Headline")).toBeInTheDocument();
  });

  it("shows an existing card collapsed into a read view by default", () => {
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={vi.fn()} />);
    expect(screen.getByText("Welcome!")).toBeInTheDocument();
    expect(screen.queryByLabelText("Enter Headline")).not.toBeInTheDocument();
  });

  it("collapses and expands a card", async () => {
    const user = userEvent.setup();
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Collapse" }));
    expect(screen.queryByText("Welcome!")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByText("Welcome!")).toBeInTheDocument();
  });

  it("switches a card between its read view and the editor", async () => {
    const user = userEvent.setup();
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    expect(screen.getByLabelText("Enter Headline")).toHaveValue("Welcome!");

    await user.click(screen.getByRole("button", { name: "View card" }));
    expect(screen.queryByLabelText("Enter Headline")).not.toBeInTheDocument();
  });

  it("asks before discarding unsaved edits when leaving the editor", async () => {
    const user = userEvent.setup();
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    await user.type(screen.getByLabelText("Enter Headline"), "!");
    await user.click(screen.getByRole("button", { name: "View card" }));
    expect(screen.getByText("Are you sure you want to discard changes?")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Enter Headline")).toHaveValue("Welcome!!");

    await user.click(screen.getByRole("button", { name: "View card" }));
    await user.click(screen.getByRole("button", { name: "Yes" }));
    expect(screen.queryByLabelText("Enter Headline")).not.toBeInTheDocument();
    expect(screen.getByText("Welcome!")).toBeInTheDocument();
  });

  it("edits and saves a card's headline, message and a link", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={onSave} />);

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    await user.clear(screen.getByLabelText("Enter Headline"));
    await user.type(screen.getByLabelText("Enter Headline"), "Hello there");
    await user.click(screen.getByRole("button", { name: "Add action link" }));
    await user.type(screen.getByLabelText("Button Text"), "Survey");
    await user.type(screen.getByLabelText("Enter URL"), "https://example.com/s");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith(
      "pre",
      expect.objectContaining({
        headline: "Hello there",
        links: [expect.objectContaining({ buttonText: "Survey", url: "https://example.com/s" })],
      }),
    );
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });

  it("disables Save until something changes", async () => {
    const user = userEvent.setup();
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await user.type(screen.getByLabelText("Enter Headline"), "!");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("adds a URL attribute to a link and previews it with stand-in values", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <PrePostTab
        pre={filledCard({ links: [{ buttonText: "Survey", url: "https://example.com", attributes: [] }] })}
        post={undefined}
        canEdit
        onSave={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    await user.click(screen.getByLabelText("Participant ID"));

    expect(screen.getByText(/URL Preview/)).toHaveTextContent("userId=%7BuserId%7D");
  });

  it("removes a link from the editor", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <PrePostTab
        pre={filledCard({ links: [{ buttonText: "Survey", url: "https://example.com", attributes: [] }] })}
        post={undefined}
        canEdit
        onSave={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    await user.click(screen.getByRole("button", { name: "Remove action link" }));

    expect(screen.queryByLabelText("Button Text")).not.toBeInTheDocument();
  });

  it("deletes a card behind a confirmation", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={onSave} />);

    await user.click(screen.getByRole("button", { name: "Delete card" }));
    const dialog = await screen.findByRole("heading", { name: "Delete Pre-Event Item" });
    expect(dialog).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(onSave).toHaveBeenCalledWith("pre", null);
  });

  it("deletes a card being edited from within the editor", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(<PrePostTab pre={filledCard()} post={undefined} canEdit onSave={onSave} />);

    await user.click(screen.getByRole("button", { name: "Edit card" }));
    const editor = screen.getByLabelText("Enter Headline").closest("section")!;
    await user.click(within(editor).getByRole("button", { name: "Delete card" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(onSave).toHaveBeenCalledWith("pre", null);
  });

  it("uses post-event copy for the post card", () => {
    renderWithProviders(<PrePostTab pre={undefined} post={filledCard()} canEdit onSave={vi.fn()} />);
    expect(screen.getByText("Post-event")).toBeInTheDocument();
  });
});
