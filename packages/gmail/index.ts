import { randomUUID } from "node:crypto";
import { ensureOAuthAccessToken, googleRequest, withCorsairTenant } from "@repo/corsair";
import { AppError, badRequest, httpStatusFromError, notFound } from "@repo/error";
import { buildMessage, buildRawMessage } from "./raw-message";
import { parseUnsubscribe, postOneClick, type UnsubscribeMethod } from "./unsubscribe";
import type {
  ArchiveMessageInputModelType,
  ContactSuggestionModelType,
  DeleteMessageInputModelType,
  DeleteMessageOutputModelType,
  GetDraftInputModelType,
  GetMessageInputModelType,
  GmailDraftDetailType,
  GmailMessageDetailType,
  GmailMessageSummaryType,
  GmailSuccessOutputModelType,
  GetThreadInputModelType,
  GmailThreadType,
  ListByCategoryInputModelType,
  ListByLabelInputModelType,
  ListDraftsInputModelType,
  ListInboxInputModelType,
  ListInboxOutputModelType,
  ListLabelsOutputModelType,
  ListMessagesOutputModelType,
  ListMessagesPaginationModelType,
  ListSentContactsInputModelType,
  ListSentContactsOutputModelType,
  ListSentInputModelType,
  ListTrashInputModelType,
  MarkMessageReadInputModelType,
  MarkMessageReadOutputModelType,
  RestoreMessageInputModelType,
  RestoreMessageOutputModelType,
  SendAttachmentType,
  SendMessageOutputModelType,
  SendMessageRuntimeInputModelType,
} from "./model";

export type MailThread = GmailThreadType & { historyId: string | null };

type GmailMessage = {
  id?: string;
  threadId?: string;
  snippet?: string;
  labelIds?: string[];
  payload?: MessagePart;
};
type MessagePart = {
  partId?: string;
  filename?: string;
  mimeType?: string;
  headers?: { name?: string; value?: string }[];
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: MessagePart[];
};

const GMAIL_FORBIDDEN_MSG =
  "Gmail access denied. Open Settings and reconnect Gmail.";

function rethrowGmailError(err: unknown): never {
  if (err instanceof AppError) throw err;
  if (httpStatusFromError(err) === 403) {
    throw new AppError(GMAIL_FORBIDDEN_MSG, "FORBIDDEN", err);
  }
  const message = err instanceof Error ? err.message : String(err);
  if (message.toLowerCase().includes("forbidden")) {
    throw new AppError(GMAIL_FORBIDDEN_MSG, "FORBIDDEN", err);
  }
  throw err;
}

async function withGmail<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    rethrowGmailError(err);
  }
}

class GmailService {
  private async gmail(tenantId: string) {
    await ensureOAuthAccessToken(tenantId, "gmail");
    return withCorsairTenant(tenantId).gmail.api;
  }
  private async listByLabels(
    tenantId: string,
    input: ListMessagesPaginationModelType,
    labelIds: string[],
  ): Promise<ListMessagesOutputModelType> {
    return withGmail(async () => {
      const gmail = await this.gmail(tenantId);
      const list = await gmail.messages.list({
        labelIds,
        maxResults: input.maxResults,
        pageToken: input.pageToken,
        q: input.q,
      });
      const ids = (list.messages ?? []).map((m) => m.id).filter(Boolean) as string[];
      const messages = await Promise.all(
        ids.map(async (id) => {
          const msg = (await gmail.messages.get({
            id,
            // Rows need headers and the snippet, not the body and its images. The plugin sends
            // `metadataHeaders` in a form Gmail ignores, so ask for all headers.
            format: "metadata",
          })) as GmailMessage;
          return this.toSummary(msg);
        }),
      );
      return { messages, nextPageToken: list.nextPageToken };
    });
  }

