export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Group start times by the day they fall on where you are. */
export function byDay(slots: string[]): [day: string, times: string[]][] {
  const days = new Map<string, string[]>();
  for (const slot of slots) {
    const key = new Date(slot).toDateString();
    days.set(key, [...(days.get(key) ?? []), slot]);
  }
  return [...days];
}

export const formatDay = (day: string) =>
  new Date(day).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });

export const formatTime = (slot: string) =>
  new Date(slot).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
