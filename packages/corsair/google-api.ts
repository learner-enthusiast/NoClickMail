import { AppError, badRequest, notFound } from "@repo/error";
import { getGoogleAccessToken } from "./oauth";

const BASE = {
  gmail: "https://gmail.googleapis.com/gmail/v1/users/me",
  googlecalendar: "https://www.googleapis.com/calendar/v3",
} as const;
const TIMEOUT_MS = 25_000;

type Options = { method?: string; json?: unknown; body?: string; contentType?: string };

/** Call Google directly, for what the plugins can't do. Refreshes the token once if it's refused. */
export async function googleRequest<T = Record<string, unknown>>(
  accountId: string,
  plugin: keyof typeof BASE,
  path: string,
  { method = "GET", json, body, contentType = "application/json" }: Options = {},
): Promise<T> {
  const url = path.startsWith("https://") ? path : BASE[plugin] + path;
  const send = (token: string) =>
    fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": contentType },
      body: json === undefined ? body : JSON.stringify(json),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  const token = await getGoogleAccessToken(accountId, plugin);
  let res = await send(token);
  if (res.status === 401) res = await send(await getGoogleAccessToken(accountId, plugin, token));

  if (res.ok) {
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }
  const detail = (await res.text()).slice(0, 300);
  if (res.status === 404) throw notFound("Google can’t find that any more.");
  // Google also answers 403 when it is asked too often. That passes; missing permission doesn't.
  if (res.status === 403 && !/rateLimit|quota/i.test(detail)) {
    throw new AppError("Google didn’t allow that. Reconnect the account in Settings.", "FORBIDDEN");
  }
  if (res.status === 400) {
    const reason = detail.match(/"message":\s*"([^"]+)"/)?.[1];
    throw badRequest(`Google refused this${reason ? `: ${reason}` : "."}`);
  }
  throw new Error(`Google returned HTTP ${res.status}: ${detail}`);
}
