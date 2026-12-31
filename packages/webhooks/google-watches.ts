import { randomUUID } from "node:crypto";
import db, { eq } from "@repo/database";
import {
  calendarWatchChannels,
  corsairAccounts,
  corsairIntegrations,
  gmailWatches,
  usersTable,
} from "@repo/database/schema";
import { getGoogleAccessToken } from "@repo/corsair";
import { env } from "@repo/env";
import { logger } from "@repo/logger";
import { buildCalendarChannelToken } from "./calendar-channeel";

const REQUEST_TIMEOUT_MS = 15_000;
/** Calendar channels last about a week and cannot be extended, so replace them early. */
const CALENDAR_RENEW_BEFORE_MS = 2 * 24 * 60 * 60 * 1000;

export type WatchResult = "registered" | "still-valid" | "not-configured";
export type WatchedAccount = { tenantId: string; plugin: "gmail" | "googlecalendar" };

async function googleRequest(url: string, accessToken: string, body?: unknown) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Google returned HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  // channels.stop answers with an empty 204
  return res.status === 204 ? {} : ((await res.json().catch(() => ({}))) as Record<string, string>);
}

function toDate(epochMs: string | undefined): Date | null {
  return epochMs ? new Date(Number(epochMs)) : null;
}

/** Start or extend Gmail push for a user. Calling it again simply extends the 7-day window. */
export async function registerGmailWatch(tenantId: string): Promise<WatchResult> {
  if (!env.GMAIL_PUBSUB_TOPIC_ID) {
    logger.warn("Skipping Gmail watch: GMAIL_PUBSUB_TOPIC_ID is not set");
    return "not-configured";
  }

  const base = "https://gmail.googleapis.com/gmail/v1/users/me";
  const accessToken = await getGoogleAccessToken(tenantId, "gmail");

  // Notifications name the mailbox, which may differ from the address the user signs in with.
  const profile = await googleRequest(`${base}/profile`, accessToken);
  const emailAddress = profile.emailAddress?.toLowerCase();
  if (!emailAddress) throw new Error("Gmail profile has no email address");

  const watch = await googleRequest(`${base}/watch`, accessToken, {
    topicName: env.GMAIL_PUBSUB_TOPIC_ID,
    labelIds: ["INBOX"],
  });

  const values = { emailAddress, expiresAt: toDate(watch.expiration) };
  await db
    .insert(gmailWatches)
    .values({ tenantId, ...values })
    .onConflictDoUpdate({ target: gmailWatches.tenantId, set: values });

  mailboxTenants.delete(emailAddress);
  logger.info("Gmail watch registered", { tenantId, expiresAt: values.expiresAt });
  return "registered";
}

/** Start Calendar push for a user, then retire the channels it replaces. */
export async function registerCalendarWatch(tenantId: string): Promise<WatchResult> {
  const base = env.CORSAIR_WEBHOOK_BASE;
  const secret = env.CORSAIR_WEBHOOK_SECRET;
  if (!base.startsWith("https://") || !secret) {
    logger.warn("Skipping Calendar watch: it needs a public HTTPS URL and a webhook secret");
    return "not-configured";
  }

  const accessToken = await getGoogleAccessToken(tenantId, "googlecalendar");
  const previous = await db
    .select()
    .from(calendarWatchChannels)
    .where(eq(calendarWatchChannels.tenantId, tenantId));

  const channelId = randomUUID();
  const watch = await googleRequest(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events/watch",
    accessToken,
    {
      id: channelId,
      type: "web_hook",
      address: `${base}/webhooks/calendar?token=${secret}`,
      token: buildCalendarChannelToken(tenantId, channelId, secret),
    },
  );
  if (!watch.resourceId) throw new Error("Calendar watch response has no resourceId");

  const expiresAt = toDate(watch.expiration);
  await db
    .insert(calendarWatchChannels)
    .values({ channelId, resourceId: watch.resourceId, tenantId, expiresAt });

  await stopChannels(previous, accessToken);
  logger.info("Calendar watch registered", { tenantId, channelId, expiresAt });
  return "registered";
}

