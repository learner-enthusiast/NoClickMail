import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
};

export default withSentryConfig(nextConfig, {
  org: "coprimes-mg",
  project: "noclickmail-web",
  silent: !process.env.CI,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: true,
});
