import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import ThumbDownIcon from "@mui/icons-material/ThumbDown";
import ThumbDownOutlinedIcon from "@mui/icons-material/ThumbDownOutlined";
import ThumbUpIcon from "@mui/icons-material/ThumbUp";
import ThumbUpOutlinedIcon from "@mui/icons-material/ThumbUpOutlined";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "react-router";
import type { DiscussionThread } from "@/api/types";
import { paths } from "@/app/paths";
import { Avatar } from "@/components/Avatar";
import { ProfileChip } from "@/components/ProfileChip";
import { compactNumber } from "@/utils/format";
import { useIsMobile } from "@/utils/useResponsive";
import {
  useSetThreadEmotion,
  useThreadComments,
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
  const liked = !!me && thread.likedBy.includes(me);
  const disliked = !!me && thread.dislikedBy.includes(me);
  const count = thread.likedBy.length - thread.dislikedBy.length;
  return (
    <Box sx={{ display: "flex", alignItems: "center" }}>
      <Typography sx={{ color: colors.onSurfaceVariant, mr: gap }}>
        {compactNumber(count)}
      </Typography>
      <IconButton
        aria-label={t`Like`}
        aria-pressed={liked}
        color={liked ? "primary" : "default"}
        size="large"
        onClick={(e) => {
          e.stopPropagation();
          vote.mutate({
            threadId: thread.id,
            vote: liked ? "neutral" : "like",
          });
        }}
      >
        {liked ? (
          <ThumbUpIcon fontSize="small" />
        ) : (
          <ThumbUpOutlinedIcon fontSize="small" />
        )}
      </IconButton>
      <IconButton
        aria-label={t`Dislike`}
        aria-pressed={disliked}
        color={disliked ? "primary" : "default"}
        size="large"
        onClick={(e) => {
          e.stopPropagation();
          vote.mutate({
            threadId: thread.id,
            vote: disliked ? "neutral" : "dislike",
          });
        }}
        sx={{ ml: "5px" }}
      >
        {disliked ? (
          <ThumbDownIcon fontSize="small" />
        ) : (
          <ThumbDownOutlinedIcon fontSize="small" />
        )}
      </IconButton>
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
  const comments = useThreadComments(thread.id, community.id);
  const emotion = useSetThreadEmotion(community.id, me?.id);
  const latest = comments.data?.find((c) => !c.deleted);
  const open = () =>
    navigate(paths.community(community.displayId).post(thread.id));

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
      <Typography
        sx={{
          fontSize: fontSizes.md,
          color: colors.onSurfaceVariant,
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
              emotion.mutate({ threadId: thread.id, emotion: e })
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
            <Typography sx={{ textDecoration: "underline", mt: "4px" }}>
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
          <Typography sx={{ color: colors.onSurfaceVariant }}>
            <Trans>Reply</Trans>
          </Typography>
        </ButtonBase>
      </Box>
    </Box>
  );
}
