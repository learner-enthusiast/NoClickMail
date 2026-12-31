import { createAccountKeyManager, createIntegrationKeyManager } from "corsair/core";
import { env } from "@repo/env";
import { corsairDatabase } from "./shared";

/** Refresh this long before expiry so a token cannot lapse mid-request. */
const TOKEN_REFRESH_BUFFER_SEC = 300;
const REFRESH_MAX_ATTEMPTS = 3;
const REFRESH_TIMEOUT_MS = 10_000;

export type OAuthIntegrationName =
  | "gmail"
  | "googlecalendar"
  | "youtube"
  | "facebook"
  | "instagram"
  | "twitter";

const GOOGLE_OAUTH_INTEGRATIONS = new Set<OAuthIntegrationName>([
  "gmail",
  "googlecalendar",
  "youtube",
]);

export type GoogleOAuthIntegrationName = "gmail" | "googlecalendar" | "youtube";

type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
};

/** The stored grant is missing, expired or revoked: only reconnecting can fix it. */
export class OAuthReconnectRequiredError extends Error {
  /** 403 so the shared error mappers turn this into the "reconnect" message. */
  readonly status = 403;

  constructor(integrationName: OAuthIntegrationName) {
    super(`Access to ${integrationName} has expired or was revoked. Reconnect it in Settings.`);
    this.name = "OAuthReconnectRequiredError";
  }
}

/** Google could not be reached or had a temporary failure; the grant may still be fine. */
class TokenRefreshUnavailableError extends Error {
  constructor(integrationName: OAuthIntegrationName, reason: string) {
    super(`Could not refresh the ${integrationName} token right now (${reason}). Try again.`);
    this.name = "TokenRefreshUnavailableError";
  }
}

function accountKeyManager(tenantId: string, integrationName: OAuthIntegrationName) {
  return createAccountKeyManager({
    authType: "oauth_2",
    integrationName,
    tenantId,
    kek: env.CORSAIR_KEK,
    database: corsairDatabase,
  });
}

function integrationKeyManager(integrationName: OAuthIntegrationName) {
  return createIntegrationKeyManager({
    authType: "oauth_2",
    integrationName,
    kek: env.CORSAIR_KEK,
    database: corsairDatabase,
  });
}

function expiresWithin(expiresAt: string | null | undefined, seconds: number): boolean {
  const expiresAtSec = Number(expiresAt);
  if (!expiresAt || !Number.isFinite(expiresAtSec)) return true;
  return expiresAtSec <= Math.floor(Date.now() / 1000) + seconds;
}

async function refreshGoogleAccessToken(
  integrationName: GoogleOAuthIntegrationName,
  clientId: string,
  clientSecret: string,
  refreshToken: string,
): Promise<GoogleTokenResponse & { access_token: string }> {
  let reason = "unknown error";

  for (let attempt = 1; attempt <= REFRESH_MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 2)));

    let status: number;
    let body: GoogleTokenResponse & { error?: string };
    try {
      const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
        signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
      });
      status = res.status;
      body = (await res.json().catch(() => ({}))) as typeof body;
    } catch (err) {
      reason = err instanceof Error ? err.message : String(err);
      continue;
    }

    if (body.access_token) return { ...body, access_token: body.access_token };
    if (body.error === "invalid_grant") throw new OAuthReconnectRequiredError(integrationName);

    reason = `HTTP ${status}${body.error ? ` ${body.error}` : ""}`;
    if (status >= 400 && status < 500 && status !== 429) {
      // e.g. invalid_client: a configuration problem that neither retrying nor reconnecting fixes.
      throw new Error(`Google rejected the ${integrationName} token refresh: ${reason}`);
    }
  }

  throw new TokenRefreshUnavailableError(integrationName, reason);
}

