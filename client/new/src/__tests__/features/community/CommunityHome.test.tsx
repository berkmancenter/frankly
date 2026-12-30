// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { community, event } from "@/__tests__/support/fixtures";
import { renderInCommunity } from "@/__tests__/support/renderWithProviders";
import { CommunityHome } from "@/features/community/CommunityHome";

const upcoming = (events = [event()], all = events) => ({
  events: { listUpcoming: async () => events, listAll: vi.fn(async () => all) },
});

describe("CommunityHome", () => {
  it("shows the community hero and its upcoming events", async () => {
    renderInCommunity(<CommunityHome />, {
      community: community({ name: "Civic Lab", tagLine: "Talk it through" }),
      api: upcoming(),
    });
    expect(await screen.findByRole("heading", { name: "Civic Lab" })).toBeInTheDocument();
    expect(screen.getByText("Talk it through")).toBeInTheDocument();
    expect(await screen.findByText("Weekly chat")).toBeInTheDocument();
  });

  it("offers the edit button only to people who can edit the community", async () => {
    const { unmount } = renderInCommunity(<CommunityHome />, { status: "owner", api: upcoming() });
    expect(await screen.findByRole("link", { name: "Edit community" })).toBeInTheDocument();
    unmount();

    renderInCommunity(<CommunityHome />, { status: "member", api: upcoming() });
    await screen.findByRole("heading", { name: "Civic Lab" });
    expect(screen.queryByRole("link", { name: "Edit community" })).not.toBeInTheDocument();
  });

  it("does not list the whole event history while there are upcoming events", async () => {
    const { api } = renderInCommunity(<CommunityHome />, { status: "owner", api: upcoming() });
    expect(await screen.findByText("Weekly chat")).toBeInTheDocument();
    expect(api.events.listAll).not.toHaveBeenCalled();
  });

  it("tells an editor with no upcoming events whether there were ever any", async () => {
    const { api, unmount } = renderInCommunity(<CommunityHome />, {
      status: "owner",
      api: upcoming([], [event({ scheduledTime: "2020-01-01T18:00:00.000Z" })]),
    });
    expect(await screen.findByText("No events found")).toBeInTheDocument();
    expect(api.events.listAll).toHaveBeenCalledWith("c1");
    unmount();

    renderInCommunity(<CommunityHome />, { status: "owner", api: upcoming([], []) });
    expect(await screen.findByText("Create your first event")).toBeInTheDocument();
  });

  it("does not consult the event history for a visitor with nothing upcoming", async () => {
    const { api } = renderInCommunity(<CommunityHome />, { status: "member", api: upcoming([]) });
    await screen.findByRole("heading", { name: "Civic Lab" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(api.events.listAll).not.toHaveBeenCalled();
  });

  it("shows an error when events fail to load", async () => {
    renderInCommunity(<CommunityHome />, {
      api: { events: { listUpcoming: async () => { throw new Error("boom"); }, listAll: async () => [] } },
    });
    expect(await screen.findByText("There was an error loading events.")).toBeInTheDocument();
  });
});
