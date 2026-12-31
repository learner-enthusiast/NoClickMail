import { env } from "~/env.js";
import { getAccount } from "./account";

export const API_BASE = (env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/trpc").replace(
  /\/trpc\/?$/,
  "",
);

export type ConnectionProvider =
  | "gmail"
  | "googlecalendar"
  | "youtube"
  | "facebook"
  | "instagram"
  | "twitter";

/** Connect a service to the open account, or pass "new" to add another Google account. */
export function connectProvider(plugin: ConnectionProvider, account = getAccount()) {
  const query = account ? `?account=${encodeURIComponent(account)}` : "";
  window.location.href = `${API_BASE}/connect/${plugin}${query}`;
}
