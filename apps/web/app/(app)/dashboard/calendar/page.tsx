"use client";

import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import type { RouterOutputs } from "@repo/trpc/client";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import { OrionBelt } from "~/components/ui/orion/workspace/OrionBelt";
import { useWorkspace } from "~/components/ui/orion/workspace/WorkspaceProvider";
import { calendarEvents } from "~/hooks/calendar";
import { cn } from "~/lib/utils";

type ViewMode = "month" | "week" | "day";
type CalendarEvent = RouterOutputs["calendar"]["events"]["events"][number];

const VIEWS: { id: ViewMode; label: string }[] = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
];
const MONDAY = { weekStartsOn: 1 } as const;
const MAX_CHIPS = 3;

/** Events touching a day, including ones that started earlier. Google's end is exclusive. */
function eventsOn(day: Date, events: CalendarEvent[]) {
  const from = startOfDay(day);
  const to = addDays(from, 1);
  return events.filter((event) => {
    if (!event.start) return false;
    const start = parseISO(event.start);
    const end = event.end ? parseISO(event.end) : start;
    return start < to && (end > from || start >= from);
  });
}

function timeLabel(event: CalendarEvent) {
  if (event.allDay || !event.start) return "All day";
  const start = format(parseISO(event.start), "p");
  return event.end ? `${start} to ${format(parseISO(event.end), "p")}` : start;
}

export default function CalendarPage() {
  return (
    <RequireConnection require="googlecalendar">
      <CalendarView />
    </RequireConnection>
  );
}

