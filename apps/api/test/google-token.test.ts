import "./env";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  corsair,
  corsairDatabase,
  ensureOAuthAccessToken,
  withCorsairTenant,
} from "../../../packages/corsair/index";
import {
  createAccountKeyManager,
  createIntegrationKeyManager,
} from "../../../packages/corsair/node_modules/corsair/dist/core.js";

type Row = Record<string, unknown>;
const TENANT = "user-1";
const kek = process.env.CORSAIR_KEK!;
const nowSec = () => Math.floor(Date.now() / 1000);
const pause = () => new Promise((resolve) => setTimeout(resolve, 2));

/** Just enough of the Kysely query builder, with real delays so races can happen. */
const tables: Record<string, Row[]> = {};
function query(table: string, kind: "select" | "update" | "insert") {
  const filters: [string, unknown][] = [];
  let values: Row = {};
  const matches = () =>
    (tables[table] ??= []).filter((row) => filters.every(([key, value]) => row[key] === value));
  const builder = {
    selectAll: () => builder,
    select: () => builder,
    orderBy: () => builder,
    limit: () => builder,
    where: (key: string, _op: string, value: unknown) => (filters.push([key, value]), builder),
    set: (next: Row) => ((values = next), builder),
    values: (next: Row) => ((values = next), builder),
    executeTakeFirst: async () => (await pause(), structuredClone(matches()[0])),
    execute: async () => {
      await pause();
      if (kind === "update") matches().forEach((row) => Object.assign(row, structuredClone(values)));
      if (kind === "insert") (tables[table] ??= []).push(values);
      return structuredClone(matches());
    },
  };
  return builder;
}
const fakeDb = {
  selectFrom: (table: string) => query(table, "select"),
  updateTable: (table: string) => query(table, "update"),
  insertInto: (table: string) => query(table, "insert"),
};
const internal = (corsair as unknown as Record<symbol, { database: { db: unknown } }>)[
  Symbol.for("corsair:internal")
]!;
internal.database.db = fakeDb;
(corsairDatabase as unknown as { db: unknown }).db = fakeDb;

let google: "ok" | "revoked" | "down" = "ok";
let refreshes = 0;
let rejected = 0;
let accepted = new Set<string>();

globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  await pause();
  if (String(input).includes("oauth2.googleapis.com")) {
    refreshes += 1;
    if (google === "revoked") return reply(400, { error: "invalid_grant" });
    if (google === "down") return reply(503, {});
    const token = `fresh-${refreshes}`;
    accepted.add(token);
    return reply(200, { access_token: token, expires_in: 3600 });
  }
  const token = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";
  if (accepted.has(token)) return reply(200, { messages: [], items: [] });
  rejected += 1;
  return reply(401, {});
}) as typeof fetch;

type Plugin = "gmail" | "googlecalendar";
const account = (integrationName: Plugin) =>
  createAccountKeyManager({
    authType: "oauth_2",
    integrationName,
    tenantId: TENANT,
    kek,
    database: corsairDatabase,
  });

async function store(plugin: Plugin, token: string, expiresInSec: number) {
  const keys = account(plugin);
  await keys.issue_new_dek();
  await keys.set_access_token(token);
  await keys.set_refresh_token("refresh");
  await keys.set_expires_at(String(nowSec() + expiresInSec));
}

const listMail = () => withCorsairTenant(TENANT).gmail.api.messages.list({});

beforeEach(async () => {
  google = "ok";
  refreshes = 0;
  rejected = 0;
  accepted = new Set();
  for (const table of Object.keys(tables)) tables[table] = [];
  for (const name of ["gmail", "googlecalendar"] as const) {
    (tables.corsair_integrations ??= []).push({ id: name, name, config: {}, dek: null });
    (tables.corsair_accounts ??= []).push({
      id: `account-${name}`,
      tenant_id: TENANT,
      integration_id: name,
      config: {},
      dek: null,
    });
    const keys = createIntegrationKeyManager({
      authType: "oauth_2",
      integrationName: name,
      kek,
      database: corsairDatabase,
    });
    await keys.issue_new_dek();
    await keys.set_client_id("client");
    await keys.set_client_secret("secret");
  }
});

test("refreshing Calendar never leaves the dead token stored with a new expiry", async () => {
  await store("googlecalendar", "dead", -10);
  await withCorsairTenant(TENANT).googlecalendar.api.events.getMany({ calendarId: "primary" });
  assert.equal(await account("googlecalendar").get_access_token(), "fresh-1");
  assert.ok(Number(await account("googlecalendar").get_expires_at()) > nowSec() + 3000);
});

test("parallel calls share one refresh", async () => {
  await store("gmail", "dead", -10);
  await Promise.all(Array.from({ length: 20 }, listMail));
  assert.equal(refreshes, 1);
  assert.equal(rejected, 0);
});

test("a token Google rejects early is replaced once and the calls succeed", async () => {
  await store("gmail", "dead", 3000);
  await Promise.all(Array.from({ length: 20 }, listMail));
  assert.equal(refreshes, 1);
});

test("a revoked login asks the user to reconnect", async () => {
  await store("gmail", "dead", -10);
  google = "revoked";
  await assert.rejects(listMail(), { name: "OAuthReconnectRequiredError", status: 403 });
  assert.equal(await ensureOAuthAccessToken(TENANT, "gmail"), false);
});

test("a Google outage does not look like a disconnected account", async () => {
  await store("gmail", "dead", -10);
  google = "down";
  assert.equal(await ensureOAuthAccessToken(TENANT, "gmail"), true);
});
