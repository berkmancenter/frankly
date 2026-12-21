import { describe, expect, it } from "vitest";
import { eventPermissions } from "@/utils/events/eventPermissions";

type Input = Parameters<typeof eventPermissions>[0];

describe("eventPermissions", () => {
  const base: Input = {
    event: { creatorId: "host", isLocked: false },
    userId: "me",
    status: "member",
    settings: { requireApprovalToJoin: false, allowUnofficialTemplates: false },
    isParticipant: false,
  };
  it("lets people join unless the event is locked or they are banned", () => {
    expect(eventPermissions(base).canJoin).toBe(true);
    expect(
      eventPermissions({ ...base, event: { ...base.event, isLocked: true } })
        .canJoin,
    ).toBe(false);
    expect(eventPermissions({ ...base, status: "banned" }).canJoin).toBe(false);
  });
  it("needs membership when the community requires approval", () => {
    const strict = {
      ...base,
      settings: {
        requireApprovalToJoin: true,
        allowUnofficialTemplates: false,
      },
    };
    expect(eventPermissions({ ...strict, status: "attendee" }).canJoin).toBe(
      false,
    );
    expect(eventPermissions(strict).canJoin).toBe(true);
  });
  it("lets the host and moderators cancel the event, and everyone else leave", () => {
    expect(eventPermissions({ ...base, userId: "host" }).canCancelEvent).toBe(
      true,
    );
    expect(
      eventPermissions({ ...base, status: "moderator" }).canCancelEvent,
    ).toBe(true);
    expect(eventPermissions(base).canCancelEvent).toBe(false);
    expect(
      eventPermissions({ ...base, isParticipant: true }).canCancelParticipation,
    ).toBe(true);
    expect(
      eventPermissions({ ...base, userId: "host", isParticipant: true })
        .canCancelParticipation,
    ).toBe(false);
  });
  it("lets hosts edit, but only as facilitators unless unofficial templates are allowed", () => {
    const host = { ...base, userId: "host" };
    expect(eventPermissions({ ...host, status: "member" }).canEdit).toBe(false);
    expect(eventPermissions({ ...host, status: "facilitator" }).canEdit).toBe(
      true,
    );
    const open = {
      ...host,
      settings: {
        requireApprovalToJoin: false,
        allowUnofficialTemplates: true,
      },
    };
    expect(eventPermissions({ ...open, status: "member" }).canEdit).toBe(true);
    expect(eventPermissions({ ...base, status: "moderator" }).canEdit).toBe(
      true,
    );
    expect(eventPermissions(base).canEdit).toBe(false);
  });
});