  async listInbox(
    tenantId: string,
    input: ListInboxInputModelType,
  ): Promise<ListInboxOutputModelType> {
    return this.listByLabels(tenantId, input, ["INBOX"]);
  }
  async listSent(
    tenantId: string,
    input: ListSentInputModelType,
  ): Promise<ListMessagesOutputModelType> {
    return this.listByLabels(tenantId, input, ["SENT"]);
  }
  async getMessage(
    tenantId: string,
    input: GetMessageInputModelType,
  ): Promise<GmailMessageDetailType> {
    return withGmail(async () => {
      const msg = (await (await this.gmail(tenantId)).messages.get({
        id: input.id,
        format: "full",
      })) as GmailMessage;

      return this.toDetail(msg);
    });
  }

  /** Every message in a conversation, oldest first. */
  async getThread(tenantId: string, input: GetThreadInputModelType): Promise<MailThread> {
    return withGmail(async () => {
      const thread = await (await this.gmail(tenantId)).threads.get({
        id: input.id,
        format: "full",
      });
      const messages = (thread.messages ?? []) as GmailMessage[];
      return {
        id: input.id,
        historyId: thread.historyId ?? null,
        messages: messages
          .map((msg) => this.toDetail(msg))
          .filter((msg) => !msg.draft && (input.includeTrash || !msg.trashed)),
      };
    });
  }

  /** Conversations matching a search, newest first. `historyId` tells whether one changed. */
  async listThreads(
    tenantId: string,
    input: { q: string; maxResults: number },
  ): Promise<{ id: string; historyId: string | null }[]> {
    return withGmail(async () => {
      const list = await (await this.gmail(tenantId)).threads.list(input);
      return (list.threads ?? []).flatMap((thread) =>
        thread.id ? [{ id: thread.id, historyId: thread.historyId ?? null }] : [],
      );
    });
  }

  /** Full messages matching a search, for answering questions about them. */
  async searchMessages(
    tenantId: string,
    input: { q: string; maxResults: number },
  ): Promise<GmailMessageDetailType[]> {
    return withGmail(async () => {
      const gmail = await this.gmail(tenantId);
      const list = await gmail.messages.list(input);
      const ids = (list.messages ?? []).flatMap((m) => (m.id ? [m.id] : []));
      return Promise.all(
        ids.map(async (id) =>
          this.toDetail((await gmail.messages.get({ id, format: "full" })) as GmailMessage),
        ),
      );
    });
  }

  async listMessageIds(
    tenantId: string,
    input: { q: string; maxResults: number },
  ): Promise<{ ids: string[]; more: boolean }> {
    return withGmail(async () => {
      const list = await (await this.gmail(tenantId)).messages.list(input);
      return {
        ids: (list.messages ?? []).flatMap((m) => (m.id ? [m.id] : [])),
        more: Boolean(list.nextPageToken),
      };
    });
  }

  async modifyMessages(
    tenantId: string,
    input: { ids: string[]; addLabelIds?: string[]; removeLabelIds?: string[] },
  ): Promise<void> {
    if (input.ids.length === 0) return;
    await withGmail(async () => (await this.gmail(tenantId)).messages.batchModify(input));
  }

  /** The id of a label by name, creating the label the first time. */
  async ensureLabel(tenantId: string, name: string): Promise<string> {
    return withGmail(async () => {
      const gmail = await this.gmail(tenantId);
      const existing = (await gmail.labels.list({})).labels?.find(
        (label) => label.name?.toLowerCase() === name.toLowerCase(),
      );
      if (existing?.id) return existing.id;
      const created = await gmail.labels.create({ label: { name } });
      if (!created.id) throw new AppError("Gmail didn’t create the label.", "INTERNAL_SERVER_ERROR");
      return created.id;
    });
  }

