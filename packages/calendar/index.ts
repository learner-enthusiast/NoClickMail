import { randomUUID } from "node:crypto";
import { ensureOAuthAccessToken, googleRequest, withCorsairTenant } from "@repo/corsair";
import type {
  CalendarEventModelType,
  CreateEventInputModelType,
  CreateEventOutputModelType,
  DeleteEventInputModelType,
  DeleteEventOutputModelType,
  GetEventInputModelType,
  ListEventsInputModelType,
  ListEventsOutputModelType,
  RespondToEventInputModelType,
  UpdateEventInputModelType,
} from "./model";

type CalendarDate = { date?: string; dateTime?: string; timeZone?: string };
type Attendee = {
  email?: string;
  displayName?: string;
  self?: boolean;
  organizer?: boolean;
  resource?: boolean;
  responseStatus?: "needsAction" | "declined" | "tentative" | "accepted";
};
type CalendarEventRaw = {
  id?: string;
  status?: "confirmed" | "tentative" | "cancelled";
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  colorId?: string;
  recurringEventId?: string;
  start?: CalendarDate;
  end?: CalendarDate;
  attendees?: Attendee[];
  organizer?: { email?: string; self?: boolean };
  guestsCanModify?: boolean;
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
};

const meetRequest = () => ({
  createRequest: {
    requestId: randomUUID(),
    conferenceSolutionKey: { type: "hangoutsMeet" },
  },
});

/** All-day events use a plain date, timed ones a date with a time. Google rejects a mix. */
const toDate = (value: string, allDay: boolean) =>
  allDay ? { date: value.slice(0, 10) } : { dateTime: value };

class CalendarService {
  private async calendar(tenantId: string) {
    await ensureOAuthAccessToken(tenantId, "googlecalendar");
    return withCorsairTenant(tenantId).googlecalendar.api;
  }

  async listEvents(
    tenantId: string,
    input: ListEventsInputModelType,
  ): Promise<ListEventsOutputModelType> {
    const calendar = await this.calendar(tenantId);
    const res = await calendar.events.getMany({
      calendarId: input.calendarId,
      timeMin: input.timeMin,
      timeMax: input.timeMax,
      maxResults: input.maxResults,
      pageToken: input.pageToken,
      q: input.q,
      singleEvents: input.singleEvents,
      orderBy: input.orderBy,
    });

    const events = (res.items ?? []).map((e) => this.toEvent(e as CalendarEventRaw));
    return { events, nextPageToken: res.nextPageToken };
  }

  async getEvent(tenantId: string, input: GetEventInputModelType): Promise<CalendarEventModelType> {
    return this.toEvent(await this.getRaw(tenantId, input));
  }

  private async getRaw(tenantId: string, input: GetEventInputModelType): Promise<CalendarEventRaw> {
    return (await (await this.calendar(tenantId)).events.get({
      calendarId: input.calendarId,
      id: input.id,
    })) as CalendarEventRaw;
  }

  async createEvent(
    tenantId: string,
    input: CreateEventInputModelType,
  ): Promise<CreateEventOutputModelType> {
    const repeats = Boolean(input.recurrence?.length);
    const event = {
      summary: input.summary,
      description: input.description,
      location: input.location,
      // Google needs a time zone to repeat an event across clock changes.
      start: {
        ...toDate(input.start, input.allDay),
        ...(repeats && !input.allDay && { timeZone: input.timeZone }),
      },
      end: {
        ...toDate(input.end, input.allDay),
        ...(repeats && !input.allDay && { timeZone: input.timeZone }),
      },
      attendees: input.attendees?.map((email) => ({ email })),
      recurrence: input.recurrence,
      colorId: input.colorId,
      ...(input.addMeet && { conferenceData: meetRequest() }),
    };
    // The plugin leaves these settings out when it creates an event, and without them Google neither
    // emails the guests nor adds the video link.
    const settings = new URLSearchParams({
      conferenceDataVersion: "1",
      sendUpdates: input.notifyGuests ? "all" : "none",
    });
    const e = await googleRequest<CalendarEventRaw>(
      tenantId,
      "googlecalendar",
      `/calendars/${encodeURIComponent(input.calendarId)}/events?${settings}`,
      { method: "POST", json: event },
    );
    return { id: e.id ?? "", htmlLink: e.htmlLink ?? null };
  }

