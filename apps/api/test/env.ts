/** Import this first: packages read their configuration when they load. Nothing here is real. */
Object.assign(process.env, {
  DATABASE_URL: "postgres://test:test@127.0.0.1:1/test",
  CORSAIR_KEK: Buffer.alloc(32, 7).toString("base64"),
  GOOGLE_OAUTH_CLIENT_ID: "client",
  GOOGLE_OAUTH_CLIENT_SECRET: "secret",
  OPENAI_API_KEY: "test",
  ACCESS_TOKEN_SECRET: "a".repeat(40),
  REFRESH_TOKEN_SECRET: "b".repeat(40),
});
