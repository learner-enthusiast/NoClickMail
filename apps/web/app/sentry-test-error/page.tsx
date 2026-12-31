export const dynamic = "force-dynamic";

export default function SentryTestErrorPage() {
  throw new Error(`Sentry test error ${Date.now()}`);
}