  /** Change the given fields and keep the rest. For a repeating event, changes that one day. */
  async updateEvent(
    tenantId: string,
    input: UpdateEventInputModelType,
  ): Promise<CalendarEventModelType> {
    // Google replaces the whole event on update, so start from everything it has now.
    const current = await this.getRaw(tenantId, input);
    const next: CalendarEventRaw = { ...current };
    if (input.summary !== undefined) next.summary = input.summary;
    if (input.description !== undefined) next.description = input.description;
    if (input.location !== undefined) next.location = input.location;
    if (input.colorId !== undefined) next.colorId = input.colorId ?? undefined;
    if (input.start && input.end) {
      const allDay = input.allDay ?? Boolean(current.start?.date);
      next.start = toDate(input.start, allDay);
      next.end = toDate(input.end, allDay);
    }
    if (input.attendees) {
      const known = new Map(current.attendees?.map((a) => [a.email?.toLowerCase(), a]));
      const kept = input.attendees.map((email) => known.get(email.toLowerCase()) ?? { email });
      // Your own entry and rooms aren't in the guest field, so removing guests must not drop them.
      const hidden = (current.attendees ?? []).filter((a) => (a.self || a.resource) && !kept.includes(a));
      next.attendees = [...hidden, ...kept];
    }
    const addMeet = input.addMeet && !current.conferenceData;
    const event = addMeet ? { ...next, conferenceData: meetRequest() } : next;
    return this.put(tenantId, input, event as CalendarEventRaw, input.notifyGuests);
  }

  async respond(
    tenantId: string,
    input: RespondToEventInputModelType,
  ): Promise<CalendarEventModelType> {
    const current = await this.getRaw(tenantId, input);
    return this.put(
      tenantId,
      input,
      {
        ...current,
        attendees: current.attendees?.map((a) =>
          a.self ? { ...a, responseStatus: input.response } : a,
        ),
      },
      true,
    );
  }

  private async put(
    tenantId: string,
    target: { calendarId: string; id: string },
    event: CalendarEventRaw,
    notify: boolean,
  ): Promise<CalendarEventModelType> {
    const updated = await (await this.calendar(tenantId)).events.update({
      calendarId: target.calendarId,
      id: target.id,
      event,
      // Without these Google would drop the video link and attachments.
      conferenceDataVersion: 1,
      supportsAttachments: true,
      sendUpdates: notify ? "all" : "none",
    });
    return this.toEvent(updated as CalendarEventRaw);
  }

  async deleteEvent(
    tenantId: string,
    input: DeleteEventInputModelType,
  ): Promise<DeleteEventOutputModelType> {
    await (await this.calendar(tenantId)).events.delete({
      calendarId: input.calendarId,
      id: input.id,
      sendUpdates: input.notifyGuests ? "all" : "none",
    });
    return { success: true };
  }

  private toEvent(e: CalendarEventRaw): CalendarEventModelType {
    const guests = (e.attendees ?? []).filter((a) => a.email && !a.resource);
    const self = guests.find((a) => a.self);
    const video = e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri;
    return {
      id: e.id ?? "",
      status: e.status ?? null,
      summary: e.summary ?? null,
      description: e.description ?? null,
      location: e.location ?? null,
      start: e.start?.dateTime ?? e.start?.date ?? null,
      end: e.end?.dateTime ?? e.end?.date ?? null,
      allDay: !!e.start?.date && !e.start?.dateTime,
      htmlLink: e.htmlLink ?? null,
      attendees: guests.map((a) => a.email!),
      guests: guests.map((a) => ({
        email: a.email!,
        name: a.displayName ?? null,
        response: a.responseStatus ?? "needsAction",
        organizer: Boolean(a.organizer),
        self: Boolean(a.self),
      })),
      selfEmail: self?.email ?? null,
      videoLink: video ?? e.hangoutLink ?? null,
      colorId: e.colorId ?? null,
      recurringEventId: e.recurringEventId ?? null,
      // Events without an organizer are your own.
      canEdit: !e.organizer || Boolean(e.organizer.self) || Boolean(e.guestsCanModify),
    };
  }
}

export default CalendarService;
