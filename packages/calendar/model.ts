import { z } from "zod";

/** GET /calendar/events */
export const listEventsInputModel = z.object({
  calendarId: z.string().default("primary"),
  timeMin: z.string().optional().describe("RFC3339 lower bound (inclusive)"),
  timeMax: z.string().optional().describe("RFC3339 upper bound (exclusive)"),
  maxResults: z.number().int().min(1).max(250).default(20),
  pageToken: z.string().optional(),
  q: z.string().optional(),
  singleEvents: z.boolean().default(true),
  orderBy: z.enum(["startTime", "updated"]).default("startTime"),
});
export type ListEventsInputModelType = z.infer<typeof listEventsInputModel>;

export const calendarEventModel = z.object({
  id: z.string(),
  status: z.string().nullable(),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  start: z.string().nullable(),
  end: z.string().nullable(),
  allDay: z.boolean(),
  htmlLink: z.string().nullable(),
  attendees: z.array(z.string()),
  guests: z.array(
    z.object({
      email: z.string(),
      name: z.string().nullable(),
      response: z.enum(["needsAction", "declined", "tentative", "accepted"]),
      organizer: z.boolean(),
      self: z.boolean(),
    }),
  ),
  /** Your address on this event, if you are listed as a guest. */
  selfEmail: z.string().nullable(),
  videoLink: z.string().nullable(),
  colorId: z.string().nullable(),
  /** Set on one day of a repeating event: the id of the whole series. */
  recurringEventId: z.string().nullable(),
  canEdit: z.boolean(),
});
export type CalendarEventModelType = z.infer<typeof calendarEventModel>;

export const listEventsOutputModel = z.object({
  events: z.array(calendarEventModel),
  nextPageToken: z.string().optional(),
});
export type ListEventsOutputModelType = z.infer<typeof listEventsOutputModel>;

/** GET /calendar/event */
export const getEventInputModel = z.object({
  calendarId: z.string().default("primary"),
  id: z.string().describe("Calendar event id"),
});
export type GetEventInputModelType = z.infer<typeof getEventInputModel>;

/** POST /calendar/event */
export const createEventInputModel = z.object({
  calendarId: z.string().default("primary"),
  summary: z.string(),
  description: z.string().optional(),
  location: z.string().optional(),
  start: z.string().describe("RFC3339 dateTime, e.g. 2026-06-20T10:00:00+05:30"),
  end: z.string().describe("RFC3339 dateTime"),
  attendees: z.array(z.email()).max(100).optional(),
  allDay: z.boolean().default(false).describe("Use only the date part of start and end"),
  timeZone: z.string().optional().describe("IANA time zone, needed for repeating events"),
  recurrence: z
    .array(z.string().regex(/^RRULE:[A-Z0-9=;,]+$/))
    .max(1)
    .optional()
    .describe("e.g. RRULE:FREQ=WEEKLY"),
  colorId: z.string().optional(),
  addMeet: z.boolean().default(false).describe("Create a Google Meet link"),
  notifyGuests: z.boolean().default(false),
});
export type CreateEventInputModelType = z.infer<typeof createEventInputModel>;

/** PATCH /calendar/event: fields left out keep their value */
export const updateEventInputModel = z.object({
  calendarId: z.string().default("primary"),
  id: z.string().describe("Calendar event id"),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  start: z.string().optional().describe("Send together with end"),
  end: z.string().optional(),
  allDay: z.boolean().optional(),
  attendees: z.array(z.email()).max(100).optional().describe("The full guest list"),
  colorId: z.string().nullable().optional(),
  addMeet: z.boolean().optional(),
  notifyGuests: z.boolean().default(false),
});
export type UpdateEventInputModelType = z.infer<typeof updateEventInputModel>;

/** POST /calendar/event/respond */
export const respondToEventInputModel = z.object({
  calendarId: z.string().default("primary"),
  id: z.string(),
  response: z.enum(["accepted", "tentative", "declined"]),
});
export type RespondToEventInputModelType = z.infer<typeof respondToEventInputModel>;

export const createEventOutputModel = z.object({
  id: z.string(),
  htmlLink: z.string().nullable(),
});
export type CreateEventOutputModelType = z.infer<typeof createEventOutputModel>;

export const deleteEventInputModel = getEventInputModel.extend({
  notifyGuests: z.boolean().default(false),
});
export type DeleteEventInputModelType = z.infer<typeof deleteEventInputModel>;
export const deleteEventOutputModel = z.object({ success: z.boolean() });
export type DeleteEventOutputModelType = z.infer<typeof deleteEventOutputModel>;

/** Webhook events (Calendar push) */
export const calendarEventTypeModel = z.enum(["eventCreated", "eventUpdated", "eventDeleted"]);
export const calendarChangeEventModel = z.object({
  type: calendarEventTypeModel,
  calendarId: z.string().optional(),
  eventId: z.string().optional(),
});
export type CalendarChangeEventModelType = z.infer<typeof calendarChangeEventModel>;