  private toDetail(msg: GmailMessage): GmailMessageDetailType {
    const { text, html } = this.extractBody(msg.payload);
    const attachments = this.attachmentParts(msg.payload);
    return {
      ...this.toSummary(msg),
      cc: this.header(msg, "Cc"),
      replyTo: this.header(msg, "Reply-To"),
      messageIdHeader: this.header(msg, "Message-ID"),
      references: this.header(msg, "References"),
      attachmentNames: attachments.map((part) => part.filename!),
      attachments: attachments.map((part) => ({
        partId: part.partId ?? "",
        filename: part.filename!,
        mimeType: part.mimeType ?? "application/octet-stream",
        size: part.body?.size ?? 0,
      })),
      unsubscribe: this.unsubscribeMethod(msg)?.kind ?? null,
      bodyText: text,
      bodyHtml: html,
    };
  }

  /** Archiving in Gmail means removing the INBOX label; undo adds it back. */
  async archiveMessage(
    tenantId: string,
    input: ArchiveMessageInputModelType,
  ): Promise<GmailSuccessOutputModelType> {
    return withGmail(async () => {
      const gmail = await this.gmail(tenantId);
      await gmail.messages.modify({
        id: input.id,
        addLabelIds: input.archived ? [] : ["INBOX"],
        removeLabelIds: input.archived ? ["INBOX"] : [],
      });
      return { success: true };
    });
  }

  async sendMessage(
    tenantId: string,
    input: SendMessageRuntimeInputModelType,
  ): Promise<SendMessageOutputModelType> {
    return withGmail(async () => {
      const raw = buildRawMessage(input);
      const sent = (await (
        await this.gmail(tenantId)
      ).messages.send({ raw, threadId: input.threadId })) as GmailMessage;
      return { id: sent.id ?? "", threadId: sent.threadId ?? "" };
    });
  }

  private toSummary(msg: GmailMessage): GmailMessageSummaryType {
    const labelIds = msg.labelIds ?? [];
    return {
      id: msg.id ?? "",
      threadId: msg.threadId ?? "",
      snippet: msg.snippet ?? "",
      from: this.header(msg, "From"),
      to: this.header(msg, "To"),
      subject: this.header(msg, "Subject"),
      date: this.header(msg, "Date"),
      unread: labelIds.includes("UNREAD"),
      starred: labelIds.includes("STARRED"),
      important: labelIds.includes("IMPORTANT"),
      draft: labelIds.includes("DRAFT"),
      sent: labelIds.includes("SENT"),
      inInbox: labelIds.includes("INBOX"),
      trashed: labelIds.includes("TRASH"),
      labelIds,
    };
  }

