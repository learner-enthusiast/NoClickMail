import { z } from "zod";

function emptyToUndefined(value: unknown) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function normalizeEnvUrl(value: string) {
  return value
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/\/$/, "");
}

const envSchema = z.object({
  GOOGLE_OAUTH_CLIENT_ID: z.string(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string(),
  GOOGLE_OAUTH_REDIRECT_URI: z.preprocess(emptyToUndefined, z.string().optional()),
  CORSAIR_KEK: z.string().min(32, "CORSAIR_KEK must be at least 32 chars"),
  /** User-facing redirect after Gmail connect — defaults to ${CLIENT_URL}/dashboard/inbox */
  CORSAIR_GMAIL_REDIRECT_URI: z.preprocess(emptyToUndefined, z.string().url().optional()),
  /** User-facing redirect after Calendar connect — defaults to ${CLIENT_URL}/dashboard/calendar */
  CORSAIR_CALENDAR_REDIRECT_URI: z.preprocess(emptyToUndefined, z.string().url().optional()),
  NODE_ENV: z.enum(["development", "production", "prod"]).default("development"),
  ACCESS_TOKEN_SECRET: z.string().min(32, "ACCESS_TOKEN_SECRET must be at least 32 chars"),
  REFRESH_TOKEN_SECRET: z.string().min(32, "REFRESH_TOKEN_SECRET must be at least 32 chars"),
  ACCESS_TOKEN_EXPIRY: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRY: z.string().default("30d"),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  CORSAIR_CONNECT_REDIRECT_URI: z.preprocess(emptyToUndefined, z.string().url().optional()),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  /** Must match rag_embedding_chunks.embedding column dimension (default 1536). */
  OPENAI_EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),
  /** Sorting and summaries run on every new email, so keep this one cheap. */
  OPENAI_FAST_MODEL: z.string().default("gpt-4.1-mini"),
  /** Writes reply drafts and answers. A stronger model reads better but costs more. */
  OPENAI_WRITER_MODEL: z.string().default("gpt-4.1-mini"),
  /** Per user, per UTC day. Stops one busy mailbox from using up the OpenAI credit. */
  ASSISTANT_DAILY_TOKENS: z.coerce.number().int().positive().default(400_000),
  /** The same limit for the chat. One action in Gmail can take tens of thousands. */
  CHAT_DAILY_TOKENS: z.coerce.number().int().positive().default(400_000),
  RAG_CHUNK_SIZE: z.coerce.number().int().positive().default(600),
  RAG_CHUNK_OVERLAP: z.coerce.number().int().nonnegative().default(80),
  /** Mem0 Platform — optional; per-user long-term memory in RAG pipeline */
  MEM0_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  /** Inngest — set INNGEST_DEV=1 locally with `inngest dev`; cloud keys in production */
  INNGEST_DEV: z.preprocess(emptyToUndefined, z.enum(["0", "1"]).optional()),
  INNGEST_EVENT_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  INNGEST_SIGNING_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  /** Google push notifications: Pub/Sub topic for Gmail, public HTTPS base + secret for webhooks */
  GMAIL_PUBSUB_TOPIC_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  BASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  CORSAIR_WEBHOOK_BASE: z.preprocess(emptyToUndefined, z.string().url().optional()),
  CORSAIR_WEBHOOK_SECRET: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  /** Shared cookie domain for web + API subdomains (e.g. .arnabsamanta.in). Auto-derived from CLIENT_URL when unset. */
  COOKIE_DOMAIN: z.preprocess(emptyToUndefined, z.string().min(2).optional()),
});

function createEnv(env: NodeJS.ProcessEnv) {
  const safeParseResult = envSchema.safeParse(env);
  if (!safeParseResult.success) throw new Error(safeParseResult.error.message);
  const data = safeParseResult.data;
  const clientUrl = normalizeEnvUrl(data.CLIENT_URL);
  return {
    ...data,
    CLIENT_URL: clientUrl,
    CORSAIR_WEBHOOK_BASE: normalizeEnvUrl(
      data.CORSAIR_WEBHOOK_BASE ?? data.BASE_URL ?? "http://localhost:8000",
    ),
    CORSAIR_GMAIL_REDIRECT_URI: data.CORSAIR_GMAIL_REDIRECT_URI ?? `${clientUrl}/dashboard/inbox`,
    CORSAIR_CALENDAR_REDIRECT_URI:
      data.CORSAIR_CALENDAR_REDIRECT_URI ?? `${clientUrl}/dashboard/calendar`,
    CORSAIR_CONNECT_REDIRECT_URI:
      data.CORSAIR_CONNECT_REDIRECT_URI ?? `${clientUrl}/connect/callback`,
  };
}

export const env = createEnv(process.env);
