// packages/services/corsair/index.ts
import { createCorsair } from "corsair";
import { facebook } from "@corsair-dev/facebook";
import { gmail } from "@corsair-dev/gmail";
import { googlecalendar } from "@corsair-dev/googlecalendar";
import { instagram } from "@corsair-dev/instagram";
import { twitter } from "@corsair-dev/twitter";
import { youtube } from "@corsair-dev/youtube";
import { env } from "@repo/env";
import { sanitizeGmailRawMessage } from "./gmail-raw";
import { ensureOAuthAccessToken, withManagedGoogleToken } from "./oauth";
import type { OAuthIntegrationName } from "./oauth";
import { corsairDatabase, pool } from "./shared";

export {
  ensureOAuthAccessToken,
  getGoogleAccessToken,
  OAuthReconnectRequiredError,
  revokeGoogleGrant,
} from "./oauth";
export type { OAuthIntegrationName } from "./oauth";
export { googleRequest } from "./google-api";
export { corsairDatabase, pool } from "./shared";

export const corsair = createCorsair({
  database: pool,
  kek: env.CORSAIR_KEK,
  multiTenancy: true,
  plugins: [
    withManagedGoogleToken(gmail({ authType: "oauth_2" })),
    withManagedGoogleToken(googlecalendar({ authType: "oauth_2" })),
    withManagedGoogleToken(youtube({ authType: "oauth_2" })),
    facebook({ authType: "oauth_2" }),
    instagram({ authType: "oauth_2" }),
    twitter({ authType: "oauth_2" }),
  ],
});

const gmailSendPatched = Symbol("gmailSendPatched");

type GmailSendInput = { raw?: string; threadId?: string; userId?: string };

function patchGmailSend(tenant: ReturnType<typeof corsair.withTenant>) {
  const messages = tenant.gmail?.api?.messages as
    | ({ send: (input: GmailSendInput) => Promise<unknown> } & Record<symbol, boolean>)
    | undefined;

  if (!messages?.send || messages[gmailSendPatched]) return;

  const originalSend = messages.send.bind(messages);
  messages.send = async (input: GmailSendInput) => {
    if (typeof input.raw === "string") {
      return originalSend({ ...input, raw: sanitizeGmailRawMessage(input.raw) });
    }
    return originalSend(input);
  };
  messages[gmailSendPatched] = true;
}

function getCorsairTenant(tenantId: string) {
  const tenant = corsair.withTenant(tenantId);
  patchGmailSend(tenant);
  return tenant;
}

/** Tenant-scoped Corsair client with Gmail send sanitization applied. */
export function withCorsairTenant(tenantId: string) {
  return getCorsairTenant(tenantId);
}

async function isPluginConnectionUsable(
  tenantId: string,
  plugin: OAuthIntegrationName,
  corsairStatus: string | undefined,
): Promise<boolean> {
  if (corsairStatus !== "connected") return false;
  return ensureOAuthAccessToken(tenantId, plugin);
}

export type CorsairConnectionStatus = {
  gmail: boolean;
  googlecalendar: boolean;
  youtube: boolean;
  facebook: boolean;
  instagram: boolean;
  twitter: boolean;
};

const CONNECTION_PLUGINS = [
  "gmail",
  "googlecalendar",
  "youtube",
  "facebook",
  "instagram",
  "twitter",
] as const satisfies readonly OAuthIntegrationName[];

export async function getCorsairConnectionStatus(
  tenantId: string,
): Promise<CorsairConnectionStatus> {
  const status = await corsair.manage.connectionStatus.get({ tenantId });

  const entries = await Promise.all(
    CONNECTION_PLUGINS.map(async (plugin) => {
      const corsairStatus = status[plugin as keyof typeof status] as string | undefined;
      const usable = await isPluginConnectionUsable(tenantId, plugin, corsairStatus);
      return [plugin, usable] as const;
    }),
  );

  return Object.fromEntries(entries) as CorsairConnectionStatus;
}
