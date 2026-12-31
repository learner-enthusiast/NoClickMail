import * as Sentry from "@sentry/node";

const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  const isDev = process.env.NODE_ENV === "development";
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: isDev ? 1.0 : 0.1,
    integrations: [Sentry.expressIntegration()],
  });
}