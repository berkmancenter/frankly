import Box from "@mui/material/Box";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { DiscussionThread } from "@/api/types";
import { ConstrainedBody } from "@/components/ConstrainedBody";
import { EmptyPageContent } from "@/components/EmptyPageContent";
import { ScaffoldFab } from "@/components/layout/AppScaffold";
import { ErrorState, LoadingState } from "@/components/States";
import { useGuardSignedIn } from "@/features/auth/SignInDialog";
import { useIsMobile } from "@/utils/useResponsive";
import { useThreads } from "@/queries/threads";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { AddCommentDialog } from "./AddCommentDialog";
import { CreatePostDialog } from "./CreatePostDialog";
import { PostPreviewCard } from "./PostCards";

/** `/space/:displayId/posts`: a two-column masonry of posts (one column on mobile). */
export function PostsPage() {
  const { t } = useLingui();
  const { community } = useCommunityScope();
  const isMobile = useIsMobile();
  const threads = useThreads(community.id);
  const [createOpen, setCreateOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<DiscussionThread | null>(null);
  // Posting and commenting are for people with an account, not an anonymous session.
  const { guard, dialog: signInDialog } = useGuardSignedIn();
  const startPost = () => void guard(() => setCreateOpen(true));
  const reply = (thread: DiscussionThread) =>
    void guard(() => setReplyTo(thread));

  const list = threads.data ?? [];
  return (
    <Box component="main">
      {threads.isPending ? (
        <LoadingState height={300} />
      ) : threads.isError ? (
        <ErrorState message={t`Something went wrong loading posts.`} />
      ) : list.length === 0 ? (
        <Box sx={{ pt: "30px", display: "flex", justifyContent: "center" }}>
          <EmptyPageContent
            type="posts"
            showContainer={false}
            onButtonPress={startPost}
          />
        </Box>
      ) : isMobile ? (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            py: "10px",
          }}
        >
          {list.map((t) => (
            <PostPreviewCard key={t.id} thread={t} onReply={reply} />
          ))}
        </Box>
      ) : (
        <ConstrainedBody>
          <Box
            sx={{
              py: "30px",
              display: "flex",
              flexWrap: "wrap",
              columnGap: "40px",
              rowGap: "40px",
            }}
          >
            {list.map((t) => (
              <Box key={t.id} sx={{ flex: "0 0 calc(50% - 20px)" }}>
                <PostPreviewCard thread={t} onReply={reply} />
              </Box>
            ))}
          </Box>
        </ConstrainedBody>
      )}
      <Box sx={{ height: 100 }} />
      <ScaffoldFab text={t`Create post`} onClick={startPost} />
      {signInDialog}
      {createOpen && <CreatePostDialog onClose={() => setCreateOpen(false)} />}
      {replyTo && (
        <AddCommentDialog thread={replyTo} onClose={() => setReplyTo(null)} />
      )}
    </Box>
  );
}
