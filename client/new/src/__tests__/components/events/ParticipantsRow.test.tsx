// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ParticipantWithUser } from "@/api/api";
import type { Participant } from "@/api/types";
import { me, user } from "@/__tests__/support/fixtures";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { ParticipantsRow } from "@/components/events/ParticipantsRow";

/** Participants `u1`, `u2`, ... in the given order. */
const people = (...names: string[]): ParticipantWithUser[] =>
  names.map((name, i) => ({
    user: user({ id: `u${i + 1}`, displayName: name }),
    participant: { userId: `u${i + 1}`, eventId: "e1", status: "active", isPresent: false },
  }));

/** The event was created by `u2`; the signed-in user is `meId` (default: a bystander). */
function renderRow(
  participants: ParticipantWithUser[],
  { meId = "bystander", ...props }: { meId?: string; iconSize?: number; maxAvatars?: number } = {},
) {
  return renderWithProviders(<ParticipantsRow event={{ id: "e1", creatorId: "u2" }} {...props} />, {
    api: {
      me: { get: async () => me({ user: user({ id: meId }) }) },
      events: { listParticipants: async () => participants },
    },
  });
}

/** Avatars carry the person's name as their title. */
const avatarNames = () => screen.getAllByTitle(/.+/).map((el) => el.getAttribute("title"));

describe("ParticipantsRow", () => {
  it("renders nothing when the event has no participants", async () => {
    const { container, api } = renderRow([]);
    await waitFor(() => expect(api.events.listParticipants).toHaveBeenCalledWith("e1"));
    expect(container).toBeEmptyDOMElement();
  });

  it("names the participant when there is just one, and it is not you", async () => {
    renderRow(people("Grace"));
    expect(await screen.findByText("Grace")).toBeInTheDocument();
    expect(avatarNames()).toEqual(["Grace"]);
  });

  it("reads 'You' when you are the only participant", async () => {
    renderRow(people("Ada"), { meId: "u1" });
    expect(await screen.findByText("You")).toBeInTheDocument();
  });

  it("reads 'You + N' when others joined too", async () => {
    renderRow(people("Ada", "Grace", "Alan"), { meId: "u1" });
    expect(await screen.findByText("You + 2")).toBeInTheDocument();
  });

  it("reads 'N People' for several participants when you are not one of them", async () => {
    renderRow(people("Ada", "Grace", "Alan"));
    expect(await screen.findByText("3 People")).toBeInTheDocument();
    expect(avatarNames()).toHaveLength(3);
  });

  it("caps the avatars and counts the rest as '+N'", async () => {
    renderRow(people("Ada", "Grace", "Alan", "Edsger", "Barbara"), { maxAvatars: 3 });
    expect(await screen.findByText("+2")).toBeInTheDocument();
    expect(avatarNames()).toHaveLength(3);
  });

  it("keeps you and the event's creator among the avatars when some are cut", async () => {
    // You are Ada (u1) and the creator is Grace (u2): with room for two, they are the two shown.
    renderRow(people("Ada", "Grace", "Alan", "Edsger", "Barbara"), { meId: "u1", maxAvatars: 2 });
    expect(await screen.findByText("You + 4")).toBeInTheDocument();
    expect(avatarNames()).toEqual(["Grace", "Ada"]);
  });
});

/**
 * Hostless and livestream events: Firestore only lets hosts and moderators list the
 * participants, so the row works from the event's head count and the viewer's own RSVP.
 */
describe("ParticipantsRow for an estimated (non-hosted) event", () => {
  function renderEstimated({
    registrationCount = 3,
    mine,
    maxAvatars = 4,
  }: { registrationCount?: number; mine?: Participant; maxAvatars?: number } = {}) {
    return renderWithProviders(
      <ParticipantsRow
        event={{ id: "e1", creatorId: "u2", eventType: "livestream", registrationCount }}
        maxAvatars={maxAvatars}
      />,
      {
        api: {
          me: { get: async () => me({ user: user({ id: "u1", displayName: "Ada" }) }) },
          events: {
            getMyParticipant: async () => mine,
            listParticipants: async () => {
              throw new Error("permission-denied");
            },
          },
        },
      },
    );
  }

  it("never lists the participants, only the viewer's own registration", async () => {
    const { api } = renderEstimated();
    expect(await screen.findByText("3 Registrations")).toBeInTheDocument();
    await waitFor(() => expect(api.events.getMyParticipant).toHaveBeenCalledWith("e1"));
    expect(api.events.listParticipants).not.toHaveBeenCalled();
  });

  it("shows the head count from the event with stand-in faces", async () => {
    renderEstimated({ registrationCount: 3, maxAvatars: 4 });
    expect(await screen.findByText("3 Registrations")).toBeInTheDocument();
    // Not registered: no named avatar, four stand-ins.
    await waitFor(() => expect(screen.queryAllByTitle(/.+/)).toHaveLength(0));
  });

  it("shows your real face once your own registration is read", async () => {
    renderEstimated({
      registrationCount: 3,
      maxAvatars: 4,
      mine: { userId: "u1", eventId: "e1", status: "active", isPresent: false },
    });
    expect(await screen.findByText("3 Registrations")).toBeInTheDocument();
    await waitFor(() => expect(avatarNames()).toEqual(["Ada"]));
  });

  it("does not show your face for a withdrawn registration", async () => {
    renderEstimated({ mine: { userId: "u1", eventId: "e1", status: "canceled", isPresent: false } });
    expect(await screen.findByText("3 Registrations")).toBeInTheDocument();
    expect(screen.queryAllByTitle(/.+/)).toHaveLength(0);
  });

  it("renders nothing without a head count", () => {
    const { container } = renderEstimated({ registrationCount: 0 });
    expect(container).toBeEmptyDOMElement();
  });
});
