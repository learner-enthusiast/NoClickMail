"use client";

import { useState } from "react";
import { addDays, addHours, addMinutes, format, parseISO } from "date-fns";
import { Check, Loader2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { type CalendarEvent, EVENT_COLORS, otherGuests, plainText } from "./event";

export type EventSlot = { start: Date; end: Date; allDay: boolean };

const REPEATS = [
  { value: "", label: "Doesn’t repeat" },
  { value: "RRULE:FREQ=DAILY", label: "Every day" },
  { value: "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", label: "Every weekday" },
  { value: "RRULE:FREQ=WEEKLY", label: "Every week" },
  { value: "RRULE:FREQ=WEEKLY;INTERVAL=2", label: "Every two weeks" },
  { value: "RRULE:FREQ=MONTHLY", label: "Every month" },
  { value: "RRULE:FREQ=YEARLY", label: "Every year" },
];

const DATE = "yyyy-MM-dd";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELD =
  "h-9 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** The next half hour, for an event made from the button and not by picking a time. */
export function nextSlot(day = new Date()): EventSlot {
  const now = new Date();
  const start = new Date(day);
  start.setHours(now.getHours(), now.getMinutes() < 30 ? 30 : 60, 0, 0);
  return { start, end: addHours(start, 1), allDay: false };
}

function initialForm(event: CalendarEvent | null, slot: EventSlot) {
  const start = event?.start ? parseISO(event.start) : slot.start;
  const end = event?.end ? parseISO(event.end) : slot.end;
  const allDay = event?.allDay ?? slot.allDay;
  const from = allDay ? nextSlot(start).start : start;
  return {
    title: event?.summary ?? "",
    allDay,
    startDate: format(start, DATE),
    // All-day events end the day after their last day. People expect to see the last day.
    endDate: format(allDay ? addDays(end, -1) : end, DATE),
    startTime: format(from, "HH:mm"),
    endTime: format(allDay ? addHours(from, 1) : end, "HH:mm"),
    repeat: "",
    guests: event
      ? otherGuests(event)
          .map((guest) => guest.email)
          .join(", ")
      : "",
    location: event?.location ?? "",
    description: plainText(event?.description ?? ""),
    meet: Boolean(event?.videoLink),
    colorId: event?.colorId ?? null,
    notify: true,
  };
}

export function EventEditor({
  event,
  slot,
  onClose,
}: {
  /** The event to change, or null to make a new one. */
  event: CalendarEvent | null;
  slot: EventSlot;
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const create = trpc.calendar.createEvent.useMutation();
  const update = trpc.calendar.updateEvent.useMutation();
  const [initial] = useState(() => initialForm(event, slot));
  const [form, setForm] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  const set = (changes: Partial<typeof form>) => {
    setProblem(null);
    setForm((current) => ({ ...current, ...changes }));
  };

  /** Moving the start keeps the length, like dragging the event does. */
  function moveStart(date: string, time: string) {
    const from = parseISO(`${form.startDate}T${form.startTime}`);
    const to = parseISO(`${date}T${time}`);
    const until = parseISO(`${form.endDate}T${form.endTime}`);
    if ([from, to, until].some((value) => Number.isNaN(value.getTime()))) {
      return set({ startDate: date, startTime: time });
    }
    const end = addMinutes(until, (to.getTime() - from.getTime()) / 60_000);
    set({
      startDate: date,
      startTime: time,
      endDate: format(end, DATE),
      endTime: format(end, "HH:mm"),
    });
  }

  const guests = form.guests.split(/[\s,;]+/).filter(Boolean);

  async function save() {
    const start = parseISO(form.allDay ? form.startDate : `${form.startDate}T${form.startTime}`);
    const last = parseISO(form.allDay ? form.endDate : `${form.endDate}T${form.endTime}`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(last.getTime())) {
      return setProblem("Choose when it starts and ends.");
    }
    const end = form.allDay ? addDays(last, 1) : last;
    if (end <= start) return setProblem("It has to end after it starts.");
    const wrong = guests.find((email) => !EMAIL.test(email));
    if (wrong) return setProblem(`“${wrong}” isn’t an email address.`);

    const times = {
      start: form.allDay ? format(start, DATE) : start.toISOString(),
      end: form.allDay ? format(end, DATE) : end.toISOString(),
      allDay: form.allDay,
    };
    const notifyGuests = guests.length > 0 && form.notify;
    try {
      if (event) {
        const changed = (key: keyof typeof form) => form[key] !== initial[key];
        const moved = (["allDay", "startDate", "startTime", "endDate", "endTime"] as const).some(
          changed,
        );
        // Only what you changed, so formatting and guest replies set elsewhere survive.
        await update.mutateAsync({
          id: event.id,
          ...(changed("title") && { summary: form.title.trim() }),
          ...(changed("location") && { location: form.location.trim() }),
          ...(changed("description") && { description: form.description }),
          ...(changed("colorId") && { colorId: form.colorId }),
          ...(changed("guests") && { attendees: guests }),
          ...(changed("meet") && form.meet && { addMeet: true }),
          ...(moved && times),
          // People taken off the list should hear about it too.
          notifyGuests: (guests.length > 0 || changed("guests")) && form.notify,
        });
      } else {
        await create.mutateAsync({
          ...times,
          summary: form.title.trim() || "Untitled event",
          location: form.location.trim() || undefined,
          description: form.description.trim() || undefined,
          attendees: guests.length ? guests : undefined,
          colorId: form.colorId ?? undefined,
          addMeet: form.meet,
          ...(form.repeat && {
            recurrence: [form.repeat],
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
          notifyGuests,
        });
      }
      void utils.calendar.events.invalidate();
      void utils.assistant.brief.invalidate();
      toast.success(event ? "Event saved" : "Event added");
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The event wasn’t saved. Try again.");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90svh] [&>*]:min-w-0 max-sm:p-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
          <DialogDescription className={cn(!event?.recurringEventId && "sr-only")}>
            {event?.recurringEventId
              ? "This event repeats. Your changes apply to this day only."
              : "Set the time, place and guests."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(submit) => {
            submit.preventDefault();
            void save();
          }}
        >
          <Input
            autoFocus
            aria-label="Title"
            placeholder="Add a title"
            maxLength={300}
            className="h-11 text-base md:text-base"
            value={form.title}
            onChange={(change) => set({ title: change.target.value })}
          />

          <div className="space-y-2">
            {(["start", "end"] as const).map((edge) => (
              <div key={edge} className="flex items-center gap-2">
                <span className="w-12 shrink-0 text-sm max-sm:w-10 text-muted-foreground">
                  {edge === "start" ? "Starts" : "Ends"}
                </span>
                <input
                  type="date"
                  required
                  aria-label={edge === "start" ? "Start date" : "End date"}
                  className={cn(FIELD, "min-w-0 flex-1 max-sm:flex-[4] max-sm:px-2")}
                  value={form[`${edge}Date`]}
                  onChange={({ target }) =>
                    edge === "start"
                      ? moveStart(target.value, form.startTime)
                      : set({ endDate: target.value })
                  }
                />
                {!form.allDay && (
                  <input
                    type="time"
                    required
                    aria-label={edge === "start" ? "Start time" : "End time"}
                    className={cn(FIELD, "min-w-0 max-sm:flex-[3] max-sm:px-2")}
                    value={form[`${edge}Time`]}
                    onChange={({ target }) =>
                      edge === "start"
                        ? moveStart(form.startDate, target.value)
                        : set({ endTime: target.value })
                    }
                  />
                )}
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pl-14">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={form.allDay}
                  onChange={({ target }) => set({ allDay: target.checked })}
                />
                All day
              </label>
              {!event && (
                <select
                  aria-label="Repeat"
                  className={cn(FIELD, "bg-background px-2")}
                  value={form.repeat}
                  onChange={({ target }) => set({ repeat: target.value })}
                >
                  {REPEATS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-guests" className="text-sm font-medium">
              Guests
            </label>
            <Input
              id="event-guests"
              placeholder="Email addresses, separated by commas"
              value={form.guests}
              onChange={({ target }) => set({ guests: target.value })}
            />
            {(guests.length > 0 || form.guests !== initial.guests) && (
              <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={form.notify}
                  onChange={({ target }) => set({ notify: target.checked })}
                />
                Email guests about this
              </label>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-location" className="text-sm font-medium">
              Where
            </label>
            <Input
              id="event-location"
              placeholder="Address or room"
              value={form.location}
              onChange={({ target }) => set({ location: target.value })}
            />
            <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={form.meet}
                disabled={initial.meet}
                onChange={({ target }) => set({ meet: target.checked })}
              />
              <Video className="size-4 text-muted-foreground" />
              {initial.meet ? "Has a video call" : "Add a Google Meet call"}
            </label>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-notes" className="text-sm font-medium">
              Notes
            </label>
            <textarea
              id="event-notes"
              rows={3}
              className={cn(FIELD, "h-auto w-full resize-y py-2 leading-relaxed")}
              value={form.description}
              onChange={({ target }) => set({ description: target.value })}
            />
          </div>

          <div role="group" aria-label="Colour" className="flex flex-wrap gap-1.5">
            {[{ id: null, name: "Default", value: "var(--primary)" }, ...EVENT_COLORS].map(
              ({ id, name, value }) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={form.colorId === id}
                  title={name}
                  onClick={() => set({ colorId: id })}
                  style={{ backgroundColor: value }}
                  className="flex size-6 cursor-pointer items-center justify-center rounded-full text-white transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {form.colorId === id && <Check className="size-3.5" />}
                </button>
              ),
            )}
          </div>

          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {saving ? "Saving" : event ? "Save event" : "Add event"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