async function stopChannels(
  channels: (typeof calendarWatchChannels.$inferSelect)[],
  accessToken: string,
) {
  for (const old of channels) {
    try {
      await googleRequest("https://www.googleapis.com/calendar/v3/channels/stop", accessToken, {
        id: old.channelId,
        resourceId: old.resourceId,
      });
    } catch (err) {
      // Usually already expired. Google stops sending to it within a week either way.
      logger.debug("Could not stop old Calendar channel", { channelId: old.channelId, err });
    }
    await db
      .delete(calendarWatchChannels)
      .where(eq(calendarWatchChannels.channelId, old.channelId));
  }
}

/** Stop Gmail push before disconnecting. Never fails: Google stops by itself within a week. */
export async function stopGmailWatch(tenantId: string): Promise<void> {
  const [watch] = await db
    .delete(gmailWatches)
    .where(eq(gmailWatches.tenantId, tenantId))
    .returning();
  if (!watch) return;
  mailboxTenants.delete(watch.emailAddress);
  // Google has one push per mailbox, so leave it on for anyone else who connected the same one.
  if ((await queryTenantsByGmailAddress(watch.emailAddress)).some((id) => id !== tenantId)) return;
  try {
    const url = "https://gmail.googleapis.com/gmail/v1/users/me/stop";
    await googleRequest(url, await getGoogleAccessToken(tenantId, "gmail"), {});
  } catch (err) {
    logger.debug("Could not stop Gmail watch", { tenantId, err });
  }
}

export async function stopCalendarWatch(tenantId: string): Promise<void> {
  const channels = await db
    .select()
    .from(calendarWatchChannels)
    .where(eq(calendarWatchChannels.tenantId, tenantId));
  if (channels.length === 0) return;
  const token = await getGoogleAccessToken(tenantId, "googlecalendar").catch(() => "");
  await stopChannels(channels, token);
}

export async function renewWatch({ tenantId, plugin }: WatchedAccount): Promise<WatchResult> {
  if (plugin === "gmail") return registerGmailWatch(tenantId);

  const channels = await db
    .select({ expiresAt: calendarWatchChannels.expiresAt })
    .from(calendarWatchChannels)
    .where(eq(calendarWatchChannels.tenantId, tenantId));
  const renewBefore = Date.now() + CALENDAR_RENEW_BEFORE_MS;
  if (channels.some((c) => c.expiresAt && c.expiresAt.getTime() > renewBefore)) {
    return "still-valid";
  }
  return registerCalendarWatch(tenantId);
}

export async function listWatchedAccounts(): Promise<WatchedAccount[]> {
  const rows = await db
    .selectDistinct({ tenantId: corsairAccounts.tenantId, plugin: corsairIntegrations.name })
    .from(corsairAccounts)
    .innerJoin(corsairIntegrations, eq(corsairAccounts.integrationId, corsairIntegrations.id));

  return rows.filter(
    (row): row is WatchedAccount => row.plugin === "gmail" || row.plugin === "googlecalendar",
  );
}

/** Remembered so that a busy mailbox does not cost a database query per email. */
const mailboxTenants = new Map<string, { tenantIds: string[]; until: number }>();
const MAILBOX_CACHE_MS = 60 * 60 * 1000;

/** Users to notify about a mailbox. Two users may have connected the same one. */
export async function findTenantsByGmailAddress(email: string): Promise<string[]> {
  const emailAddress = email.trim().toLowerCase();
  const cached = mailboxTenants.get(emailAddress);
  if (cached && cached.until > Date.now()) return cached.tenantIds;

  const tenantIds = await queryTenantsByGmailAddress(emailAddress);
  mailboxTenants.set(emailAddress, { tenantIds, until: Date.now() + MAILBOX_CACHE_MS });
  return tenantIds;
}

async function queryTenantsByGmailAddress(emailAddress: string): Promise<string[]> {
  const watches = await db
    .select({ tenantId: gmailWatches.tenantId })
    .from(gmailWatches)
    .where(eq(gmailWatches.emailAddress, emailAddress));

  if (watches.length > 0) return watches.map((w) => w.tenantId);

  // Users connected before gmail_watches existed have no row until the first daily renewal.
  const users = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, emailAddress));
  return users.map((u) => u.id);
}