function CalendarView() {
  const { assistantOpen, setAssistantOpen } = useWorkspace();
  const [mode, setMode] = useState<ViewMode>("month");
  const [selected, setSelected] = useState(() => startOfDay(new Date()));

  const days = useMemo(() => {
    if (mode === "day") return [selected];
    if (mode === "week") {
      return eachDayOfInterval({
        start: startOfWeek(selected, MONDAY),
        end: endOfWeek(selected, MONDAY),
      });
    }
    return eachDayOfInterval({
      start: startOfWeek(startOfMonth(selected), MONDAY),
      end: endOfWeek(endOfMonth(selected), MONDAY),
    });
  }, [mode, selected]);

  const { data, isPending, isError, refetch } = calendarEvents({
    timeMin: days[0]!.toISOString(),
    timeMax: addDays(days[days.length - 1]!, 1).toISOString(),
    maxResults: 250,
    orderBy: "startTime",
    singleEvents: true,
  });
  const events = data?.events ?? [];

  function shift(by: number) {
    setSelected((date) =>
      mode === "month" ? addMonths(date, by) : addDays(date, mode === "week" ? by * 7 : by),
    );
  }

  const title =
    mode === "month"
      ? format(selected, "MMMM yyyy")
      : mode === "day"
        ? format(selected, "EEEE, MMMM d")
        : `${format(days[0]!, "MMM d")} to ${format(days[6]!, "MMM d, yyyy")}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5">
        <h1 className="mr-auto text-lg font-semibold tracking-tight">{title}</h1>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Previous" onClick={() => shift(-1)}>
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelected(startOfDay(new Date()))}
          >
            Today
          </Button>
          <Button variant="ghost" size="icon" aria-label="Next" onClick={() => shift(1)}>
            <ChevronRight />
          </Button>
        </div>
        <div role="group" aria-label="View" className="flex rounded-md bg-secondary p-0.5">
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={cn(
                "h-8 cursor-pointer rounded px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                mode === id
                  ? "bg-background font-medium"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {!assistantOpen && (
          <Button
            variant="ghost"
            title="Ask Orion (Ctrl J)"
            className="hidden text-ai-accent hover:text-ai-accent lg:inline-flex"
            onClick={() => setAssistantOpen(true)}
          >
            <OrionBelt />
            Ask Orion
          </Button>
        )}
      </header>

      {isError ? (
        <div className="p-6 text-sm">
          <p className="font-medium">Your calendar didn’t load</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : mode === "month" ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto xl:flex-row xl:overflow-hidden">
          <MonthGrid
            days={days}
            selected={selected}
            events={events}
            loading={isPending}
            onSelect={setSelected}
          />
          <section className="shrink-0 border-t border-border p-4 xl:w-80 xl:overflow-y-auto xl:border-t-0 xl:border-l">
            <h2 className="mb-3 font-medium">{format(selected, "EEEE, MMMM d")}</h2>
            <Agenda events={eventsOn(selected, events)} loading={isPending} />
          </section>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl divide-y divide-border px-4">
            {days.map((day) => (
              <section key={day.toISOString()} className="grid gap-x-6 py-5 sm:grid-cols-[7rem_1fr]">
                <h2 className={cn("mb-2 text-sm font-medium sm:mb-0", isToday(day) && "text-primary")}>
                  {format(day, "EEE, MMM d")}
                </h2>
                <Agenda events={eventsOn(day, events)} loading={isPending} />
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MonthGrid({
  days,
  selected,
  events,
  loading,
  onSelect,
}: {
  days: Date[];
  selected: Date;
  events: CalendarEvent[];
  loading: boolean;
  onSelect: (day: Date) => void;
}) {
  return (
    <div
      aria-busy={loading}
      className="flex min-w-0 flex-1 flex-col xl:min-h-0 xl:overflow-y-auto"
    >
      <div className="grid shrink-0 grid-cols-7 border-b border-border text-center text-xs text-muted-foreground">
        {days.slice(0, 7).map((day) => (
          <span key={day.toISOString()} className="py-2">
            {format(day, "EEE")}
          </span>
        ))}
      </div>
      <div className="grid flex-1 auto-rows-[minmax(3.5rem,1fr)] grid-cols-7 sm:auto-rows-[minmax(6.5rem,1fr)]">
        {days.map((day) => {
          const dayEvents = eventsOn(day, events);
          const extra = dayEvents.length - MAX_CHIPS;
          return (
            <button
              key={day.toISOString()}
              type="button"
              aria-pressed={isSameDay(day, selected)}
              aria-label={`${format(day, "EEEE, MMMM d")}, ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}`}
              onClick={() => onSelect(day)}
              className={cn(
                "flex min-w-0 cursor-pointer flex-col gap-1 border-r border-b border-border p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                isSameDay(day, selected) ? "bg-secondary" : "hover:bg-secondary/50",
              )}
            >
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
                  isToday(day) && "bg-primary font-medium text-primary-foreground",
                  !isToday(day) && !isSameMonth(day, selected) && "text-muted-foreground",
                )}
              >
                {format(day, "d")}
              </span>
              {dayEvents.length > 0 && (
                <span className="mx-2 size-1.5 rounded-full bg-primary sm:hidden" />
              )}
              {dayEvents.slice(0, MAX_CHIPS).map((event) => (
                <span
                  key={event.id}
                  className={cn(
                    "hidden truncate rounded px-1.5 py-0.5 text-xs sm:block",
                    event.allDay ? "bg-primary text-primary-foreground" : "bg-primary/10",
                  )}
                >
                  {event.summary || "Untitled event"}
                </span>
              ))}
              {extra > 0 && (
                <span className="hidden px-1.5 text-xs text-muted-foreground sm:block">
                  {extra} more
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Agenda({ events, loading }: { events: CalendarEvent[]; loading: boolean }) {
  if (loading) return <Skeleton className="h-12 w-full" />;
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing scheduled</p>;
  }
  return (
    <ul className="space-y-4">
      {events.map((event) => (
        <li key={event.id} className="border-l-2 border-primary pl-3">
          <p className="text-sm font-medium break-words">{event.summary || "Untitled event"}</p>
          <p className="text-sm text-muted-foreground">{timeLabel(event)}</p>
          {event.location && (
            <p className="text-sm break-words text-muted-foreground">{event.location}</p>
          )}
          {event.htmlLink && (
            <a
              href={event.htmlLink}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
            >
              Open in Google Calendar
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
