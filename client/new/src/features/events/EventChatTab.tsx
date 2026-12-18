import CloseIcon from "@mui/icons-material/Close";
import SendIcon from "@mui/icons-material/Send";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { EventRef } from "@/api/api";
import type { EventChatMessage } from "@/api/types";
import { EmptyPageContent } from "@/components/EmptyPageContent";
import { LinkifiedText } from "@/components/LinkifiedText";
import { ProfileChip } from "@/components/ProfileChip";
import { ErrorState, LoadingState } from "@/components/States";
import { useToast } from "@/components/Toast";
import { useRemoveChatMessage, useSendChatMessage } from "@/queries/events";
import { useCurrentUserId, useUser } from "@/queries/me";
import { colors } from "@/theme/tokens";
import { freeText } from "@/theme/freeText";
import { formatChatStamp } from "@/utils/format";
import { isAdmin, isMod } from "@/utils/membership";
import { useIsMobile } from "@/utils/useResponsive";
import { Paper } from "@mui/material";

const MAX_MESSAGE_LENGTH = 2000;

export interface ChatState {
  messages: EventChatMessage[] | undefined;
  error: Error | undefined;
  isPending: boolean;
}

// The Chat tab: the event's live chat, newest at the bottom, with a line to write in.
export function EventChatTab({
  event,
  chat,
  canModerate,
}: {
  event: EventRef;
  /** From `useEventChat`, owned by the page so the tab's unread badge works while it is closed. */
  chat: ChatState;
  /** Moderators may take down anyone's line; everyone may take down their own. */
  canModerate: boolean;
}) {
  const { t } = useLingui();
  const isMobile = useIsMobile();
  const toast = useToast();
  const meId = useCurrentUserId();
  const send = useSendChatMessage();
  const remove = useRemoveChatMessage();
  const [draft, setDraft] = useState("");
  const text = draft.trim();

  const submit = async () => {
    if (!text) return;
    try {
      await send.mutateAsync({ event, message: text });
      setDraft("");
    } catch {
      toast.error(t`Something went wrong. Please try again.`);
    }
  };

  const onRemove = (message: EventChatMessage) =>
    remove
      .mutateAsync({ event, messageId: message.id })
      .catch(() => toast.error(t`Something went wrong. Please try again.`));

  if (chat.error) {
    return (
      <ErrorState
        height={200}
        message={t({
          id: "errorLoadingChatMessages",
          message: "There was an error loading chat messages.",
        })}
      />
    );
  }
  if (chat.isPending || !chat.messages) return <LoadingState height={200} />;

  return (
    <Paper
      sx={{
        display: "flex",
        flexDirection: "column",
        maxHeight: isMobile ? 400 : "calc(100vh - 300px)",
        minHeight: 300,
        pt: "10px",
        pb: "10px",
      }}
    >
      {chat.messages.length === 0 ? (
        <Box sx={{ flex: 1, display: "flex", alignItems: "center" }}>
          <EmptyPageContent
            type="chats"
            titleText={t({ id: "chatWelcome", message: "Welcome!" })}
            subtitleText={t({
              id: "chatIntroduceYourself",
              message: "Please introduce yourself to help break the ice.",
            })}
            showContainer={false}
          />
        </Box>
      ) : (
        <Box
          component="ul"
          aria-label={t({ id: "chat", message: "Chat" })}
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            // Newest first in the list, newest at the bottom on screen, and the view stays there.
            display: "flex",
            flexDirection: "column-reverse",
            listStyle: "none",
            m: 0,
            p: 0,
          }}
        >
          {chat.messages.map((message) => (
            <ChatLine
              key={message.id}
              message={message}
              canRemove={
                !message.removed &&
                !!meId &&
                (message.creatorId === meId || canModerate)
              }
              onRemove={() => onRemove(message)}
            />
          ))}
        </Box>
      )}
      <Box
        component="form"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          void submit();
        }}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          mt: "10px",
          px: "14px",
        }}
      >
        <TextField
          fullWidth
          size="small"
          value={draft}
          onChange={(change) => setDraft(change.target.value)}
          placeholder={t({ id: "saySomething", message: "Say something" })}
          slotProps={{
            htmlInput: {
              maxLength: MAX_MESSAGE_LENGTH,
              "aria-label": t({ id: "enterMessage", message: "Enter message" }),
            },
          }}
          sx={{
            "& .MuiOutlinedInput-root": {
              bgcolor: colors.surfaceContainerLowest,
              "& fieldset": { border: "none" },
            },
          }}
        />
        <IconButton
          type="submit"
          disabled={!text}
          aria-label={t({
            id: "submitMessageButton",
            message: "Submit Message Button",
          })}
          sx={{
            bgcolor: colors.primary,
            color: colors.onPrimary,
            width: 48,
            height: 48,
            "&:hover": { bgcolor: colors.primaryContainer },
            "&.Mui-disabled": {
              bgcolor: colors.surfaceContainerHighest,
              color: colors.onSurfaceVariant,
            },
          }}
        >
          <SendIcon />
        </IconButton>
      </Box>
    </Paper>
  );
}

function ChatLine({
  message,
  canRemove,
  onRemove,
}: {
  message: EventChatMessage;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const { t } = useLingui();
  const author = useUser(message.creatorId).data;
  const senderIsMod = !!message.senderStatus && isMod(message.senderStatus);
  const senderIsAdmin = !!message.senderStatus && isAdmin(message.senderStatus);
  return (
    <Box
      component="li"
      aria-label={t({ id: "chatMessage", message: "Chat Message" })}
      sx={{
        display: "flex",
        alignItems: "flex-start",
        gap: "8px",
        px: "20px",
        py: "10px",
        "&:hover": { bgcolor: colors.surfaceContainer },
      }}
    >
      <ProfileChip userId={message.creatorId} size={40} showName={false} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "4px",
          }}
        >
          <Typography
            component="span"
            sx={{ fontWeight: 700, color: colors.primary }}
          >
            {author?.displayName ?? "…"}
          </Typography>
          <Typography component="span" sx={{ color: colors.onSurfaceVariant }}>
            {formatChatStamp(new Date(message.createdAt))}
          </Typography>
          {senderIsMod && (
            <Typography
              component="span"
              variant="body2"
              sx={{
                fontWeight: 700,
                bgcolor: colors.primary,
                color: colors.onPrimary,
                px: "4px",
                py: "2px",
                ml: "4px",
              }}
            >
              {senderIsAdmin
                ? t({ id: "adminBadge", message: "ADMIN" })
                : t({ id: "modBadge", message: "MOD" })}
            </Typography>
          )}
          {message.pending && (
            <CircularProgress
              size={14}
              aria-label={t({ id: "sending", message: "Sending" })}
              sx={{ ml: "4px" }}
            />
          )}
        </Box>
        {message.removed ? (
          <Typography sx={{ color: colors.secondary, fontStyle: "italic" }}>
            {t({ id: "messageRemoved", message: "This message was removed." })}
          </Typography>
        ) : (
          <Typography sx={{ color: colors.primary, ...freeText }}>
            <LinkifiedText text={message.message} />
          </Typography>
        )}
      </Box>
      {canRemove && (
        <IconButton
          size="small"
          aria-label={t({ id: "removeChatMessage", message: "Remove message" })}
          onClick={onRemove}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}
