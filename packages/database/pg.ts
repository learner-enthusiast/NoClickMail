import pg from "pg";

import { env } from "./env";

/** Hosted Postgres (Neon, Supabase, etc.) needs SSL. */
export function isHostedPostgres(connectionString: string) {
  return (
    connectionString.includes("neon.tech") ||
    connectionString.includes("supabase.com") ||
    connectionString.includes("pooler.")
  );
}

/** @deprecated use isHostedPostgres */
export function isNeonDatabase(connectionString: string) {
  return isHostedPostgres(connectionString);
}

export function pgConnectionConfig(connectionString: string): pg.ClientConfig {
  const config: pg.ClientConfig = { connectionString };

  if (
    isHostedPostgres(connectionString) ||
    /sslmode=(require|verify-full|verify-ca)/i.test(connectionString)
  ) {
    config.ssl = { rejectUnauthorized: false };
  }

  return config;
}

/** Prefer Neon direct (non-pooler) URL for drizzle-kit / journal migrations. */

export function createPgPool(connectionString = env.DATABASE_URL) {
  const pool = new pg.Pool({
    ...pgConnectionConfig(connectionString),
    max: isHostedPostgres(connectionString) ? 5 : 10,
    // Close idle connections quickly so a serverless database can go to sleep.
    idleTimeoutMillis: 10_000,
    // Waking a sleeping database takes a moment.
    connectionTimeoutMillis: 15_000,
  });
  // A sleeping database drops idle connections. Without a listener that would crash the process;
  // with one, the pool just opens a new connection for the next query.
  pool.on("error", (err) => {
    console.warn("Idle database connection closed:", err.message);
  });
  return pool;
}

/** One pool for the whole process, shared by Drizzle and Corsair. */
export const pool = createPgPool();

export async function createPgClient(connectionString?: string) {
  const url = connectionString ?? env.DATABASE_URL;
  const client = new pg.Client(pgConnectionConfig(url));
  await client.connect();
  return client;
}
