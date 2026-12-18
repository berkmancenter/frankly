import { describe, expect, it } from "vitest";
import { isPlaceholderImageUrl, resolvedImageUrl } from "@/utils/imageUrl";

describe("isPlaceholderImageUrl", () => {
  it("recognizes the placeholder host and its subdomains", () => {
    expect(isPlaceholderImageUrl("https://picsum.photos/seed/abc/160")).toBe(
      true,
    );
    expect(isPlaceholderImageUrl("https://fastly.picsum.photos/id/1/200")).toBe(
      true,
    );
  });

  it("does not match other hosts, look-alikes or malformed URLs", () => {
    expect(isPlaceholderImageUrl("https://img.test/logo.png")).toBe(false);
    expect(isPlaceholderImageUrl("https://notpicsum.photos/x")).toBe(false);
    expect(isPlaceholderImageUrl("https://example.com/picsum.photos")).toBe(
      false,
    );
    expect(isPlaceholderImageUrl("not a url")).toBe(false);
  });
});

describe("resolvedImageUrl", () => {
  it("drops a placeholder picture and keeps anything else", () => {
    expect(
      resolvedImageUrl("https://picsum.photos/seed/abc/160"),
    ).toBeUndefined();
    expect(resolvedImageUrl("https://img.test/logo.png")).toBe(
      "https://img.test/logo.png",
    );
    expect(resolvedImageUrl("not a url")).toBe("not a url");
    expect(resolvedImageUrl(undefined)).toBeUndefined();
  });
});
