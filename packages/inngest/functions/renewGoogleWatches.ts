import { logger } from "@repo/logger";
import { listWatchedAccounts, renewWatch } from "@repo/webhooks/google-watches";
import { inngest } from "../client";

export const RENEW_GOOGLE_WATCHES_EVENT = "orion/google-watches.renew";

/** Google push subscriptions lapse after about 7 days, so extend every connected account daily. */
export const renewGoogleWatches = inngest.createFunction(
  {
    id: "renew-google-watches",
    name: "Renew Gmail and Calendar push subscriptions",
    concurrency: 1,
    triggers: [{ cron: "0 3 * * *" }, { event: RENEW_GOOGLE_WATCHES_EVENT }],
  },
  async ({ step }) => {
    const accounts = await step.run("list-accounts", () => listWatchedAccounts());
    const summary = { registered: 0, "still-valid": 0, "not-configured": 0, failed: 0 };

    for (const account of accounts) {
      try {
        const result = await step.run(`renew-${account.plugin}-${account.tenantId}`, async () => {
          try {
            return await renewWatch(account);
          } catch (err) {
            // Only the user can fix a revoked login, so retrying it would be pointless.
            if (err instanceof Error && err.name === "OAuthReconnectRequiredError") {
              logger.warn("Cannot renew watch until the user reconnects", account);
              return "failed" as const;
            }
            throw err;
          }
        });
        summary[result] += 1;
      } catch (err) {
        // Out of retries. One broken account must not stop the rest.
        logger.error("Watch renewal failed", { ...account, err });
        summary.failed += 1;
      }
    }

    return summary;
  },
);
