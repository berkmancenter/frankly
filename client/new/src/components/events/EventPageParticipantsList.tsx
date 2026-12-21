import ButtonBase from "@mui/material/ButtonBase";
import { useLingui } from "@lingui/react/macro";
import type { Event } from "@/api/types";
import { EVENT_REFRESH_MS, useEventParticipants } from "@/queries/events";
import { isMeetingLive } from "@/utils/events/participants";
import { ParticipantsRow } from "./ParticipantsRow";

interface Props {
  event: Event;
  iconSize?: number;
  maxAvatars?: number;
  // When given, the row is a button (the host and moderators open the full list from it).
  onOpen?: () => void;
}

// Who is going to the event: avatars and a head count, narrowed to the people in the room while it is live.
export function EventPageParticipantsList({
  event,
  iconSize = 34,
  maxAvatars = 6,
  onOpen,
}: Props) {
  const { t } = useLingui();
  // Only a hosted event is ever "live" by who is in the room, and only a hosted event lets
  // everyone list its participants; hostless and livestream events keep a head count instead.
  const hosted = event.eventType === "hosted";
  const participants = useEventParticipants(hosted ? event.id : undefined, hosted, EVENT_REFRESH_MS).data;
  const row = (
    <ParticipantsRow
      event={event}
      presentOnly={isMeetingLive(event, participants ?? [])}
      iconSize={iconSize}
      maxAvatars={maxAvatars}
    />
  );
  if (!onOpen) return row;
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={t({ id: "seeWhoIsGoing", message: "See who is going" })}
      sx={{
        justifyContent: "flex-start",
        textAlign: "left",
        maxWidth: "100%",
        borderRadius: "10px",
      }}
    >
      {row}
    </ButtonBase>
  );
}
