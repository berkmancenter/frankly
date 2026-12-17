import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { useLingui } from "@lingui/react/macro";
import type { Event } from "@/api/types";
import { EventCard } from "@/components/events/EventCards";
import { useEventMessages, useUpcomingEvents } from "@/queries/events";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { freeText } from "@/theme/freeText";
import { colors, fontSizes } from "@/theme/tokens";
import { AnnouncementList } from "./EventAnnouncements";

const MORE_EVENTS = 3;

// The About tab: the description, the latest announcement for participants, and what else is coming up.
export function EventAbout({
  event,
  canSeeAnnouncements,
  onSeeAllAnnouncements,
}: {
  event: Event;
  /** Participants and moderators; others get no announcements section. */
  canSeeAnnouncements: boolean;
  /** Opens the Announcements tab; offered once there is more than the one shown here. */
  onSeeAllAnnouncements: () => void;
}) {
  const { t } = useLingui();
  const { community } = useCommunityScope();
  const messages = useEventMessages(canSeeAnnouncements ? event : undefined).data ?? [];
  const more = (useUpcomingEvents(community.id).data ?? [])
    .filter((other) => other.id !== event.id)
    .slice(0, MORE_EVENTS);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: "30px", pt: "24px" }}>
      {event.description && (
        <Section title={t({ id: "description", message: "Description" })}>
          <Typography sx={{ color: colors.onSurfaceVariant, ...freeText }}>
            {event.description}
          </Typography>
        </Section>
      )}
      {canSeeAnnouncements && (
        <Section
          title={t({ id: "announcements", message: "Announcements" })}
          aside={
            messages.length > 1 && (
              <ButtonBase onClick={onSeeAllAnnouncements} sx={{ fontWeight: 700, fontSize: fontSizes.sm }}>
                {t({ id: "seeAll", message: "See all" })}
              </ButtonBase>
            )
          }
        >
          {messages.length === 0 ? (
            <Typography sx={{ color: colors.onSurfaceVariant }}>
              {t({ id: "noAnnouncementsSentYet", message: "No announcements sent yet" })}
            </Typography>
          ) : (
            <AnnouncementList event={event} messages={messages.slice(0, 1)} />
          )}
        </Section>
      )}
      {more.length > 0 && (
        <Section title={t({ id: "moreUpcomingEvents", message: "More Upcoming Events" })}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {more.map((other) => (
              <EventCard key={other.id} event={other} />
            ))}
          </Box>
        </Section>
      )}
    </Box>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Box component="section">
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", mb: "8px" }}>
        <Typography component="h3" sx={{ fontSize: fontSizes.lg, fontWeight: 700 }}>
          {title}
        </Typography>
        {aside}
      </Box>
      {children}
    </Box>
  );
}
