export type Hours = { timeZone: string; days: number[]; startMinute: number; endMinute: number };
type Busy = { start: number; end: number };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** How far ahead of UTC a zone's clocks are at a moment, in milliseconds. */
function offsetAt(format: Intl.DateTimeFormat, at: number): number {
  const parts = Object.fromEntries(format.formatToParts(at).map((p) => [p.type, Number(p.value)]));
  const wall = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!);
  return wall - Math.floor(at / MINUTE) * MINUTE;
}

/** Start times inside working hours that touch nothing busy, in order. */
export function freeSlots(input: {
  hours: Hours;
  durationMinutes: number;
  from: number;
  days: number;
  busy: Busy[];
}): string[] {
  const { hours, durationMinutes, from, busy } = input;
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: hours.timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  const length = durationMinutes * MINUTE;
  const step = durationMinutes >= 30 ? 30 : 15;
  const firstDay = Math.floor((from + offsetAt(format, from)) / DAY) * DAY;
  const slots: string[] = [];

  for (let day = firstDay; day < firstDay + input.days * DAY; day += DAY) {
    if (!hours.days.includes(new Date(day).getUTCDay())) continue;
    for (let at = hours.startMinute; at + durationMinutes <= hours.endMinute; at += step) {
      const wall = day + at * MINUTE;
      // Clocks may change in between, so look the offset up again at the moment it points to.
      const start = wall - offsetAt(format, wall - offsetAt(format, wall));
      if (start < from || start + offsetAt(format, start) !== wall) continue;
      if (busy.some((b) => start < b.end && start + length > b.start)) continue;
      slots.push(new Date(start).toISOString());
    }
  }
  return slots;
}
