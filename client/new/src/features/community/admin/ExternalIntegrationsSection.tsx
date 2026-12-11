import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Avatar from "@mui/material/Avatar";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useId, useState, type SyntheticEvent } from "react";
import { useApi } from "@/api/ApiProvider";
import type {
  ExternalIntegration,
  ExternalIntegrationInput,
} from "@/api/types";
import { ActionButton } from "@/components/ActionButton";
import { useConfirm } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import { useExternalIntegrations } from "@/queries/externalIntegrations";
import { qk } from "@/queries/keys";

type Operation =
  | { kind: "edit"; integration: ExternalIntegration }
  | { kind: "save"; input: ExternalIntegrationInput }
  | { kind: "rotate" | "delete"; integrationId: string };

type Editor = { integration?: ExternalIntegration; webhookUrl: string };

// Webhook event identifiers, not UI copy.
// eslint-disable-next-line lingui/no-unlocalized-strings
const DEFAULT_EVENTS = ["recording.ready", "transcript.ready"];

export function ExternalIntegrationsSection({
  communityId,
}: {
  communityId: string;
}) {
  const { t } = useLingui();
  const api = useApi();
  const qc = useQueryClient();
  const toast = useToast();
  const integrations = useExternalIntegrations(communityId);
  const { confirm, dialog } = useConfirm();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const secretTitleId = useId();
  const operation = useMutation({
    // Handle the one-time secret here, not as mutation data retained in the query cache.
    mutationFn: async (action: Operation) => {
      switch (action.kind) {
        case "edit": {
          const webhookUrl = await api.externalIntegrations.getWebhookUrl(
            communityId,
            action.integration.id,
          );
          setEditor({ integration: action.integration, webhookUrl });
          break;
        }
        case "save": {
          const response = await api.externalIntegrations.upsert(action.input);
          setSecret(response.secret ?? null);
          setEditor(null);
          toast.success(
            t({ id: "integrationSaved", message: "Integration saved" }),
          );
          break;
        }
        case "rotate":
          setSecret(
            await api.externalIntegrations.rotateSecret(
              communityId,
              action.integrationId,
            ),
          );
          break;
        case "delete":
          await api.externalIntegrations.delete(
            communityId,
            action.integrationId,
          );
          break;
      }
    },
    onSuccess: (_data, action) => {
      if (action.kind !== "edit")
        void qc.invalidateQueries({
          queryKey: qk.externalIntegrations(communityId),
        });
    },
  });
  const fallbackError = t({
    id: "somethingWentWrongTryAgain",
    message: "Something went wrong. Please try again.",
  });
  const error = operation.error
    ? operation.error.message || fallbackError
    : undefined;
  const busy = operation.isPending;
  const cancel = t({ id: "cancel", message: "Cancel" });
  const rotateLabel = t({
    id: "integrationRotateSecret",
    message: "Rotate secret",
  });
  const deleteLabel = t({
    id: "integrationDelete",
    message: "Delete integration",
  });

  const confirmAction = async (
    integration: ExternalIntegration,
    kind: "rotate" | "delete",
  ) => {
    const name = integration.displayName;
    if (
      await confirm({
        title: kind === "rotate" ? rotateLabel : deleteLabel,
        mainText:
          kind === "rotate"
            ? t({
                id: "integrationRotateSecretConfirm",
                message:
                  "The current secret stops working right away. Update your receiver with the new one. Continue?",
              })
            : t({
                id: "integrationDeleteConfirm",
                message: `Delete ${name}? Recordings will no longer be sent to it.`,
              }),
        confirmText: kind === "rotate" ? rotateLabel : deleteLabel,
        cancelText: cancel,
        destructive: true,
      })
    ) {
      operation.mutate({ kind, integrationId: integration.id });
    }
  };

  return (
    <Box>
      {integrations.isPending && <CircularProgress />}
      {integrations.isError && (
        <Alert
          severity="error"
          action={
            <ActionButton type="text" onPress={() => integrations.refetch()}>
              {t`Retry`}
            </ActionButton>
          }
        >
          {integrations.error.message || fallbackError}
        </Alert>
      )}
      {!editor && error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {integrations.data?.length === 0 && (
        <Typography sx={{ mb: 2 }}>
          {t({ id: "noExternalIntegrations", message: "No integrations yet." })}
        </Typography>
      )}
      {integrations.data?.map((integration) => (
        <Box
          key={integration.id}
          component="article"
          aria-label={integration.displayName}
          sx={{
            bgcolor: "rgba(255,255,255,.7)",
            borderRadius: "16px",
            p: 2,
            mb: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Avatar
              src={integration.logoUrl ?? undefined}
              alt=""
              sx={{ width: 28, height: 28 }}
            >
              {integration.displayName.slice(0, 1)}
            </Avatar>
            <Typography
              component="h3"
              sx={{ flex: 1, wordBreak: "break-word" }}
            >
              {integration.displayName}
            </Typography>
            <Chip
              size="small"
              label={
                integration.isActive
                  ? t({ id: "integrationActive", message: "Active" })
                  : t({ id: "integrationInactive", message: "Inactive" })
              }
            />
          </Box>
          {integration.description && (
            <Typography sx={{ mt: 1 }}>{integration.description}</Typography>
          )}
          <Typography variant="body2" sx={{ mt: 1 }}>
            {t({ id: "integrationEvents", message: "Integration Events:" })}
          </Typography>
          <Box component="ul" sx={{ mt: 1, mb: 0, pl: 2.5 }}>
            {[
              ...(integration.events.includes("recording.ready")
                ? [
                    t({
                      id: "integrationEventRecordingReady",
                      message: "A recording is ready",
                    }),
                  ]
                : []),
              ...(integration.events.includes("transcript.ready")
                ? [
                    t({
                      id: "integrationEventTranscriptReady",
                      message: "A transcript is ready",
                    }),
                  ]
                : []),
              ...(integration.enabledForNewEvents
                ? [
                    t({
                      id: "integrationEnabledForNewEvents",
                      message: "Turn on for new events by default",
                    }),
                  ]
                : []),
            ].map((item) => (
              <Typography component="li" variant="body2" key={item}>
                {item}
              </Typography>
            ))}
          </Box>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
            <ActionButton
              type="text"
              disabled={busy}
              onPress={() => operation.mutate({ kind: "edit", integration })}
            >
              {t({ id: "edit", message: "Edit" })}
            </ActionButton>
            <ActionButton
              type="text"
              disabled={busy}
              onPress={() => confirmAction(integration, "rotate")}
            >
              {rotateLabel}
            </ActionButton>
            <ActionButton
              type="text"
              textColor="error.main"
              disabled={busy}
              onPress={() => confirmAction(integration, "delete")}
            >
              {deleteLabel}
            </ActionButton>
          </Box>
        </Box>
      ))}
      <ActionButton
        type="outline"
        disabled={busy || integrations.isPending || integrations.isError}
        onPress={() => {
          operation.reset();
          setEditor({ webhookUrl: "" });
        }}
      >
        {t({ id: "addIntegration", message: "Add integration" })}
      </ActionButton>
      {editor && (
        <IntegrationForm
          communityId={communityId}
          editor={editor}
          saving={busy}
          error={error}
          onClose={() => {
            setEditor(null);
            operation.reset();
          }}
          onSave={(input) => operation.mutate({ kind: "save", input })}
        />
      )}
      <Dialog open={secret !== null} aria-labelledby={secretTitleId}>
        <DialogTitle id={secretTitleId}>
          {t({ id: "integrationSigningSecret", message: "Signing secret" })}
        </DialogTitle>
        <DialogContent>
          <Typography>
            {t({
              id: "integrationSecretShownOnce",
              message:
                "Copy this secret now and store it in your receiver. It will not be shown again.",
            })}
          </Typography>
          <Typography
            component="pre"
            sx={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              userSelect: "all",
              mt: 2,
            }}
          >
            {secret}
          </Typography>
        </DialogContent>
        <DialogActions>
          <ActionButton
            type="text"
            onPress={async () => {
              try {
                await navigator.clipboard.writeText(secret!);
                toast.success(
                  t({
                    id: "copiedToClipboard",
                    message: "Copied to clipboard",
                  }),
                );
              } catch {
                toast.error(fallbackError);
              }
            }}
          >
            {t({ id: "integrationCopySecret", message: "Copy secret" })}
          </ActionButton>
          <ActionButton type="text" onPress={() => setSecret(null)}>
            {t({ id: "integrationDone", message: "Done" })}
          </ActionButton>
        </DialogActions>
      </Dialog>
      {dialog}
    </Box>
  );
}

function isHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !!url.hostname &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function IntegrationForm({
  communityId,
  editor,
  saving,
  error,
  onClose,
  onSave,
}: {
  communityId: string;
  editor: Editor;
  saving: boolean;
  error?: string;
  onClose: () => void;
  onSave: (input: ExternalIntegrationInput) => void;
}) {
  const { t } = useLingui();
  const titleId = useId();
  const integration = editor.integration;
  const [name, setName] = useState(integration?.displayName ?? "");
  const [logoUrl, setLogoUrl] = useState(integration?.logoUrl ?? "");
  const [description, setDescription] = useState(
    integration?.description ?? "",
  );
  const [webhookUrl, setWebhookUrl] = useState(editor.webhookUrl);
  const [referenceLabel, setReferenceLabel] = useState(
    integration?.externalReferenceLabel ?? "",
  );
  const [events, setEvents] = useState(integration?.events ?? DEFAULT_EVENTS);
  const [enabledForNewEvents, setEnabledForNewEvents] = useState(
    integration?.enabledForNewEvents ?? false,
  );
  const [isActive, setIsActive] = useState(integration?.isActive ?? true);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const save = (event?: SyntheticEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (saving) return;
    const errors: string[] = [];
    if (!name.trim()) {
      errors.push(
        t({
          id: "integrationDisplayNameRequired",
          message: "Name is required.",
        }),
      );
    }
    if (!webhookUrl.trim()) {
      errors.push(
        t({
          id: "integrationWebhookUrlRequired",
          message: "Webhook URL is required.",
        }),
      );
    } else if (!isHttpsUrl(webhookUrl.trim())) {
      errors.push(
        t({
          id: "integrationWebhookUrlInvalid",
          message: "Webhook URL must be a valid HTTPS URL without credentials.",
        }),
      );
    }
    if (logoUrl.trim() && !isHttpsUrl(logoUrl.trim())) {
      errors.push(
        t({
          id: "integrationLogoUrlInvalid",
          message: "Logo URL must be a valid HTTPS URL without credentials.",
        }),
      );
    }
    if (events.length === 0) {
      errors.push(
        t({
          id: "integrationEventRequired",
          message: "Select at least one event to send.",
        }),
      );
    }
    setValidationErrors(errors);
    if (errors.length > 0) return;
    onSave({
      communityId,
      ...(integration ? { integrationId: integration.id } : {}),
      displayName: name.trim(),
      logoUrl: logoUrl.trim() || null,
      description: description.trim(),
      webhookUrl: webhookUrl.trim(),
      externalReferenceLabel: referenceLabel.trim(),
      events,
      enabledForNewEvents,
      isActive,
    });
  };

  return (
    <Dialog
      open
      maxWidth="sm"
      fullWidth
      aria-labelledby={titleId}
      onClose={(_event, reason) => {
        if (!saving && reason !== "backdropClick") onClose();
      }}
    >
      <DialogTitle id={titleId}>
        {integration
          ? t({ id: "editIntegration", message: "Edit integration" })
          : t({ id: "addIntegration", message: "Add integration" })}
      </DialogTitle>
      <DialogContent>
        <Box component="form" onSubmit={save} noValidate>
          <Box
            component="fieldset"
            disabled={saving}
            sx={{
              border: 0,
              m: 0,
              p: 0,
              minWidth: 0,
              display: "grid",
              gap: 2,
              pt: 1,
            }}
          >
            {validationErrors.length > 0 && (
              <Alert severity="error">
                {t({
                  id: "integrationFixErrors",
                  message: "Please fix the following errors:",
                })}
                <Box component="ul" sx={{ my: 0, pl: 2 }}>
                  {validationErrors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </Box>
              </Alert>
            )}
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              autoFocus
              required
              label={t({ id: "integrationDisplayName", message: "Name" })}
              value={name}
              onChange={(e) => setName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 80 } }}
            />
            <TextField
              type="url"
              label={t({
                id: "integrationLogoUrl",
                message: "Logo URL (https)",
              })}
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
            />
            <TextField
              multiline
              minRows={2}
              label={t({
                id: "integrationDescription",
                message: "Short description",
              })}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            <TextField
              required
              type="url"
              label={t({
                id: "integrationWebhookUrl",
                message: "Webhook URL (https)",
              })}
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
            />
            <TextField
              label={t({
                id: "integrationReferenceLabel",
                message: "Label for the per-event reference (optional)",
              })}
              value={referenceLabel}
              onChange={(e) => setReferenceLabel(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 60 } }}
            />
            <Box component="fieldset" sx={{ border: 0, m: 0, p: 0 }}>
              <Typography component="legend">
                {t({ id: "integrationEventsToSend", message: "Send when" })}
              </Typography>
              {[
                {
                  value: "recording.ready",
                  label: t({
                    id: "integrationEventRecordingReady",
                    message: "A recording is ready",
                  }),
                },
                {
                  value: "transcript.ready",
                  label: t({
                    id: "integrationEventTranscriptReady",
                    message: "A transcript is ready",
                  }),
                },
              ].map(({ value, label }) => (
                <FormControlLabel
                  key={value}
                  sx={{ display: "flex" }}
                  label={label}
                  control={
                    <Checkbox
                      checked={events.includes(value)}
                      onChange={(_e, checked) =>
                        setEvents((current) =>
                          checked
                            ? [...current, value]
                            : current.filter((entry) => entry !== value),
                        )
                      }
                    />
                  }
                />
              ))}
            </Box>
            <FormControlLabel
              label={t({
                id: "integrationEnabledForNewEvents",
                message: "Turn on for new events by default",
              })}
              control={
                <Switch
                  checked={enabledForNewEvents}
                  onChange={(_e, checked) => setEnabledForNewEvents(checked)}
                />
              }
            />
            <FormControlLabel
              label={t({ id: "integrationActive", message: "Active" })}
              control={
                <Switch
                  checked={isActive}
                  onChange={(_e, checked) => setIsActive(checked)}
                />
              }
            />
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <ActionButton type="text" disabled={saving} onPress={onClose}>
          {t({ id: "cancel", message: "Cancel" })}
        </ActionButton>
        <ActionButton
          disabled={saving}
          onPress={() => save()}
          icon={saving ? <CircularProgress size={24} /> : undefined}
        >
          {t({ id: "save", message: "Save" })}
        </ActionButton>
      </DialogActions>
    </Dialog>
  );
}
