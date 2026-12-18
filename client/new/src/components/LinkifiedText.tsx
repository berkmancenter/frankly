import Link from "@mui/material/Link";
import { Fragment } from "react";

// A web address, with or without its scheme; trailing punctuation belongs to the sentence.
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

/** Splits text into plain runs and web addresses. Exported for tests. */
export function splitLinks(
  text: string,
): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index;
    if (start > last) parts.push({ text: text.slice(last, start) });
    let url = match[0];
    while (url) {
      const trailing = url.slice(-1);
      const opening = trailing === ")" ? "(" : trailing === "]" ? "[" : undefined;
      const unmatched = opening !== undefined &&
        url.split(trailing).length > url.split(opening).length;
      if (!/[.,;:!?]/.test(trailing) && !unmatched) break;
      url = url.slice(0, -1);
    }
    parts.push({
      text: url,
      href: /^https?:\/\//i.test(url) ? url : `https://${url}`,
    });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Plain text whose web addresses open in a new tab. */
export function LinkifiedText({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, index) =>
        part.href ? (
          <Link
            key={index}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ wordBreak: "break-all" }}
          >
            {part.text}
          </Link>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}
