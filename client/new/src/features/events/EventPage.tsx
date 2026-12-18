import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { ConstrainedBody } from "@/components/ConstrainedBody";
import { ErrorState, LoadingState } from "@/components/States";
import { AgendaTab } from "@/features/content/AgendaTab";
import { PrePostTab } from "@/features/content/PrePostTab";
import {
  useClearAgenda,
  useDeleteAgendaItem,
  useEvent,
  useEventChat,
  useMyParticipant,
  useReorderAgenda,
  useUpdatePrePost,
  useUpsertAgendaItem,
} from "@/queries/events";
import { useCurrentUserId } from "@/queries/me";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { eventPermissions } from "@/utils/events/eventPermissions";
import { unreadChatCount } from "@/utils/events/chatUnread";
import { eventSettingValue } from "@/utils/events/eventSettings";
import { cardHasData } from "@/utils/prePost";
import { useIsMobile } from "@/utils/useResponsive";
import { isFacilitator, isMod } from "@/utils/membership";
import { BreakoutsSection } from "./BreakoutsSection";
import { EditTemplateNotice } from "./EditTemplateNotice";
import { EventAbout } from "./EventAbout";
import { EventAnnouncementsTab } from "./EventAnnouncements";
import { EventChatTab } from "./EventChatTab";
import { EventInfoCard } from "./EventInfoCard";

type TabId = "about" | "agenda" | "chat" | "messages" | "ctas";

// A CSS selector, not UI text.
const BADGE_SELECTOR = "& .MuiBadge-badge";

