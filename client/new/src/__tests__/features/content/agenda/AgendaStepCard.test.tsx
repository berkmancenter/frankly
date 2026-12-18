// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AgendaItem } from "@/api/types";
import { typeMarkdown } from "@/__tests__/support/markdownField";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { AgendaStepCard, type StepCardProps } from "@/features/content/agenda/AgendaStepCard";

function renderCard(item: AgendaItem, over: Partial<StepCardProps> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onDelete = vi.fn().mockResolvedValue(undefined);
  const onDuplicate = vi.fn();
  const onMove = vi.fn();
  const view = renderWithProviders(
    <AgendaStepCard
      item={item}
      unsaved={false}
      canEdit
      startsCollapsed={false}
      canMoveUp
      canMoveDown
      onSave={onSave}
      onDelete={onDelete}
      onDuplicate={onDuplicate}
      onMove={onMove}
      {...over}
    />,
  );
  return { ...view, onSave, onDelete, onDuplicate, onMove };
}

const textItem = (over: Partial<AgendaItem> = {}): AgendaItem => ({
  id: "a1",
  type: "text",
  title: "Welcome",
  content: "Say hi",
  timeInSeconds: 90,
  ...over,
});

describe("AgendaStepCard", () => {
  it("shows the title, time and a preview of a text step", () => {
    renderCard(textItem());
    expect(screen.getByRole("heading", { name: "Welcome" })).toBeInTheDocument();
    expect(screen.getByText("1:30")).toBeInTheDocument();
    expect(screen.getByText("Say hi")).toBeInTheDocument();
  });

  it("falls back to the step type as a heading when it has no title", () => {
    renderCard(textItem({ title: undefined }));
    expect(screen.getByRole("heading", { name: "Text Title" })).toBeInTheDocument();
  });

  it("collapses and expands the preview, keeping the heading visible", async () => {
    const user = userEvent.setup();
    renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Collapse" }));
    expect(screen.queryByText("Say hi")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByText("Say hi")).toBeInTheDocument();
  });

  it("shows no edit controls when canEdit is false", () => {
    renderCard(textItem(), { canEdit: false });
    expect(screen.queryByRole("button", { name: "Edit Item" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Duplicate Item" })).not.toBeInTheDocument();
  });

  it("disables move buttons at the ends of the list", () => {
    renderCard(textItem(), { canMoveUp: false, canMoveDown: false });
    expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move down" })).toBeDisabled();
  });

  it("moves a step up or down", async () => {
    const user = userEvent.setup();
    const { onMove } = renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Move down" }));
    expect(onMove).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole("button", { name: "Move up" }));
    expect(onMove).toHaveBeenCalledWith(-1);
  });

  it("duplicates a step", async () => {
    const user = userEvent.setup();
    const { onDuplicate } = renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Duplicate Item" }));
    expect(onDuplicate).toHaveBeenCalledTimes(1);
  });

  it("blocks saving when a required field is missing, without calling onSave", async () => {
    const user = userEvent.setup();
    const { onSave } = renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await user.clear(screen.getByLabelText("Title"));
    await user.click(screen.getByRole("button", { name: "Save Agenda Item" }));

    expect(await screen.findByText("Title is required")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves an edited step and leaves edit mode", async () => {
    const user = userEvent.setup();
    const { onSave } = renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await typeMarkdown(user, screen.getByLabelText("Content"), "New message", { replace: true });
    await user.click(screen.getByRole("button", { name: "Save Agenda Item" }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: "a1", content: "New message" }));
    expect(await screen.findByText("Agenda item was saved")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Agenda Item" })).not.toBeInTheDocument();
  });

  it("asks to confirm discarding changes, and keeps editing when declined", async () => {
    const user = userEvent.setup();
    renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await typeMarkdown(user, screen.getByLabelText("Content"), " more");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Are you sure you want to discard changes?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Agenda Item" })).toBeInTheDocument();
  });

  it("discards changes and leaves edit mode when confirmed", async () => {
    const user = userEvent.setup();
    renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await typeMarkdown(user, screen.getByLabelText("Content"), " more");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Yes" }));

    expect(screen.queryByRole("button", { name: "Save Agenda Item" })).not.toBeInTheDocument();
    expect(screen.getByText("Say hi")).toBeInTheDocument();
  });

  it("cancels without confirming when nothing changed", async () => {
    const user = userEvent.setup();
    renderCard(textItem());

    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("heading", { name: "Discard changes?" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Agenda Item" })).not.toBeInTheDocument();
  });

  it("deletes an unsaved step on cancel without confirming", async () => {
    const user = userEvent.setup();
    const { onDelete } = renderCard(textItem({ title: undefined, content: undefined }), { unsaved: true });

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("deletes a saved step behind a confirmation", async () => {
    const user = userEvent.setup();
    const { onDelete } = renderCard(textItem());

    // The trash icon only shows up while editing a saved step.
    await user.click(screen.getByRole("button", { name: "Edit Item" }));
    await user.click(screen.getByRole("button", { name: "Delete Agenda Item" }));
    expect(await screen.findByRole("heading", { name: "Delete Agenda Item" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Agenda item was deleted")).toBeInTheDocument();
  });
});
