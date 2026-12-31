import { eq } from "drizzle-orm";
import { db } from "./index";
import { linkedAccounts } from "./models/accounts";

/** An added account never changes hands, so its owner can be remembered. */
const owners = new Map<string, string>();
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Who an added account belongs to, or null if there is no such account. */
async function linkedOwner(accountId: string): Promise<string | null> {
  const known = owners.get(accountId);
  if (known) return known;
  if (!UUID.test(accountId)) return null;
  const [row] = await db
    .select({ userId: linkedAccounts.userId })
    .from(linkedAccounts)
    .where(eq(linkedAccounts.id, accountId));
  if (row) owners.set(accountId, row.userId);
  return row?.userId ?? null;
}

export function forgetAccount(accountId: string) {
  owners.delete(accountId);
}

/** The user behind an account id. A first account shares its id with its user. */
export async function ownerOf(accountId: string): Promise<string> {
  const owner = (await linkedOwner(accountId)) ?? accountId;
  owners.set(accountId, owner);
  return owner;
}

/** Whether this user may act as this account. */
export async function ownsAccount(userId: string, accountId: string): Promise<boolean> {
  return accountId === userId || (await linkedOwner(accountId)) === userId;
}
