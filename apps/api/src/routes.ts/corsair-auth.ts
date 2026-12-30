// apps/api/src/routes.ts/corsair-auth.ts
import { Router } from "express";
import { z } from "zod";
import { logger } from "@repo/logger";
import {
  corsair,
  env as serviceEnv,
  registerCalendarWatch,
  registerGmailWatch,
} from "@repo/services";
import { generateOAuthUrl, processOAuthCallback } from "corsair/oauth";
import { env as apiEnv } from "../env";
export const corsairAuthRouter = Router();
import type { Request } from "express";
import * as JWT from "jsonwebtoken";
const ACCESS_COOKIE = "access_authentication-token"; // = AUTHENTICATION_COOKIE_NAME_ACCESS
function getTenantId(req: Request): string | null {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return null;
  try {
    const { id } = JWT.verify(token, serviceEnv.ACCESS_TOKEN_SECRET) as { id: string };
    return id;
  } catch {
    return null;
  }
}

const REDIRECT_URI = serviceEnv.CORSAIR_CONNECT_REDIRECT_URI;
// ---- Routes ----

// IMPORTANT: register /callback BEFORE /:plugin so it isn't captured as a plugin name.

// 2. OAuth callback: GET /connect/callback?code=...&state=...
corsairAuthRouter.get("/callback", async (req, res) => {
  const parsed = z
    .object({ code: z.string().min(1), state: z.string().min(1) })
    .safeParse(req.query);

  if (!parsed.success) {
    return res.redirect(
      `${apiEnv.CLIENT_URL}/onboarding?error=${encodeURIComponent(
        "Missing code or state parameter",
      )}`,
    );
  }

  try {
    const { plugin, tenantId } = await processOAuthCallback(corsair, {
      code: parsed.data.code,
      state: parsed.data.state,
      redirectUri: REDIRECT_URI,
    });

    logger.info("Corsair connected", { plugin, tenantId });

    // Side effects are best-effort: never fail the redirect because a watch call failed.
    if (plugin === "gmail") {
      try {
        await registerGmailWatch(tenantId);
      } catch (err) {
        logger.error("Gmail post-connect setup failed", { err });
      }
    }

    if (plugin === "googlecalendar") {
      try {
        await registerCalendarWatch(tenantId);
      } catch (err) {
        logger.error("Calendar post-connect setup failed", { err });
      }
    }

    return res.redirect(`${apiEnv.CLIENT_URL}/onboarding`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection failed";
    logger.error("Corsair OAuth callback failed", { error });
    return res.redirect(`${apiEnv.CLIENT_URL}/onboarding?error=${encodeURIComponent(message)}`);
  }
});

// 1. Start a connection: GET /connect/:plugin?tenantId=...
// replace the existing /:plugin handler body
corsairAuthRouter.get("/:plugin", async (req, res) => {
  const plugin = req.params.plugin; // "gmail" | "googlecalendar"
  const tenantId = getTenantId(req);

  if (!tenantId) {
    return res.redirect(`${apiEnv.CLIENT_URL}/api-auth/login`);
  }

  try {
    const { url } = await generateOAuthUrl(corsair, plugin, {
      tenantId,
      redirectUri: REDIRECT_URI,
    });
    return res.redirect(url);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start connection";
    logger.error("generateOAuthUrl failed", { plugin, error });
    return res.status(400).json({ error: message });
  }
});
