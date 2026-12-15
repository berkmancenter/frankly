import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";

// The one extension set for everything markdown: the editor, and rendering stored text.
// Content is stored as markdown.
export const markdownExtensions = [
  StarterKit.configure({
    // Links open from rendered text, never from inside the editor.
    // eslint-disable-next-line lingui/no-unlocalized-strings
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    // The toolbar makes h3 only; other levels still parse.
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    codeBlock: false,
    horizontalRule: false,
  }),
  Markdown,
];
