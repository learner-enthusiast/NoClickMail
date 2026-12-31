import { AsyncLocalStorage } from "node:async_hooks";
import db, { and, eq, sql } from "@repo/database";
import { ownerOf } from "@repo/database/accounts";
import { assistantUsage } from "@repo/database/schema";
import { env } from "@repo/env";
import { tooManyRequests } from "@repo/error";

/** "mail" is what Orion does by itself; "chat" is what someone asks it to do. */
export type BudgetKind = "mail" | "chat";

const LIMIT = { mail: env.ASSISTANT_DAILY_TOKENS, chat: env.CHAT_DAILY_TOKENS };
const today = () => new Date().toISOString().slice(0, 10);

/** Stop when today's allowance is used up. Several mailboxes of one person share it. */
export async function assertBudget(accountId: string, kind: BudgetKind): Promise<void> {
  const [row] = await db
    .select({ mail: assistantUsage.tokens, chat: assistantUsage.chatTokens })
    .from(assistantUsage)
    .where(
      and(eq(assistantUsage.tenantId, await ownerOf(accountId)), eq(assistantUsage.day, today())),
    );
  if ((row?.[kind] ?? 0) >= LIMIT[kind]) {
    throw tooManyRequests(
      kind === "chat"
        ? "You’ve used today’s chat allowance. It resets at midnight UTC."
        : "You’ve used today’s AI allowance. It resets at midnight UTC.",
    );
  }
}

export async function recordUsage(accountId: string, kind: BudgetKind, tokens: number) {
  if (tokens <= 0) return;
  const column = kind === "chat" ? "chatTokens" : "tokens";
  await db
    .insert(assistantUsage)
    .values({ tenantId: await ownerOf(accountId), day: today(), [column]: tokens })
    .onConflictDoUpdate({
      target: [assistantUsage.tenantId, assistantUsage.day],
      set: { [column]: sql`${assistantUsage[column]} + ${tokens}` },
    });
}

const meter = new AsyncLocalStorage<{ tokens: number }>();

/** Add to whatever chat is being counted right now, if any. */
export function countTokens(tokens: number) {
  const current = meter.getStore();
  if (current) current.tokens += tokens;
}

/** Run a streamed answer and charge every model call it makes to the person's chat allowance. */
export async function* chargeChat<T, R>(
  userId: string,
  answer: AsyncGenerator<T, R>,
): AsyncGenerator<T, R> {
  const used = { tokens: 0 };
  try {
    // A generator runs in the context of whoever asks for the next value, so set it every time.
    for (;;) {
      const step = await meter.run(used, () => answer.next());
      if (step.done) return step.value;
      yield step.value;
    }
  } finally {
    await meter.run(used, () => answer.return(undefined as R));
    await recordUsage(userId, "chat", used.tokens);
  }
}
