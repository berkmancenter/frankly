import CloseIcon from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { Event, EventMessage } from "@/api/types";
import { ActionButton } from "@/components/ActionButton";
import { useConfirm } from "@/components/ConfirmDialog";
import { EmptyPageContent } from "@/components/EmptyPageContent";
import { ProfileChip } from "@/components/ProfileChip";
import { useToast } from "@/components/Toast";
import { useEventMessages, useRemoveEventMessage } from "@/queries/events";
import { useCurrentUserId, useUser } from "@/queries/me";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { freeText } from "@/theme/freeText";
import { colors } from "@/theme/tokens";
import { formatLongStamp } from "@/utils/format";
import { isMod } from "@/utils/membership";
import { MessageParticipantsDialog } from "./MessageParticipantsDialog";

// The Announcements tab: every message the host sent, and a way for hosts to send another.
export function EventAnnouncementsTab({
  event,
  canEdit,
}: {
  event: Event;
  canEdit: boolean;
}) {
  const { t } = useLingui();
  const messages = useEventMessages(event);
  const [composing, setComposing] = useState(false);

  if (messages.isError) {
    return (
      <Typography sx={{ color: colors.onSurfaceVariant, pt: "24px" }}>
        {t({
          id: "errorLoadingAnnouncements",
          message: "There was an error while loading Announcements",
        })}
      </Typography>
    );
  }
  const list = messages.data ?? [];
  return (
    <Box sx={{ pt: "24px" }}>
      {list.length === 0 ? (
        <EmptyPageContent
          type="announcements"
          subtitleText={
            canEdit
              ? t({
                  id: "sendMessageToAllParticipantsInGroup",
                  message: "Send a message to all the participants in the group",
                })
              : t({
                  id: "hostMessagesWillShowHere",
                  message: "If the host sends a message, you'll see it here.",
                })
          }
          onButtonPress={canEdit ? () => setComposing(true) : undefined}
          buttonText={t({ id: "messageParticipants", message: "Message Participants" })}
          buttonType="outline"
          showContainer={false}
        />
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {canEdit && (
            <Box>
              <ActionButton
                color={colors.surfaceContainerHighest}
                textColor={colors.primary}
                onPress={() => setComposing(true)}
              >
                {t({ id: "addNew", message: "+ Add New" })}
              </ActionButton>
            </Box>
          )}
          <AnnouncementList event={event} messages={list} />
        </Box>
      )}
      {canEdit && (
        <MessageParticipantsDialog event={event} open={composing} onClose={() => setComposing(false)} />
      )}
    </Box>
  );
}

export function AnnouncementList({ event, messages }: { event: Event; messages: EventMessage[] }) {
  const { status } = useCommunityScope();
  const meId = useCurrentUserId();
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {messages.map((message) => (
        <Announcement
          key={message.id}
          event={event}
          message={message}
          // Who Firestore lets delete one: the announcement's author or a moderator.
          canRemove={isMod(status) || message.creatorId === meId}
        />
      ))}
    </Box>
  );
}

function Announcement({ event, message, canRemove }: { event: Event; message: EventMessage; canRemove: boolean }) {
  const { t } = useLingui();
  const toast = useToast();
  const author = useUser(message.creatorId).data;
  const remove = useRemoveEventMessage();
  const { confirm, dialog } = useConfirm();
  const onRemove = async () => {
    const yes = await confirm({
      title: t({ id: "deleteEventAnnouncement", message: "Delete Event Announcement" }),
      mainText: t({
        id: "confirmDeleteEventAnnouncement",
        message: "Are you sure you want to delete this event announcement? This action cannot be undone.",
      }),
      confirmText: t({ id: "delete", message: "Delete" }),
      cancelText: t({ id: "cancel", message: "Cancel" }),
      destructive: true,
    });
    if (yes) {
      await remove
        .mutateAsync({ event, messageId: message.id })
        .catch(() => toast.error(t`Something went wrong. Please try again.`));
    }
  };
  return (
    <Box
      component="article"
      sx={{ p: "20px", borderRadius: "10px", bgcolor: colors.surfaceContainerLowest }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: "10px" }}>
        <Typography sx={{ color: colors.onSurfaceVariant }}>
          {message.createdAt && formatLongStamp(new Date(message.createdAt))}
        </Typography>
        {canRemove && (
          <IconButton size="small" aria-label={t({ id: "removeAnnouncement", message: "Delete announcement" })} onClick={onRemove}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
        <ProfileChip userId={message.creatorId} size={30} showName={false} enableOnTap={false} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700 }}>{author?.displayName}</Typography>
          <Typography sx={freeText}>{message.message}</Typography>
        </Box>
      </Box>
      {dialog}
    </Box>
  );
}
