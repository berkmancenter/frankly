import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { ActionButton, type ActionButtonType } from "./ActionButton";
import { colors, fontSizes } from "@/theme/tokens";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

export type EmptyPageType =
  | "posts"
  | "events"
  | "resources"
  | "templates"
  | "chats"
  | "announcements";

const ICONS: Record<EmptyPageType, string> = {
  posts: "💬",
  events: "🗓",
  resources: "📋",
  templates: "📒",
  chats: "🗨️",
  announcements: "📣",
};

function buttonLabel(type: EmptyPageType): MessageDescriptor {
  switch (type) {
    case "posts":
      return msg`Create a post`;
    case "events":
      return msg`Create an event`;
    case "resources":
      return msg`Create a resource`;
    case "templates":
      return msg`Create a template`;
    case "chats":
      return msg`Say something`;
    case "announcements":
      return msg`Message Participants`;
  }
}

interface EmptyPageContentProps {
  type: EmptyPageType;
  /** Show the button (only when the user can act). */
  onButtonPress?: () => void;
  titleText?: string;
  subtitleText?: string;
  buttonText?: string;
  /** White rounded card behind the content. */
  showContainer?: boolean;
  buttonType?: ActionButtonType;
}

/** `EmptyPageContent`: 524x311 centered emoji + title + subtitle + optional button. */
export function EmptyPageContent({
  type,
  onButtonPress,
  titleText,
  subtitleText,
  buttonText,
  showContainer = true,
  buttonType = "filled",
}: EmptyPageContentProps) {
  const { t, i18n } = useLingui();
  return (
    <Box
      sx={{
        height: 311,
        width: "100%",
        p: "10px",
        boxSizing: "border-box",
        borderRadius: "10px",
        bgcolor: showContainer ? colors.surfaceContainerLowest : "transparent",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
      }}
    >
      <Box sx={{ fontSize: 62, lineHeight: 1.2 }} aria-hidden>
        {ICONS[type]}
      </Box>
      <Typography component="h3" sx={{ fontSize: fontSizes.xl, mt: "10px" }}>
        {titleText ??
          {
            posts: t`No posts`,
            events: t`No events`,
            resources: t`No resources`,
            templates: t`No templates`,
            chats: t`No messages`,
            announcements: t`No announcements`,
          }[type]}
      </Typography>
      <Typography
        component="div"
        sx={{ fontWeight: 500, mt: "20px", width: 205 }}
      >
        {subtitleText ??
          {
            posts: t`When new posts are added, you'll see them here.`,
            events: t`When new events are added, you'll see them here.`,
            resources: t`When new resources are added, you'll see them here.`,
            templates: t`When new templates are added, you'll see them here.`,
            chats: t`When someone writes in the chat, you'll see it here.`,
            announcements: t`If the host sends a message, you'll see it here.`,
          }[type]}
      </Typography>
      {onButtonPress && (
        <Box sx={{ mt: "20px" }}>
          <ActionButton type={buttonType} onPress={onButtonPress}>
            {buttonText ?? i18n._(buttonLabel(type))}
          </ActionButton>
        </Box>
      )}
    </Box>
  );
}
