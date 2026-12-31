import db, { and, asc, eq, inArray } from "@repo/database";
import { forgetAccount } from "@repo/database/accounts";
import {
  assistantCache,
  assistantUsage,
  bookingPages,
  corsairAccounts,
  corsairApprovalEvents,
  corsairEntities,
  corsairEvents,
  corsairIntegrations,
  gmailWatches,
  linkedAccounts,
  mailRules,
  mailTriage,
  scheduledActions,
  usersTable,
} from "@repo/database/schema";
import { googleRequest, revokeGoogleGrant } from "@repo/corsair";
import { env } from "@repo/env";
import { badRequest, conflict, notFound } from "@repo/error";
import FileSaveService from "@repo/filesavemodule";
import { logger } from "@repo/logger";
import { stopCalendarWatch, stopGmailWatch } from "@repo/webhooks/google-watches";
import type LaterService from "./later";
import type { AccountType, GooglePluginType } from "./model";

const MAX_LINKED = 4;
const GOOGLE_PLUGINS = ["gmail", "googlecalendar", "youtube"];

const sameEmail = (a: string | null, b: string | null) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());

class AccountService {
  private readonly files = new FileSaveService();

  constructor(private readonly later: LaterService) {}

  private linked(userId: string) {
    return db
      .select()
      .from(linkedAccounts)
      .where(eq(linkedAccounts.userId, userId))
      .orderBy(asc(linkedAccounts.createdAt));
  }

  async list(userId: string): Promise<AccountType[]> {
    const [[user], linked] = await Promise.all([
      db
        .select({ email: usersTable.email, mailbox: gmailWatches.emailAddress })
        .from(usersTable)
        .leftJoin(gmailWatches, eq(gmailWatches.tenantId, userId))
        .where(eq(usersTable.id, userId)),
      this.linked(userId),
    ]);
    if (!user) throw notFound("User not found");
    return [
      { id: userId, email: user.mailbox ?? user.email, primary: true },
      // One without an address was started but never connected.
      ...linked
        .filter((row) => row.email)
        .map((row) => ({ id: row.id, email: row.email, primary: false })),
    ];
  }

  /** An id for a new account to connect to. It shows up once Gmail is connected. */
  async startLinking(userId: string): Promise<string> {
    const linked = await this.linked(userId);
    const unused = linked.find((row) => !row.email);
    if (unused) return unused.id;
    if (linked.length >= MAX_LINKED) throw badRequest("You can add up to 4 more accounts.");
    const [row] = await db.insert(linkedAccounts).values({ userId }).returning();
    return row!.id;
  }

  /** After connecting Gmail: learn which mailbox it is and refuse one that is already here. */
  async mailboxConnected(userId: string, accountId: string): Promise<void> {
    if (accountId === userId) return;
    const profile = await googleRequest<{ emailAddress?: string }>(accountId, "gmail", "/profile");
    const email = profile.emailAddress?.toLowerCase();
    if (!email) throw new Error("Gmail profile has no email address");
    const others = (await this.list(userId)).filter((account) => account.id !== accountId);
    if (others.some((account) => sameEmail(account.email, email))) {
      // Keep Google's permission: the account that already has this mailbox depends on it.
      await this.removeConnection(accountId, "gmail");
      throw conflict(`${email} is already in Orion. Choose a different Google account.`);
    }
    await db.update(linkedAccounts).set({ email }).where(eq(linkedAccounts.id, accountId));
  }

  /** Disconnect Gmail or Calendar and delete what Orion worked out from it. */
  async disconnect(accountId: string, plugin: GooglePluginType): Promise<void> {
    if (plugin === "gmail") {
      await this.later.stopAll(accountId);
      await stopGmailWatch(accountId);
    } else {
      await stopCalendarWatch(accountId);
    }

    const connected = await this.connections(accountId);
    // Google gives one permission per person, not per product, so taking it back while the other
    // one is still connected would break that too.
    const last = !connected.some((name) => name !== plugin && GOOGLE_PLUGINS.includes(name));
    if (last && connected.includes(plugin)) await revokeGoogleGrant(accountId, plugin);
    await this.removeConnection(accountId, plugin);

    if (plugin === "gmail") {
      await db.delete(mailTriage).where(eq(mailTriage.tenantId, accountId));
      await db.delete(assistantCache).where(eq(assistantCache.tenantId, accountId));
      // Kept but paused: a different mailbox may be connected next.
      await db.update(mailRules).set({ enabled: false }).where(eq(mailRules.tenantId, accountId));
    } else {
      await db
        .update(bookingPages)
        .set({ enabled: false })
        .where(eq(bookingPages.accountId, accountId));
    }
  }

