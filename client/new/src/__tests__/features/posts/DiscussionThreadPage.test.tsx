// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { comment, thread, user } from "@/__tests__/support/fixtures";
import { renderInCommunity } from "@/__tests__/support/renderWithProviders";
import { DiscussionThreadPage } from "@/features/posts/DiscussionThreadPage";

function setup() {
  return renderInCommunity(<DiscussionThreadPage />, {
    route: "/space/civic-lab/post/th1",
    path: "/space/:displayId/post/:threadId",
    api: {
      threads: {
        get: async () => thread({ id: "th1", content: "Full post" }),
        listComments: async () => [
          comment({ id: "c1", threadId: "th1", comment: "A response" }),
        ],
        addComment: async () => comment(),
      },
      users: { get: async (id: string) => user({ id }) },
    },
  });
}

describe("DiscussionThreadPage", () => {
  it("loads the post and its comments from route parameters", async () => {
    setup();

    expect(await screen.findByText("Full post")).toBeInTheDocument();
    expect(screen.getByText("A response")).toBeInTheDocument();
    expect(screen.getAllByText("1 Comment")).toHaveLength(2);
  });

  it("opens the comment composer from the page reply action", async () => {
    const userEventSession = userEvent.setup();
    setup();

    await userEventSession.click(await screen.findByRole("button", { name: "Reply" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Add comment" })).toBeInTheDocument(),
    );
  });
});
