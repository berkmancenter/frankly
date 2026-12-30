// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Tag } from "@/api/types";
import { tag } from "@/__tests__/support/fixtures";
import {
  renderWithProviders,
  type RenderOptions,
} from "@/__tests__/support/renderWithProviders";
import { TagEditor } from "@/components/TagEditor";

const parks = tag({ id: "t1", title: "parks" });
const trails = tag({ id: "t2", title: "trails" });

function setup(selected: Tag[] = [parks], api: RenderOptions["api"] = {}) {
  const onToggle = vi.fn();
  const onAdd = vi.fn(async () => {});
  const view = renderWithProviders(
    <TagEditor
      tags={[parks, trails]}
      isSelected={(t) => selected.some((s) => s.id === t.id)}
      onToggle={onToggle}
      onAdd={onAdd}
    />,
    { api: { tags: { suggest: async () => [] }, ...api } },
  );
  return { onToggle, onAdd, ...view };
}

const tagBox = () => screen.getByRole("textbox", { name: "Tag" });

describe("TagEditor", () => {
  it("shows every tag as a chip, pressed when selected, and reports taps", async () => {
    const user = userEvent.setup();
    const { onToggle } = setup();
    const group = screen.getByRole("group", { name: "Tags" });
    expect(
      within(group).getByRole("button", { name: "#parks" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(group).getByRole("button", { name: "#trails" }),
    ).toHaveAttribute("aria-pressed", "false");

    await user.click(within(group).getByRole("button", { name: "#trails" }));
    expect(onToggle).toHaveBeenCalledWith(trails);
  });

  it("opens the new-tag field from the Add tag button and submits a valid title with the check", async () => {
    const user = userEvent.setup();
    const { onAdd } = setup();
    expect(
      screen.queryByRole("textbox", { name: "Tag" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add tag" }));
    await user.type(tagBox(), "rivers");
    await user.click(screen.getByRole("button", { name: "Submit tag" }));
    expect(onAdd).toHaveBeenCalledWith("rivers");
    expect(tagBox()).toHaveValue("");
  });

  it("submits on Enter", async () => {
    const user = userEvent.setup();
    const { onAdd } = setup();
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    await user.type(tagBox(), "rivers{Enter}");
    expect(onAdd).toHaveBeenCalledWith("rivers");
  });

  it.each([
    ["two words", "Space not allowed"],
    ["abcdefghijklmnopqrstu", "Exceeds 20 characters limit"],
    ["parks!", "Invalid character(s)"],
  ])("rejects %j with %j and will not submit it", async (value, message) => {
    const user = userEvent.setup();
    const { onAdd } = setup();
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    await user.type(tagBox(), `${value}{Enter}`);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit tag" })).toBeDisabled();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("suggests existing tags as the title is typed and adds a picked one", async () => {
    const user = userEvent.setup();
    const { onAdd, api } = setup([], {
      tags: { suggest: async () => [tag({ id: "t9", title: "parking" })] },
    });
    await user.click(screen.getByRole("button", { name: "Add tag" }));
    await user.type(tagBox(), "par");

    const list = await screen.findByRole("list", { name: "Suggested tags" });
    expect(api.tags.suggest).toHaveBeenCalledWith("par");
    await user.click(within(list).getByRole("button", { name: "#parking" }));
    expect(onAdd).toHaveBeenCalledWith("parking");
    expect(tagBox()).toHaveValue("");
  });
});