  private async connections(accountId: string): Promise<string[]> {
    const rows = await db
      .select({ name: corsairIntegrations.name })
      .from(corsairAccounts)
      .innerJoin(corsairIntegrations, eq(corsairAccounts.integrationId, corsairIntegrations.id))
      .where(eq(corsairAccounts.tenantId, accountId));
    return rows.map((row) => row.name);
  }

  /** Forget the stored login and everything saved with it. Leaves out `plugin` to forget all. */
  private async removeConnection(accountId: string, plugin?: string): Promise<void> {
    await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: corsairAccounts.id })
        .from(corsairAccounts)
        .innerJoin(corsairIntegrations, eq(corsairAccounts.integrationId, corsairIntegrations.id))
        .where(
          and(
            eq(corsairAccounts.tenantId, accountId),
            plugin ? eq(corsairIntegrations.name, plugin) : undefined,
          ),
        );
      const ids = rows.map((row) => row.id);
      if (ids.length === 0) return;
      await tx.delete(corsairEntities).where(inArray(corsairEntities.accountId, ids));
      await tx.delete(corsairEvents).where(inArray(corsairEvents.accountId, ids));
      await tx.delete(corsairAccounts).where(inArray(corsairAccounts.id, ids));
    });
  }

  /** Take out an added account and everything stored about it. */
  async unlink(userId: string, accountId: string): Promise<void> {
    if (accountId === userId) throw badRequest("This is the account you sign in with.");
    await this.wipe(accountId);
    await db
      .update(corsairApprovalEvents)
      .set({ status: "expired" })
      .where(
        and(
          eq(corsairApprovalEvents.accountId, accountId),
          eq(corsairApprovalEvents.status, "pending"),
        ),
      );
    await db
      .delete(linkedAccounts)
      .where(and(eq(linkedAccounts.id, accountId), eq(linkedAccounts.userId, userId)));
    forgetAccount(accountId);
  }

  private async wipe(accountId: string): Promise<void> {
    await this.disconnect(accountId, "gmail");
    await this.disconnect(accountId, "googlecalendar");
    await this.removeConnection(accountId);
    await db.delete(mailRules).where(eq(mailRules.tenantId, accountId));
    await db.delete(assistantUsage).where(eq(assistantUsage.tenantId, accountId));
    await db.delete(scheduledActions).where(eq(scheduledActions.accountId, accountId));
    await db.delete(bookingPages).where(eq(bookingPages.accountId, accountId));
  }

  /** Delete the person's Orion account. Their Google account and mail are untouched. */
  async deleteUser(userId: string, confirmEmail: string): Promise<{ complete: boolean }> {
    const [user] = await db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId));
    if (!user) throw notFound("User not found");
    if (!sameEmail(user.email, confirmEmail.trim())) {
      throw badRequest("That isn’t the email address you sign in with.");
    }

    for (const { id } of await this.linked(userId)) await this.unlink(userId, id);
    await this.wipe(userId);

    // Held by other services. One of them being down must not keep someone's account alive.
    const results = await Promise.allSettled([
      this.files.deleteFolder(`chat/${userId}/`),
      this.files.deleteFolder(`approvals/${userId}/`),
      this.deleteMemories(userId),
    ]);
    const failed = results.filter((result) => result.status === "rejected");
    for (const { reason } of failed) logger.error("Account data left behind", { userId, reason });

    // Chats, approvals and search data go with the user.
    await db.delete(usersTable).where(eq(usersTable.id, userId));
    return { complete: failed.length === 0 };
  }

  private async deleteMemories(userId: string): Promise<void> {
    if (!env.MEM0_API_KEY) return;
    const url = `https://api.mem0.ai/v1/memories/?user_id=${encodeURIComponent(userId)}`;
    const res = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Token ${env.MEM0_API_KEY}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok && res.status !== 404) throw new Error(`Mem0 returned HTTP ${res.status}`);
  }

  /** The address to suggest on Google's account picker. */
  async loginHint(userId: string, accountId: string): Promise<string | null> {
    return (await this.list(userId)).find((account) => account.id === accountId)?.email ?? null;
  }
}

export default AccountService;
