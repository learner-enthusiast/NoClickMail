/** Needs a throwaway, migrated Postgres: TEST_DATABASE_URL=postgres://... pnpm test */
import "./env";
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const options = { skip: url ? false : "TEST_DATABASE_URL is not set" };

// Loaded after the address above is in place.
const load = async () => {
  const { default: db, eq } = await import("../../../packages/database/index");
  const schema = await import("../../../packages/database/schema");
  const accounts = await import("../../../packages/database/accounts");
  const { corsairDatabase, pool } = await import("../../../packages/corsair/index");
  const core = await import("../../../packages/corsair/node_modules/corsair/dist/core.js");
  const { default: GmailService } = await import("../../../packages/gmail/index");
  const { default: CalendarService } = await import("../../../packages/calendar/index");
  const { default: LaterService } = await import("../../../packages/accounts/later");
  const { default: BookingService } = await import("../../../packages/accounts/booking");
  const { default: AccountService } = await import("../../../packages/accounts/index");
  const budget = await import("../../../packages/openai-client/budget");
  const gmail = new GmailService();
  const later = new LaterService(gmail);
  return {
    db, eq, ...schema, ...accounts, corsairDatabase, pool, core, budget, later,
    booking: new BookingService(new CalendarService()),
    accounts: new AccountService(later),
  };
};
let t: Awaited<ReturnType<typeof load>>;

type Call = { method: string; url: string; body: string };
let calls: Call[] = [];
let sendReplies: number[] = [];
let busy: { start: string; end: string }[] = [];
let mailbox = "work@example.com";

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const address = String(input instanceof Request ? input.url : input);
  const call = { method: init?.method ?? "GET", url: address, body: String(init?.body ?? "") };
  calls.push(call);
  const json = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  if (address.includes("/drafts/send")) return json(sendReplies.shift() ?? 200, { id: "sent" });
  if (address.includes("/upload/")) return json(200, { id: `draft-${calls.length}` });
  if (address.endsWith("/profile")) return json(200, { emailAddress: mailbox });
  if (address.includes("/labels")) return json(200, { labels: [{ id: "L1", name: "Orion snoozed" }] });
  if (address.includes("/freeBusy")) return json(200, { calendars: { me: { busy } } });
  if (address.includes("/messages/m1/attachments/")) return json(200, { data: "aGVsbG8" });
  if (address.includes("/messages/m1")) {
    return json(200, {
      id: "m1",
      payload: {
        parts: [
          { partId: "0", mimeType: "text/plain", body: { data: "aGk" } },
          { partId: "1", filename: "plan.pdf", mimeType: "application/pdf", body: { attachmentId: "x", size: 5 } },
        ],
      },
    });
  }
  return json(200, { id: "event" });
}) as typeof fetch;

const USER = "11111111-1111-4111-8111-111111111111";
const STRANGER = "22222222-2222-4222-8222-222222222222";
const to = (name: string) => calls.filter((call) => call.url.includes(name));

async function connect(tenantId: string, plugin: "gmail" | "googlecalendar") {
  await t.db.insert(t.corsairIntegrations).values({ id: plugin, name: plugin }).onConflictDoNothing();
  await t.db
    .insert(t.corsairAccounts)
    .values({ id: `${plugin}-${tenantId}`, tenantId, integrationId: plugin });
  const keys = t.core.createAccountKeyManager({
    authType: "oauth_2",
    integrationName: plugin,
    tenantId,
    kek: process.env.CORSAIR_KEK!,
    database: t.corsairDatabase,
  });
  await keys.issue_new_dek();
  await keys.set_access_token("token");
  await keys.set_refresh_token("refresh");
  await keys.set_expires_at(String(Math.floor(Date.now() / 1000) + 3600));
}

const mail = { to: "a@b.example", subject: "Hello", body: "Hi", files: [], forwarded: [] };
const status = async (id: string) =>
  (await t.db.select().from(t.scheduledActions).where(t.eq(t.scheduledActions.id, id)))[0];
async function until(check: () => Promise<boolean>, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail("Timed out");
}

before(async () => {
  if (!url) return;
  assert.match(url, /127\.0\.0\.1|localhost/, "Tests delete data, so only use a local database");
  t = await load();
  await t.later.start(() => {});
});
after(async () => {
  globalThis.fetch = realFetch;
  if (t) await t.pool.end();
  setTimeout(() => process.exit(), 100).unref();
});
beforeEach(async () => {
  if (!url) return;
  calls = [];
  sendReplies = [];
  busy = [];
  mailbox = "work@example.com";
  for (const table of [
    t.corsairEvents, t.corsairEntities, t.corsairAccounts, t.gmailWatches, t.mailTriage,
    t.mailRules, t.assistantUsage, t.usersTable,
  ]) {
    await t.db.delete(table);
  }
  await t.db.insert(t.usersTable).values([
    { id: USER, fullName: "Asha Rao", email: "asha@example.com" },
    { id: STRANGER, fullName: "Someone Else", email: "else@example.com" },
  ]);
  await connect(USER, "gmail");
  await connect(USER, "googlecalendar");
});

