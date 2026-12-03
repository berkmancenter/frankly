import AddReactionOutlinedIcon from "@mui/icons-material/AddReactionOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import SwipeableDrawer from "@mui/material/SwipeableDrawer";
import Typography from "@mui/material/Typography";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { MessageDescriptor } from "@lingui/core";
import {
  EMOTION_EMOJIS,
  type EmotionType,
  type EmotionVote,
} from "@/api/types";
import { colors } from "@/theme/tokens";
import { useIsMobile } from "@/utils/useResponsive";

export const EMOTIONS: {
  id: EmotionType;
  src: string;
  label: MessageDescriptor;
}[] = [
  { id: "thumbsUp", src: "emoji-thumbs-up.png", label: msg`Thumbs up` },
  { id: "heart", src: "emoji-heart.png", label: msg`Heart` },
  // Translators: name of the "100" emoji reaction.
  { id: "hundred", src: "emoji-hundred.png", label: msg`100` },
  { id: "exclamation", src: "emoji-exclamation.png", label: msg`Exclamation` },
  { id: "plusOne", src: "emoji-plus-one.png", label: msg`Plus one` },
  { id: "laughWithTears", src: "emoji-laugh-tears.png", label: msg`Laughing` },
  { id: "heartEyes", src: "emoji-heart-eyes.png", label: msg`Heart eyes` },
];

/**
 * Reactions on a post or comment: a "smiley +" button that opens a pill of seven emoji, and —
 * once there are reactions — a strip of the distinct emoji used plus the total count.
 */
export function EmotionSection({
  emotions,
  myUserId,
  onSelect,
}: {
  emotions: EmotionVote[];
  myUserId: string | undefined;
  onSelect: (emotion: EmotionType | null) => void;
}) {
  const { t, i18n } = useLingui();
  const isMobile = useIsMobile();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const mine = emotions.find((e) => e.userId === myUserId)?.emotion ?? null;
  const distinct = [...new Set(emotions.map((e) => e.emotion))];
  const close = () => {
    setOpen(false);
    setAnchor(null);
  };
  const reactionButtons = EMOTIONS.map((e) => (
    <Button
      key={e.id}
      aria-label={i18n._(e.label)}
      aria-pressed={mine === e.id}
      onClick={() => {
        onSelect(mine === e.id ? null : e.id);
        close();
      }}
      size="small"
      sx={{ p: "8px", flex: "0 1 56px", minWidth: 40 }}
    >
      <Box component="span" aria-hidden="true" sx={{ fontSize: 24 }}>
        {EMOTION_EMOJIS[e.id]}
      </Box>
    </Button>
  ));

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: "2px" }}>
      {distinct.length > 0 && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            maxWidth: 100,
            height: 36,
            py: "4px",
            px: "2px",
            overflow: "hidden",
          }}
        >
          {distinct.map((id) => (
            <Box
              key={id}
              component="span"
              aria-hidden="true"
              sx={{ fontSize: 20 }}
            >
              {EMOTION_EMOJIS[id]}
            </Box>
          ))}
        </Box>
      )}
      <IconButton
        aria-label={t`Add reaction`}
        size="small"
        onClick={(e) => {
          setAnchor(e.currentTarget);
          setOpen(true);
        }}
      >
        <AddReactionOutlinedIcon fontSize="small" />
      </IconButton>
      {emotions.length > 0 && (
        <Typography sx={{ ml: "10px", color: colors.onPrimaryContainer }}>
          {emotions.length}
        </Typography>
      )}
      {isMobile ? (
        <SwipeableDrawer
          anchor="bottom"
          open={open}
          onClose={close}
          onOpen={() => setOpen(true)}
          slotProps={{
            paper: {
              sx: {
                height: "15dvh",
                borderRadius: "24px 24px 0 0",
                p: "24px",
                display: "flex",
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                alignContent: "center",
                justifyContent: "center",
              },
            },
          }}
        >
          {reactionButtons}
        </SwipeableDrawer>
      ) : (
        <Popover
          open={open}
          anchorEl={anchor}
          onClose={close}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          transformOrigin={{ vertical: "bottom", horizontal: "center" }}
          slotProps={{
            paper: {
              sx: {
                borderRadius: "45px",
                px: "4px",
                py: "2px",
                display: "flex",
                boxShadow: 2,
              },
            },
          }}
        >
          {reactionButtons}
        </Popover>
      )}
    </Box>
  );
}
