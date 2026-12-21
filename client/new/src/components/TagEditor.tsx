import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import SellOutlinedIcon from "@mui/icons-material/SellOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { Tag } from "@/api/types";
import { ActionButton } from "@/components/ActionButton";
import { useTagSuggestions } from "@/queries/tags";
import { colors, fontSizes } from "@/theme/tokens";

const MAX_TAG_LENGTH = 20;

/** Why a tag title is not allowed, or null when it is. */
export function useTagValidation() {
  const { t } = useLingui();
  return (value: string): string | null => {
    if (value === "") return null;
    if (/\s/.test(value)) return t`Space not allowed`;
    if (value.length > MAX_TAG_LENGTH) return t`Exceeds 20 characters limit`;
    if (/[^A-Za-z0-9]/.test(value)) return t`Invalid character(s)`;
    return null;
  };
}

/** One `#tag`, filled when selected and dashed when not. */
export function TagChip({
  tag,
  selected,
  onClick,
}: {
  tag: Tag;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={selected}
      sx={{
        px: "16px",
        py: "8px",
        borderRadius: "30px",
        border: "1px dashed",
        borderColor: selected ? colors.primary : colors.onPrimaryContainer,
        bgcolor: selected ? colors.primary : colors.surfaceContainerLowest,
        color: selected ? colors.onPrimary : colors.secondary,
        fontSize: fontSizes.md,
      }}
    >
      #{tag.title}
    </ButtonBase>
  );
}

/**
 * Picks tags for an item: the community's existing tags as toggleable chips, and an
 * "Add tag" field with suggestions from tags used anywhere, for a new one.
 */
export function TagEditor({
  tags,
  isSelected,
  onToggle,
  onAdd,
  label,
}: {
  /** Tags to choose from. */
  tags: Tag[];
  isSelected: (tag: Tag) => boolean;
  onToggle: (tag: Tag) => unknown;
  /** Called with a valid new title, or with an existing tag picked from the suggestions. */
  onAdd: (title: string) => Promise<unknown> | unknown;
  label?: string;
}) {
  const { t } = useLingui();
  const validate = useTagValidation();
  const [fieldOpen, setFieldOpen] = useState(false);
  const [input, setInput] = useState("");
  const suggestions = useTagSuggestions(input);

  const error = validate(input);
  const canSubmit = input !== "" && !error;

  const submit = async (title: string) => {
    setInput("");
    await onAdd(title);
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: "15px" }}>
        <Box
          sx={{ display: "flex", alignItems: "center", gap: "5px", pt: "6px" }}
        >
          <SellOutlinedIcon fontSize="small" />
          <Typography>{label ?? t`Tags`}</Typography>
        </Box>
        <Box
          role="group"
          aria-label={label ?? t`Tags`}
          sx={{ flex: 1, display: "flex", flexWrap: "wrap", gap: "5px" }}
        >
          {tags.map((tag) => (
            <TagChip
              key={tag.id}
              tag={tag}
              selected={isSelected(tag)}
              onClick={() => onToggle(tag)}
            />
          ))}
        </Box>
      </Box>

      {fieldOpen && (
        <Box>
          <Typography sx={{ mb: "4px" }}>{t`Add a new tag`}</Typography>
          <Box sx={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
            <Box sx={{ flex: 1, maxWidth: 320 }}>
              <TextField
                autoFocus
                fullWidth
                size="small"
                value={input}
                error={!!error}
                helperText={error}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canSubmit) {
                    e.preventDefault();
                    void submit(input);
                  }
                }}
                slotProps={{ htmlInput: { "aria-label": t`Tag` } }}
              />
              {input !== "" && (suggestions.data?.length ?? 0) > 0 && (
                <Box
                  component="ul"
                  aria-label={t`Suggested tags`}
                  sx={{
                    listStyle: "none",
                    m: 0,
                    mt: "4px",
                    p: 0,
                    border: "1px solid",
                    borderColor: colors.outlineVariant,
                    borderRadius: "5px",
                    bgcolor: colors.surfaceContainerLowest,
                    maxHeight: 200,
                    overflowY: "auto",
                  }}
                >
                  {suggestions.data!.map((tag) => (
                    <li key={tag.id}>
                      <ButtonBase
                        onClick={() => void submit(tag.title)}
                        sx={{
                          width: "100%",
                          justifyContent: "flex-start",
                          px: "12px",
                          py: "8px",
                          "&:hover": { bgcolor: colors.surfaceContainer },
                        }}
                      >
                        #{tag.title}
                      </ButtonBase>
                    </li>
                  ))}
                </Box>
              )}
            </Box>
            {input !== "" && (
              <IconButton
                aria-label={t`Submit tag`}
                disabled={!canSubmit}
                onClick={() => void submit(input)}
              >
                <CheckIcon />
              </IconButton>
            )}
          </Box>
        </Box>
      )}

      <Box>
        <ActionButton
          type="outline"
          radius={30}
          icon={<AddIcon />}
          text={t`Add tag`}
          onPress={() => setFieldOpen((open) => !open)}
        />
      </Box>
    </Box>
  );
}
