import { useLingui } from "@lingui/react/macro";
import type { Event, PrePostCard } from "@/api/types";
import { AppDialog } from "@/components/AppDialog";
import { PrePostCardView } from "@/features/content/PrePostCardView";

// Shown once, right after someone signs up, when the host left them a message or links.
export function PrePostEventDialog({ event, card, onClose }: { event: Event; card: PrePostCard; onClose: () => void }) {
  const { t } = useLingui();
  return (
    <AppDialog
      open
      onClose={onClose}
      maxWidth={700}
      padding={40}
      ariaLabel={card.headline || t({ id: "messageFromTheHost", message: "A message from the host" })}
    >
      <PrePostCardView event={event} card={card} onDone={onClose} />
    </AppDialog>
  );
}
