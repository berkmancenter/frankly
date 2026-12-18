import Box from "@mui/material/Box";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import { MarkdownManager } from "@tiptap/markdown";
import { useMemo } from "react";
import type { SxProps, Theme } from "@mui/material/styles";
import { wrapAnywhere } from "@/theme/freeText";
import { markdownExtensions } from "./extensions";

// Rendered text, for both this component and the editor's own content area.
export const markdownBodyStyles = {
  ...wrapAnywhere,
  whiteSpace: "pre-wrap",
  "& p, & ul, & ol, & h1, & h2, & h3, & h4, & h5, & h6, & blockquote": { my: 0 },
  "& p + p, & ul + p, & ol + p, & p + ul, & p + ol": { mt: "8px" },
  "& ul, & ol": { pl: "24px" },
  "& h1, & h2, & h3, & h4, & h5, & h6": { fontWeight: 700 },
  "& h3": { fontSize: "1.15em" },
  "& blockquote": { pl: "12px", borderLeft: "3px solid currentColor", opacity: 0.8 },
  "& a": { color: "inherit", textDecoration: "underline" },
} as const;

interface Props {
  markdown: string;
  sx?: SxProps<Theme>;
}

// Markdown someone typed (an agenda step's text, say), rendered to read.
export function MarkdownBody({ markdown, sx }: Props) {
  const content = useMemo(() => {
    const manager = new MarkdownManager({ extensions: markdownExtensions });
    return renderToReactElement({ content: manager.parse(markdown), extensions: markdownExtensions });
  }, [markdown]);
  return <Box sx={[markdownBodyStyles, ...(Array.isArray(sx) ? sx : [sx])]}>{content}</Box>;
}