async function loadGoogleAccessToken(
  tenantId: string,
  integrationName: GoogleOAuthIntegrationName,
  rejectedToken?: string,
): Promise<string> {
  // Key managers cache the account row, so use a new one to see the latest tokens.
  const accountKm = accountKeyManager(tenantId, integrationName);
  const refreshToken = await accountKm.get_refresh_token();
  const accessToken = await accountKm.get_access_token();
  const expiresAt = await accountKm.get_expires_at();

  if (!refreshToken) throw new OAuthReconnectRequiredError(integrationName);

  const usable = accessToken && accessToken !== rejectedToken ? accessToken : null;
  if (usable && !expiresWithin(expiresAt, TOKEN_REFRESH_BUFFER_SEC)) return usable;

  const integrationKm = integrationKeyManager(integrationName);
  const clientId = await integrationKm.get_client_id();
  const clientSecret = await integrationKm.get_client_secret();
  if (!clientId || !clientSecret) {
    throw new Error(`OAuth client credentials are not configured for ${integrationName}`);
  }

  let tokens: Awaited<ReturnType<typeof refreshGoogleAccessToken>>;
  try {
    tokens = await refreshGoogleAccessToken(integrationName, clientId, clientSecret, refreshToken);
  } catch (err) {
    // Inside the refresh buffer the current token still works, so ride out a Google blip.
    if (err instanceof TokenRefreshUnavailableError && usable && !expiresWithin(expiresAt, 0)) {
      return usable;
    }
    throw err;
  }

  // Each setter rewrites the whole encrypted config, so these must stay sequential. The expiry
  // goes last: a partial write then causes an extra refresh, not a dead token marked as valid.
  await accountKm.set_access_token(tokens.access_token);
  if (tokens.refresh_token) await accountKm.set_refresh_token(tokens.refresh_token);
  await accountKm.set_expires_at(
    String(Math.floor(Date.now() / 1000) + (tokens.expires_in ?? 3600)),
  );

  return tokens.access_token;
}

const inFlight = new Map<string, Promise<string>>();

/**
 * Return a valid Google access token, refreshing it if needed. Concurrent callers share one
 * lookup. Pass `rejectedToken` after a 401 to replace a token that looked valid but was not.
 */
export async function getGoogleAccessToken(
  tenantId: string,
  integrationName: GoogleOAuthIntegrationName,
  rejectedToken?: string,
): Promise<string> {
  const key = `${integrationName}:${tenantId}`;

  for (let pending = inFlight.get(key); pending; pending = inFlight.get(key)) {
    const token = await pending;
    if (token !== rejectedToken) return token;
  }

  const lookup = loadGoogleAccessToken(tenantId, integrationName, rejectedToken).finally(() =>
    inFlight.delete(key),
  );
  inFlight.set(key, lookup);
  return lookup;
}

type KeyBuilderContext = { tenantId?: string; _refreshAuth?: () => Promise<string> };
type KeyBuilder = (ctx: KeyBuilderContext, source: string) => Promise<string>;

/**
 * Make a Google plugin get its tokens from getGoogleAccessToken on every call. The built-in
 * versions either never refresh (YouTube) or save the token and expiry in parallel (Calendar),
 * which can lose the new token while keeping its new expiry.
 */
export function withManagedGoogleToken<P extends { id: GoogleOAuthIntegrationName }>(plugin: P): P {
  const original = (plugin as { keyBuilder?: KeyBuilder }).keyBuilder;

  const keyBuilder: KeyBuilder = async (ctx, source) => {
    if (source === "webhook" && original) return original(ctx, source);

    const { tenantId } = ctx;
    if (!tenantId) throw new Error(`Missing tenantId for ${plugin.id}`);

    const token = await getGoogleAccessToken(tenantId, plugin.id);
    ctx._refreshAuth = () => getGoogleAccessToken(tenantId, plugin.id, token);
    return token;
  };

  return { ...plugin, keyBuilder };
}

/** These plugins have no refresh flow here, so an expired token means reconnecting. */
async function hasUnexpiredOAuthToken(
  tenantId: string,
  integrationName: OAuthIntegrationName,
): Promise<boolean> {
  try {
    const accountKm = accountKeyManager(tenantId, integrationName);
    if (!(await accountKm.get_access_token())) return false;
    const expiresAt = await accountKm.get_expires_at();
    return !expiresAt || !expiresWithin(expiresAt, 0);
  } catch {
    return false;
  }
}

/** Whether the connection is usable, refreshing Google tokens on the way. Never throws. */
export async function ensureOAuthAccessToken(
  tenantId: string,
  integrationName: OAuthIntegrationName,
): Promise<boolean> {
  if (!GOOGLE_OAUTH_INTEGRATIONS.has(integrationName)) {
    return hasUnexpiredOAuthToken(tenantId, integrationName);
  }

  try {
    await getGoogleAccessToken(tenantId, integrationName as GoogleOAuthIntegrationName);
    return true;
  } catch (err) {
    console.error(
      `[corsair:${integrationName}] ${err instanceof Error ? err.message : String(err)}`,
    );
    // A Google outage is not a disconnected account, so don't send the user to reconnect.
    return err instanceof TokenRefreshUnavailableError;
  }
}

/** Tell Google to take back the permission. Best effort: it may be revoked or expired already. */
export async function revokeGoogleGrant(
  tenantId: string,
  integrationName: OAuthIntegrationName,
): Promise<void> {
  try {
    const token = await accountKeyManager(tenantId, integrationName).get_refresh_token();
    if (!token) return;
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
  } catch (err) {
    console.error(
      `[corsair:${integrationName}] revoke failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
