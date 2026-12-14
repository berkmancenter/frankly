import AddPhotoAlternateOutlinedIcon from "@mui/icons-material/AddPhotoAlternateOutlined";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import type { Tag, Template } from "@/api/types";
import { ActionButton } from "@/components/ActionButton";
import { AppDialog } from "@/components/AppDialog";
import { Upload } from "@/components/Upload";
import { useToast } from "@/components/Toast";
import { useApi } from "@/api/ApiProvider";
import { useTemplateTags } from "@/queries/tags";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/queries/keys";
import { useCommunityScope } from "@/scopes/CommunityScope";
import { colors } from "@/theme/tokens";
import { useIsMobile } from "@/utils/useResponsive";

export type TemplateActionType = "create" | "edit" | "duplicate";

/** Create, edit, or duplicate a community template. */
export function CreateTemplateDialog({
  // eslint-disable-next-line lingui/no-unlocalized-strings -- internal action enum, not UI text
  action = "create",
  template,
  onClose,
  afterSubmit,
}: {
  action?: TemplateActionType;
  template?: Template;
  onClose: () => void;
  afterSubmit?: (template: Template) => void | Promise<void>;
}) {
  const { t } = useLingui();
  const { community } = useCommunityScope();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const isMobile = useIsMobile();
  const allTemplateTags = useTemplateTags(community.id).data;
  const initialTags = (allTemplateTags ?? [])
    .filter(({ templateId }) => templateId === template?.id)
    .map(({ tag }) => tag);
  const [title, setTitle] = useState(
    action === "create" ? "" : (template?.title ?? ""),
  );
  const [description, setDescription] = useState(template?.description ?? "");
  const [image, setImage] = useState(template?.image);
  const [tags, setTags] = useState<Tag[]>(initialTags);
  const [tagInput, setTagInput] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // A template created by an earlier, partially failed submit. Retrying updates it instead of
  // creating a duplicate.
  const createdRef = useRef<Template | null>(null);
  const editing = action === "edit" && !!template;
  const availableTags = [
    ...(allTemplateTags ?? []).map(({ tag }) => tag),
    ...tags,
  ].filter(
    (tag, index, items) =>
      items.findIndex(
        (candidate) =>
          candidate.title.toLowerCase() === tag.title.toLowerCase(),
      ) === index,
  );
  const isSelected = (tag: Tag) =>
    tags.some(
      (selected) => selected.title.toLowerCase() === tag.title.toLowerCase(),
    );
  const toggleTag = (tag: Tag) =>
    setTags((current) =>
      isSelected(tag)
        ? current.filter(
            (selected) =>
              selected.title.toLowerCase() !== tag.title.toLowerCase(),
          )
        : [...current, tag],
    );

  useEffect(() => {
    if (template) setTags(initialTags);
  }, [template, allTemplateTags]);

  const addTag = () => {
    const value = tagInput.trim();
    if (
      !value ||
      tags.some((tag) => tag.title.toLowerCase() === value.toLowerCase())
    )
      return;
    setTags((current) => [...current, { id: "", title: value }]);
    setTagInput("");
  };

  const submit = async () => {
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const fields = { title, description, image };
      const existing = editing ? template : createdRef.current;
      const saved = existing
        ? await api.templates.update(existing, fields)
        : await api.templates.create(community.id, fields);
      if (!editing) createdRef.current = saved;
      await api.tags.setForTemplate(community.id, saved.id, tags);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.templates(community.id) }),
        queryClient.invalidateQueries({
          queryKey: qk.templateTags(community.id),
        }),
      ]);
      await afterSubmit?.(saved);
      onClose();
    } catch {
      toast.error(t`Something went wrong. Please try again.`);
      setSubmitting(false);
    }
  };

  const heading = editing ? t`Update template` : t`Create a template`;
  return (
    <AppDialog
      open
      onClose={onClose}
      maxWidth={760}
      fullscreenOnMobile
      padding={30}
      hideClose={submitting}
      ariaLabel={heading}
    >
      <Typography component="h2" variant="h4" sx={{ pr: "40px", mb: "25px" }}>
        {heading}
      </Typography>
      <Box
        sx={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: isMobile ? "stretch" : "flex-start",
          gap: "16px",
        }}
      >
        <Box
          component="button"
          type="button"
          aria-label={t`Upload image`}
          onClick={() => setUploadOpen(true)}
          sx={{
            width: isMobile ? "100%" : 160,
            height: isMobile ? 200 : 160,
            flexShrink: 0,
            borderRadius: "12px",
            overflow: "hidden",
            bgcolor: colors.surfaceContainer,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          {image ? (
            <img
              src={image}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <AddPhotoAlternateOutlinedIcon sx={{ fontSize: 40 }} />
          )}
        </Box>
        <Box
          sx={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <TextField
            label={t`Template name`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 80 } }}
            error={title.length > 80}
          />
          <TextField
            label={t`Description`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            multiline
            minRows={4}
            maxRows={4}
          />
        </Box>
      </Box>
      <Box sx={{ mt: "20px" }}>
        {isMobile ? (
          <FormControl fullWidth size="small">
            <InputLabel id="template-tags-label">{t`Tags`}</InputLabel>
            <Select
              labelId="template-tags-label"
              label={t`Tags`}
              multiple
              value={tags.map((tag) => tag.title)}
              onChange={(event) => {
                const values = event.target.value as string[];
                setTags(
                  availableTags.filter((tag) => values.includes(tag.title)),
                );
              }}
              renderValue={(selected) => (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                  {(selected as string[]).map((title) => (
                    <Chip key={title} label={`#${title}`} size="small" />
                  ))}
                </Box>
              )}
            >
              {availableTags.map((tag) => (
                <MenuItem key={tag.id || tag.title} value={tag.title}>
                  #{tag.title}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {availableTags.map((tag) => (
              <Chip
                key={tag.id || tag.title}
                label={`#${tag.title}`}
                color={isSelected(tag) ? "primary" : "default"}
                aria-pressed={isSelected(tag)}
                onClick={() => toggleTag(tag)}
              />
            ))}
          </Box>
        )}
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            alignItems: "center",
            mt: availableTags.length > 0 ? "12px" : 0,
          }}
        >
          <TextField
            label={t`Add tag`}
            size="small"
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTag();
              }
            }}
            sx={{ maxWidth: 180, flex: 1 }}
          />
          <ActionButton
            text={t`Add`}
            type="outline"
            disabled={!tagInput.trim()}
            onPress={addTag}
          />
        </Box>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mt: "24px" }}>
        <ActionButton
          text={
            editing
              ? t`Update`
              : action === "duplicate"
                ? t`Duplicate`
                : t`Create`
          }
          disabled={!title.trim() || submitting}
          onPress={submit}
        />
      </Box>
      <AppDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        maxWidth={500}
        padding={30}
        ariaLabel={t`Upload image`}
      >
        <Upload
          onUploaded={({ url }) => {
            setImage(url);
            setUploadOpen(false);
          }}
        />
      </AppDialog>
    </AppDialog>
  );
}

export type CreateTemplateStart = {
  action?: TemplateActionType;
  template?: Template;
  afterSubmit?: (template: Template) => void | Promise<void>;
};

/**
 * Owner of the create-template dialog state. Callers render `dialog`; its form state exists only
 * while that caller keeps it open, avoiding a global dialog store.
 */
export function useCreateTemplateDialog() {
  const [state, setState] = useState<CreateTemplateStart | null>(null);
  return {
    open: (start: CreateTemplateStart = {}) => setState(start),
    dialog: state ? (
      <CreateTemplateDialog
        action={state.action}
        template={state.template}
        afterSubmit={state.afterSubmit}
        onClose={() => setState(null)}
      />
    ) : null,
  };
}