// `/space/:displayId/discuss/:templateId/:eventId`: the event's card (when, who, RSVP) beside what it is about.
export function EventPage() {
  const { t } = useLingui();
  const { community, status, templates } = useCommunityScope();
  const { templateId = "", eventId = "" } = useParams();
  const isMobile = useIsMobile();
  const meId = useCurrentUserId();
  const event = useEvent(community.id, templateId, eventId);
  // The viewer's own registration: the one participant doc everyone may read, whatever the event type.
  const isParticipant = useMyParticipant(eventId).data?.status === "active";
  // Tab id, not UI text.
  // eslint-disable-next-line lingui/no-unlocalized-strings
  const [tab, setTab] = useState<TabId>("about");
  const clearAgenda = useClearAgenda();
  const upsertStep = useUpsertAgendaItem();
  const deleteStep = useDeleteAgendaItem();
  const reorderSteps = useReorderAgenda();
  const updatePrePost = useUpdatePrePost();

  const settingLayers = [
    event.data?.eventSettings,
    templates.find((candidate) => candidate.id === event.data?.templateId)
      ?.eventSettings,
    community.eventSettings,
  ];
  const permissions = event.data
    ? eventPermissions({
        event: event.data,
        userId: meId,
        status,
        settings: community.settings,
        isParticipant,
      })
    : undefined;
  const canEdit = permissions?.canEdit ?? false;
  const isHost = permissions?.isHost ?? false;
  // Chat is for people in the event, when the host has it on.
  const showChat =
    !!event.data &&
    (isParticipant || canEdit) &&
    eventSettingValue("chat", settingLayers);
  // Followed while the page is open, whichever tab shows, so the badge can count new lines.
  const chat = useEventChat(showChat ? event.data : undefined);
  const [readCursor, setReadCursor] = useState<{
    eventId: string;
    lastReadId: string | null;
  }>();
  const lastReadId =
    readCursor?.eventId === eventId ? readCursor.lastReadId : undefined;
  const newestFromOthers = chat.messages?.find(
    (message) => message.creatorId !== meId,
  )?.id;
  const chatOpen = tab === "chat" && showChat;
  useEffect(() => {
    // Everything so far counts as read on arrival, and whatever arrives while the chat is open.
    if (chat.messages && (chatOpen || lastReadId === undefined)) {
      setReadCursor({ eventId, lastReadId: newestFromOthers ?? null });
    }
  }, [eventId, chat.messages, chatOpen, lastReadId, newestFromOthers]);
  const unread =
    chatOpen || !chat.messages || lastReadId === undefined
      ? 0
      : unreadChatCount(chat.messages, meId, lastReadId);

  if (event.isPending) return <LoadingState height={400} />;
  // Not `isError`: a failed background refetch keeps the cached event, and unmounting the page
  // for it would discard open drawers and unsaved edits.
  if (!event.data) {
    return (
      <ErrorState
        height={400}
        message={t({
          id: "eventNotFound",
          message: "This event could not be found.",
        })}
      />
    );
  }

  const hasPrePost =
    cardHasData(event.data.preEventCard) ||
    cardHasData(event.data.postEventCard);
  // Hosts set the cards up; participants only see them once there is something to see.
  // The agenda is public unless the host turned previews off; hosts and facilitators always see it.
  const agendaPreview = eventSettingValue("agendaPreview", settingLayers);
  const showAgenda = agendaPreview || isHost || isFacilitator(status);
  // Announcements go to participants; moderators may read them too.
  const showMessages = isParticipant || isMod(status);
  const showCtas = canEdit || (isParticipant && hasPrePost);
  const available: Record<TabId, boolean> = {
    about: true,
    agenda: showAgenda,
    chat: showChat,
    messages: showMessages,
    ctas: showCtas,
  };
  const current: TabId = available[tab] ? tab : "about";

  return (
    <>
      <EditTemplateNotice event={event.data} />
      <Box component="main" sx={{ pt: isMobile ? "20px" : "40px", pb: "80px" }}>
        <ConstrainedBody>
          <Box
            sx={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              alignItems: "flex-start",
              gap: "40px",
            }}
          >
            <Box sx={{ width: isMobile ? "100%" : 400, flexShrink: 0 }}>
              <EventInfoCard event={event.data} />
            </Box>
            <Box
              sx={{ flex: 1, minWidth: 0, width: isMobile ? "100%" : "auto" }}
            >
              <Tabs
                value={current}
                onChange={(_change, next: TabId) => setTab(next)}
                variant="scrollable"
              >
                <Tab
                  value="about"
                  label={t({ id: "about", message: "About" })}
                  sx={{ textTransform: "uppercase" }}
                />
                {showAgenda && (
                  <Tab
                    value="agenda"
                    label={t({ id: "agendaTab", message: "Agenda" })}
                    sx={{ textTransform: "uppercase" }}
                  />
                )}
                {showChat && (
                  <Tab
                    value="chat"
                    label={
                      <Badge
                        badgeContent={unread}
                        color="error"
                        sx={{ [BADGE_SELECTOR]: { right: -14, top: 8 } }}
                      >
                        {t({ id: "chat", message: "Chat" })}
                      </Badge>
                    }
                    sx={{ textTransform: "uppercase", overflow: "visible" }}
                  />
                )}
                {showMessages && (
                  <Tab
                    value="messages"
                    label={t({ id: "announcements", message: "Announcements" })}
                    sx={{ textTransform: "uppercase" }}
                  />
                )}
                {showCtas && (
                  <Tab
                    value="ctas"
                    label={t({ id: "ctasTab", message: "CTAs" })}
                    sx={{ textTransform: "uppercase" }}
                  />
                )}
              </Tabs>
              {current === "about" && (
                <EventAbout
                  event={event.data}
                  canSeeAnnouncements={showMessages}
                  // Tab id, not UI text.
                  // eslint-disable-next-line lingui/no-unlocalized-strings
                  onSeeAllAnnouncements={() => setTab("messages")}
                />
              )}
              {current === "chat" && (
                <EventChatTab
                  event={event.data}
                  chat={chat}
                  canModerate={isMod(status)}
                />
              )}
              {current === "messages" && (
                <EventAnnouncementsTab event={event.data} canEdit={canEdit} />
              )}
              {current === "agenda" && (
                <AgendaTab
                  items={event.data.agendaItems}
                  canEdit={canEdit}
                  startsCollapsed
                  above={
                    canEdit ? (
                      <BreakoutsSection event={event.data} />
                    ) : undefined
                  }
                  actions={{
                    save: (item) =>
                      upsertStep.mutateAsync({ event: event.data, item }),
                    remove: (itemId) =>
                      deleteStep.mutateAsync({ event: event.data, itemId }),
                    reorder: (ids) =>
                      reorderSteps.mutateAsync({ event: event.data, ids }),
                    clear: () => clearAgenda.mutateAsync({ event: event.data }),
                  }}
                />
              )}
              {current === "ctas" && (
                <PrePostTab
                  pre={event.data.preEventCard}
                  post={event.data.postEventCard}
                  canEdit={canEdit}
                  event={event.data}
                  onSave={(which, card) =>
                    updatePrePost.mutateAsync({
                      event: event.data,
                      which,
                      card,
                    })
                  }
                />
              )}
            </Box>
          </Box>
        </ConstrainedBody>
      </Box>
    </>
  );
}
