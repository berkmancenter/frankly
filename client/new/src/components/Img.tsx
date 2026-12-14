import BrokenImageIcon from "@mui/icons-material/BrokenImage";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import { useState, type ReactNode } from "react";
import { colors } from "@/theme/tokens";

interface ImgProps {
  src?: string | null;
  alt?: string;
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  fit?: "cover" | "contain" | "fill";
  sx?: SxProps<Theme>;
  /** Shown in the frame when there is no `src` (e.g. a `PlaceholderIcon`). */
  placeholder?: ReactNode;
}

/** `ProxiedImage`: cover-fit image on an `onPrimaryContainer` placeholder that shows an icon on error. */
export function Img({
  src,
  alt = "",
  width,
  height,
  radius,
  fit = "cover",
  sx,
  placeholder,
}: ImgProps) {
  // Remember *which* URL failed, so a new `src` gets a fresh attempt.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = !!src && failedSrc !== src;
  return (
    <Box
      sx={[
        {
          width,
          height,
          borderRadius: radius,
          bgcolor: placeholder ? colors.primary : colors.onPrimaryContainer,

          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          color: colors.onSurfaceVariant,
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt}
          onError={() => setFailedSrc(src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: fit,
            display: "block",
          }}
        />
      ) : !src ? (
        placeholder
      ) : (
        <BrokenImageIcon titleAccess={alt || undefined} sx={{ fontSize: 30 }} />
      )}
    </Box>
  );
}
