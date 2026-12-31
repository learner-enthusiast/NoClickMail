"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type EventResizeDoneArg } from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import timeGridPlugin from "@fullcalendar/timegrid";
import type { DatesSetArg, EventApi, EventDropArg } from "@fullcalendar/core";
import { keepPreviousData } from "@tanstack/react-query";
import { addDays, addYears, format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Loader2, Plus, Search, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { Calendar as MonthPicker } from "~/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "~/components/ui/resizable";
import { gsap, prefersReducedMotion } from "~/lib/gsap";
import type { MailSummary } from "~/lib/mail";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { MailReader } from "../mail/MailReader";
import { SidePane } from "../workspace/SidePane";
import { isTypingTarget, useListPane } from "../workspace/WorkspaceProvider";
import {
  type CalendarEvent,
  eventColor,
  eventTitle,
  otherGuests,
  toFullCalendar,
  whenText,
} from "./event";
import { EventDetails } from "./EventDetails";
import { EventEditor, type EventSlot, nextSlot } from "./EventEditor";

const VIEWS = [
  { id: "dayGridMonth", label: "Month", key: "m" },
  { id: "timeGridWeek", label: "Week", key: "w" },
  { id: "timeGridDay", label: "Day", key: "d" },
  { id: "listWeek", label: "Agenda", key: "a" },
];
const VIEW_KEY = "orion.calendar-view";
const PLUGINS = [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin];

type Times = { start: string; end: string; allDay: boolean };
type Move = { event: CalendarEvent; times: Times; revert: () => void };

function savedView() {
  const saved = localStorage.getItem(VIEW_KEY);
  if (VIEWS.some(({ id }) => id === saved)) return saved!;
  return window.innerWidth < 768 ? "listWeek" : "timeGridWeek";
}

const timesOf = (event: EventApi): Times => ({
  start: event.allDay ? event.startStr : event.start!.toISOString(),
  end: event.allDay ? event.endStr : event.end!.toISOString(),
  allDay: event.allDay,
});

export default function CalendarView() {
  const calendarRef = useRef<FullCalendar>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const api = () => calendarRef.current?.getApi();

  const { listOpen, setListOpen } = useListPane();
  const utils = trpc.useUtils();
  const router = useRouter();
  const linkedId = useSearchParams().get("event");

  const [initialView] = useState(savedView);
  const [view, setView] = useState(initialView);
  const [title, setTitle] = useState("");
  const [range, setRange] = useState<{ start: Date; end: Date } | null>(null);
  const [opened, setOpened] = useState<CalendarEvent | null>(null);
  const [editing, setEditing] = useState<{ event: CalendarEvent | null; slot: EventSlot } | null>(
    null,
  );
  const [asking, setAsking] = useState<Move | null>(null);
  const [reading, setReading] = useState<MailSummary | null>(null);

  const query = {
    timeMin: range?.start.toISOString(),
    timeMax: range?.end.toISOString(),
    maxResults: 250,
    orderBy: "startTime" as const,
    singleEvents: true,
  };
  const { data, isFetching, isError, error, refetch } = trpc.calendar.events.useQuery(query, {
    enabled: range !== null,
    placeholderData: keepPreviousData,
  });
  const events = useMemo(
    () => (data?.events ?? []).filter((event) => event.status !== "cancelled").map(toFullCalendar),
    [data],
  );
  const update = trpc.calendar.updateEvent.useMutation();

  // The brief links straight to an event.
  const linked = trpc.calendar.event.useQuery(
    { id: linkedId ?? "" },
    { enabled: Boolean(linkedId) },
  );
  useEffect(() => {
    if (!linkedId || !linked.data) return;
    setOpened(linked.data);
    if (linked.data.start) api()?.gotoDate(linked.data.start);
    router.replace("/dashboard/calendar", { scroll: false });
  }, [linkedId, linked.data, router]);
  useEffect(() => {
    if (linkedId && linked.isError)
      toast.error("That event didn’t open. It may have been deleted.");
  }, [linkedId, linked.isError]);

  // The grid only notices when the window changes size, not when a pane beside it does.
  useEffect(() => {
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => api()?.updateSize());
    });
    if (frameRef.current) observer.observe(frameRef.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  /** Slide the new dates in from the side you are heading to. */
  const slide = useCallback((direction: -1 | 0 | 1) => {
    if (prefersReducedMotion()) return;
    gsap.fromTo(
      frameRef.current,
      { x: direction * 28, y: direction === 0 ? 8 : 0, opacity: 0.2 },
      { x: 0, y: 0, opacity: 1, duration: 0.3, overwrite: true, clearProps: "transform,opacity" },
    );
  }, []);

  const step = useCallback(
    (direction: -1 | 1) => {
      if (direction === 1) api()?.next();
      else api()?.prev();
      slide(direction);
    },
    [slide],
  );
  const goTo = useCallback(
    (date: Date) => {
      const current = api()?.getDate();
      api()?.gotoDate(date);
      slide(current && date < current ? -1 : 1);
    },
    [slide],
  );
  const changeView = useCallback(
    (next: string) => {
      api()?.changeView(next);
      localStorage.setItem(VIEW_KEY, next);
      slide(0);
    },
    [slide],
  );
  const newEvent = useCallback(() => {
    const day = api()?.getDate();
    setEditing({ event: null, slot: nextSlot(day) });
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event) || reading)
        return;
      const key = event.key.toLowerCase();
      const target = VIEWS.find((item) => item.key === key);
      if (target) changeView(target.id);
      else if (key === "n") newEvent();
      else if (key === "t") goTo(new Date());
      else if (key === "j" || key === "arrowright") step(1);
      else if (key === "k" || key === "arrowleft") step(-1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [changeView, goTo, newEvent, reading, step]);

  /** Show the new time everywhere right away, including in the event's own window. */
  function patch(id: string, times: Times) {
    utils.calendar.events.setData(
      query,
      (current) =>
        current && {
          ...current,
          events: current.events.map((event) => (event.id === id ? { ...event, ...times } : event)),
        },
    );
  }

  async function move({ event, times, revert }: Move, notifyGuests: boolean) {
    const before: Times = { start: event.start!, end: event.end!, allDay: event.allDay };
    patch(event.id, times);
    try {
      await update.mutateAsync({ id: event.id, ...times, notifyGuests });
      toast.success(`Moved to ${whenText({ ...event, ...times })}`, {
        action: {
          label: "Undo",
          onClick: () => {
            patch(event.id, before);
            update
              .mutateAsync({ id: event.id, ...before, notifyGuests })
              .catch(() => toast.error("Couldn’t undo that"))
              .finally(() => void utils.calendar.events.invalidate());
          },
        },
      });
      void utils.assistant.brief.invalidate();
    } catch {
      patch(event.id, before);
      revert();
      toast.error("The event wasn’t moved. Try again.");
    }
    void utils.calendar.events.invalidate();
  }

  function onMoved(arg: EventDropArg | EventResizeDoneArg) {
    const event = arg.event.extendedProps.source as CalendarEvent;
    const request = { event, times: timesOf(arg.event), revert: arg.revert };
    if (otherGuests(event).length > 0) setAsking(request);
    else void move(request, false);
  }

  return (
    <div className="relative h-full">
      <ResizablePanelGroup direction="horizontal" autoSaveId="orion.calendar" className="min-h-0">
        <SidePane
          id="calendar-side"
          order={1}
          defaultSize={24}
          minSize={18}
          maxSize={38}
          open={listOpen}
          onOpenChange={setListOpen}
          className="max-lg:hidden"
        >
          <CalendarSide
            inert={!listOpen}
            range={range}
            onPick={goTo}
            onOpen={(event) => {
              if (event.start) goTo(parseISO(event.start));
              setOpened(event);
            }}
          />
        </SidePane>
        <ResizableHandle className="max-lg:hidden" />

        <ResizablePanel
          id="calendar-grid"
          order={2}
          minSize={50}
          className="min-w-0 max-lg:!flex-1"
        >
          <div className="flex h-full min-h-0 flex-col">
            <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5">
              <h1 className="mr-auto flex max-sm:w-full items-center gap-2 text-lg font-semibold tracking-tight">
                {title || "Calendar"}
                {isFetching && (
                  <Loader2
                    aria-label="Loading events"
                    className="size-4 animate-spin text-muted-foreground"
                  />
                )}
              </h1>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Previous"
                  title="Previous (K)"
                  onClick={() => step(-1)}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  title="Today (T)"
                  onClick={() => goTo(new Date())}
                >
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Next"
                  title="Next (J)"
                  onClick={() => step(1)}
                >
                  <ChevronRight />
                </Button>
              </div>
              <div role="group" aria-label="View" className="flex rounded-md bg-secondary p-0.5">
                {VIEWS.map(({ id, label, key }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={view === id}
                    title={`${label} (${key.toUpperCase()})`}
                    onClick={() => changeView(id)}
                    className={cn(
                      "h-8 cursor-pointer rounded px-3 text-sm transition-colors max-sm:px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      view === id
                        ? "bg-background font-medium"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Button size="sm" title="New event (N)" aria-label="New event" onClick={newEvent}>
                <Plus />
                <span className="max-xl:hidden">New event</span>
              </Button>
            </header>

            {isError && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-3 border-b border-border bg-destructive/10 px-4 py-2 text-sm"
              >
                <span className="mr-auto">Your events didn’t load. {error.message}</span>
                <Button variant="outline" size="sm" onClick={() => void refetch()}>
                  Try again
                </Button>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-hidden">
              <div ref={frameRef} className="orion-calendar" aria-busy={isFetching}>
                <FullCalendar
                  ref={calendarRef}
                  plugins={PLUGINS}
                  initialView={initialView}
                  headerToolbar={false}
                  height="100%"
                  firstDay={1}
                  events={events}
                  datesSet={({ start, end, view: next }: DatesSetArg) => {
                    setTitle(next.title);
                    setView(next.type);
                    setRange((current) =>
                      current?.start.getTime() === start.getTime() &&
                      current.end.getTime() === end.getTime()
                        ? current
                        : { start, end },
                    );
                  }}
                  nowIndicator
                  scrollTime="08:00:00"
                  slotDuration="00:30:00"
                  snapDuration="00:15:00"
                  slotEventOverlap={false}
                  eventMinHeight={20}
                  dayMaxEvents
                  navLinks
                  navLinkDayClick={(date) => {
                    api()?.gotoDate(date);
                    changeView("timeGridDay");
                  }}
                  views={{
                    dayGridMonth: { dayHeaderFormat: { weekday: "short" } },
                    timeGrid: {
                      dayHeaderContent: ({ date }: { date: Date }) => format(date, "EEE d"),
                      // The height already shows how long it is.
                      displayEventEnd: false,
                    },
                  }}
                  eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
                  noEventsText="Nothing scheduled"
                  editable
                  forceEventDuration
                  eventLongPressDelay={350}
                  selectLongPressDelay={350}
                  selectable
                  selectMirror
                  unselectAuto
                  select={({ start, end, allDay }) => {
                    setEditing({ event: null, slot: { start, end, allDay } });
                    api()?.unselect();
                  }}
                  eventClick={(arg) => {
                    arg.jsEvent.preventDefault();
                    setOpened(arg.event.extendedProps.source as CalendarEvent);
                  }}
                  eventDrop={onMoved}
                  eventResize={onMoved}
                  eventDidMount={({ el, event }) => {
                    const source = event.extendedProps.source as CalendarEvent | undefined;
                    if (!source) return;
                    el.style.setProperty("--event-color", eventColor(source));
                    el.title = `${eventTitle(source)}, ${whenText(source)}`;
                  }}
                />
              </div>
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>

      {reading && (
        <div className="absolute inset-0 z-20 bg-background">
          <MailReader
            key={reading.id}
            summary={reading}
            folder={reading.inInbox ? "inbox" : "sent"}
            onBack={() => setReading(null)}
            alwaysBack
          />
        </div>
      )}

      {opened && (
        <EventDetails
          key={opened.id}
          event={opened}
          onClose={() => setOpened(null)}
          onEdit={() => {
            setEditing({ event: opened, slot: nextSlot() });
            setOpened(null);
          }}
          onRead={(mail) => {
            setOpened(null);
            setReading(mail);
          }}
        />
      )}
      {editing && (
        <EventEditor
          key={editing.event?.id ?? editing.slot.start.toISOString()}
          event={editing.event}
          slot={editing.slot}
          onClose={() => setEditing(null)}
        />
      )}
      <Dialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (open) return;
          asking?.revert();
          setAsking(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Email guests about the new time?</DialogTitle>
            <DialogDescription>
              {asking &&
                `“${eventTitle(asking.event)}” moves to ${whenText({ ...asking.event, ...asking.times })}.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                asking?.revert();
                setAsking(null);
              }}
            >
              Don’t move it
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (asking) void move(asking, false);
                setAsking(null);
              }}
            >
              Move without email
            </Button>
            <Button
              onClick={() => {
                if (asking) void move(asking, true);
                setAsking(null);
              }}
            >
              Move and email guests
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Jump to a date, find an event, and see what comes next. */
function CalendarSide({
  inert,
  range,
  onPick,
  onOpen,
}: {
  inert: boolean;
  range: { start: Date; end: Date } | null;
  onPick: (date: Date) => void;
  onOpen: (event: CalendarEvent) => void;
}) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  // Rounded to the hour, so the same request is reused instead of a new one each second.
  const [now] = useState(() => new Date(new Date().setMinutes(0, 0, 0)));
  const { data, isPending, isError } = trpc.calendar.events.useQuery(
    search
      ? {
          q: search,
          timeMin: addYears(now, -1).toISOString(),
          timeMax: addYears(now, 1).toISOString(),
          maxResults: 50,
          singleEvents: true,
          orderBy: "startTime",
        }
      : {
          timeMin: now.toISOString(),
          timeMax: addDays(now, 14).toISOString(),
          maxResults: 8,
          singleEvents: true,
          orderBy: "startTime",
        },
    { placeholderData: keepPreviousData },
  );

  // Follow the main calendar, until you page through the small one yourself.
  const shown = range ? new Date((range.start.getTime() + range.end.getTime()) / 2) : now;
  const shownKey = format(shown, "yyyy-MM");
  const [month, setMonth] = useState(shown);
  useEffect(() => setMonth(parseISO(`${shownKey}-01`)), [shownKey]);

  return (
    <aside inert={inert} className="flex h-full min-w-48 flex-col overflow-y-auto">
      <MonthPicker
        mode="single"
        weekStartsOn={1}
        month={month}
        onMonthChange={setMonth}
        onDayClick={onPick}
        modifiers={range ? { shown: { from: range.start, to: addDays(range.end, -1) } } : undefined}
        modifiersClassNames={{ shown: "bg-primary/10" }}
        className="w-full bg-transparent p-2 [--cell-size:1.5rem] xl:p-3 xl:[--cell-size:2rem]"
        classNames={{ root: "w-full" }}
      />
      <div className="relative px-3">
        <Search className="pointer-events-none absolute top-2.5 left-5.5 size-4 text-muted-foreground" />
        <input
          type="search"
          aria-label="Find an event"
          placeholder="Find an event"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-9 w-full rounded-md border border-border bg-card pr-2 pl-8.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <h2 className="px-4 pt-5 pb-1 text-sm font-semibold">{search ? "Results" : "Coming up"}</h2>
      <ul className="px-2 pb-4">
        {data?.events.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onOpen(event)}
              className="flex w-full cursor-pointer gap-2.5 rounded-md px-2 py-2 text-left text-sm transition-colors outline-none hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className="mt-1 w-[3px] shrink-0 self-stretch rounded-full"
                style={{ backgroundColor: eventColor(event) }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{eventTitle(event)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {event.start &&
                    format(
                      parseISO(event.start),
                      search ? "MMM d, yyyy" : event.allDay ? "EEE, MMM d" : "EEE, MMM d, p",
                    )}
                </span>
              </span>
              {event.videoLink && (
                <Video className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              )}
            </button>
          </li>
        ))}
        {!data?.events.length && (
          <li className="px-2 py-1 text-sm text-muted-foreground">
            {isError
              ? "Events didn’t load."
              : isPending
                ? "Loading"
                : search
                  ? `No events match “${search}”.`
                  : "Nothing in the next two weeks."}
          </li>
        )}
      </ul>
    </aside>
  );
}
