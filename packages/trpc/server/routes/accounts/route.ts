import { z } from "zod";
import {
  accountModel,
  bookingSettingsInputModel,
  bookingSlugInputModel,
  bookInputModel,
  cancelLaterInputModel,
  deleteUserInputModel,
  deleteUserOutputModel,
  googlePluginModel,
  laterIdInputModel,
  laterItemModel,
  okModel,
  publicBookingModel,
  sendLaterInputModel,
  snoozeInputModel,
} from "@repo/services/model";
import { clearAllSessionCookies } from "../../cookie";
import { accountService, bookingService, laterService } from "../../services";
import {
  accountMutation,
  accountProcedure,
  authenticatedProcedure,
  csrfProtectedProcedure,
  publicProcedure,
  router,
  visitorRateLimit,
  visitorWriteRateLimit,
} from "../../trpc";

/** The Google accounts a person uses, and leaving. */
export const accountsRouter = router({
  // Not an accountProcedure: this is how the app finds out that the chosen account is gone.
  list: authenticatedProcedure
    .output(z.array(accountModel))
    .query(({ ctx }) => accountService.list(ctx.user)),
  disconnect: accountMutation
    .input(z.object({ plugin: googlePluginModel }))
    .output(okModel)
    .mutation(async ({ ctx, input }) => {
      await accountService.disconnect(ctx.account, input.plugin);
      return { success: true };
    }),
  /** Remove the added account that is open now. */
  remove: accountMutation.output(okModel).mutation(async ({ ctx }) => {
    await accountService.unlink(ctx.user, ctx.account);
    return { success: true };
  }),
  deleteUser: csrfProtectedProcedure
    .input(deleteUserInputModel)
    .output(deleteUserOutputModel)
    .mutation(async ({ ctx, input }) => {
      const result = await accountService.deleteUser(ctx.user, input.confirmEmail);
      clearAllSessionCookies(ctx);
      return result;
    }),
});

/** Emails to send later, and emails to come back later. */
export const laterRouter = router({
  list: accountProcedure
    .output(z.array(laterItemModel))
    .query(({ ctx }) => laterService.list(ctx.account)),
  send: accountMutation
    .input(sendLaterInputModel)
    .output(laterItemModel)
    .mutation(({ ctx, input }) => laterService.send(ctx.user, ctx.account, input)),
  snooze: accountMutation
    .input(snoozeInputModel)
    .output(laterItemModel)
    .mutation(({ ctx, input }) => laterService.snooze(ctx.user, ctx.account, input)),
  cancel: accountMutation
    .input(cancelLaterInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => laterService.cancel(ctx.account, input)),
  runNow: accountMutation
    .input(laterIdInputModel)
    .output(okModel)
    .mutation(({ ctx, input }) => laterService.runNow(ctx.account, input.id)),
});

export const bookingRouter = router({
  settings: accountProcedure
    .output(bookingSettingsInputModel.nullable())
    .query(({ ctx }) => bookingService.settings(ctx.account)),
  save: accountMutation
    .input(bookingSettingsInputModel)
    .output(bookingSettingsInputModel)
    .mutation(({ ctx, input }) => bookingService.save(ctx.user, ctx.account, input)),

  // Used by people without an account, from the link they were given.
  page: publicProcedure
    .use(visitorRateLimit)
    .input(bookingSlugInputModel)
    .output(publicBookingModel)
    .query(({ input }) => bookingService.publicPage(input.slug)),
  book: publicProcedure
    .use(visitorWriteRateLimit)
    .input(bookInputModel)
    .output(okModel)
    .mutation(({ input }) => bookingService.book(input)),
});
