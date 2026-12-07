import { useLingui } from "@lingui/react/macro";
import { useEffect, useMemo, useState } from "react";
import { Outlet, useMatches, useNavigate, useParams } from "react-router";
import { useDocumentTitle } from "@/utils/useDocumentTitle";
import { AppScaffold, ScaffoldFab } from "@/components/layout/AppScaffold";
import { CommunityBottomNavBar } from "@/components/layout/BottomNavBar";
import { useCreateEventDialog } from "@/features/events/CreateEventDialog";
import { useCreateTemplateDialog } from "@/features/templates/CreateTemplateDialog";
import { useShowBottomNav } from "@/utils/useResponsive";
import { CommunityScope, useCommunityScope } from "@/scopes/CommunityScope";
import { communityColors, createAppTheme } from "@/theme/theme";
import { paths } from "../paths";

/** Per-route options, the port of the arguments `CommunityLocation.buildPages` passes to `CommunityPage`. */
export interface CommunityRouteHandle {
  /** Show the "Create an event" FAB / bottom-nav button on this page. */
  createEventFab?: boolean;
}

export function CommunityLayout() {
  const { displayId } = useParams();
  return (
    <CommunityScope key={displayId} displayId={displayId!}>
      <CommunityFrame />
    </CommunityScope>
  );
}

function CommunityFrame() {
  const { t } = useLingui();
  const { community, permissions } = useCommunityScope();
  const matches = useMatches();
  const navigate = useNavigate();
  const handle = (matches[matches.length - 1]?.handle ??
    {}) as CommunityRouteHandle;
  const showBottomNav = useShowBottomNav();
  const createTemplate = useCreateTemplateDialog();
  useDocumentTitle(community.name);

  // (This mirrors what exists in the previous Flutter app. This UX will definitely change.)
  // The create-event flow can hand off to template creation (its "create a new template" tile).
  const [openTemplateAfterEventClose, setOpenTemplateAfterEventClose] =
    useState(false);
  useEffect(() => {
    if (!openTemplateAfterEventClose) return;
    setOpenTemplateAfterEventClose(false);
    createTemplate.open({
      afterSubmit: (template) =>
        // Navigate to the newly created template's page after submission
        navigate(paths.community(community.displayId).template(template.id)),
    });
  }, [openTemplateAfterEventClose]);

  const createEvent = useCreateEventDialog({
    onCreateTemplate: () => setOpenTemplateAfterEventClose(true),
  });

  // Pages inside a community use the community's colors.
  const theme = useMemo(
    () => createAppTheme(communityColors(community)),
    [community.themeDarkColor, community.themeLightColor],
  );

  const showCreateEvent = !!handle.createEventFab && permissions.canCreateEvent;

  return (
    <AppScaffold
      bgColor={communityColors(community).secondary}
      childTheme={theme}
      bottomNav={
        showBottomNav ? (
          <CommunityBottomNavBar showCreateEventButton={showCreateEvent} />
        ) : undefined
      }
    >
      {showCreateEvent && !showBottomNav && (
        <ScaffoldFab
          text={t`Create an event`}
          onClick={() => createEvent.open()}
        />
      )}
      {createEvent.dialog}
      {createTemplate.dialog}
      <Outlet />
    </AppScaffold>
  );
}
