import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import CloseIcon from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import type { Community, MembershipStatus } from "@/api/types";
import { paths } from "@/app/paths";
import { ActionButton } from "@/components/ActionButton";
import { CommunityCircleIcon } from "@/components/CommunityCircleIcon";
import { CommunityMembershipButton } from "@/components/CommunityMembershipButton";
import { LoadingState } from "@/components/States";
import { computeCommunityPermissions } from "@/utils/permissions";
import {
  CreateCommunityButton,
  useCanCreateCommunity,
} from "@/features/community/CreateCommunity";
import { useMyCommunities, useUnfollowCommunity } from "@/queries/communities";
import { useResources } from "@/queries/content";
import { useMembership } from "@/queries/me";
import { useCommunityScopeOrNull } from "@/scopes/CommunityScope";
import { appSize, colors, fontSizes } from "@/theme/tokens";
import { version } from "../../../package.json";
import { useConfirm } from "../ConfirmDialog";
import { dynamicActivate, locales } from "@/app/i18n";

const COPYRIGHT_STATEMENT = import.meta.env.VITE_COPYRIGHT_STATEMENT;
const HELP_URL = import.meta.env.VITE_HELP_CENTER_URL;
const SIDEBAR_FOOTER = import.meta.env.VITE_SIDEBAR_FOOTER;
const ABOUT_URL = import.meta.env.VITE_ABOUT_URL;
const PRIVACY_POLICY_URL = import.meta.env.VITE_PRIVACY_POLICY_URL;
const REPO_LINK_URL = import.meta.env.VITE_REPO_LINK_URL;

function SidebarLink({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <ActionButton
      type="text"
      expand
      contentAlign="start"
      onPress={onClick}
      sx={{ px: "16px" }}
    >
      <Typography sx={{ fontSize: fontSizes.md }}>{label}</Typography>
    </ActionButton>
  );
}

/** One community in the drawer: icon + name + (collapsible) links. */
function SidebarCommunityItem({
  community,
  collapsible,
  openByDefault,
  onNavigate,
}: {
  community: Community;
  collapsible: boolean;
  openByDefault: boolean;
  onNavigate: () => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(openByDefault);
  // The only community in the list cannot be collapsed, even if it was collapsed while it had company.
  const expanded = open || !collapsible;
  const navigate = useNavigate();
  const membership = useMembership(community.id);
  const resources = useResources(community.id);
  const unfollow = useUnfollowCommunity(community.id);
  const { confirm, dialog } = useConfirm();
  const status: MembershipStatus = membership?.status ?? "nonmember";
  const permissions = computeCommunityPermissions(community, status, true);
  const links = paths.community(community.displayId);
  const go = (to: string) => {
    onNavigate();
    navigate(to);
  };
  const showResources =
    (resources.data?.length ?? 0) > 0 || permissions.canEditCommunity;

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <CommunityCircleIcon community={community} size={42} bordered />
        <ActionButton
          type="text"
          contentAlign="start"
          maxTextWidth={200}
          text={
            community.name ||
            t({ id: "sidebar.unnamedCommunity", message: "Unnamed Community" })
          }
          minWidth={0}
          sx={{
            py: "12px",
            px: "6px",
            fontSize: fontSizes.md,
            fontWeight: 500,
          }}
          onPress={() => go(links.home)}
        />
        <Box sx={{ flex: 1 }} />
        {collapsible && (
          <IconButton
            aria-label={
              open
                ? t({ id: "sidebar.collapse", message: "Collapse" })
                : t({ id: "sidebar.expand", message: "Expand" })
            }
            onClick={() => setOpen((o) => !o)}
            sx={{ p: "8px" }}
          >
            <ArrowForwardIosIcon
              sx={{
                fontSize: 16,
                transform: `rotate(${open ? 270 : 90}deg)`,
                transition: "transform .2s",
              }}
            />
          </IconButton>
        )}
      </Box>
      <Collapse in={expanded} unmountOnExit>
        {permissions.canViewCommunityLinks ? (
          <Box sx={{ pt: "12px", display: "flex", flexDirection: "column" }}>
            <SidebarLink
              label={t({ id: "sidebar.events", message: "Events" })}
              onClick={() => go(links.events)}
            />
            {community.settings.enableDiscussionThreads && (
              <SidebarLink
                label={t({ id: "sidebar.posts", message: "Posts" })}
                onClick={() => go(links.posts)}
              />
            )}
            {showResources && (
              <SidebarLink
                label={t({ id: "sidebar.resources", message: "Resources" })}
                onClick={() => go(links.resources)}
              />
            )}
            <SidebarLink
              label={t({ id: "sidebar.templates", message: "Templates" })}
              onClick={() => go(links.templates)}
            />
            {!permissions.canEditCommunity && (
              <SidebarLink
                label={t({ id: "sidebar.unfollow", message: "Unfollow" })}
                onClick={async () => {
                  if (
                    await confirm({
                      title: t({
                        id: "sidebar.unfollowConfirmTitle",
                        message: `Unfollow ${community.name}?`,
                      }),
                      mainText: t({
                        id: "sidebar.unfollowConfirmBody",
                        message:
                          "You will stop receiving updates and lose access to its events.",
                      }),
                      cancelText: t({
                        id: "sidebar.cancel",
                        message: "Cancel",
                      }),
                      confirmText: t({
                        id: "sidebar.unfollowConfirmAction",
                        message: "Unfollow",
                      }),
                    })
                  ) {
                    await unfollow.mutateAsync();
                  }
                }}
              />
            )}
            {permissions.canEditCommunity && (
              <SidebarLink
                label={t({ id: "sidebar.admin", message: "Admin" })}
                onClick={() => go(links.admin())}
              />
            )}
          </Box>
        ) : (
          <Box sx={{ py: "8px" }}>
            <CommunityMembershipButton community={community} minWidth={315} />
          </Box>
        )}
      </Collapse>
      {dialog}
    </Box>
  );
}

