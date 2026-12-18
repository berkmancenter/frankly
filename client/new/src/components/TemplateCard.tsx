import Box from "@mui/material/Box";
import { resolvedImageUrl } from "@/utils/imageUrl";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";
import type { Template } from "@/api/types";
import { colors } from "@/theme/tokens";
import { Img } from "./Img";
import { PlaceholderIcon, PlaceholderKind } from "./PlaceholderIcon";

// A 160px square: the template's picture under a primary-color tint, with its title bottom left.
export function TemplateCard({
  template,
  to,
  iconColor,
}: {
  template: Template;
  to: string;
  iconColor: string;
}) {
  return (
    <ButtonBase
      component={Link}
      to={to}
      sx={{
        position: "relative",
        width: 160,
        height: 160,
        overflow: "hidden",
        bgcolor: colors.surfaceContainer,
        boxShadow: "1px 1px 4px rgba(0, 0, 0, 0.25)",
        alignItems: "flex-end",
        justifyContent: "flex-start",
        textAlign: "left",
        "&:hover .tint-overlay": { opacity: 0.9 },
      }}
    >
      <Img
        src={resolvedImageUrl(template.image)}
        width="100%"
        height="100%"
        sx={{ position: "absolute", inset: 0 }}
        placeholder={
          <PlaceholderIcon
            kind={PlaceholderKind.Template}
            color={iconColor}
            size={48}
          />
        }
      />
      {template.image && (
        <Box
          aria-hidden
          className="tint-overlay"
          sx={{
            position: "absolute",
            inset: 0,
            bgcolor: "primary.main",
            opacity: 0.8,
            mixBlendMode: "multiply",
            transition: "opacity .15s",
          }}
        />
      )}
      <Typography
        sx={{
          position: "relative",
          px: "20px",
          py: "15px",
          fontSize: 18,
          lineHeight: 1.3,
          fontWeight: 700,
          color: colors.onPrimary,
          display: "-webkit-box",
          WebkitLineClamp: 4,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          wordBreak: "break-word",
        }}
      >
        {template.title}
      </Typography>
    </ButtonBase>
  );
}
