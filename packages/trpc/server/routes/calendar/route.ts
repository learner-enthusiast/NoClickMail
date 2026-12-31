import { bookingService, calendarService } from "../../services";
import {
  calendarEventModel,
  createEventInputModel,
  createEventOutputModel,
  deleteEventInputModel,
  deleteEventOutputModel,
  getEventInputModel,
  listEventsInputModel,
  listEventsOutputModel,
  freeTimesInputModel,
  respondToEventInputModel,
  slotsModel,
  updateEventInputModel,
} from "@repo/services/model";
import { accountProcedure, accountMutation, router } from "../../trpc";
import { generatePath } from "../../utils/path-generator";

const TAGS = ["Calendar"];
const getPath = generatePath("/calendar");

export const calendarRouter = router({
  events: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/events"), tags: TAGS } })
    .input(listEventsInputModel)
    .output(listEventsOutputModel)
    .query(({ ctx, input }) => calendarService.listEvents(ctx.account, input)),

  event: accountProcedure
    .meta({ openapi: { method: "GET", path: getPath("/event"), tags: TAGS } })
    .input(getEventInputModel)
    .output(calendarEventModel)
    .query(({ ctx, input }) => calendarService.getEvent(ctx.account, input)),

  freeTimes: accountProcedure
    .input(freeTimesInputModel)
    .output(slotsModel)
    .query(({ ctx, input }) => bookingService.freeTimes(ctx.account, input)),

  createEvent: accountMutation
    .meta({ openapi: { method: "POST", path: getPath("/event"), tags: TAGS } })
    .input(createEventInputModel)
    .output(createEventOutputModel)
    .mutation(({ ctx, input }) => calendarService.createEvent(ctx.account, input)),

  updateEvent: accountMutation
    .meta({ openapi: { method: "PATCH", path: getPath("/event"), tags: TAGS } })
    .input(updateEventInputModel)
    .output(calendarEventModel)
    .mutation(({ ctx, input }) => calendarService.updateEvent(ctx.account, input)),

  respond: accountMutation
    .meta({ openapi: { method: "POST", path: getPath("/event/respond"), tags: TAGS } })
    .input(respondToEventInputModel)
    .output(calendarEventModel)
    .mutation(({ ctx, input }) => calendarService.respond(ctx.account, input)),

  deleteEvent: accountMutation
    .meta({ openapi: { method: "POST", path: getPath("/event/delete"), tags: TAGS } })
    .input(deleteEventInputModel)
    .output(deleteEventOutputModel)
    .mutation(({ ctx, input }) => calendarService.deleteEvent(ctx.account, input)),
});
