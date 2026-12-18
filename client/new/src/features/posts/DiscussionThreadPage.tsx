import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type { DiscussionThreadComment } from "@/api/types";
import { paths } from "@/app/paths";
import { ProfileChip } from "@/components/ProfileChip";
import { ErrorState, LoadingState } from "@/components/States";
import { ScaffoldFab } from "@/components/layout/AppScaffold";
import {
  useSetThreadEmotion,
  useThread,
  useThreadComments,
} from "@/queries/threads";
import { useCurrentUser } from "@/queries/me";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { colors, fontSizes } from "@/theme/tokens";
import { useIsMobile } from "@/utils/useResponsive";
import { AddCommentDialog } from "./AddCommentDialog";
import { EmotionSection } from "./EmotionSection";
import { VoteCluster } from "./PostCards";

export type CommentGroup = {
  /** Parent comment, or null when it was deleted or is missing from the list. */
  parent: DiscussionThreadComment | null;
  parentId: string;
  replies: DiscussionThreadComment[];
};

/**
 * Groups a newest-first comment list into top-level comments with their replies beneath them.
 * Top-level comments keep the incoming order. A deleted or missing parent that still has visible
 * replies is kept as a null parent so the replies retain context.
 */
export function groupComments(
  comments: DiscussionThreadComment[],
): CommentGroup[] {
  const groups = new Map<string, CommentGroup>();
  for (const comment of comments) {
    if (!comment.replyToCommentId) {
      groups.set(comment.id, {
        parent: comment.deleted ? null : comment,
        parentId: comment.id,
        replies: [],
      });
    }
  }
  for (const comment of comments) {
    const parentId = comment.replyToCommentId;
    if (!parentId || comment.deleted) continue;
    let group = groups.get(parentId);
    if (!group) {
      group = { parent: null, parentId, replies: [] };
      groups.set(parentId, group);
    }
    group.replies.push(comment);
  }
  return [...groups.values()].filter(
    (group) => group.parent || group.replies.length > 0,
  );
}

function DeletedCommentCard() {
  return (
    <Box
      component="article"
      sx={{ p: "20px", bgcolor: colors.surfaceContainerLowest }}
    >
      <Typography
        sx={{
          color: colors.onSurfaceVariant,
          fontStyle: "italic",
          fontSize: fontSizes.md,
        }}
      >
        <Trans>This comment was deleted.</Trans>
      </Typography>
    </Box>
  );
}

function CommentCard({
  comment,
  onReply,
}: {
  comment: DiscussionThreadComment;
  onReply: () => void;
}) {
  return (
    <Box
      component="article"
      sx={{
        ml: comment.replyToCommentId ? "32px" : 0,
        p: "20px",
        bgcolor: colors.surfaceContainerLowest,
      }}
    >
      <ProfileChip userId={comment.creatorId} nameWeight={600} />
      <Typography
        sx={{ mt: "12px", whiteSpace: "pre-wrap", fontSize: fontSizes.md }}
      >
        {comment.comment}
      </Typography>
      {!comment.replyToCommentId && (
        <ButtonBase
          onClick={onReply}
          sx={{ mt: "12px", gap: "8px", borderRadius: 1, px: "4px" }}
        >
          <ChatBubbleOutlineIcon fontSize="small" />
          <Typography>
            <Trans>Reply</Trans>
          </Typography>
        </ButtonBase>
      )}
    </Box>
  );
}

/** Detail view for a discussion post and its comments. */
export function DiscussionThreadPage() {
  const { t } = useLingui();
  const { threadId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { community } = useCommunityScope();
  const me = useCurrentUser();
  const thread = useThread(community.id, threadId);
  const comments = useThreadComments(threadId, community.id);
  const emotion = useSetThreadEmotion(community.id, me?.id);
  const commentsRef = useRef<HTMLDivElement>(null);
  const [replyToCommentId, setReplyToCommentId] = useState<
    string | undefined
  >();
  const [commentOpen, setCommentOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get("scrollToComments") === "true" && comments.data) {
      // eslint-disable-next-line lingui/no-unlocalized-strings
      commentsRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [comments.data, searchParams, thread.isPending]);

  if (thread.isPending || comments.isPending)
    return <LoadingState height={400} />;
  if (thread.isError) {
    return <ErrorState message={t`Something went wrong loading this post.`} />;
  }
  if (comments.isError) {
    return <ErrorState message={t`Something went wrong loading comments.`} />;
  }

  const visibleComments = comments.data.filter((comment) => !comment.deleted);
  const groups = groupComments(comments.data);
  return (
    <Box component="main" sx={{ pb: "100px" }}>
      <Box sx={{ mx: "auto", width: "100%", maxWidth: 712 }}>
        <Box
          sx={{
            height: 50,
            px: isMobile ? "12px" : 0,
            display: "flex",
            alignItems: "center",
            bgcolor: isMobile ? colors.surfaceContainerLowest : colors.surface,
          }}
        >
          <IconButton
            aria-label={t`Back`}
            onClick={() => navigate(paths.community(community.displayId).posts)}
          >
            <ArrowBackIcon />
          </IconButton>
        </Box>
        <Box
          component="article"
          sx={{
            bgcolor: colors.surfaceContainerLowest,
            p: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "20px",
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <ProfileChip userId={thread.data.creatorId} nameWeight={600} />
            <VoteCluster thread={thread.data} />
          </Box>
          {thread.data.imageUrl && (
            <img
              src={thread.data.imageUrl}
              alt=""
              style={{
                width: "100%",
                maxHeight: isMobile ? 300 : 500,
                objectFit: "cover",
              }}
            />
          )}
          <Typography sx={{ whiteSpace: "pre-wrap", fontSize: fontSizes.md }}>
            {thread.data.content}
          </Typography>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography sx={{ color: colors.onSurfaceVariant }}>
              {visibleComments.length === 0
                ? t`No Comments`
                : t`${plural(visibleComments.length, { one: "# Comment", other: "# Comments" })}`}
            </Typography>
            <EmotionSection
              emotions={thread.data.emotions}
              myUserId={me?.id}
              onSelect={(value) => emotion.mutate({ threadId, emotion: value })}
            />
          </Box>
        </Box>
        <Box ref={commentsRef} sx={{ px: isMobile ? "20px" : 0, mt: "20px" }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              mb: "10px",
            }}
          >
            <Typography>
              {t`${plural(visibleComments.length, { one: "# Comment", other: "# Comments" })}`}
            </Typography>
            {visibleComments.length > 0 && (
              <Typography sx={{ color: colors.onSurfaceVariant }}>
                <Trans>Newest first</Trans>
              </Typography>
            )}
          </Box>
          <Box sx={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {groups.map((group) => (
              <Box
                key={group.parentId}
                sx={{ display: "flex", flexDirection: "column", gap: "20px" }}
              >
                {group.parent ? (
                  <CommentCard
                    comment={group.parent}
                    onReply={() => {
                      setReplyToCommentId(group.parentId);
                      setCommentOpen(true);
                    }}
                  />
                ) : (
                  <DeletedCommentCard />
                )}
                {group.replies.map((reply) => (
                  <CommentCard
                    key={reply.id}
                    comment={reply}
                    onReply={() => {}}
                  />
                ))}
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
      <ScaffoldFab
        text={t`Add a comment`}
        onClick={() => {
          setReplyToCommentId(undefined);
          setCommentOpen(true);
        }}
      />
      {commentOpen && (
        <AddCommentDialog
          thread={thread.data}
          replyToCommentId={replyToCommentId}
          onClose={() => setCommentOpen(false)}
        />
      )}
    </Box>
  );
}
