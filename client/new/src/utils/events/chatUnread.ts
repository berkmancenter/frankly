import type { EventChatMessage } from "@/api/types";

/**
 * How many of the others' messages (newest first) arrived after the last one read.
 * `null` means none was read yet, so every one of theirs counts; a `lastReadId` no longer in
 * the list has dropped out of the history kept, so everything there is newer than it.
 */
export function unreadChatCount(
  messages: EventChatMessage[],
  meId: string | undefined,
  lastReadId: string | null,
): number {
  const others = messages.filter((message) => message.creatorId !== meId);
  const index = others.findIndex((message) => message.id === lastReadId);
  return index < 0 ? others.length : index;
}
