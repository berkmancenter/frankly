import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import GroupsIcon from "@mui/icons-material/Groups";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import LinkIcon from "@mui/icons-material/Link";
import type { SxProps, Theme } from "@mui/material/styles";
import { colors } from "@/theme/tokens";

/** What an image placeholder stands in for. */
export enum PlaceholderKind {
  Event = "event",
  Template = "template",
  Community = "community",
  Post = "post",
  Resource = "resource",
}

const ICONS = {
  [PlaceholderKind.Event]: EventOutlinedIcon,
  [PlaceholderKind.Template]: DashboardOutlinedIcon,
  [PlaceholderKind.Community]: GroupsIcon,
  [PlaceholderKind.Post]: ArticleOutlinedIcon,
  [PlaceholderKind.Resource]: LinkIcon,
} as const;

/** Decorative icon shown where an event or template has no image. Hidden from assistive tech. */
export function PlaceholderIcon({
  kind,
  size = 30,
  color = colors.surfaceContainerLowest,
  sx,
}: {
  kind: PlaceholderKind;
  color?: string;
  /** Icon font size in px. */
  size?: number;
  sx?: SxProps<Theme>;
}) {
  const Icon = ICONS[kind];
  return (
    <Icon
      aria-hidden
      data-placeholder={kind}
      sx={[
        { fontSize: size, color: color },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}
