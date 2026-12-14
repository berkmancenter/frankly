// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { comment, thread, user } from "@/__tests__/support/fixtures";
import { renderInCommunity } from "@/__tests__/support/renderWithProviders";
import type { DiscussionThreadComment } from "@/api/types";
import {
  DiscussionThreadPage,
  groupComments,
} from "@/features/posts/DiscussionThreadPage";

function setup(
  comments: DiscussionThreadComment[] = [
    comment({ id: "c1", threadId: "th1", comment: "A response" }),
  ],
) {
  return renderInCommunity(<DiscussionThreadPage />, {
    route: "/space/civic-lab/post/th1",
    path: "/space/:displayId/post/:threadId",
    api: {
      threads: {
        get: async () => thread({ id: "th1", content: "Full post" }),
        listComments: async () => comments,
        addComment: async () => comment(),
      },
      users: { get: async (id: string) => user({ id }) },
    },
  });
}

describe("groupComments", () => {
  it("hides deleted comments without visible replies", () => {
    const groups = groupComments([
      comment({ id: "d", deleted: true }),
      comment({ id: "dr", deleted: true, replyToCommentId: "p" }),
      comment({ id: "p" }),
    ]);
    expect(groups.map((group) => group.parentId)).toEqual(["p"]);
    expect(groups[0].replies).toEqual([]);
  });

  it("builds a placeholder group for a reply whose parent is missing", () => {
    const groups = groupComments([comment({ id: "r", replyToCommentId: "x" })]);
    expect(groups).toEqual([
      { parent: null, parentId: "x", replies: [expect.objectContaining({ id: "r" })] },
    ]);
  });
});

describe("DiscussionThreadPage", () => {
  it("loads the post and its comments from route parameters", async () => {
    setup();

    expect(await screen.findByText("Full post")).toBeInTheDocument();
    expect(screen.getByText("A response")).toBeInTheDocument();
    expect(screen.getAllByText("1 Comment")).toHaveLength(2);
  });

  it("renders replies beneath their parent in a newest-first list", async () => {
    setup([
      comment({ id: "r1", comment: "Reply to old", replyToCommentId: "old" }),
      comment({ id: "new", comment: "Newest top-level" }),
      comment({ id: "old", comment: "Older top-level" }),
    ]);

    await screen.findByText("Newest top-level");
    const texts = screen
      .getAllByRole("article")
      .map((article) => article.textContent)
      .filter((text) => text?.includes("top-level") || text?.includes("Reply"));
    expect(texts.map((text) => text?.replace(/Reply$/, "").trim())).toEqual([
      expect.stringContaining("Newest top-level"),
      expect.stringContaining("Older top-level"),
      expect.stringContaining("Reply to old"),
    ]);
  });

  it("keeps a placeholder for a deleted parent that still has replies", async () => {
    setup([
      comment({ id: "r1", comment: "Orphaned reply", replyToCommentId: "gone" }),
      comment({ id: "gone", comment: "Removed", deleted: true }),
    ]);

    expect(await screen.findByText("Orphaned reply")).toBeInTheDocument();
    expect(screen.getByText("This comment was deleted.")).toBeInTheDocument();
    expect(screen.queryByText("Removed")).not.toBeInTheDocument();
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
