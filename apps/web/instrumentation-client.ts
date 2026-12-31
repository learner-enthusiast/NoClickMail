import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

if (dsn) {
  const isDev = process.env.NODE_ENV === "development";
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: isDev ? 1.0 : 0.1,
    // Opened emails are shown in a frame. Keep them out of recordings altogether.
    integrations: [Sentry.replayIntegration({ block: ["iframe"] })],
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;