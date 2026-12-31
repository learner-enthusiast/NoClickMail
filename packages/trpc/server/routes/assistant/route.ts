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
  authenticatedProcedure,
  csrfProtectedProcedure,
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
    .mutation(({ ctx }) => assistantService.sync(ctx.user)),
  prepareDrafts: assistantProcedure
    .output(z.object({ written: z.number().int() }))
    .mutation(({ ctx }) => assistantService.prepareDrafts(ctx.user)),

  triage: authenticatedProcedure
    .input(triageListInputModel)
    .output(triageListOutputModel)
    .query(({ ctx, input }) => assistantService.list(ctx.user, input)),
  thread: authenticatedProcedure
    .input(threadIdInputModel)
    .output(threadInsightModel.nullable())
    .query(({ ctx, input }) => assistantService.insight(ctx.user, input)),
  markDone: csrfProtectedProcedure
    .input(markDoneInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => assistantService.markDone(ctx.user, input)),
  draft: assistantProcedure
    .input(draftInputModel)
    .output(draftOutputModel)
    .mutation(({ ctx, input }) => assistantService.draft(ctx.user, input)),

  brief: authenticatedProcedure
    .input(dayInputModel)
    .output(briefModel)
    .query(({ ctx, input }) => assistantService.brief(ctx.user, input)),
  briefSummary: authenticatedProcedure
    .use(userAssistantRateLimit)
    .input(dayInputModel)
    .output(briefSummaryModel)
    .query(({ ctx, input }) => assistantService.briefSummary(ctx.user, input)),

  prepareMeeting: assistantProcedure
    .input(prepInputModel)
    .output(meetingPrepModel)
    .mutation(({ ctx, input }) => assistantService.prepareMeeting(ctx.user, input)),
  ask: assistantProcedure
    .input(askInputModel)
    .output(askOutputModel)
    .mutation(({ ctx, input }) => assistantService.ask(ctx.user, input)),

  rules: authenticatedProcedure
    .output(z.array(ruleModel))
    .query(({ ctx }) => assistantService.listRules(ctx.user)),
  planRule: assistantProcedure
    .input(planRuleInputModel)
    .output(rulePreviewModel)
    .mutation(({ ctx, input }) => assistantService.planRule(ctx.user, input)),
  saveRule: csrfProtectedProcedure
    .input(saveRuleInputModel)
    .output(ruleModel)
    .mutation(({ ctx, input }) => assistantService.saveRule(ctx.user, input)),
  toggleRule: csrfProtectedProcedure
    .input(toggleRuleInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => assistantService.toggleRule(ctx.user, input)),
  deleteRule: csrfProtectedProcedure
    .input(deleteRuleInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => assistantService.deleteRule(ctx.user, input)),
});
