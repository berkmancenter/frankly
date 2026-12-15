import DeleteIcon from "@mui/icons-material/Delete";
import { useLingui } from "@lingui/react/macro";
import EditIcon from "@mui/icons-material/Edit";
import TuneIcon from "@mui/icons-material/Tune";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { CommunityResource, Tag } from "@/api/types";
import { ConstrainedBody } from "@/components/ConstrainedBody";
import { useConfirm } from "@/components/ConfirmDialog";
import { EmptyPageContent } from "@/components/EmptyPageContent";
import { Img } from "@/components/Img";
import { ScaffoldFab } from "@/components/layout/AppScaffold";
import { useToast } from "@/components/Toast";
import { ErrorState, LoadingState } from "@/components/States";
import { TagChip } from "@/components/TagEditor";
import { useResources, useRemoveResource } from "@/queries/content";
import { useResourceTags } from "@/queries/tags";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { ResourceDialog } from "./ResourceDialog";
import { colors } from "@/theme/tokens";
import { PlaceholderIcon, PlaceholderKind } from "@/components/PlaceholderIcon";

/**
 * `/space/:displayId/resources`: link cards (60px picture, title and tags) with a tag filter
 * above them; admins can add, edit and delete.
 */
export function ResourcesPage() {
  const { t } = useLingui();
  const { community, permissions } = useCommunityScope();
  const resources = useResources(community.id);
  const resourceTags = useResourceTags(community.id);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());
  const remove = useRemoveResource(community.id);
  const { confirm, dialog } = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState<CommunityResource | "new" | null>(
    null,
  );

  const tagsByResource = new Map<string, Tag[]>();
  for (const { resourceId, tag } of resourceTags.data ?? []) {
    tagsByResource.set(resourceId, [
      ...(tagsByResource.get(resourceId) ?? []),
      tag,
    ]);
  }
  // Each tag once, for the filter; only tags on resources that still exist.
  const filterTags = [
    ...new Map(
      (resources.data ?? [])
        .flatMap((r) => tagsByResource.get(r.id) ?? [])
        .map((tag) => [tag.id, tag]),
    ).values(),
  ];
  const toggleFilter = (tag: Tag) =>
    setSelectedTagIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(tag.id)) next.add(tag.id);
      return next;
    });
  const activeTagIds = new Set(
    filterTags.filter((tag) => selectedTagIds.has(tag.id)).map((tag) => tag.id),
  );
  const matchesFilter = (r: CommunityResource) =>
    activeTagIds.size === 0 ||
    (tagsByResource.get(r.id) ?? []).some((tag) => activeTagIds.has(tag.id));

  return (
    <Box component="main">
      <ConstrainedBody>
        {filterTags.length > 0 && (
          <Box
            role="group"
            aria-label={t`Filter`}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              pt: "30px",
              overflowX: "auto",
            }}
          >
            <TuneIcon />
            <Typography sx={{ mr: "10px" }}>{t`Filter`}</Typography>
            {filterTags.map((tag) => (
              <TagChip
                key={tag.id}
                tag={tag}
                selected={selectedTagIds.has(tag.id)}
                onClick={() => toggleFilter(tag)}
              />
            ))}
          </Box>
        )}
        <Box>
          {resources.isPending ? (
            <LoadingState height={300} />
          ) : resources.isError ? (
            <ErrorState message={t`Something went wrong loading resources.`} />
          ) : resources.data.length === 0 ? (
            <Box sx={{ pt: "30px", display: "flex", justifyContent: "center" }}>
              <EmptyPageContent
                type="resources"
                showContainer={false}
                onButtonPress={
                  permissions.canEditCommunity
                    ? () => setEditing("new")
                    : undefined
                }
              />
            </Box>
          ) : (
            <>
              {resources.data.filter(matchesFilter).map((r) => (
                <Box
                  key={r.id}
                  sx={{
                    border: "1px solid",
                    borderColor: colors.outlineVariant,
                    borderRadius: "12px",
                    bgcolor: colors.surfaceContainerLowest,
                    display: "flex",
                    alignItems: "center",
                    pr: "8px",
                  }}
                >
                  <ButtonBase
                    component="a"
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      p: "20px",
                      gap: "20px",
                      justifyContent: "flex-start",
                      textAlign: "left",
                      borderRadius: "10px",
                    }}
                  >
                    <Img
                      src={r.image}
                      width={60}
                      height={60}
                      radius="10px"
                      placeholder={
                        <PlaceholderIcon
                          kind={PlaceholderKind.Resource}
                          size={48}
                        />
                      }
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography>{r.title}</Typography>
                      {(tagsByResource.get(r.id)?.length ?? 0) > 0 && (
                        <Typography
                          variant="body2"
                          sx={{ color: colors.onSurfaceVariant, mt: "4px" }}
                        >
                          {tagsByResource
                            .get(r.id)!
                            .map((tag) => `#${tag.title}`)
                            .join(", ")}
                        </Typography>
                      )}
                    </Box>
                  </ButtonBase>
                  {permissions.canEditCommunity && (
                    <>
                      <IconButton
                        aria-label={t`Edit ${r.title}`}
                        onClick={() => setEditing(r)}
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        aria-label={t`Delete ${r.title}`}
                        onClick={async () => {
                          if (
                            await confirm({
                              mainText: t`Are you sure you want to delete this resource?`,
                            })
                          ) {
                            try {
                              await remove.mutateAsync(r.id);
                            } catch {
                              toast.error(
                                t`Something went wrong. Please try again.`,
                              );
                            }
                          }
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </>
                  )}
                </Box>
              ))}
            </>
          )}
        </Box>
      </ConstrainedBody>
      <Box sx={{ height: 100 }} />
      {permissions.canEditCommunity && (
        <ScaffoldFab
          text={t`Add a resource`}
          onClick={() => setEditing("new")}
        />
      )}
      {dialog}
      {editing && (
        <ResourceDialog
          resource={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Box>
  );
}
