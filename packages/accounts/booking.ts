import db, { and, count, eq, gte, lt } from "@repo/database";
import { bookingPages, bookings, type BookingPage, usersTable } from "@repo/database/schema";
import type CalendarService from "@repo/calendar";
import { googleRequest } from "@repo/corsair";
import { badRequest, conflict, notFound, tooManyRequests } from "@repo/error";
import type { BookInputType, BookingSettingsType } from "./model";
import { freeSlots, isTimeZone, type Hours } from "./slots";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** How far ahead other people can book. */
const BOOKING_DAYS = 21;
const SUGGESTION_DAYS = 10;
const MAX_BOOKINGS_PER_DAY = 20;

class BookingService {
  /** One booking at a time per account, so two people can't take the same slot. */
  private readonly queue = new Map<string, Promise<unknown>>();

  constructor(private readonly calendar: CalendarService) {}

  private async busy(accountId: string, from: number, to: number) {
    const reply = await googleRequest<{
      calendars?: Record<
        string,
        { busy?: { start: string; end: string }[]; errors?: { reason?: string }[] }
      >;
    }>(accountId, "googlecalendar", "/freeBusy", {
      method: "POST",
      json: {
        timeMin: new Date(from).toISOString(),
        timeMax: new Date(to).toISOString(),
        items: [{ id: "primary" }],
      },
    });
    const calendar = Object.values(reply.calendars ?? {})[0];
    // Without an answer every time would look free.
    if (!calendar || calendar.errors?.length) throw new Error("Google didn’t say when you are busy");
    return (calendar.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
  }

  private async slots(accountId: string, hours: Hours, minutes: number, from: number, days: number) {
    const busy = await this.busy(accountId, from, from + (days + 1) * DAY);
    return freeSlots({ hours, durationMinutes: minutes, from, days, busy });
  }

  /** Your own free times, to offer in an email. */
  async freeTimes(accountId: string, input: { timeZone: string; durationMinutes: number }) {
    if (!isTimeZone(input.timeZone)) throw badRequest("Unknown time zone.");
    const [page] = await db.select().from(bookingPages).where(eq(bookingPages.accountId, accountId));
    const hours = page ?? {
      timeZone: input.timeZone,
      days: [1, 2, 3, 4, 5],
      startMinute: 9 * 60,
      endMinute: 18 * 60,
    };
    const from = Date.now() + HOUR;
    return {
      slots: await this.slots(accountId, hours, input.durationMinutes, from, SUGGESTION_DAYS),
    };
  }

  async settings(accountId: string): Promise<BookingSettingsType | null> {
    const [page] = await db.select().from(bookingPages).where(eq(bookingPages.accountId, accountId));
    if (!page) return null;
    const { accountId: _account, userId: _user, ...settings } = page;
    return settings as BookingSettingsType;
  }

  async save(userId: string, accountId: string, input: BookingSettingsType) {
    if (!isTimeZone(input.timeZone)) throw badRequest("Unknown time zone.");
    const [taken] = await db
      .select({ accountId: bookingPages.accountId })
      .from(bookingPages)
      .where(eq(bookingPages.slug, input.slug));
    if (taken && taken.accountId !== accountId) {
      throw conflict("Someone already uses that link. Try another ending.");
    }
    await db
      .insert(bookingPages)
      .values({ ...input, userId, accountId })
      .onConflictDoUpdate({ target: bookingPages.accountId, set: input });
    return input;
  }

  private async open(slug: string): Promise<{ page: BookingPage; host: string }> {
    const [row] = await db
      .select({ page: bookingPages, host: usersTable.fullName })
      .from(bookingPages)
      .innerJoin(usersTable, eq(usersTable.id, bookingPages.userId))
      .where(and(eq(bookingPages.slug, slug), eq(bookingPages.enabled, true)));
    if (!row) throw notFound("This booking page doesn’t exist or is switched off.");
    return row;
  }

  private pageSlots(page: BookingPage) {
    const from = Date.now() + page.noticeHours * HOUR;
    return this.slots(page.accountId, page, page.durationMinutes, from, BOOKING_DAYS);
  }

  /** What a visitor sees: free times only, never what fills the others. */
  async publicPage(slug: string) {
    const { page, host } = await this.open(slug);
    const { title, durationMinutes, timeZone, addMeet } = page;
    return { title, host, durationMinutes, timeZone, addMeet, slots: await this.pageSlots(page) };
  }

  async book(input: BookInputType) {
    const { page, host } = await this.open(input.slug);
    const before = this.queue.get(page.accountId) ?? Promise.resolve();
    const booking = before.catch(() => {}).then(() => this.bookNow(page, host, input));
    this.queue.set(page.accountId, booking);
    try {
      return await booking;
    } finally {
      if (this.queue.get(page.accountId) === booking) this.queue.delete(page.accountId);
    }
  }

  private async bookNow(page: BookingPage, host: string, input: BookInputType) {
    const { accountId } = page;
    const since = new Date(Date.now() - DAY);
    const [recent] = await db
      .select({ total: count() })
      .from(bookings)
      .where(and(eq(bookings.accountId, accountId), gte(bookings.createdAt, since)));
    if ((recent?.total ?? 0) >= MAX_BOOKINGS_PER_DAY) {
      throw tooManyRequests("This page has had a lot of bookings today. Try again tomorrow.");
    }
    const start = new Date(input.start);
    if (!(await this.pageSlots(page)).includes(start.toISOString())) {
      throw conflict("That time was just taken. Pick another one.");
    }

    // Google emails this text to the address given, which may not be the visitor's own. Without
    // links the page is no use for sending spam.
    const plain = (text: string) => text.replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]");
    const name = plain(input.name).replace(/\s+/g, " ");
    await this.calendar.createEvent(accountId, {
      calendarId: "primary",
      summary: `${page.title}: ${name} and ${host}`,
      description: plain(input.note) || undefined,
      start: start.toISOString(),
      end: new Date(start.getTime() + page.durationMinutes * 60_000).toISOString(),
      attendees: [input.email],
      allDay: false,
      addMeet: page.addMeet,
      notifyGuests: true,
    });
    await db.insert(bookings).values({ accountId, email: input.email, start });
    // Only needed to count a day's bookings.
    await db
      .delete(bookings)
      .where(and(eq(bookings.accountId, accountId), lt(bookings.createdAt, since)));
    return { success: true };
  }
}

export default BookingService;
