// Mark and node names, content types and ARIA values below are identifiers, not UI text.
/* eslint-disable lingui/no-unlocalized-strings */
import FormatBoldIcon from "@mui/icons-material/FormatBold";
import FormatItalicIcon from "@mui/icons-material/FormatItalic";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import FormatListNumberedIcon from "@mui/icons-material/FormatListNumbered";
import LinkIcon from "@mui/icons-material/Link";
import TitleIcon from "@mui/icons-material/Title";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import Box from "@mui/material/Box";
import FormHelperText from "@mui/material/FormHelperText";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useLingui } from "@lingui/react/macro";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { ActionButton } from "@/components/ActionButton";
import { AppDialog } from "@/components/AppDialog";
import { colors, fontSizes } from "@/theme/tokens";
import { markdownExtensions } from "./extensions";
import { markdownBodyStyles } from "./MarkdownBody";

interface Props {
  // Markdown text.
  value: string;
  onChange: (markdown: string) => void;
  label?: string;
  helperText?: string;
  placeholder?: string;
  error?: boolean;
  // How tall the empty field is, in lines of text.
  minRows?: number;
}

/**
 * `MarkdownField`: a text field whose value is markdown. The text is edited as
 * it will look; preview shows it without the caret and toolbar.
 */
export function MarkdownField({
  value,
  onChange,
  label,
  helperText,
  placeholder,
  error,
  minRows = 4,
}: Props) {
  const { t } = useLingui();
  const id = useId();
  const [previewed, setPreviewed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);

  const editor = useEditor({
    extensions: markdownExtensions,
    content: value,
    contentType: "markdown",
    editorProps: {
      attributes: {
        "aria-labelledby": label ? `${id}-label` : "",
        "aria-describedby": helperText ? `${id}-helper` : "",
        "aria-multiline": "true",
        role: "textbox",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  });

  // Content the parent set from elsewhere (a reset, say) replaces what is shown. Content the
  // person typed is already in the editor, so this compares before replacing, and keeps the caret.
  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.getMarkdown() !== value) {
      editor.commands.setContent(value, {
        contentType: "markdown",
        emitUpdate: false,
      });
    }
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!previewed);
  }, [editor, previewed]);

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      bulletList: editor?.isActive("bulletList") ?? false,
      orderedList: editor?.isActive("orderedList") ?? false,
      link: editor?.isActive("link") ?? false,
      heading: editor?.isActive("heading", { level: 3 }) ?? false,
      empty: editor?.isEmpty ?? true,
    }),
  });

  const borderColor = error
    ? colors.error
    : focused
      ? colors.primary
      : colors.outline;
  const labelColor = error
    ? colors.error
    : focused
      ? colors.primary
      : colors.onSurfaceVariant;

  return (
    <Box>
      {label && (
        <Typography
          id={`${id}-label`}
          component="label"
          variant="body2"
          sx={{ display: "block", color: labelColor, mb: "4px" }}
        >
          {label}
        </Typography>
      )}
      <Box
        sx={{
          border: `${focused && !error ? 2 : 1}px solid ${borderColor}`,
          borderRadius: "4px",
          // The 2px focus border must not shift the content.
          m: focused && !error ? "-1px" : 0,
          bgcolor: colors.surfaceContainerLowest,
        }}
      >
        <Box
          role="toolbar"
          aria-label={t({ id: "markdownToolbar", message: "Formatting" })}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "2px",
            px: "6px",
            height: 45,
            overflowX: "auto",
            borderBottom: `1px solid ${colors.outlineVariant}`,
          }}
        >
          <ToolButton
            label={t({
              id: "markdownPreview",
              message: "Show/Hide markdown preview",
            })}
            active={previewed}
            onClick={() => setPreviewed((shown) => !shown)}
          >
            <VisibilityOutlinedIcon />
          </ToolButton>
          {previewed ? (
            <Typography
              sx={{
                color: colors.onSurfaceVariant,
                fontStyle: "italic",
                ml: "6px",
              }}
            >
              {t({ id: "markdownPreviewMode", message: "Preview mode." })}
            </Typography>
          ) : (
            <>
              <ToolButton
                label={t({ id: "markdownBold", message: "Make text bold" })}
                active={active.bold}
                onClick={() => editor?.chain().focus().toggleBold().run()}
              >
                <FormatBoldIcon />
              </ToolButton>
              <ToolButton
                label={t({ id: "markdownItalic", message: "Make text italic" })}
                active={active.italic}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
              >
                <FormatItalicIcon />
              </ToolButton>
              <ToolButton
                label={t({
                  id: "markdownUnorderedList",
                  message: "Unordered list",
                })}
                active={active.bulletList}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
              >
                <FormatListBulletedIcon />
              </ToolButton>
              <ToolButton
                label={t({
                  id: "markdownOrderedList",
                  message: "Ordered list",
                })}
                active={active.orderedList}
                onClick={() =>
                  editor?.chain().focus().toggleOrderedList().run()
                }
              >
                <FormatListNumberedIcon />
              </ToolButton>
              <ToolButton
                label={t({ id: "markdownLink", message: "Add hyperlink" })}
                active={active.link}
                onClick={() => setLinkOpen(true)}
              >
                <LinkIcon />
              </ToolButton>
              <ToolButton
                label={t({ id: "markdownHeading", message: "Insert heading" })}
                active={active.heading}
                onClick={() =>
                  editor?.chain().focus().toggleHeading({ level: 3 }).run()
                }
              >
                <TitleIcon />
              </ToolButton>
            </>
          )}
        </Box>
        <Box
          sx={{
            position: "relative",
            px: "12px",
            py: "10px",
            fontSize: fontSizes.sm,
            color: colors.onSurface,
            "& .tiptap": {
              ...markdownBodyStyles,
              outline: "none",
              minHeight: `${minRows * 1.5}em`,
            },
          }}
        >
          {placeholder && active.empty && !previewed && (
            <Typography
              aria-hidden
              sx={{
                position: "absolute",
                pointerEvents: "none",
                color: colors.outline,
              }}
            >
              {placeholder}
            </Typography>
          )}
          <EditorContent editor={editor} />
        </Box>
      </Box>
      {helperText && (
        <FormHelperText id={`${id}-helper`} error={error} sx={{ mx: "14px" }}>
          {helperText}
        </FormHelperText>
      )}
      <LinkDialog
        open={linkOpen}
        initial={editor?.getAttributes("link").href ?? ""}
        onClose={() => setLinkOpen(false)}
        onSubmit={(href) => {
          setLinkOpen(false);
          if (!editor) return;
          const chain = editor.chain().focus().extendMarkRange("link");
          if (!href) chain.unsetLink().run();
          // With nothing selected, the address itself becomes the link's text.
          else if (editor.state.selection.empty && !editor.isActive("link"))
            chain
              .insertContent({
                type: "text",
                text: href,
                marks: [{ type: "link", attrs: { href } }],
              })
              .run();
          else chain.setLink({ href }).run();
        }}
      />
    </Box>
  );
}

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip title={label}>
      <IconButton
        size="small"
        aria-label={label}
        aria-pressed={active}
        // Keep the editor's selection: a mousedown on the button would blur it.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
        sx={{
          color: active ? colors.primary : colors.onSurfaceVariant,
          bgcolor: active ? colors.surfaceContainer : undefined,
        }}
      >
        {children}
      </IconButton>
    </Tooltip>
  );
}

// Asks for a link's address. An empty address removes the link.
function LinkDialog({
  open,
  initial,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial: string;
  onClose: () => void;
  onSubmit: (href: string) => void;
}) {
  const { t } = useLingui();
  const [href, setHref] = useState(initial);
  useEffect(() => {
    if (open) setHref(initial);
  }, [open, initial]);
  const title = t({ id: "markdownLinkDialogTitle", message: "Add hyperlink" });
  return (
    <AppDialog
      open={open}
      onClose={onClose}
      maxWidth={420}
      padding={30}
      ariaLabel={title}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          pt: "16px",
        }}
      >
        <TextField
          autoFocus
          label={t({ id: "markdownLinkUrl", message: "Link URL" })}
          placeholder="https://"
          value={href}
          onChange={(change) => setHref(change.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") onSubmit(href.trim());
          }}
        />
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <ActionButton type="outline" onPress={onClose}>
            {t({ id: "cancel", message: "Cancel" })}
          </ActionButton>
          <ActionButton onPress={() => onSubmit(href.trim())}>
            {t({ id: "markdownLinkInsert", message: "Insert" })}
          </ActionButton>
        </Box>
      </Box>
    </AppDialog>
  );
}
