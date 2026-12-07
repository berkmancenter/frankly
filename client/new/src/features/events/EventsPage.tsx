import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import { ConstrainedBody } from "@/components/ConstrainedBody";
import { EmptyPageContent } from "@/components/EmptyPageContent";
import { EventCard } from "@/components/events/EventCards";
import { ErrorState, LoadingState } from "@/components/States";
import { useUpcomingEvents } from "@/queries/events";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { useCreateEventDialog } from "./CreateEventDialog";
import { colors } from "@/theme/tokens";

/** `/space/:displayId/discuss/upcoming`: search, a date filter, and the flat list of upcoming events. */
export function EventsPage() {
  const { t } = useLingui();
  const { community, permissions } = useCommunityScope();

  const events = useUpcomingEvents(community.id);
  const createEvent = useCreateEventDialog();
  const [search, setSearch] = useState("");

  const filtered = (events.data ?? [])
    .filter(
      (e) =>
        !search || (e.title ?? "").toLowerCase().includes(search.toLowerCase()),
    )
    .slice(0, 100);

  return (
    <Box component="main">
      <Box sx={{ height: 30 }} />
      <ConstrainedBody>
        <Box sx={{ pb: "12px" }}>
          <Box
            sx={{
              maxWidth: 450,
              borderRadius: "10px",
              bgcolor: colors.surfaceContainerLowest,
              pl: "12px",
              pr: "32px",
              display: "flex",
              alignItems: "center",
            }}
          >
            <SearchIcon sx={{ mx: "10px", color: colors.onSurface }} />
            <Box
              component="input"
              aria-label={t`Search events`}
              placeholder={t`Search events`}
              value={search}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setSearch(e.target.value)
              }
              sx={{
                flex: 1,
                border: 0,
                outline: 0,
                bgcolor: "transparent",
                fontFamily: "inherit",
                fontSize: 16,
                height: 56,
                color: colors.onSurface,
                "&::placeholder": { color: colors.onSurfaceVariant },
              }}
            />
          </Box>
        </Box>
      </ConstrainedBody>

      <Box sx={{ height: 18 }} />
      <ConstrainedBody>
        {events.isPending ? (
          <LoadingState height={100} />
        ) : events.isError ? (
          <ErrorState message={t`Something went wrong loading events.`} />
        ) : filtered.length === 0 ? (
          <Box sx={{ pt: "30px" }}>
            <EmptyPageContent
              type="events"
              showContainer={false}
              onButtonPress={
                permissions.canCreateEvent
                  ? () => createEvent.open()
                  : undefined
              }
            />
          </Box>
        ) : (
          <Box
            sx={{
              pt: "30px",
              maxWidth: 700,
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            {filtered.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </Box>
        )}
      </ConstrainedBody>
      <Box sx={{ height: 100 }} />
      {createEvent.dialog}
    </Box>
  );
}
