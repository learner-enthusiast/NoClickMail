import { Router } from "express";
import { logger } from "@repo/logger";
import { env as apiEnv } from "../env";
import db, { eq } from "@repo/database";
import { ownerOf } from "@repo/database/accounts";
import { calendarWatchChannels } from "@repo/database/schema";
import {
  findTenantsByGmailAddress,
  verifyCalendarChannelToken,
  verifyPubSubPush,
} from "@repo/services";
import { sseHub } from "../sse/hub";

export const webhookRouter = Router();

type PubSubPushBody = {
  message?: { data?: string; messageId?: string; publishTime?: string };
  subscription?: string;
};

type GmailNotification = { emailAddress: string; historyId: number | string };

function rejectWebhook(res: { status: (code: number) => { end: () => void } }) {
  return res.status(401).end();
}

function hasValidWebhookSecret(queryToken: unknown): boolean {
  return typeof queryToken === "string" && queryToken === apiEnv.CORSAIR_WEBHOOK_SECRET;
}

// Gmail via Pub/Sub push
webhookRouter.post("/corsair", async (req, res) => {
  if (!hasValidWebhookSecret(req.query.token)) {
    return rejectWebhook(res);
  }

  const audience = `${apiEnv.CORSAIR_WEBHOOK_BASE}/webhooks/corsair?token=${apiEnv.CORSAIR_WEBHOOK_SECRET}`;
  const ok = await verifyPubSubPush(req, audience);
  if (!ok) return rejectWebhook(res);

  // ACK before slow work — Pub/Sub retries on non-2xx
  res.status(204).end();

  try {
    // Mail arrives around the clock. With nobody online there is no one to tell, so leave the
    // database asleep; the app loads fresh mail when it is opened.
    if (!sseHub.hasClients()) return;

    const body = req.body as PubSubPushBody;
    if (!body?.message?.data) return;

    const decoded = JSON.parse(
      Buffer.from(body.message.data, "base64").toString("utf8"),
    ) as GmailNotification;

    logger.info("Gmail push received", {
      emailAddress: decoded.emailAddress,
      historyId: decoded.historyId,
      messageId: body.message.messageId,
    });

    const email = decoded.emailAddress?.trim().toLowerCase();
    if (!email) {
      logger.warn("Gmail push missing emailAddress");
      return;
    }

    const tenantIds = await findTenantsByGmailAddress(email);
    if (tenantIds.length === 0) {
      logger.warn("Gmail push: no user for email", { emailAddress: decoded.emailAddress });
      return;
    }

    for (const tenantId of tenantIds) {
      sseHub.notify(await ownerOf(tenantId), {
        type: "gmail.inbox.changed",
        account: tenantId,
        historyId: String(decoded.historyId),
      });
    }
  } catch (err) {
    logger.error("Failed to process Gmail push", { err });
  }
});

// Google Calendar push — direct HTTPS webhook
webhookRouter.post("/calendar", async (req, res) => {
  if (!hasValidWebhookSecret(req.query.token)) {
    return rejectWebhook(res);
  }

  const channelId = req.header("x-goog-channel-id");
  const resourceState = req.header("x-goog-resource-state");
  const resourceId = req.header("x-goog-resource-id");
  const messageNumber = req.header("x-goog-message-number");
  const channelToken = req.header("x-goog-channel-token");

  // Handshake — Google sends this right after watch()
  if (resourceState === "sync") {
    res.status(200).end();
    logger.info("Calendar channel established", { channelId, resourceId });
    return;
  }

  if (!channelId || !resourceId) {
    logger.warn("Calendar push missing channel headers", { channelId, resourceId });
    return res.status(200).end();
  }

  // The signed token names the user, so check it before spending a database query.
  const tenantId = verifyCalendarChannelToken(
    channelToken,
    channelId,
    apiEnv.CORSAIR_WEBHOOK_SECRET,
  );
  if (!tenantId) {
    logger.warn("Calendar push invalid channel token", { channelId });
    return res.status(200).end();
  }
  if (!sseHub.hasClients()) return res.status(200).end();
  const userId = await ownerOf(tenantId);
  if (!sseHub.isOnline(userId)) return res.status(200).end();

  const [watch] = await db
    .select()
    .from(calendarWatchChannels)
    .where(eq(calendarWatchChannels.channelId, channelId))
    .limit(1);

  if (!watch || watch.resourceId !== resourceId || watch.tenantId !== tenantId) {
    logger.warn("Calendar push unknown or stale channel", { channelId, resourceId });
    return res.status(200).end();
  }

  res.status(200).end();

  try {
    logger.info("Calendar change received", {
      tenantId,
      channelId,
      resourceState,
      messageNumber,
    });

    sseHub.notify(userId, {
      type: "calendar.events.changed",
      account: tenantId,
      calendarId: "primary",
    });
  } catch (err) {
    logger.error("Failed to process Calendar push", { err });
  }
});
