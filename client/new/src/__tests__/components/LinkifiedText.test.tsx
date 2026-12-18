// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LinkifiedText, splitLinks } from "@/components/LinkifiedText";

describe("splitLinks", () => {
  it("finds addresses with and without a scheme, leaving trailing punctuation to the sentence", () => {
    expect(splitLinks("See https://example.com/a?b=1, or www.frankly.org.")).toEqual([
      { text: "See " },
      { text: "https://example.com/a?b=1", href: "https://example.com/a?b=1" },
      { text: ", or " },
      { text: "www.frankly.org", href: "https://www.frankly.org" },
      { text: "." },
    ]);
  });

  it("returns plain text whole", () => {
    expect(splitLinks("no links here")).toEqual([{ text: "no links here" }]);
    expect(splitLinks("")).toEqual([]);
  });
});

describe("LinkifiedText", () => {
  it("opens each address in a new tab", () => {
    render(<LinkifiedText text="Join at https://example.com now" />);
    const link = screen.getByRole("link", { name: "https://example.com" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });
});
