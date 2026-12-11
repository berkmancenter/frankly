import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Link, useNavigate } from "react-router";
import type { DiscussionThread } from "@/api/types";
import { paths } from "@/app/paths";
import { Avatar } from "@/components/Avatar";
import { ProfileChip } from "@/components/ProfileChip";
import { useGuardSignedIn } from "@/features/auth/SignInDialog";
import { compactNumber } from "@/utils/format";
import { useIsMobile } from "@/utils/useResponsive";
import {
  useLatestComment,
  useSetThreadEmotion,
  useVoteThread,
} from "@/queries/threads";
import { useCurrentUser, useCurrentUserId } from "@/queries/me";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { colors, fontSizes } from "@/theme/tokens";
import { EmotionSection } from "./EmotionSection";

/** Like / dislike cluster: compact count, thumbs-up, thumbs-down. */
export function VoteCluster({
  thread,
  gap = "10px",
}: {
  thread: DiscussionThread;
  gap?: string;
}) {
  const { t } = useLingui();
  const { community } = useCommunityScope();
  const me = useCurrentUserId();
  const vote = useVoteThread(community.id, me);
  // An anonymous session can reach the API; voting is for people with an account.
  const { guard, dialog } = useGuardSignedIn();
  const liked = !!me && thread.likedBy.includes(me);
  const disliked = !!me && thread.dislikedBy.includes(me);
  const count = thread.likedBy.length - thread.dislikedBy.length;
  return (
    <Box sx={{ display: "flex", alignItems: "center" }}>
      <Typography
        sx={{ color: colors.onSurfaceVariant, mr: gap }}
      >
        {compactNumber(count)}
      </Typography>
      <ButtonBase
        aria-label={t`Like`}
        aria-pressed={liked}
        onClick={(e) => {
          e.stopPropagation();
          void guard(() =>
            vote.mutate({
              threadId: thread.id,
              vote: liked ? "neutral" : "like",
            }),
          );
        }}
        sx={{ borderRadius: 1 }}
      >
        <img
          src={`/media/${liked ? "like-selected" : "like"}.png`}
          alt=""
          width={20}
          height={20}
        />
      </ButtonBase>
      <ButtonBase
        aria-label={t`Dislike`}
        aria-pressed={disliked}
        onClick={(e) => {
          e.stopPropagation();
          void guard(() =>
            vote.mutate({
              threadId: thread.id,
              vote: disliked ? "neutral" : "dislike",
            }),
          );
        }}
        sx={{ borderRadius: 1, ml: "5px" }}
      >
        <img
          src={`/media/${disliked ? "dislike-selected" : "dislike"}.png`}
          alt=""
          width={20}
          height={20}
        />
      </ButtonBase>
      {dialog}
    </Box>
  );
}

/** A post in the list: author + votes, picture, body, comment count + reactions, latest comment, reply box. */
export function PostPreviewCard({
  thread,
  onReply,
}: {
  thread: DiscussionThread;
  onReply: (thread: DiscussionThread) => void;
}) {
  const { t } = useLingui();
  const { community } = useCommunityScope();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const me = useCurrentUser();
  const latest = useLatestComment(community.id, thread.id).data;
  const emotion = useSetThreadEmotion(community.id, me?.id);
  const { guard, dialog } = useGuardSignedIn();
  const postPath = paths.community(community.displayId).post(thread.id);
  const open = () => navigate(postPath);

  return (
    <Box
      component="article"
      onClick={open}
      sx={{
        bgcolor: colors.surfaceContainerLowest,
        cursor: "pointer",
        breakInside: "avoid",
        mb: isMobile ? 0 : "40px",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        pb: "20px",
        "&:hover": { boxShadow: "0 2px 8px rgba(0,0,0,0.12)" },
      }}
    >
      <Box
        sx={{
          px: "20px",
          pt: "20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <ProfileChip
          userId={thread.creatorId}
          nameColor="inherit"
          nameWeight={600}
        />
        <VoteCluster thread={thread} />
      </Box>
      {thread.imageUrl && (
        <img
          src={thread.imageUrl}
          alt=""
          style={{
            width: "100%",
            height: isMobile ? 300 : "auto",
            objectFit: "cover",
            display: "block",
          }}
        />
      )}
      {/* A real link, so the post can be opened from the keyboard; the card's own click does the
          same for the mouse, and must not run again on top of it. */}
      <Typography
        component={Link}
        to={postPath}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        sx={{
          fontSize: fontSizes.md,
          color: colors.onSurfaceVariant,
          textDecoration: "none",
          px: "20px",
          display: "-webkit-box",
          WebkitLineClamp: 5,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          whiteSpace: "pre-wrap",
        }}
      >
        {thread.content}
      </Typography>
      <Box
        sx={{
          px: "20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Typography sx={{ color: colors.onSurfaceVariant }}>
          {thread.commentCount === 0
            ? t`No Comments`
            : t`${plural(thread.commentCount, { one: "# Comment", other: "# Comments" })}`}
        </Typography>
        <Box onClick={(e) => e.stopPropagation()}>
          <EmotionSection
            emotions={thread.emotions}
            myUserId={me?.id}
            onSelect={(e) =>
              void guard(() =>
                emotion.mutate({ threadId: thread.id, emotion: e }),
              )
            }
          />
        </Box>
      </Box>
      {latest && (
        <Box sx={{ px: "20px" }}>
          <Box
            sx={{
              borderLeft: "1px solid",
              borderColor: colors.outline,
              pl: "10px",
            }}
          >
            <Typography
              sx={{
                fontSize: fontSizes.md,
                display: "-webkit-box",
                WebkitLineClamp: 3,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {latest.comment}
            </Typography>
            <Typography
              component={Link}
              to={postPath}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              sx={{
                display: "inline-block",
                color: "inherit",
                textDecoration: "underline",
                mt: "4px",
              }}
            >
              <Trans>See more</Trans>
            </Typography>
          </Box>
        </Box>
      )}
      <Box sx={{ px: "20px" }} onClick={(e) => e.stopPropagation()}>
        <ButtonBase
          onClick={() => onReply(thread)}
          sx={{
            width: "100%",
            justifyContent: "flex-start",
            gap: "10px",
            p: "10px",
            borderRadius: "10px",
            border: "1px solid",
            borderColor: colors.outline,
          }}
        >
          <Avatar name={me?.displayName} imageUrl={me?.imageUrl} size={42} />
          <Typography
            sx={{ color: colors.onSurfaceVariant }}
          >
            <Trans>Reply</Trans>
          </Typography>
        </ButtonBase>
      </Box>
      {dialog}
    </Box>
  );
}
