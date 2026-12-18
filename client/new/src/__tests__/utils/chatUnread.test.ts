import { describe, expect, it } from "vitest";
import type { EventChatMessage } from "@/api/types";
import { unreadChatCount } from "@/utils/events/chatUnread";

const line = (id: string, creatorId: string): EventChatMessage => ({
  id,
  creatorId,
  message: id,
  createdAt: "2030-01-01T10:00:00.000Z",
  pending: false,
  removed: false,
});

describe("unreadChatCount", () => {
  // Newest first, as the chat keeps them.
  const messages = [line("c4", "u3"), line("c3", "me"), line("c2", "u2"), line("c1", "u2")];

  it("counts the others' lines newer than the last one read", () => {
    expect(unreadChatCount(messages, "me", "c1")).toBe(2);
    expect(unreadChatCount(messages, "me", "c2")).toBe(1);
    expect(unreadChatCount(messages, "me", "c4")).toBe(0);
  });

  it("counts every one of theirs when none was read yet, or the read one is gone", () => {
    expect(unreadChatCount(messages, "me", null)).toBe(3);
    expect(unreadChatCount(messages, "me", "long-gone")).toBe(3);
  });

  it("is zero for an empty chat", () => {
    expect(unreadChatCount([], "me", null)).toBe(0);
  });
});
