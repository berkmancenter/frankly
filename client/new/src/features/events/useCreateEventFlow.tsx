import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { useCreateTemplateDialog } from "@/features/templates/CreateTemplateDialog";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { useCreateEventDialog } from "./CreateEventDialog";

/**
 * The create-event dialog plus the create-template dialog it can hand off to from its
 * "Create a new template" tile. Callers render `dialog`, which holds both. A new template opens
 * its own page once saved.
 *
 * The hand-off only flips a flag; an effect opens the template dialog on the next render, after
 * the event dialog's close has committed.
 */
export function useCreateEventFlow() {
  const { community } = useCommunityScope();
  const navigate = useNavigate();
  const createTemplate = useCreateTemplateDialog();
  const [openTemplateAfterEventClose, setOpenTemplateAfterEventClose] =
    useState(false);
  useEffect(() => {
    if (!openTemplateAfterEventClose) return;
    setOpenTemplateAfterEventClose(false);
    createTemplate.open({
      afterSubmit: (template) =>
        navigate(paths.community(community.displayId).template(template.id)),
    });
  }, [openTemplateAfterEventClose]);
  const createEvent = useCreateEventDialog({
    onCreateTemplate: () => setOpenTemplateAfterEventClose(true),
  });
  return {
    open: createEvent.open,
    dialog: (
      <>
        {createEvent.dialog}
        {createTemplate.dialog}
      </>
    ),
  };
}