  private header(msg: GmailMessage, name: string): string | null {
    const found = msg.payload?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase());
    return found?.value ?? null;
  }

  private extractBody(part?: MessagePart): { text: string | null; html: string | null } {
    let text: string | null = null;
    let html: string | null = null;

    const walk = (p?: MessagePart) => {
      if (!p) return;
      if (p.mimeType === "text/plain" && p.body?.data) {
        text ??= this.decodeBase64Url(p.body.data);
      } else if (p.mimeType === "text/html" && p.body?.data) {
        html ??= this.decodeBase64Url(p.body.data);
      }
      p.parts?.forEach(walk);
    };
    walk(part);
    return { text, html };
  }

  /** Real attachments only: inline images carry a Content-ID and already show in the body. */
  private attachmentParts(part?: MessagePart): MessagePart[] {
    if (!part) return [];
    const header = (name: string) =>
      part.headers?.find((h) => h.name?.toLowerCase() === name)?.value?.toLowerCase();
    // Outlook gives real attachments a Content-ID too, so believe the disposition when there is one.
    const disposition = header("content-disposition");
    const inline = disposition ? disposition.startsWith("inline") : Boolean(header("content-id"));
    const own = part.filename && !(inline && part.mimeType?.startsWith("image/")) ? [part] : [];
    return [...own, ...(part.parts ?? []).flatMap((child) => this.attachmentParts(child))];
  }

  private unsubscribeMethod(msg: GmailMessage): UnsubscribeMethod | null {
    return parseUnsubscribe(
      this.header(msg, "List-Unsubscribe"),
      this.header(msg, "List-Unsubscribe-Post"),
    );
  }

  /** One attached file, found by its place in the message. */
  async downloadAttachment(
    tenantId: string,
    input: { messageId: string; partId: string },
  ): Promise<SendAttachmentType> {
    const id = encodeURIComponent(input.messageId);
    const msg = await googleRequest<GmailMessage>(tenantId, "gmail", `/messages/${id}?format=full`);
    const part = this.attachmentParts(msg.payload).find((p) => p.partId === input.partId);
    if (!part) throw notFound("That attachment isn’t on the email any more.");
    const data = part.body?.attachmentId
      ? (
          await googleRequest<{ data?: string }>(
            tenantId,
            "gmail",
            `/messages/${id}/attachments/${encodeURIComponent(part.body.attachmentId)}`,
          )
        ).data
      : part.body?.data;
    return {
      filename: part.filename!,
      mimeType: part.mimeType ?? "application/octet-stream",
      content: Buffer.from(data ?? "", "base64url"),
    };
  }

  /** Save an email as a draft. Uses the upload endpoint, because the plain one stops at 5 MB. */
  async createDraft(tenantId: string, input: SendMessageRuntimeInputModelType): Promise<string> {
    const boundary = `orion_${randomUUID()}`;
    const body = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify({ message: { threadId: input.threadId } }),
      `--${boundary}`,
      "Content-Type: message/rfc822",
      "",
      buildMessage(input),
      `--${boundary}--`,
      "",
    ].join("\r\n");
    const draft = await googleRequest<{ id?: string }>(
      tenantId,
      "gmail",
      "https://gmail.googleapis.com/upload/gmail/v1/users/me/drafts?uploadType=multipart",
      { method: "POST", body, contentType: `multipart/related; boundary=${boundary}` },
    );
    if (!draft.id) throw new AppError("Gmail didn’t save the email.", "INTERNAL_SERVER_ERROR");
    return draft.id;
  }

  /** Send a saved draft. Gmail removes it as it sends, so doing this twice can't send two emails. */
  async sendDraft(tenantId: string, draftId: string): Promise<void> {
    await googleRequest(tenantId, "gmail", "/drafts/send", { method: "POST", json: { id: draftId } });
  }

  async deleteDraft(tenantId: string, draftId: string): Promise<void> {
    await googleRequest(tenantId, "gmail", `/drafts/${encodeURIComponent(draftId)}`, {
      method: "DELETE",
    });
  }

  async modifyThread(
    tenantId: string,
    threadId: string,
    labels: { addLabelIds?: string[]; removeLabelIds?: string[] },
  ): Promise<void> {
    await googleRequest(tenantId, "gmail", `/threads/${encodeURIComponent(threadId)}/modify`, {
      method: "POST",
      json: labels,
    });
  }

  /** Leave a mailing list. Returns a link when only a web page can do it. */
  async unsubscribe(tenantId: string, messageId: string): Promise<{ link: string | null }> {
    const msg = await googleRequest<GmailMessage>(
      tenantId,
      "gmail",
      `/messages/${encodeURIComponent(messageId)}?format=metadata`,
    );
    const method = this.unsubscribeMethod(msg);
    if (!method) throw badRequest("This sender doesn’t offer a way to unsubscribe.");
    if (method.kind !== "email") {
      const done = method.kind === "one_click" && (await postOneClick(method.url));
      return { link: done ? null : method.url };
    }
    await this.sendMessage(tenantId, {
      to: method.to,
      subject: method.subject,
      body: method.body,
    });
    return { link: null };
  }

  /** Archive what one sender has in the inbox. Returns how many emails moved. */
  async archiveSender(tenantId: string, email: string): Promise<number> {
    const { ids } = await this.listMessageIds(tenantId, {
      q: `in:inbox from:${email}`,
      maxResults: 500,
    });
    await this.modifyMessages(tenantId, { ids, removeLabelIds: ["INBOX"] });
    return ids.length;
  }

  private decodeBase64Url(data: string): string {
    return Buffer.from(data, "base64url").toString("utf8");
  }

  async listSentContacts(
    tenantId: string,
    input: ListSentContactsInputModelType,
  ): Promise<ListSentContactsOutputModelType> {
    const gmail = await this.gmail(tenantId);

    const list = await gmail.messages.list({
      labelIds: ["SENT"],
      maxResults: input.maxMessages,
    });

    const ids = (list.messages ?? []).map((m) => m.id).filter((id): id is string => !!id);

    const messages = await Promise.all(
      ids.map(
        (id) =>
          gmail.messages.get({
            id,
            format: "metadata",
          }) as Promise<GmailMessage>,
      ),
    );

    const byEmail = new Map<string, ContactSuggestionModelType>();

    for (const msg of messages) {
      for (const headerName of ["To", "Cc", "Bcc"] as const) {
        const value = this.header(msg, headerName);
        if (!value) continue;
        for (const { email, name } of this.parseAddresses(value)) {
          const key = email.toLowerCase();
          const existing = byEmail.get(key);
          if (existing) {
            existing.frequency += 1;
            if (!existing.name && name) existing.name = name;
          } else {
            byEmail.set(key, { email, name: name ?? null, frequency: 1 });
          }
        }
      }
    }

    let contacts = [...byEmail.values()];

    if (input.q) {
      const q = input.q.toLowerCase();
      contacts = contacts.filter(
        (c) => c.email.toLowerCase().includes(q) || (c.name?.toLowerCase().includes(q) ?? false),
      );
    }

    contacts.sort((a, b) => b.frequency - a.frequency);

    return { contacts: contacts.slice(0, input.limit) };
  }

  private parseAddresses(headerValue: string): { email: string; name: string | null }[] {
    const results: { email: string; name: string | null }[] = [];

    // Good enough for typical headers: split on commas, then pull "Name <email>".
    for (const part of headerValue.split(",")) {
      const segment = part.trim();
      if (!segment) continue;

      const angle = segment.match(/^(.*)<([^>]+)>$/);
      if (angle) {
        const name = angle[1]?.trim().replace(/^"|"$/g, "") || null;
        results.push({ email: angle[2]?.trim() ?? "", name });
      } else if (segment.includes("@")) {
        results.push({ email: segment, name: null });
      }
    }

    return results;
  }
  async listDrafts(
    tenantId: string,
    input: ListDraftsInputModelType,
  ): Promise<ListMessagesOutputModelType> {
    const gmail = await this.gmail(tenantId);

    const list = await gmail.drafts.list({
      maxResults: input.maxResults,
      pageToken: input.pageToken,
      q: input.q,
    });

    const drafts = list.drafts ?? [];
    const messages = await Promise.all(
      drafts.map(async (d) => {
        const full = await gmail.drafts.get({ id: d.id!, format: "metadata" });
        const msg = full.message as GmailMessage;
        return this.toSummary({ ...msg, id: d.id! }); // draft id for delete/update
      }),
    );

    return { messages, nextPageToken: list.nextPageToken };
  }
  async deleteMessage(
    tenantId: string,
    input: DeleteMessageInputModelType,
  ): Promise<DeleteMessageOutputModelType> {
    const gmail = await this.gmail(tenantId);

    if (input.isDraft) {
      await gmail.drafts.delete({ id: input.id });
      return { success: true };
    }

    if (input.permanent) {
      await gmail.messages.delete({ id: input.id });
    } else {
      await gmail.messages.trash({ id: input.id });
    }

    return { success: true };
  }

  async markMessageRead(
    tenantId: string,
    input: MarkMessageReadInputModelType,
  ): Promise<MarkMessageReadOutputModelType> {
    const gmail = await this.gmail(tenantId);

    await gmail.messages.modify({
      id: input.id,
      addLabelIds: input.read ? [] : ["UNREAD"],
      removeLabelIds: input.read ? ["UNREAD"] : [],
    });

    return { success: true };
  }
  async listTrash(
    tenantId: string,
    input: ListTrashInputModelType,
  ): Promise<ListMessagesOutputModelType> {
    return this.listByLabels(tenantId, input, ["TRASH"]);
  }
  private restoredLocation(summary: GmailMessageSummaryType): "inbox" | "sent" | "draft" | "other" {
    if (summary.draft) return "draft";
    if (summary.inInbox) return "inbox";
    if (summary.sent) return "sent";
    return "other";
  }

  async restoreMessage(
    tenantId: string,
    input: RestoreMessageInputModelType,
  ): Promise<RestoreMessageOutputModelType> {
    const gmail = await this.gmail(tenantId);

    // Removes TRASH; Gmail restores to original folder from remaining labels
    await gmail.messages.untrash({ id: input.id });

    const msg = (await gmail.messages.get({
      id: input.id,
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    })) as GmailMessage;

    const summary = this.toSummary(msg);

    return {
      success: true,
      restoredTo: this.restoredLocation(summary),
    };
  }
  async getDraft(tenantId: string, input: GetDraftInputModelType): Promise<GmailDraftDetailType> {
    const gmail = await this.gmail(tenantId);

    const draft = await gmail.drafts.get({ id: input.id, format: "full" });
    const msg = draft.message as GmailMessage;

    return {
      ...this.toDetail({ ...msg, id: input.id }),
      draftId: input.id,
      messageId: msg.id,
    };
  }
  async listLabels(tenantId: string): Promise<ListLabelsOutputModelType> {
    return withGmail(async () => {
      const gmail = await this.gmail(tenantId);
      const res = await gmail.labels.list({});

      const labels = await Promise.all(
        (res.labels ?? []).map(async (l) => {
          if (!l.id) {
            return {
              id: "",
              name: l.name ?? "",
              type: l.type ?? null,
              messagesTotal: null,
              messagesUnread: null,
            };
          }

          const full = await gmail.labels.get({ id: l.id });
          return {
            id: full.id ?? l.id,
            name: full.name ?? l.name ?? "",
            type: full.type ?? l.type ?? null,
            messagesTotal: full.messagesTotal ?? null,
            messagesUnread: full.messagesUnread ?? null,
          };
        }),
      );

      return { labels };
    });
  }

  async listByLabel(
    tenantId: string,
    input: ListByLabelInputModelType,
  ): Promise<ListMessagesOutputModelType> {
    const { labelId, ...pagination } = input;
    return this.listByLabels(tenantId, pagination, [labelId]);
  }
  CATEGORY_QUERY: Record<
    ListByCategoryInputModelType["category"],
    { labelIds?: string[]; q: string }
  > = {
    primary_unread: {
      labelIds: ["INBOX"],
      q: "category:primary is:unread",
    },
    promotions: {
      labelIds: ["INBOX"],
      q: "category:promotions",
    },
    social: {
      labelIds: ["INBOX"],
      q: "category:social",
    },
    updates: {
      labelIds: ["INBOX"],
      q: "category:updates",
    },
    subscriptions: {
      // no CATEGORY_SUBSCRIPTIONS — approximate with forums / unsubscribe signals
      labelIds: ["INBOX"],
      q: 'category:forums OR unsubscribe OR list-id OR "manage subscription"',
    },
  };

  async listByCategory(tenantId: string, input: ListByCategoryInputModelType) {
    const { category, q: userQ, ...pagination } = input;
    const cfg = this.CATEGORY_QUERY[category];
    const q = [cfg.q, userQ].filter(Boolean).join(" ");
    return this.listByLabels(tenantId, { ...pagination, q }, cfg.labelIds ?? []);
  }
}

export default GmailService;
