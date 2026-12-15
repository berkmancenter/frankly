// @vitest-environment jsdom
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { typeMarkdown } from "@/__tests__/support/markdownField";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { MarkdownBody } from "@/components/markdown/MarkdownBody";
import { MarkdownField } from "@/components/markdown/MarkdownField";

function Harness({ initial = "", onChange }: { initial?: string; onChange?: (markdown: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <MarkdownField
      label="Content"
      helperText="Keep it short"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

const toolbarNames = [
  "Show/Hide markdown preview",
  "Make text bold",
  "Make text italic",
  "Unordered list",
  "Ordered list",
  "Add hyperlink",
  "Insert heading",
];

describe("MarkdownField", () => {
  it("shows the toolbar in the same order as the other client's editor", async () => {
    renderWithProviders(<Harness />);
    const toolbar = await screen.findByRole("toolbar");
    const buttons = Array.from(toolbar.querySelectorAll("button")).map((button) => button.getAttribute("aria-label"));
    expect(buttons).toEqual(toolbarNames);
    expect(screen.getByText("Content")).toBeInTheDocument();
    expect(screen.getByText("Keep it short")).toBeInTheDocument();
  });

  it("renders stored markdown as rich text and reports edits as markdown", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Harness initial={"Hello **there**\n\n- one\n- two"} onChange={onChange} />);
    const box = await screen.findByRole("textbox");
    expect(box.querySelector("strong")?.textContent).toBe("there");
    expect(box.querySelectorAll("li")).toHaveLength(2);

    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Insert heading" }));
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.lastCall?.[0]).toMatch(/^### /);
    expect(screen.getByRole("button", { name: "Insert heading" })).toHaveAttribute("aria-pressed", "true");
  });

  it("marks the buttons of the formatting at the caret", async () => {
    renderWithProviders(<Harness initial="Hello" />);
    await screen.findByRole("textbox");
    const bold = () => screen.getByRole("button", { name: "Make text bold" });
    expect(bold()).toHaveAttribute("aria-pressed", "false");
    await act(async () => {
      await userEvent.click(bold());
    });
    expect(bold()).toHaveAttribute("aria-pressed", "true");
  });

  it("hides the formatting buttons in preview mode and makes the text read-only", async () => {
    renderWithProviders(<Harness initial="Hi" />);
    const box = await screen.findByRole("textbox");
    expect(box).toHaveAttribute("contenteditable", "true");

    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Show/Hide markdown preview" }));
    });
    expect(screen.getByText("Preview mode.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make text bold" })).not.toBeInTheDocument();
    expect(box).toHaveAttribute("contenteditable", "false");

    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Show/Hide markdown preview" }));
    });
    expect(box).toHaveAttribute("contenteditable", "true");
  });

  it("inserts a link from the dialog", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Harness initial="Frankly" onChange={onChange} />);
    await screen.findByRole("textbox");
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Add hyperlink" }));
    });
    await userEvent.type(screen.getByLabelText("Link URL"), "https://example.com");
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Insert" }));
    });
    await waitFor(() => expect(onChange.mock.lastCall?.[0]).toContain("https://example.com"));
  });
});

describe("MarkdownField typing", () => {
  it("replaces and appends text", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(<Harness initial="Old" onChange={onChange} />);
    const box = await screen.findByRole("textbox");
    await typeMarkdown(user, box, "New message", { replace: true });
    expect(onChange.mock.lastCall?.[0]).toBe("New message");
    await typeMarkdown(user, box, " more");
    expect(onChange.mock.lastCall?.[0]).toBe("New message more");
  });
});

describe("MarkdownBody", () => {
  it("renders markdown to elements", () => {
    renderWithProviders(<MarkdownBody markdown={"### Title\n\nSome *text* and [a link](https://example.com)"} />);
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Title");
    expect(screen.getByRole("link", { name: "a link" })).toHaveAttribute("href", "https://example.com");
    expect(screen.getByText("text").tagName).toBe("EM");
  });
});