test("an email is saved with its attachments, then sent once when due", options, async () => {
  const item = await t.later.send(USER, USER, {
    ...mail,
    sendAt: new Date(Date.now() + 400).toISOString(),
    files: [{ filename: "a.txt", mimeType: "text/plain", data: "Zm9v" }],
    forwarded: [{ messageId: "m1", partId: "1" }],
  });
  const [upload] = to("/upload/");
  assert.match(upload!.body, /filename="a\.txt"[\s\S]*Zm9v/);
  assert.match(upload!.body, /application\/pdf; name="plan\.pdf"[\s\S]*aGVsbG8=/);
  assert.equal(to("/drafts/send").length, 0);
  await until(async () => (await status(item.id))?.status === "done");
  assert.equal(to("/drafts/send").length, 1);
  assert.deepEqual(JSON.parse(to("/drafts/send")[0]!.body), { id: item.draftId });
});

test("undo stops the email and deletes the draft", options, async () => {
  const item = await t.later.send(USER, USER, mail);
  await t.later.cancel(USER, { id: item.id, keepDraft: false });
  assert.equal(calls.at(-1)!.method, "DELETE");
  assert.equal((await status(item.id))?.status, "cancelled");
  await assert.rejects(t.later.cancel(USER, { id: item.id, keepDraft: false }), /Too late/);
});

test("nobody else can cancel or see it", options, async () => {
  const item = await t.later.send(USER, USER, mail);
  await assert.rejects(t.later.cancel(STRANGER, { id: item.id, keepDraft: false }), /Too late/);
  assert.deepEqual(await t.later.list(STRANGER), []);
  assert.equal((await status(item.id))?.status, "pending");
  await t.later.cancel(USER, { id: item.id, keepDraft: false });
});

test("a passing failure is retried, and a vanished draft after that means it was sent", options, async () => {
  sendReplies = [503, 404];
  const item = await t.later.send(USER, USER, mail);
  await t.later.runNow(USER, item.id);
  await until(async () => (await status(item.id))?.attempts === 1 && (await status(item.id))?.status === "pending");
  assert.ok((await status(item.id))!.runAt.getTime() > Date.now() + 50_000);
  await t.db.update(t.scheduledActions).set({ runAt: new Date() }).where(t.eq(t.scheduledActions.id, item.id));
  await t.later.start(() => {});
  await until(async () => (await status(item.id))?.status === "done");
});

test("a draft deleted in Gmail is reported as not sent", options, async () => {
  sendReplies = [404];
  const item = await t.later.send(USER, USER, mail);
  await t.later.runNow(USER, item.id);
  await until(async () => (await status(item.id))?.status === "failed");
  assert.match((await status(item.id))!.error!, /nothing was sent/);
});

test("work cut off by a restart is picked up again", options, async () => {
  const [row] = await t.db.insert(t.scheduledActions).values({
    userId: USER, accountId: USER, kind: "send", status: "running", attempts: 1,
    runAt: new Date(Date.now() - 300_000), updatedAt: new Date(Date.now() - 180_000),
    data: { draftId: "d", subject: "s", person: "p" },
  }).returning();
  await t.later.start(() => {});
  await until(async () => (await status(row!.id))?.status === "done");
  assert.equal(to("/drafts/send").length, 1);
});

test("times in the past and oversized attachments are refused", options, async () => {
  await assert.rejects(t.later.send(USER, USER, { ...mail, sendAt: "2020-01-01T00:00:00Z" }), /passed/);
  const data = Buffer.alloc(19 * 1024 * 1024).toString("base64");
  await assert.rejects(
    t.later.send(USER, USER, { ...mail, files: [{ filename: "b", mimeType: "x/y", data }] }),
    /18 MB/,
  );
  assert.equal(to("/upload/").length, 0);
});

test("a snoozed email leaves the inbox and comes back unread", options, async () => {
  const item = await t.later.snooze(USER, USER, {
    threadId: "t1", messageId: "m1", subject: "s", person: "p",
    until: new Date(Date.now() + 300).toISOString(),
  });
  assert.deepEqual(JSON.parse(to("/threads/t1/modify")[0]!.body).removeLabelIds, ["INBOX"]);
  await until(async () => (await status(item.id))?.status === "done");
  assert.deepEqual(JSON.parse(to("/threads/t1/modify")[1]!.body).addLabelIds, ["INBOX"]);
  assert.match(to("batchModify")[0]!.body, /UNREAD/);
});

