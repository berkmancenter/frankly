import { act } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/**
 * Types into a `MarkdownField`. Its editor (ProseMirror) takes text from the DOM, which jsdom's
 * key events never change, so the text goes in by paste; `replace` first selects what is there.
 */
export async function typeMarkdown(user: UserEvent, field: HTMLElement, text: string, { replace = false } = {}) {
  // A click would make the editor map coordinates to a position, which jsdom cannot do.
  act(() => field.focus());
  if (replace) await user.keyboard("{Control>}a{/Control}");
  await user.paste(text);
}
