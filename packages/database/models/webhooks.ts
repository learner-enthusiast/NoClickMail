import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// packages/database/models/webhooks.ts
export const calendarWatchChannels = pgTable("calendar_watch_channels", {
  channelId: text("channel_id").primaryKey(),
  resourceId: text("resource_id").notNull(),
  tenantId: text("tenant_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});

/** One Gmail push subscription per user, keyed by the mailbox Google reports in notifications. */
export const gmailWatches = pgTable(
  "gmail_watches",
  {
    tenantId: text("tenant_id").primaryKey(),
    emailAddress: text("email_address").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (t) => [index("gmail_watches_email_address_idx").on(t.emailAddress)],
);
