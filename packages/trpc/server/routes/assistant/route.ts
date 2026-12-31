import { z } from "zod";
import {
  askInputModel,
  askOutputModel,
  briefModel,
  briefSummaryModel,
  dayInputModel,
  deleteRuleInputModel,
  draftInputModel,
  draftOutputModel,
  markDoneInputModel,
  meetingPrepModel,
  okModel,
  planRuleInputModel,
  prepInputModel,
  ruleModel,
  rulePreviewModel,
  saveRuleInputModel,
  syncOutputModel,
  threadIdInputModel,
  threadInsightModel,
  toggleRuleInputModel,
  triageListInputModel,
  triageListOutputModel,
} from "@repo/services/model";
import { assistantService } from "../../services";
import {
  assistantProcedure,
  accountProcedure,
  accountMutation,
  router,
  userAssistantRateLimit,
} from "../../trpc";

/**
 * What Orion does before you ask. Everything here reads or suggests, except rules, which only
 * make changes that can be undone in Gmail. Nothing here sends email.
 */
export const assistantRouter = router({
  sync: assistantProcedure
    .output(syncOutputModel)
    .mutation(({ ctx }) => assistantService.sync(ctx.account)),
  prepareDrafts: assistantProcedure
    .output(z.object({ written: z.number().int() }))
    .mutation(({ ctx }) => assistantService.prepareDrafts(ctx.account)),

  triage: accountProcedure
    .input(triageListInputModel)
    .output(triageListOutputModel)
    .query(({ ctx, input }) => assistantService.list(ctx.account, input)),
  thread: accountProcedure
    .input(threadIdInputModel)
    .output(threadInsightModel.nullable())
    .query(({ ctx, input }) => assistantService.insight(ctx.account, input)),
  markDone: accountMutation
    .input(markDoneInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => assistantService.markDone(ctx.account, input)),
  draft: assistantProcedure
    .input(draftInputModel)
    .output(draftOutputModel)
    .mutation(({ ctx, input }) => assistantService.draft(ctx.account, input)),

  brief: accountProcedure
    .input(dayInputModel)
    .output(briefModel)
    .query(({ ctx, input }) => assistantService.brief(ctx.account, input)),
  briefSummary: accountProcedure
    .use(userAssistantRateLimit)
    .input(dayInputModel)
    .output(briefSummaryModel)
    .query(({ ctx, input }) => assistantService.briefSummary(ctx.account, input)),

  prepareMeeting: assistantProcedure
    .input(prepInputModel)
    .output(meetingPrepModel)
    .mutation(({ ctx, input }) => assistantService.prepareMeeting(ctx.account, input)),
  ask: assistantProcedure
    .input(askInputModel)
    .output(askOutputModel)
    .mutation(({ ctx, input }) => assistantService.ask(ctx.account, input)),

  rules: accountProcedure
    .output(z.array(ruleModel))
    .query(({ ctx }) => assistantService.listRules(ctx.account)),
  planRule: assistantProcedure
    .input(planRuleInputModel)
    .output(rulePreviewModel)
    .mutation(({ ctx, input }) => assistantService.planRule(ctx.account, input)),
  saveRule: accountMutation
    .input(saveRuleInputModel)
    .output(ruleModel)
    .mutation(({ ctx, input }) => assistantService.saveRule(ctx.account, input)),
  toggleRule: accountMutation
    .input(toggleRuleInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => assistantService.toggleRule(ctx.account, input)),
  deleteRule: accountMutation
    .input(deleteRuleInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => assistantService.deleteRule(ctx.account, input)),
});
