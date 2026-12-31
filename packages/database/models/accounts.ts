import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { usersTable } from "./user";

/**
 * Google accounts a person added besides the one they sign in with. The id is what every other
 * table calls `tenant_id`; for the first account that is the user's own id.
 */
export const linkedAccounts = pgTable(
  "linked_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** Unknown until Gmail is connected. */
    email: text("email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("linked_accounts_user_idx").on(t.userId)],
);

export const scheduledStatusValues = [
  "pending",
  "running",
  "done",
  "failed",
  "cancelled",
] as const;

/** Things to do later: send a Gmail draft, or bring a snoozed conversation back. */
export const scheduledActions = pgTable(
  "scheduled_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    kind: text("kind", { enum: ["send", "unsnooze"] }).notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    status: text("status", { enum: scheduledStatusValues }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    /** Gmail ids, plus who and what it is about so it can be listed. Never the message itself. */
    data: jsonb("data").$type<ScheduledData>().notNull(),
    error: text("error"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("scheduled_actions_due_idx").on(t.status, t.runAt),
    index("scheduled_actions_account_idx").on(t.accountId, t.status),
  ],
);
export type ScheduledData = {
  subject: string;
  /** Who it goes to, or who a snoozed email is from. */
  person: string;
  draftId?: string;
  threadId?: string;
  messageId?: string;
};
export type ScheduledAction = typeof scheduledActions.$inferSelect;

/** A public page where other people pick a free time. One per account. */
export const bookingPages = pgTable("booking_pages", {
  accountId: text("account_id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  durationMinutes: integer("duration_minutes").notNull().default(30),
  timeZone: text("time_zone").notNull(),
  /** 0 is Sunday. */
  days: jsonb("days").$type<number[]>().notNull(),
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
  noticeHours: integer("notice_hours").notNull().default(12),
  addMeet: boolean("add_meet").notNull().default(true),
});
export type BookingPage = typeof bookingPages.$inferSelect;

/** Kept only to limit how often a page can be used. The booking itself is a calendar event. */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id")
      .notNull()
      .references(() => bookingPages.accountId, { onDelete: "cascade" }),
    email: text("email").notNull(),
    start: timestamp("start", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bookings_account_idx").on(t.accountId, t.createdAt)],
);
