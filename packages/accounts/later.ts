import db, { and, asc, eq, inArray, lte, sql } from "@repo/database";
import {
  mailTriage,
  scheduledActions,
  type ScheduledAction,
  type ScheduledData,
} from "@repo/database/schema";
import { AppError, badRequest, conflict } from "@repo/error";
import type GmailService from "@repo/gmail";
import type { SendAttachmentType } from "@repo/gmail/model";
import { logger } from "@repo/logger";
import {
  MAX_ATTACHMENT_BYTES,
  type LaterItemType,
  type SendLaterInputType,
  type SnoozeInputType,
} from "./model";

const UNDO_MS = 10_000;
const MINUTE = 60_000;
const MAX_AHEAD_MS = 366 * 24 * 60 * MINUTE;
/** Waits after a failure that may pass, such as Google being down. */
const RETRY_AFTER_MS = [MINUTE, 5 * MINUTE, 20 * MINUTE, 60 * MINUTE];
/** An action still running after this long was cut off by a restart. */
const STUCK_MS = 2 * MINUTE;
/** setTimeout can't count further than this. */
const MAX_TIMER_MS = 2 ** 31 - 1;
const SNOOZED_LABEL = "Orion snoozed";

const isGone = (err: unknown) => err instanceof AppError && err.code === "NOT_FOUND";
const isFinal = (err: unknown) =>
  err instanceof AppError || (err instanceof Error && err.name === "OAuthReconnectRequiredError");

/**
 * Does things at a later time. A single timer waits for the next one due, so nothing is polled and
 * the database can sleep in between. Rows are claimed before they run, so two servers that overlap
 * during a release can't both run one.
 */
class LaterService {
  private timer: NodeJS.Timeout | undefined;
  private wakesAt = Infinity;
  private started = false;
  private onChange: (userId: string, accountId: string) => void = () => {};

  constructor(private readonly gmail: GmailService) {}

  /** Pick up where the last run of the server left off. */
  async start(onChange: (userId: string, accountId: string) => void): Promise<void> {
    this.onChange = onChange;
    this.started = true;
    await this.arm();
  }

  private wakeAt(time: number) {
    if (!this.started || time >= this.wakesAt) return;
    clearTimeout(this.timer);
    this.wakesAt = time;
    this.timer = setTimeout(
      () => {
        this.wakesAt = Infinity;
        void this.runDue();
      },
      Math.min(Math.max(time - Date.now(), 0), MAX_TIMER_MS),
    );
  }

  private async arm() {
    try {
      const [next] = await db
        .select({
          at: sql<string | null>`min(case when ${scheduledActions.status} = 'pending'
            then ${scheduledActions.runAt}
            else ${scheduledActions.updatedAt} + interval '2 minutes' end)`,
        })
        .from(scheduledActions)
        .where(inArray(scheduledActions.status, ["pending", "running"]));
      if (next?.at) this.wakeAt(new Date(next.at).getTime());
    } catch (err) {
      logger.error("Could not look up scheduled actions", { err });
      this.wakeAt(Date.now() + MINUTE);
    }
  }

