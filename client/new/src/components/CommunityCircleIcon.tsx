import { useLingui } from "@lingui/react/macro";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import type { Community } from "@/api/types";
import { initials } from "@/utils/format";
import { realImageUrl as resolvedImageUrl } from "@/utils/imageUrl";
import { colors } from "@/theme/tokens";
import { Img } from "./Img";
import { PlaceholderKind } from "./PlaceholderIcon";

/** `CommunityCircleIcon`: the community's picture in a circle (tooltip = its name). */
export function CommunityCircleIcon({
  community,
  size = 42,
  bordered = false,
}: {
  community: Pick<Community, "name" | "profileImageUrl">;
  size?: number;
  bordered?: boolean;
}) {
  const { t } = useLingui();
  const profileImageUrl = resolvedImageUrl(community.profileImageUrl);
  return (
    <Tooltip title={community.name}>
      <Box
        sx={{
          width: size,
          height: size,
          borderRadius: "50%",
          bgcolor: colors.onPrimaryContainer,
          border: bordered ? "1px solid" : "none",
          borderColor: colors.onPrimaryContainer,
          boxSizing: "border-box",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          color: colors.primaryContainer,
          fontWeight: 600,
        }}
      >
        {profileImageUrl ? (
          <Img
            src={profileImageUrl}
            alt={t`Logo of ${community.name}`}
            width={size}
            height={size}
            placeholder={PlaceholderKind.Community}
          />
        ) : (
          initials(community.name)
        )}
      </Box>
    </Tooltip>
  );
}
