import { z } from "zod";
import { gmailMessageSummaryModel } from "@repo/gmail/model";
import { calendarEventModel } from "@repo/calendar/model";

export const triageCategoryModel = z.enum(["needs_reply", "waiting", "fyi", "noise"]);
export type TriageCategoryType = z.infer<typeof triageCategoryModel>;

export const triageItemModel = gmailMessageSummaryModel.extend({
  category: triageCategoryModel.or(z.literal("none")),
  reason: z.string(),
  commitment: z.string().nullable(),
  dueAt: z.string().nullable(),
  hasDraft: z.boolean(),
});
export type TriageItemType = z.infer<typeof triageItemModel>;

export const syncOutputModel = z.object({
  sorted: z.number().int(),
  /** Conversations still to sort. Call again until this reaches 0. */
  remaining: z.number().int(),
  rulesApplied: z.number().int(),
});
export type SyncOutputType = z.infer<typeof syncOutputModel>;

export const triageListInputModel = z.object({ category: triageCategoryModel });
export const triageListOutputModel = z.object({
  messages: z.array(triageItemModel),
  counts: z.record(triageCategoryModel, z.number().int()),
});
export type TriageListOutputType = z.infer<typeof triageListOutputModel>;

export const threadIdInputModel = z.object({ threadId: z.string().min(1).max(200) });
export const threadInsightModel = z.object({
  category: triageItemModel.shape.category,
  reason: z.string(),
  commitment: z.string().nullable(),
  dueAt: z.string().nullable(),
  draft: z.string().nullable(),
  messageId: z.string(),
});
export type ThreadInsightType = z.infer<typeof threadInsightModel>;

export const draftInputModel = threadIdInputModel.extend({
  instruction: z.string().trim().max(500).optional().describe("How to change or write the reply"),
  /** Write a new one even if a draft is saved. */
  fresh: z.boolean().default(false),
});
export type DraftInputType = z.infer<typeof draftInputModel>;
export const draftOutputModel = z.object({ draft: z.string(), messageId: z.string() });

export const markDoneInputModel = threadIdInputModel.extend({ done: z.boolean().default(true) });

export const dayInputModel = z.object({
  /** The user's own day, since the server does not know their time zone. */
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
});
export type DayInputType = z.infer<typeof dayInputModel>;

export const briefModel = z.object({
  /** Null when Calendar is not connected. */
  meetings: z.array(calendarEventModel).nullable(),
  needsReply: z.array(triageItemModel),
  followUps: z.array(triageItemModel),
  counts: z.record(triageCategoryModel, z.number().int()),
});
export type BriefType = z.infer<typeof briefModel>;
export const briefSummaryModel = z.object({ text: z.string() });

export const prepInputModel = z.object({
  eventId: z.string().min(1),
  fresh: z.boolean().default(false),
});
export type PrepInputType = z.infer<typeof prepInputModel>;
export const meetingPrepModel = z.object({
  summary: z.string(),
  people: z.array(z.object({ email: z.string(), note: z.string() })),
  openQuestions: z.array(z.string()),
  sources: z.array(gmailMessageSummaryModel),
});
export type MeetingPrepType = z.infer<typeof meetingPrepModel>;

export const askInputModel = z.object({ question: z.string().trim().min(3).max(500) });
export const askOutputModel = z.object({
  answer: z.string(),
  found: z.boolean(),
  sources: z.array(gmailMessageSummaryModel),
  searched: z.array(z.string()),
});
export type AskOutputType = z.infer<typeof askOutputModel>;

/** Only actions that can be undone in Gmail. Rules never delete or send. */
export const ruleActionModel = z.enum(["archive", "mark_read", "star", "label"]);
export type RuleActionType = z.infer<typeof ruleActionModel>;

const ruleFields = z.object({
  description: z.string().trim().min(3).max(300),
  query: z.string().trim().min(3).max(500),
  action: ruleActionModel,
  labelName: z.string().trim().min(1).max(100).nullable(),
});
const needsLabel = (rule: { action: RuleActionType; labelName: string | null }) =>
  rule.action !== "label" || Boolean(rule.labelName);

export const planRuleInputModel = z.object({ description: ruleFields.shape.description });
export const rulePreviewModel = ruleFields.extend({
  matchCount: z.number().int(),
  /** True when more emails match than were counted. */
  more: z.boolean(),
  samples: z.array(gmailMessageSummaryModel),
});
export type RulePreviewType = z.infer<typeof rulePreviewModel>;
export const saveRuleInputModel = ruleFields.refine(needsLabel, "Name the label to add.");
export type RuleFieldsType = z.infer<typeof ruleFields>;

export const ruleModel = ruleFields.extend({
  id: z.string(),
  enabled: z.boolean(),
  lastRunAt: z.string().nullable(),
  lastError: z.string().nullable(),
  affectedCount: z.number().int(),
});
export type RuleType = z.infer<typeof ruleModel>;
export const toggleRuleInputModel = z.object({ id: z.uuid(), enabled: z.boolean() });
export const deleteRuleInputModel = z.object({ id: z.uuid() });
export const okModel = z.object({ success: z.boolean() });