  private async runDue() {
    try {
      await db
        .update(scheduledActions)
        .set({ status: "pending" })
        .where(
          and(
            eq(scheduledActions.status, "running"),
            lte(scheduledActions.updatedAt, new Date(Date.now() - STUCK_MS)),
          ),
        );
      const due = await db
        .update(scheduledActions)
        .set({
          status: "running",
          attempts: sql`${scheduledActions.attempts} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(scheduledActions.status, "pending"), lte(scheduledActions.runAt, new Date())))
        .returning();
      await Promise.all(due.map((action) => this.run(action)));
    } catch (err) {
      logger.error("Scheduled actions failed", { err });
    }
    await this.arm();
  }

  private async run(action: ScheduledAction) {
    let next: { status: ScheduledAction["status"]; error?: string | null; runAt?: Date };
    try {
      if (action.kind === "send") await this.gmail.sendDraft(action.accountId, action.data.draftId!);
      else await this.returnToInbox(action.accountId, action.data);
      next = { status: "done", error: null };
    } catch (err) {
      const wait = RETRY_AFTER_MS[action.attempts - 1];
      if (isGone(err) && (action.kind === "unsnooze" || action.attempts > 1)) {
        // Sending removes the draft, so an earlier try did go through. A deleted email can't return.
        next = { status: "done", error: null };
      } else if (isGone(err)) {
        next = { status: "failed", error: "The draft was deleted in Gmail, so nothing was sent." };
      } else if (isFinal(err) || wait === undefined) {
        logger.error("Scheduled action failed", { id: action.id, kind: action.kind, err });
        next = {
          status: "failed",
          error: isFinal(err)
            ? (err as Error).message
            : "Gmail didn’t answer after several tries. The email is still in Drafts.",
        };
      } else {
        logger.warn("Scheduled action will be retried", { id: action.id, err });
        next = { status: "pending", runAt: new Date(Date.now() + wait) };
      }
    }
    await db
      .update(scheduledActions)
      .set({ ...next, updatedAt: new Date() })
      .where(eq(scheduledActions.id, action.id));
    if (next.status !== "pending") this.onChange(action.userId, action.accountId);
  }

  private async returnToInbox(accountId: string, data: ScheduledData) {
    const label = await this.gmail.ensureLabel(accountId, SNOOZED_LABEL);
    await this.gmail.modifyThread(accountId, data.threadId!, {
      addLabelIds: ["INBOX"],
      removeLabelIds: [label],
    });
    await this.gmail.modifyMessages(accountId, { ids: [data.messageId!], addLabelIds: ["UNREAD"] });
  }

  private async add(values: typeof scheduledActions.$inferInsert): Promise<LaterItemType> {
    const [row] = await db.insert(scheduledActions).values(values).returning();
    this.wakeAt(row!.runAt.getTime());
    return this.toItem(row!);
  }

  /** The time asked for, if it is in the future and not absurdly far away. */
  private future(value: string): Date {
    const date = new Date(value);
    const ahead = date.getTime() - Date.now();
    if (ahead < 0) throw badRequest("That time has already passed. Pick a later one.");
    if (ahead > MAX_AHEAD_MS) throw badRequest("Pick a time within the next year.");
    return date;
  }

  /** Save the email as a Gmail draft and send that draft when it is due. */
  async send(userId: string, accountId: string, input: SendLaterInputType): Promise<LaterItemType> {
    const { files, forwarded, sendAt, ...message } = input;
    const later = sendAt ? this.future(sendAt) : null;

    const attachments: SendAttachmentType[] = files.map((file) => ({
      filename: file.filename,
      mimeType: /^[\w.+-]+\/[\w.+-]+$/.test(file.mimeType)
        ? file.mimeType
        : "application/octet-stream",
      content: Buffer.from(file.data, "base64"),
    }));
    let size = attachments.reduce((total, file) => total + file.content.length, 0);
    const assertFits = () => {
      if (size > MAX_ATTACHMENT_BYTES) {
        throw badRequest("Attachments can add up to 18 MB. Remove one and try again.");
      }
    };
    assertFits();
    // One at a time, to keep only what is needed in memory.
    for (const source of forwarded) {
      const file = await this.gmail.downloadAttachment(accountId, source);
      size += file.content.length;
      assertFits();
      attachments.push(file);
    }

    const draftId = await this.gmail.createDraft(accountId, { ...message, attachments });
    return this.add({
      userId,
      accountId,
      kind: "send",
      runAt: later ?? new Date(Date.now() + UNDO_MS),
      data: { draftId, subject: message.subject.slice(0, 500), person: message.to.slice(0, 500) },
    });
  }

  /** Take a conversation out of the inbox until a later time. */
  async snooze(userId: string, accountId: string, input: SnoozeInputType): Promise<LaterItemType> {
    const { until, ...data } = input;
    const runAt = this.future(until);
    const label = await this.gmail.ensureLabel(accountId, SNOOZED_LABEL);
    // Saved first: if Gmail then fails, the worst case is an email that was never away.
    const item = await this.add({ userId, accountId, kind: "unsnooze", runAt, data });
    try {
      await this.gmail.modifyThread(accountId, input.threadId, {
        addLabelIds: [label],
        removeLabelIds: ["INBOX"],
      });
    } catch (err) {
      await db.delete(scheduledActions).where(eq(scheduledActions.id, item.id));
      throw err;
    }
    await db
      .update(mailTriage)
      .set({ inView: false })
      .where(and(eq(mailTriage.tenantId, accountId), eq(mailTriage.threadId, input.threadId)));
    return item;
  }

  /** Everything waiting, and what failed. */
  async list(accountId: string): Promise<LaterItemType[]> {
    const rows = await db
      .select()
      .from(scheduledActions)
      .where(
        and(
          eq(scheduledActions.accountId, accountId),
          inArray(scheduledActions.status, ["pending", "running", "failed"]),
        ),
      )
      .orderBy(asc(scheduledActions.runAt))
      .limit(200);
    return rows.map((row) => this.toItem(row));
  }

  /** Stop something that hasn't happened yet. */
  async cancel(accountId: string, input: { id: string; keepDraft: boolean }) {
    const mine = and(eq(scheduledActions.id, input.id), eq(scheduledActions.accountId, accountId));
    const [row] = await db
      .update(scheduledActions)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(and(mine, inArray(scheduledActions.status, ["pending", "failed"])))
      .returning();
    if (!row) throw conflict("Too late: this has already happened.");
    if (row.kind === "unsnooze") {
      try {
        await this.returnToInbox(accountId, row.data);
      } catch (err) {
        if (!isGone(err)) {
          await db.update(scheduledActions).set({ status: "pending" }).where(mine);
          this.wakeAt(row.runAt.getTime());
          throw err;
        }
      }
    } else if (!input.keepDraft) {
      await this.gmail.deleteDraft(accountId, row.data.draftId!).catch((err: unknown) => {
        // It won't be sent, which is what matters. A leftover draft is harmless.
        logger.warn("Could not delete the draft of a cancelled email", { id: row.id, err });
      });
    }
    return { success: true };
  }

  async runNow(accountId: string, id: string) {
    const [row] = await db
      .update(scheduledActions)
      .set({ status: "pending", runAt: new Date(), attempts: 0, error: null })
      .where(
        and(
          eq(scheduledActions.id, id),
          eq(scheduledActions.accountId, accountId),
          inArray(scheduledActions.status, ["pending", "failed"]),
        ),
      )
      .returning();
    if (!row) throw conflict("Too late: this has already happened.");
    this.wakeAt(Date.now());
    return { success: true };
  }

  /** Before an account is disconnected: bring snoozed mail back and leave unsent mail in Drafts. */
  async stopAll(accountId: string) {
    const rows = await db
      .update(scheduledActions)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(
        and(eq(scheduledActions.accountId, accountId), eq(scheduledActions.status, "pending")),
      )
      .returning();
    for (const row of rows.filter((r) => r.kind === "unsnooze")) {
      await this.returnToInbox(accountId, row.data).catch((err: unknown) =>
        logger.warn("Could not bring back a snoozed email", { id: row.id, err }),
      );
    }
  }

  private toItem(row: ScheduledAction): LaterItemType {
    const { id, kind, status, error, data } = row;
    return {
      id,
      kind,
      status,
      error,
      runAt: row.runAt.toISOString(),
      subject: data.subject,
      person: data.person,
      draftId: data.draftId ?? null,
      threadId: data.threadId ?? null,
    };
  }
}

export default LaterService;
