import { z } from "zod";
import { gmailService, laterService } from "../../services";
import {
  archiveMessageInputModel,
  deleteMessageInputModel,
  deleteMessageOutputModel,
  getDraftInputModel,
  getMessageInputModel,
  getThreadInputModel,
  gmailDraftDetailModel,
  gmailMessageDetailModel,
  gmailSuccessOutputModel,
  gmailThreadModel,
  listByCategoryInputModel,
  listByLabelInputModel,
  listDraftsInputModel,
  listInboxInputModel,
  listInboxOutputModel,
  listLabelsOutputModel,
  listMessagesOutputModel,
  listSentContactsInputModel,
  listSentContactsOutputModel,
  listSentInputModel,
  listTrashInputModel,
  markMessageReadInputModel,
  markMessageReadOutputModel,
  restoreMessageInputModel,
  restoreMessageOutputModel,
  sendMessageInputModel,
  sendMessageOutputModel,
} from "@repo/services/model";
import { accountProcedure, accountMutation, router } from "../../trpc";
import { generatePath } from "../../utils/path-generator";
import { zodUndefinedModel } from "../../schema";

const TAGS = ["Gmail"];
const getPath = generatePath("/gmail");

/**
 * Gmail tRPC routes — direct dashboard access via Corsair/Gmail API.
 *
 * Agent-initiated writes (send, draft, etc.) from chat go through the approval flow
 * (`/approval/:id`), not through blocking these routes.
 *
 * If you see "Forbidden", Gmail is disconnected or the OAuth token expired —
 * reconnect from Settings.
 */
export const gmailRouter = router({
  inbox: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/inbox"), tags: TAGS } })
    .input(listInboxInputModel)
    .output(listInboxOutputModel)
    .query(({ ctx, input }) => gmailService.listInbox(ctx.account, input)),

  message: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/message"), tags: TAGS } })
    .input(getMessageInputModel)
    .output(gmailMessageDetailModel)
    .query(({ ctx, input }) => gmailService.getMessage(ctx.account, input)),

  thread: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/thread"), tags: TAGS } })
    .input(getThreadInputModel)
    .output(gmailThreadModel)
    .query(({ ctx, input }) => gmailService.getThread(ctx.account, input)),

  archiveMessage: accountMutation
    .meta({ openapi: { method: "PATCH", path: getPath("/message/archive"), tags: TAGS } })
    .input(archiveMessageInputModel)
    .output(gmailSuccessOutputModel)
    .mutation(({ ctx, input }) => gmailService.archiveMessage(ctx.account, input)),

  send: accountMutation
    .meta({ openapi: { method: "POST", path: getPath("/send"), tags: TAGS } })
    .input(sendMessageInputModel)
    .output(sendMessageOutputModel)
    .mutation(({ ctx, input }) => gmailService.sendMessage(ctx.account, input)),
  sentContacts: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/sent-contacts"), tags: TAGS } })
    .input(listSentContactsInputModel)
    .output(listSentContactsOutputModel)
    .query(({ ctx, input }) => gmailService.listSentContacts(ctx.account, input)),
  listSentMessages: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/sent-messages"), tags: TAGS } })
    .input(listSentInputModel)
    .output(listMessagesOutputModel)
    .query(({ ctx, input }) => gmailService.listSent(ctx.account, input)),

  listDraftMessages: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/draft-messages"), tags: TAGS } })
    .input(listDraftsInputModel)
    .output(listMessagesOutputModel)
    .query(async ({ ctx, input }) => {
      const [drafts, later] = await Promise.all([
        gmailService.listDrafts(ctx.account, input),
        laterService.list(ctx.account),
      ]);
      // An email waiting to be sent is stored as a draft, but it belongs under Scheduled.
      const waiting = new Set(later.flatMap((i) => (i.status === "failed" ? [] : [i.draftId])));
      return { ...drafts, messages: drafts.messages.filter((m) => !waiting.has(m.id)) };
    }),

  attachment: accountProcedure
    .input(z.object({ messageId: z.string().max(64), partId: z.string().max(64) }))
    .output(z.object({ filename: z.string(), mimeType: z.string(), data: z.string() }))
    .query(async ({ ctx, input }) => {
      const { content, ...file } = await gmailService.downloadAttachment(ctx.account, input);
      return { ...file, data: content.toString("base64") };
    }),
  unsubscribe: accountMutation
    .input(z.object({ messageId: z.string().max(64) }))
    .output(z.object({ link: z.string().nullable() }))
    .mutation(({ ctx, input }) => gmailService.unsubscribe(ctx.account, input.messageId)),
  archiveSender: accountMutation
    .input(z.object({ email: z.email().max(255) }))
    .output(z.object({ archived: z.number().int() }))
    .mutation(async ({ ctx, input }) => ({
      archived: await gmailService.archiveSender(ctx.account, input.email),
    })),

  deleteMessage: accountMutation
    .meta({ openapi: { method: "DELETE", path: getPath("/message"), tags: TAGS } })
    .input(deleteMessageInputModel)
    .output(deleteMessageOutputModel)
    .mutation(({ ctx, input }) => gmailService.deleteMessage(ctx.account, input)),

  markMessageRead: accountMutation
    .meta({ openapi: { method: "PATCH", path: getPath("/message/read"), tags: TAGS } })
    .input(markMessageReadInputModel)
    .output(markMessageReadOutputModel)
    .mutation(({ ctx, input }) => gmailService.markMessageRead(ctx.account, input)),
  listTrash: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/trash"), tags: TAGS } })
    .input(listTrashInputModel)
    .output(listMessagesOutputModel)
    .query(({ ctx, input }) => gmailService.listTrash(ctx.account, input)),
  restoreMessage: accountMutation
    .meta({ openapi: { method: "PATCH", path: getPath("/message/restore"), tags: TAGS } })
    .input(restoreMessageInputModel)
    .output(restoreMessageOutputModel)
    .mutation(({ ctx, input }) => gmailService.restoreMessage(ctx.account, input)),
  getDraftMessage: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/draft"), tags: TAGS } })
    .input(getDraftInputModel)
    .output(gmailDraftDetailModel)
    .query(({ ctx, input }) => gmailService.getDraft(ctx.account, input)),
  listLabels: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/labels"), tags: TAGS } })
    .input(zodUndefinedModel) // or z.void() / empty object if that's your pattern
    .output(listLabelsOutputModel)
    .query(({ ctx }) => gmailService.listLabels(ctx.account)),

  listByLabel: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/label/messages"), tags: TAGS } })
    .input(listByLabelInputModel)
    .output(listMessagesOutputModel)
    .query(({ ctx, input }) => gmailService.listByLabel(ctx.account, input)),
  listByCategory: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/category"), tags: TAGS } })
    .input(listByCategoryInputModel)
    .output(listMessagesOutputModel)
    .query(({ ctx, input }) => gmailService.listByCategory(ctx.account, input)),
});
