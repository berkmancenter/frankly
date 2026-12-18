import * as Sentry from "@sentry/react";
import { useEffect } from "react";
import {
  useLocation,
  useNavigationType,
  createRoutesFromChildren,
  matchRoutes,
} from "react-router";

const env = import.meta.env;

if (!env.VITE_SENTRY_DSN) {
  console.warn("VITE_SENTRY_DSN is not set");
}

Sentry.init({
  dsn: env.VITE_SENTRY_DSN ?? "",
  environment: env.VITE_NODE_ENV || env.MODE,
  integrations: [
    Sentry.reactRouterBrowserTracingIntegration({
      useEffect,
      useLocation,
      useNavigationType,
      createRoutesFromChildren,
      matchRoutes,
    }),
    // enables Session Replay
    Sentry.replayIntegration(),
  ],
  // Enables Tracing.
  // Set to 1.0 to capture 100% of spans for tracing.
  // We recommend reducing this value in production.
  tracesSampleRate: env.VITE_NODE_ENV === "production" ? 0.1 : 1.0,
  // Set trace propagation targets for your API requests
  tracePropagationTargets: [/^\//, /^https:\/\/yourserver\.io\/api/],
  // Capture replays for 10% of all sessions,
  // plus for 100% of sessions with an error
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});