/** The end drawer: the user's communities on top, global links below. */
export function SideBar({ onClose }: { onClose: () => void }) {
  const { t } = useLingui();
  const [languageDialogOpen, setLanguageDialogOpen] = useState(false);
  const canCreate = useCanCreateCommunity();
  const mine = useMyCommunities();
  const scope = useCommunityScopeOrNull();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const current = scope?.community;
  const communities = [
    ...(current ? [current] : []),
    ...(mine.data ?? []).filter((c) => c.id !== current?.id),
  ];
  const onCommunityRoute = pathname.startsWith("/space/");

  const openExternal = (url: string) =>
    window.open(url, "_blank", "noopener,noreferrer");

  return (
    <Box
      sx={{
        width: appSize.sidebarWidth,
        maxWidth: "100vw",
        bgcolor: colors.surfaceContainerLowest,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflowY: "auto",
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "flex-end",
          pt: "26px",
          pr: "26px",
        }}
      >
        <IconButton
          aria-label={t({ id: "sidebar.close", message: "Close" })}
          onClick={onClose}
        >
          <CloseIcon sx={{ fontSize: 34, color: "secondary.main" }} />
        </IconButton>
      </Box>

      <Box sx={{ flex: "1 0 auto", p: "20px" }}>
        {mine.isPending && !current ? (
          <LoadingState height={120} />
        ) : (
          <>
            {communities.map((community, index) => (
              <Box key={community.id}>
                {index > 0 && <Divider sx={{ my: "8px" }} />}
                <SidebarCommunityItem
                  community={community}
                  collapsible={communities.length > 1}
                  openByDefault={index === 0 && onCommunityRoute}
                  onNavigate={onClose}
                />
              </Box>
            ))}
            {canCreate && (
              <>
                {communities.length > 0 && <Divider sx={{ my: "8px" }} />}
                {/* The dialog opens over the drawer; the drawer closes once it is done. */}
                <CreateCommunityButton onDone={onClose} />
              </>
            )}
          </>
        )}
      </Box>

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          bgcolor: colors.surface,
          p: "20px",
          pt: "32px",
          flexShrink: 0,
        }}
      >
        <ActionButton
          type="text"
          contentAlign="start"
          onPress={() => {
            onClose();
            navigate(paths.root);
          }}
          icon={
            <img
              src="/media/logo-icon.png"
              alt=""
              width={20}
              height={20}
              style={{ marginLeft: 4, marginRight: 6 }}
            />
          }
        >
          <Trans id="sidebar.franklyHome">Frankly Home</Trans>
        </ActionButton>

        <ActionButton
          type="text"
          contentAlign="start"
          onPress={() => setLanguageDialogOpen(true)}
          icon={
            <span
              role="img"
              aria-label={t({
                id: "sidebar.languageIconLabel",
                message: "language",
              })}
            >
              🌐
            </span>
          }
        >
          <Trans id="sidebar.language">Language</Trans>
        </ActionButton>
        <Dialog
          open={languageDialogOpen}
          onClose={() => setLanguageDialogOpen(false)}
          aria-labelledby="sidebar-language-dialog-title"
        >
          <DialogTitle id="sidebar-language-dialog-title">
            <Trans id="sidebar.selectLanguage">Select Language</Trans>
          </DialogTitle>
          <DialogContent sx={{ display: "flex", flexDirection: "column" }}>
            {Object.keys(locales).map((locale) => (
              <ActionButton
                key={locale}
                type="text"
                contentAlign="start"
                onPress={async () => {
                  await dynamicActivate(locale);
                  setLanguageDialogOpen(false);
                }}
              >
                {locales[locale as keyof typeof locales]}
              </ActionButton>
            ))}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setLanguageDialogOpen(false)}>
              <Trans id="sidebar.closeDialog">Close</Trans>
            </Button>
          </DialogActions>
        </Dialog>

        <ActionButton
          type="text"
          contentAlign="start"
          onPress={() => openExternal(HELP_URL)}
        >
          <Trans id="sidebar.helpCenter">Help Center</Trans>
        </ActionButton>
        <ActionButton
          type="text"
          contentAlign="start"
          onPress={() => openExternal(ABOUT_URL)}
        >
          <Trans id="sidebar.aboutFrankly">About Frankly</Trans>
        </ActionButton>
        <ActionButton
          type="text"
          contentAlign="start"
          onPress={() => openExternal(PRIVACY_POLICY_URL)}
        >
          <Trans id="sidebar.privacyPolicy">Privacy Policy</Trans>
        </ActionButton>
        <Typography
          variant="body2"
          component="div"
          sx={{
            fontWeight: 500,
            color: colors.onSurfaceVariant,
            px: "8px",
            py: "24px",
            whiteSpace: "pre-line",
          }}
        >
          {SIDEBAR_FOOTER}
          <br />
          {COPYRIGHT_STATEMENT}
        </Typography>
        <Typography
          component="div"
          variant="body2"
          sx={{
            fontWeight: 500,
            color: colors.onSurfaceVariant,
            px: "8px",
          }}
        >
          {/* eslint-disable-next-line lingui/no-unlocalized-strings */}
          <a href={REPO_LINK_URL} target="_blank" rel="noopener noreferrer">
            v{version}
          </a>
        </Typography>
      </Box>
    </Box>
  );
}
