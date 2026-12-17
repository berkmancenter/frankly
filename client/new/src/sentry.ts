import * as Sentry from "@sentry/react";

if (!process.env.VITE_SENTRY_DSN) {
  console.warn("VITE_SENTRY_DSN is not set");
}

Sentry.init({
  dsn: process.env.VITE_SENTRY_DSN ?? "",
  integrations: [
    // enables automatic instrumentation
    Sentry.browserTracingIntegration(),
    // enables Session Replay
    Sentry.replayIntegration(),
    // enables the User Feedback Widget
    Sentry.feedbackIntegration({
      // eslint-disable-next-line lingui/no-unlocalized-strings
      colorScheme: "system",
    }),
  ],
  // Enables Tracing.
  // Set to 1.0 to capture 100% of spans for tracing.
  // We recommend reducing this value in production.
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
  // Set trace propagation targets for your API requests
  tracePropagationTargets: [/^\//, /^https:\/\/yourserver\.io\/api/],
  // Capture replays for 10% of all sessions,
  // plus for 100% of sessions with an error
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});
