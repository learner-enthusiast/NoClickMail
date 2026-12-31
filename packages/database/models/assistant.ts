import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** What the assistant concluded about the latest message of a conversation. */
export const mailTriage = pgTable(
  "mail_triage",
  {
    tenantId: text("tenant_id").notNull(),
    threadId: text("thread_id").notNull(),
    /** The message the conclusions below are about. A newer message makes them stale. */
    messageId: text("message_id").notNull(),
    /** Changes whenever Gmail changes anything in the conversation. */
    historyId: text("history_id"),
    category: text("category").notNull(),
    reason: text("reason").notNull(),
    /** What you promised or were asked for, and when, if the email says so. */
    commitment: text("commitment"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** The message header fields the list shows, never the body. */
    summary: jsonb("summary").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    inView: boolean("in_view").notNull().default(true),
    draft: text("draft"),
    doneAt: timestamp("done_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.threadId] }),
    index("mail_triage_view_idx").on(t.tenantId, t.category, t.receivedAt),
  ],
);

export const mailRules = pgTable(
  "mail_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull(),
    /** The rule in the user's own words. */
    description: text("description").notNull(),
    /** The Gmail search it became. */
    query: text("query").notNull(),
    action: text("action").notNull(),
    labelName: text("label_name"),
    enabled: boolean("enabled").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    lastError: text("last_error"),
    affectedCount: integer("affected_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mail_rules_tenant_idx").on(t.tenantId)],
);

/** Results worth keeping so the same question is not paid for twice, e.g. the daily brief. */
export const assistantCache = pgTable(
  "assistant_cache",
  {
    tenantId: text("tenant_id").notNull(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.kind, t.key] })],
);

export const assistantUsage = pgTable(
  "assistant_usage",
  {
    tenantId: text("tenant_id").notNull(),
    /** UTC day, e.g. 2026-12-30 */
    day: text("day").notNull(),
    tokens: integer("tokens").notNull().default(0),
    /** Chat has its own allowance, so a long chat never stops mail from being sorted. */
    chatTokens: integer("chat_tokens").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day] })],
);
