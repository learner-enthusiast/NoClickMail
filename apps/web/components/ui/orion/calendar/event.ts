import { addDays, format, isSameDay, parseISO } from "date-fns";
import type { EventInput } from "@fullcalendar/core";
import type { RouterOutputs } from "@repo/trpc/client";

export type CalendarEvent = RouterOutputs["calendar"]["events"]["events"][number];

/** Google Calendar's own event colours, so an event looks the same in both places. */
export const EVENT_COLORS = [
  { id: "11", name: "Tomato", value: "#d50000" },
  { id: "4", name: "Flamingo", value: "#e67c73" },
  { id: "6", name: "Tangerine", value: "#f4511e" },
  { id: "5", name: "Banana", value: "#f6bf26" },
  { id: "2", name: "Sage", value: "#33b679" },
  { id: "10", name: "Basil", value: "#0b8043" },
  { id: "7", name: "Peacock", value: "#039be5" },
  { id: "9", name: "Blueberry", value: "#3f51b5" },
  { id: "1", name: "Lavender", value: "#7986cb" },
  { id: "3", name: "Grape", value: "#8e24aa" },
  { id: "8", name: "Graphite", value: "#616161" },
];

export const eventColor = (event: Pick<CalendarEvent, "colorId">) =>
  EVENT_COLORS.find((color) => color.id === event.colorId)?.value ?? "var(--primary)";

export const eventTitle = (event: Pick<CalendarEvent, "summary">) =>
  event.summary || "Untitled event";

export const myResponse = (event: CalendarEvent) =>
  event.guests.find((guest) => guest.self)?.response ?? null;

/** Everyone who would get an email about a change. */
export const otherGuests = (event: CalendarEvent) => event.guests.filter((guest) => !guest.self);

export function toFullCalendar(event: CalendarEvent): EventInput {
  const response = myResponse(event);
  return {
    id: event.id,
    title: eventTitle(event),
    start: event.start ?? undefined,
    end: event.end ?? undefined,
    allDay: event.allDay,
    editable: event.canEdit,
    classNames: [
      response === "declined" ? "is-declined" : "",
      response === "needsAction" ? "is-unanswered" : "",
    ].filter(Boolean),
    extendedProps: { source: event },
  };
}

export function whenText(event: CalendarEvent) {
  if (!event.start) return "";
  const start = parseISO(event.start);
  const end = event.end ? parseISO(event.end) : start;
  if (event.allDay) {
    // Google stores the day after the last one.
    const last = addDays(end, -1);
    return last <= start
      ? format(start, "EEEE, MMMM d")
      : `${format(start, "EEE, MMM d")} to ${format(last, "EEE, MMM d")}`;
  }
  return isSameDay(start, end)
    ? `${format(start, "EEEE, MMMM d")}, ${format(start, "p")} to ${format(end, "p")}`
    : `${format(start, "EEE, MMM d, p")} to ${format(end, "EEE, MMM d, p")}`;
}

/** Google sends descriptions as HTML. Show the words only, so nothing in an invite can run. */
export function plainText(html: string) {
  if (!/<[a-z!/]/i.test(html)) return html;
  const spaced = html.replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, "$&\n");
  const text = new DOMParser().parseFromString(spaced, "text/html").body.textContent ?? "";
  return text.replace(/\n{3,}/g, "\n\n").trim();
}
