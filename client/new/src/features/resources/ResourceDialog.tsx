import CheckIcon from "@mui/icons-material/Check";
import { useLingui } from "@lingui/react/macro";
import EditIcon from "@mui/icons-material/Edit";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useApi } from "@/api/ApiProvider";
import type { CommunityResource, Tag } from "@/api/types";
import { ActionButton } from "@/components/ActionButton";
import { AppDialog } from "@/components/AppDialog";
import { Img } from "@/components/Img";
import { TagEditor } from "@/components/TagEditor";
import { Upload } from "@/components/Upload";
import { useToast } from "@/components/Toast";
import { useCreateResource, useUpdateResource } from "@/queries/content";
import {
  useDefineTag,
  useResourceTags,
  useSaveResourceTags,
} from "@/queries/tags";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { colors } from "@/theme/tokens";

/**
 * "Add a resource": paste a URL, press ✓ to look up its preview, edit the title, pick tags,
 * then Post. The unfurl is a one-shot request owned by this dialog, not a cached query.
 * Tag changes are held here and written with the resource when it is posted.
 */
export function ResourceDialog({
  resource,
  onClose,
}: {
  resource?: CommunityResource;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { community } = useCommunityScope();
  const api = useApi();
  const toast = useToast();
  const create = useCreateResource(community.id);
  const update = useUpdateResource(community.id);
  const resourceTags = useResourceTags(community.id);
  const defineTag = useDefineTag();
  const saveTags = useSaveResourceTags(community.id);

  const [url, setUrl] = useState(resource?.url ?? "");
  const [loadedUrl, setLoadedUrl] = useState(resource?.url ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(resource?.title ?? "");
  const [image, setImage] = useState(resource?.image);
  const [editingTitle, setEditingTitle] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  // Tag changes since the dialog opened: picked (or newly defined) tags, and tags taken off.
  const [addedTags, setAddedTags] = useState<Map<string, Tag>>(new Map());
  const [removedTagIds, setRemovedTagIds] = useState<Set<string>>(new Set());
  // New tags still being defined; a count, since several can be in flight at once.
  const [pendingTagAdds, setPendingTagAdds] = useState(0);

  const allTags = resourceTags.data ?? [];
  const tagsOnResource = allTags
    .filter((rt) => rt.resourceId === resource?.id)
    .map((rt) => rt.tag);
  // The choices: this resource's tags first, then the rest of the community's, then new ones, each once.
  const tagChoices = [
    ...new Map(
      [
        ...tagsOnResource,
        ...allTags.map((rt) => rt.tag),
        ...addedTags.values(),
      ].map((tag) => [tag.id, tag]),
    ).values(),
  ];
  const isTagSelected = (tag: Tag) =>
    addedTags.has(tag.id) ||
    (tagsOnResource.some((on) => on.id === tag.id) &&
      !removedTagIds.has(tag.id));

  const toggleTag = (tag: Tag) => {
    if (isTagSelected(tag)) {
      setAddedTags((prev) => {
        const next = new Map(prev);
        next.delete(tag.id);
        return next;
      });
      setRemovedTagIds((prev) => new Set(prev).add(tag.id));
    } else {
      setRemovedTagIds((prev) => {
        const next = new Set(prev);
        next.delete(tag.id);
        return next;
      });
      setAddedTags((prev) => new Map(prev).set(tag.id, tag));
    }
  };

  const addTag = async (tagTitle: string) => {
    setPendingTagAdds((n) => n + 1);
    try {
      const tag = await defineTag.mutateAsync(tagTitle);
      if (!isTagSelected(tag)) toggleTag(tag);
    } catch {
      toast.error(t`Something went wrong. Please try again.`);
    } finally {
      setPendingTagAdds((n) => n - 1);
    }
  };

  const dirty = url.trim() !== loadedUrl;
  const loaded = !!loadedUrl && !dirty;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const preview = await api.resources.preview(url.trim());
      setLoadedUrl(url.trim());
      setTitle(preview.title);
      setImage(preview.image);
    } catch (e) {
      setError(e instanceof Error ? e.message : t`Could not load that link.`);
    } finally {
      setLoading(false);
    }
  };

  const [savedResourceId, setSavedResourceId] = useState(resource?.id);

  const post = async () => {
    try {
      const saved = savedResourceId
        ? await update.mutateAsync({
            resourceId: savedResourceId,
            patch: { url: loadedUrl, title, image },
          })
        : await create.mutateAsync({ url: loadedUrl, title, image });
      setSavedResourceId(saved.id);
      const add = [...addedTags.keys()].filter(
        (id) => !tagsOnResource.some((on) => on.id === id),
      );
      const remove = [...removedTagIds].filter((id) =>
        tagsOnResource.some((on) => on.id === id),
      );
      if (add.length > 0 || remove.length > 0)
        await saveTags.mutateAsync({ resourceId: saved.id, add, remove });
      toast.success(resource ? t`Resource updated` : t`Resource added`);
      onClose();
    } catch {
      toast.error(t`Something went wrong. Please try again.`);
    }
  };

  return (
    <AppDialog
      open
      onClose={onClose}
      fullscreenOnMobile
      maxWidth={600}
      ariaLabel={resource ? t`Edit resource` : t`Add a resource`}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: "50px",
          pt: "10px",
        }}
      >
        <Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <TextField
              fullWidth
              placeholder={t`Paste or enter URL`}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              error={!!error}
              slotProps={{ htmlInput: { "aria-label": t`Resource URL` } }}
              sx={{
                "& .MuiOutlinedInput-root": {
                  "& fieldset": {
                    borderColor: error ? colors.error : "primary.main",
                  },
                  bgcolor: error ? colors.errorContainer : undefined,
                },
              }}
            />
            {dirty && url.trim() && (
              <IconButton
                aria-label={t`Load link`}
                onClick={load}
                disabled={loading}
                sx={{
                  width: 50,
                  height: 50,
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  "&:hover": { bgcolor: "primary.main", opacity: 0.9 },
                }}
              >
                <CheckIcon />
              </IconButton>
            )}
          </Box>
          {error && (
            <Typography variant="body2" sx={{ color: colors.error, mt: "8px" }}>
              {error}
            </Typography>
          )}
          {loading && (
            <Box
              sx={{
                mt: "10px",
                px: "10px",
                py: "30px",
                border: "1px dashed",
                borderColor: colors.onPrimaryContainer,
                borderRadius: "4px",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <CircularProgress size={28} />
            </Box>
          )}
        </Box>

        {loaded && !loading && (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              mt: "-30px",
            }}
          >
            <ButtonBase
              aria-label={t`Change image`}
              onClick={() => setUploadingImage(true)}
              sx={{
                position: "relative",
                display: "block",
                borderRadius: "10px",
              }}
            >
              <Img src={image} width={80} height={80} radius="10px" />
              <Box
                sx={{
                  position: "absolute",
                  top: -6,
                  right: -6,
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  bgcolor: colors.surfaceContainerLowest,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: 1,
                }}
              >
                <EditIcon sx={{ fontSize: 15, color: "primary.main" }} />
              </Box>
            </ButtonBase>
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              {editingTitle ? (
                <>
                  <TextField
                    fullWidth
                    multiline
                    maxRows={3}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    slotProps={{
                      htmlInput: { "aria-label": t`Resource title` },
                    }}
                  />
                  <IconButton
                    aria-label={t`Save title`}
                    onClick={() => setEditingTitle(false)}
                    sx={{
                      bgcolor: "primary.main",
                      color: "primary.contrastText",
                      "&:hover": { bgcolor: "primary.main" },
                    }}
                  >
                    <CheckIcon />
                  </IconButton>
                </>
              ) : (
                <>
                  <Typography sx={{ fontSize: 16, fontWeight: 500, flex: 1 }}>
                    {title}
                  </Typography>
                  <IconButton
                    aria-label={t`Edit title`}
                    onClick={() => setEditingTitle(true)}
                  >
                    <EditIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </>
              )}
            </Box>
          </Box>
        )}

        <Box sx={{ mt: "-30px" }}>
          <TagEditor
            tags={tagChoices}
            isSelected={isTagSelected}
            onToggle={toggleTag}
            onAdd={addTag}
          />
        </Box>

        <Box sx={{ mt: "-30px" }}>
          <Divider
            sx={{ borderColor: colors.onPrimaryContainer, mb: "20px" }}
          />
          <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
            <ActionButton
              text={t`Post`}
              disabled={!loaded || title.trim() === "" || pendingTagAdds > 0}
              onPress={post}
            />
          </Box>
        </Box>
      </Box>
      {/* A second dialog stacked above this one; closing it leaves this one open. */}
      <AppDialog
        open={uploadingImage}
        onClose={() => setUploadingImage(false)}
        maxWidth={500}
        padding={30}
        ariaLabel={t`Upload image`}
      >
        <Box sx={{ pt: "20px" }}>
          <Upload
            onUploaded={({ url }) => {
              setImage(url);
              setUploadingImage(false);
            }}
          />
        </Box>
      </AppDialog>
    </AppDialog>
  );
}