test("accounts belong to one person", options, async () => {
  const id = await t.accounts.startLinking(USER);
  assert.equal(await t.accounts.startLinking(USER), id, "an unused one is used again");
  assert.equal(await t.ownsAccount(USER, id), true);
  assert.equal(await t.ownsAccount(STRANGER, id), false);
  assert.equal(await t.ownsAccount(STRANGER, USER), false);
  assert.equal(await t.ownsAccount(USER, "not-an-id"), false);
  assert.equal(await t.ownerOf(id), USER);

  await connect(id, "gmail");
  assert.equal((await t.accounts.list(USER)).length, 1);
  await t.accounts.mailboxConnected(USER, id);
  assert.deepEqual((await t.accounts.list(USER)).map((a) => a.email), ["asha@example.com", "work@example.com"]);

  const again = await t.accounts.startLinking(USER);
  await connect(again, "gmail");
  await assert.rejects(t.accounts.mailboxConnected(USER, again), /already in Orion/);
  assert.equal(to("/revoke").length, 0, "the account that has this mailbox must keep working");

  await t.accounts.unlink(USER, id);
  assert.equal(await t.ownsAccount(USER, id), false);
});

test("disconnecting revokes Google only once nothing uses it", options, async () => {
  await t.db.insert(t.mailRules).values({ tenantId: USER, description: "d", query: "q", action: "archive" });
  await t.accounts.disconnect(USER, "gmail");
  assert.equal(to("/revoke").length, 0);
  assert.equal((await t.db.select().from(t.mailRules))[0]!.enabled, false);
  assert.equal((await t.db.select().from(t.corsairAccounts)).length, 1);
  await t.accounts.disconnect(USER, "googlecalendar");
  assert.equal(to("/revoke").length, 1);
  assert.equal((await t.db.select().from(t.corsairAccounts)).length, 0);
});

test("deleting an account needs the right address and leaves nothing behind", options, async () => {
  const id = await t.accounts.startLinking(USER);
  await connect(id, "gmail");
  await connect(STRANGER, "gmail");
  await t.later.send(USER, USER, { ...mail, sendAt: new Date(Date.now() + 9e6).toISOString() });
  await t.budget.recordUsage(USER, "chat", 5);
  await assert.rejects(t.accounts.deleteUser(USER, "else@example.com"), /isn’t the email/);
  assert.deepEqual(await t.accounts.deleteUser(USER, " Asha@example.com "), { complete: true });
  assert.deepEqual((await t.db.select().from(t.usersTable)).map((u) => u.id), [STRANGER]);
  assert.deepEqual((await t.db.select().from(t.corsairAccounts)).map((a) => a.tenantId), [STRANGER]);
  for (const table of [t.scheduledActions, t.linkedAccounts, t.assistantUsage]) {
    assert.equal((await t.db.select().from(table)).length, 0);
  }
});

const page = {
  slug: "asha", title: "Quick chat", enabled: true, durationMinutes: 30 as const, timeZone: "UTC",
  days: [0, 1, 2, 3, 4, 5, 6], startMinute: 540, endMinute: 1020, noticeHours: 1, addMeet: true,
};

test("a visitor can book a free time, and only once", options, async () => {
  await t.booking.save(USER, USER, page);
  await assert.rejects(t.booking.save(STRANGER, STRANGER, page), /already uses/);
  const shown = await t.booking.publicPage("asha");
  assert.equal(shown.host, "Asha Rao");
  assert.ok(!JSON.stringify(shown).includes("asha@example.com"));

  const visitor = { slug: "asha", start: shown.slots[3]!, name: "Bo http://spam.example", email: "bo@x.example", note: "see www.spam.example" };
  const reserve = globalThis.fetch;
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const reply = await reserve(input, init);
    if (init?.method === "POST" && String(input).includes("/events")) {
      busy = [{ start: visitor.start, end: new Date(Date.parse(visitor.start) + 18e5).toISOString() }];
    }
    return reply;
  }) as typeof fetch;
  const results = await Promise.allSettled([t.booking.book(visitor), t.booking.book(visitor)]);
  globalThis.fetch = reserve;
  assert.deepEqual(results.map((r) => r.status), ["fulfilled", "rejected"]);
  const events = to("/events").filter((call) => call.method === "POST");
  assert.equal(events.length, 1);
  assert.ok(!events[0]!.body.includes("spam.example"));
  assert.match(events[0]!.url + events[0]!.body, /sendUpdates=all/);

  await assert.rejects(t.booking.book({ ...visitor, start: "2020-01-01T10:00:00.000Z" }), /just taken/);
  await t.booking.save(USER, USER, { ...page, enabled: false });
  await assert.rejects(t.booking.publicPage("asha"), /switched off/);
});

test("chat stops at its allowance without stopping mail, across accounts", options, async () => {
  async function* answer() {
    yield "a";
    await new Promise((resolve) => setTimeout(resolve, 5));
    t.budget.countTokens(400_000);
    yield "b";
  }
  const id = await t.accounts.startLinking(USER);
  await t.budget.assertBudget(USER, "chat");
  let text = "";
  for await (const part of t.budget.chargeChat(id, answer())) text += part;
  assert.equal(text, "ab");
  await assert.rejects(t.budget.assertBudget(USER, "chat"), /chat allowance/);
  await t.budget.assertBudget(USER, "mail");
  await t.budget.assertBudget(STRANGER, "chat");
});
