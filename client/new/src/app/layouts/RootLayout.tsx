import Box from "@mui/material/Box";
import { useQueryClient } from "@tanstack/react-query";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { Outlet } from "react-router";
import { describeBackendFailure } from "@/api/backendFailure";
import { BackendUnavailable } from "@/components/BackendUnavailable";
import { LoadingState } from "@/components/States";
import { useToast } from "@/components/Toast";
import { useAuthSession } from "@/features/auth/useAuthSession";
import { useMe } from "@/queries/me";
import { colors } from "@/theme/tokens";
import { defaultLocale, dynamicActivate } from "../i18n";

/** True once the default locale's catalog has loaded (or failed to, so the app still opens). */
function useLocaleReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Use default (English) locale unless localStorage has a saved locale
        // eslint-disable-next-line lingui/no-unlocalized-strings
        await dynamicActivate(localStorage.getItem("locale") ?? defaultLocale);
      } catch (error) {
        console.error("Could not load the locale catalog", error);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return ready;
}

type SparkleSpec = {
  id: number;
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
};

function makeSparkles(count: number): SparkleSpec[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    left: 5 + Math.random() * 90,
    top: Math.random() * 100,
    size: 8 + Math.random() * 8,
    delay: Math.random() * 2,
    duration: 1.2 + Math.random() * 1,
  }));
}

function Sparkle({ spec }: { spec: SparkleSpec }) {
  return (
    <Box
      component="svg"
      viewBox="0 0 24 24"
      aria-hidden
      sx={{
        position: "absolute",
        left: `${spec.left}%`,
        top: `${spec.top}%`,
        width: spec.size,
        height: spec.size,
        // eslint-disable-next-line lingui/no-unlocalized-strings
        pointerEvents: "none",
        transform: "translate(-50%, -50%) scale(0)",
        // eslint-disable-next-line lingui/no-unlocalized-strings
        animation: `ribbonSparkle ${spec.duration}s ease-in-out ${spec.delay}s infinite`,
        "@keyframes ribbonSparkle": {
          "0%, 100%": {
            transform: "translate(-50%, -50%) scale(0) rotate(0deg)",
            opacity: 0,
          },
          "50%": {
            transform: "translate(-50%, -50%) scale(1) rotate(90deg)",
            opacity: 1,
          },
        },
      }}
    >
      <path
        d="M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z"
        fill="#FFF8C4"
      />
    </Box>
  );
}

/** Corner ribbon that marks this page as the React app rather than the Flutter one. */
function ReactAppRibbon() {
  const [sparkles] = useState(() => makeSparkles(7));
  return (
    <Box
      sx={{
        overflow: "visible",
        position: "fixed",
        bottom: "3rem",
        left: "-8rem",
        zIndex: 1300,
        transition: "transform 0.3s ease-in-out",
        transform: "rotate(45deg)",
        width: "400px",
        textAlign: "center",
        paddingY: "0.5rem",
        backgroundColor: "rgba(255, 94, 0, 0.95)",
        color: colors.onPrimary,
        fontWeight: "bold",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.transform =
          "rotate(45deg) scale(1.4)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.transform =
          "rotate(45deg) scale(1)";
      }}
    >
      {sparkles.map((s) => (
        <Sparkle key={s.id} spec={s} />
      ))}
      <Trans>React App</Trans>
    </Box>
  );
}

/**
 * Root route element. First waits for the locale catalog, since nothing can be worded before it
 * loads. Then waits for the auth session (every visitor gets one, anonymous if they have
 * no account), then for the user's own data, before rendering anything. When the user changes,
 * for example after signing in, the server-state cache is dropped so nothing from the previous
 * user is shown.
 */
export function RootLayout() {
  const localeReady = useLocaleReady();
  if (!localeReady) return <LoadingState height="100dvh" />;
  return (
    <>
      <ReactAppRibbon />
      <SessionGate />
    </>
  );
}

function SessionGate() {
  const { t } = useLingui();
  // The toast should fire once per error, not again when the locale (and so `t`) changes.
  const toastedError = useRef<unknown>(null);
  const session = useAuthSession();
  const queryClient = useQueryClient();
  const toast = useToast();

  const uid = session.user?.id ?? null;
  const [syncedUid, setSyncedUid] = useState(uid);
  useEffect(() => {
    if (syncedUid !== uid) {
      queryClient.clear();
      setSyncedUid(uid);
    }
  }, [uid, syncedUid, queryClient]);

  const { redirectError } = session;
  useEffect(() => {
    if (redirectError && toastedError.current !== redirectError) {
      toastedError.current = redirectError;
      toast.error(
        t({
          id: "somethingWentWrongTryAgain",
          message: "Something went wrong. Please try again.",
        }),
      );
    }
  }, [redirectError, toast, t]);

  if (session.status === "error" && session.failure) {
    return <BackendUnavailable failure={session.failure} />;
  }
  if (session.status === "signedOut") {
    return (
      <LoadingState
        height="100dvh"
        message={t({
          id: "signedOutRefreshPrompt",
          message: "You have been signed out. Please refresh to sign back in",
        })}
      />
    );
  }
  if (session.status === "loading" || syncedUid !== uid) {
    return <LoadingState height="100dvh" />;
  }
  return <SessionBoundary />;
}

function SessionBoundary() {
  const me = useMe();
  if (me.isPending) return <LoadingState height="100dvh" />;
  // Not `isError`: a failed background refetch keeps the cached user, and unmounting the whole
  // page for it would discard open dialogs and unsaved input.
  if (!me.data)
    return <BackendUnavailable failure={describeBackendFailure(me.error)} />;
  return <Outlet />;
}
