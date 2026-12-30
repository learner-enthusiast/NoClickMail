import { setupCorsair } from "corsair/setup";
import { createIntegrationKeyManager } from "corsair/core";
import { createCorsairDatabase } from "corsair/db";
import { corsair, env as serviceEnv, pool } from "@repo/services";

const database = createCorsairDatabase(pool);

type OAuthIntegrationName =
  | "gmail"
  | "googlecalendar"
  | "youtube"
  | "facebook"
  | "instagram"
  | "twitter";

async function setIntegrationKeys(
  integrationName: OAuthIntegrationName,
  clientId: string,
  clientSecret: string,
) {
  const km = createIntegrationKeyManager({
    authType: "oauth_2",
    integrationName,
    kek: serviceEnv.CORSAIR_KEK,
    database,
  });
  await km.set_client_id(clientId);
  await km.set_client_secret(clientSecret);
  console.log(`✓ ${integrationName} client credentials set`);
}

async function main() {
  console.log(await setupCorsair(corsair, { caller: "script" }));

  const googleId = serviceEnv.GOOGLE_OAUTH_CLIENT_ID;
  const googleSecret = serviceEnv.GOOGLE_OAUTH_CLIENT_SECRET;
  await setIntegrationKeys("gmail", googleId, googleSecret);
  await setIntegrationKeys("googlecalendar", googleId, googleSecret);
  await setIntegrationKeys("youtube", googleId, googleSecret);

  const facebookId = process.env.FACEBOOK_OAUTH_CLIENT_ID?.trim();
  const facebookSecret = process.env.FACEBOOK_OAUTH_CLIENT_SECRET?.trim();
  if (facebookId && facebookSecret) {
    await setIntegrationKeys("facebook", facebookId, facebookSecret);
  } else {
    console.log("⊘ facebook — set FACEBOOK_OAUTH_CLIENT_ID/SECRET to configure");
  }

  const instagramId =
    process.env.INSTAGRAM_OAUTH_CLIENT_ID?.trim() || facebookId;
  const instagramSecret =
    process.env.INSTAGRAM_OAUTH_CLIENT_SECRET?.trim() || facebookSecret;
  if (instagramId && instagramSecret) {
    await setIntegrationKeys("instagram", instagramId, instagramSecret);
  } else {
    console.log("⊘ instagram — set INSTAGRAM_OAUTH_* or reuse FACEBOOK_OAUTH_*");
  }

  const twitterId = process.env.TWITTER_OAUTH_CLIENT_ID?.trim();
  const twitterSecret = process.env.TWITTER_OAUTH_CLIENT_SECRET?.trim();
  if (twitterId && twitterSecret) {
    await setIntegrationKeys("twitter", twitterId, twitterSecret);
  } else {
    console.log("⊘ twitter — set TWITTER_OAUTH_CLIENT_ID/SECRET to configure");
  }

  console.log("Corsair integrations configured.");
  await pool.end();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
