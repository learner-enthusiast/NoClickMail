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
import { ownsAccount } from "@repo/database/accounts";
import { accountService } from "@repo/trpc/server";
import { decodeOAuthState, generateOAuthUrl, processOAuthCallback } from "corsair/oauth";
import { env as apiEnv } from "../env";
export const corsairAuthRouter = Router();
import type { Request } from "express";
import * as JWT from "jsonwebtoken";
const ACCESS_COOKIE = "access_authentication-token"; // = AUTHENTICATION_COOKIE_NAME_ACCESS
/** Google's consent screen can take longer than a session token lasts, so allow an expired one there. */
function getUserId(req: Request, ignoreExpiration = false): string | null {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return null;
  try {
    const { id } = JWT.verify(token, serviceEnv.ACCESS_TOKEN_SECRET, {
      ignoreExpiration,
    }) as { id: string };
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
    // Only the person who started this may finish it. Otherwise a link made by someone else could
    // attach your mailbox to their Orion account.
    const userId = getUserId(req, true);
    const started = decodeOAuthState(parsed.data.state);
    if (!userId || !started || !(await ownsAccount(userId, started.tenantId))) {
      throw new Error("This connection was started in another session. Sign in and try again.");
    }

    const { plugin, tenantId } = await processOAuthCallback(corsair, {
      code: parsed.data.code,
      state: parsed.data.state,
      redirectUri: REDIRECT_URI,
    });

    logger.info("Corsair connected", { plugin, tenantId });

    if (plugin === "gmail") await accountService.mailboxConnected(userId, tenantId);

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

    const added = tenantId === userId ? "" : `?account=${tenantId}`;
    return res.redirect(`${apiEnv.CLIENT_URL}/onboarding${added}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection failed";
    logger.error("Corsair OAuth callback failed", { error });
    return res.redirect(`${apiEnv.CLIENT_URL}/onboarding?error=${encodeURIComponent(message)}`);
  }
});

// 1. Start a connection: GET /connect/:plugin?account=<id>, or account=new to add one
corsairAuthRouter.get("/:plugin", async (req, res) => {
  const plugin = req.params.plugin; // "gmail" | "googlecalendar"
  const userId = getUserId(req);

  if (!userId) {
    return res.redirect(`${apiEnv.CLIENT_URL}/api-auth/login`);
  }

  try {
    const asked = typeof req.query.account === "string" ? req.query.account : userId;
    const tenantId = asked === "new" ? await accountService.startLinking(userId) : asked;
    if (!(await ownsAccount(userId, tenantId))) {
      return res.status(403).json({ error: "That account is no longer in Orion." });
    }
    const { url } = await generateOAuthUrl(corsair, plugin, {
      tenantId,
      redirectUri: REDIRECT_URI,
    });
    const target = new URL(url);
    if (target.hostname === "accounts.google.com" && tenantId !== userId) {
      // Calendar should come from the same Google account as this mailbox.
      const email = await accountService.loginHint(userId, tenantId);
      if (email) target.searchParams.set("login_hint", email);
      else target.searchParams.set("prompt", "consent select_account");
    }
    return res.redirect(target.toString());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start connection";
    logger.error("generateOAuthUrl failed", { plugin, error });
    return res.status(400).json({ error: message });
  }
});
