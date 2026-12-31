"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  ExternalLink,
  HelpCircle,
  Loader2,
  MapPin,
  Pencil,
  Repeat,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { RouterInputs } from "@repo/trpc/client";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "~/components/ui/dialog";
import { Skeleton } from "~/components/ui/skeleton";
import type { MailSummary } from "~/lib/mail";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { SourceList } from "../today/AskMail";
import { OrionBelt } from "../workspace/OrionBelt";
import {
  type CalendarEvent,
  eventColor,
  eventTitle,
  myResponse,
  otherGuests,
  plainText,
  whenText,
} from "./event";

type Response = RouterInputs["calendar"]["respond"]["response"];

const RESPONSES: { value: Response; label: string }[] = [
  { value: "accepted", label: "Yes" },
  { value: "tentative", label: "Maybe" },
  { value: "declined", label: "No" },
];

const GUEST_STATUS = {
  accepted: { label: "Going", icon: Check, className: "text-chart-5" },
  tentative: { label: "Maybe", icon: HelpCircle, className: "text-muted-foreground" },
  declined: { label: "Not going", icon: X, className: "text-destructive" },
  needsAction: { label: "No answer yet", icon: Clock, className: "text-muted-foreground" },
};

const isLink = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());

export function EventDetails({
  event,
  onClose,
  onEdit,
  onRead,
}: {
  event: CalendarEvent;
  onClose: () => void;
  onEdit: () => void;
  onRead: (mail: MailSummary) => void;
}) {
  const utils = trpc.useUtils();
  const respond = trpc.calendar.respond.useMutation();
  const remove = trpc.calendar.deleteEvent.useMutation();
  const prepare = trpc.assistant.prepareMeeting.useMutation();
  const [response, setResponse] = useState(myResponse(event));
  const [confirming, setConfirming] = useState(false);
  const others = otherGuests(event);
  const [notify, setNotify] = useState(true);

  async function answer(value: Response) {
    const before = response;
    setResponse(value);
    try {
      await respond.mutateAsync({ id: event.id, response: value });
      void utils.calendar.events.invalidate();
      toast.success("Your answer was sent");
    } catch {
      setResponse(before);
      toast.error("Your answer wasn’t sent. Try again.");
    }
  }

  async function deleteEvent(id: string) {
    try {
      await remove.mutateAsync({ id, notifyGuests: event.canEdit && others.length > 0 && notify });
      void utils.calendar.events.invalidate();
      void utils.assistant.brief.invalidate();
      toast.success("Event deleted");
      onClose();
    } catch {
      toast.error("The event wasn’t deleted. Try again.");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] [&>*]:min-w-0 max-sm:p-4 gap-5 overflow-y-auto">
        <div className="flex gap-3 pr-6">
          <span
            aria-hidden
            className="mt-1 size-3.5 shrink-0 rounded"
            style={{ backgroundColor: eventColor(event) }}
          />
          <div className="min-w-0">
            <DialogTitle className="text-xl leading-snug break-words">
              {eventTitle(event)}
            </DialogTitle>
            <DialogDescription className="mt-1">{whenText(event)}</DialogDescription>
            {event.recurringEventId && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Repeat className="size-3.5" />
                Repeats
              </p>
            )}
          </div>
        </div>

        {event.videoLink && (
          <Button asChild className="w-fit">
            <a href={event.videoLink} target="_blank" rel="noopener noreferrer">
              <Video />
              Join call
            </a>
          </Button>
        )}

        {event.location && event.location !== event.videoLink && (
          <p className="flex items-start gap-2 text-sm">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <a
              href={
                isLink(event.location)
                  ? event.location.trim()
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 break-words underline-offset-4 hover:underline"
            >
              {event.location}
            </a>
          </p>
        )}

        {response !== null && !event.guests.some((guest) => guest.self && guest.organizer) && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">Going?</span>
            <div
              role="group"
              aria-label="Your answer"
              className="flex rounded-md bg-secondary p-0.5"
            >
              {RESPONSES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={response === value}
                  disabled={respond.isPending}
                  onClick={() => void answer(value)}
                  className={cn(
                    "h-8 cursor-pointer rounded px-4 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    response === value
                      ? "bg-primary font-medium text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {others.length > 0 && (
          <ul aria-label="Guests" className="max-h-40 space-y-1.5 overflow-y-auto text-sm">
            {event.guests.map((guest) => {
              const status = GUEST_STATUS[guest.response];
              return (
                <li key={guest.email} className="flex items-center gap-2">
                  <status.icon
                    aria-label={status.label}
                    className={cn("size-4 shrink-0", status.className)}
                  />
                  <span className="truncate" title={guest.email}>
                    {guest.self ? "You" : guest.name || guest.email}
                  </span>
                  {guest.organizer && (
                    <span className="text-xs text-muted-foreground">Organizer</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {event.description && (
          <p className="max-h-48 overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
            {plainText(event.description)}
          </p>
        )}

        <section className="rounded-lg border border-ai-accent/25 bg-card p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-medium">
              <OrionBelt busy={prepare.isPending} />
              Prepare for this
            </h3>
            {!prepare.data && (
              <Button
                size="sm"
                variant="outline"
                disabled={prepare.isPending}
                onClick={() => prepare.mutate({ eventId: event.id })}
              >
                {prepare.isPending ? "Reading your mail" : "Prepare"}
              </Button>
            )}
          </div>
          {prepare.isPending && (
            <div className="mt-4 space-y-2">
              <Skeleton className="h-3.5 w-11/12" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
          )}
          {prepare.isError && (
            <p role="alert" className="mt-3 text-destructive">
              {prepare.error.message}
            </p>
          )}
          {prepare.data && (
            <div className="mt-3 space-y-4 leading-relaxed">
              <p>{prepare.data.summary}</p>
              {prepare.data.people.length > 0 && (
                <dl className="space-y-2">
                  {prepare.data.people.map((person) => (
                    <div key={person.email}>
                      <dt className="font-medium">
                        {event.guests.find((guest) => guest.email === person.email)?.name ||
                          person.email}
                      </dt>
                      <dd className="text-muted-foreground">{person.note}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {prepare.data.openQuestions.length > 0 && (
                <div>
                  <p className="font-medium">Still open</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                    {prepare.data.openQuestions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                </div>
              )}
              {prepare.data.sources.length > 0 && (
                <SourceList sources={prepare.data.sources} onRead={onRead} />
              )}
            </div>
          )}
        </section>

        {confirming ? (
          <div className="space-y-3 border-t border-border pt-4">
            <p className="text-sm font-medium">Delete “{eventTitle(event)}”?</p>
            {event.canEdit && others.length > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={notify}
                  onChange={({ target }) => setNotify(target.checked)}
                />
                Email guests that it’s cancelled
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => void deleteEvent(event.id)}
              >
                {remove.isPending && <Loader2 className="animate-spin" />}
                {event.recurringEventId ? "Delete this day" : "Delete event"}
              </Button>
              {event.recurringEventId && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={remove.isPending}
                  onClick={() => void deleteEvent(event.recurringEventId!)}
                >
                  Delete all repeats
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={remove.isPending}
                onClick={() => setConfirming(false)}
              >
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {event.canEdit && (
              <Button size="sm" variant="outline" onClick={onEdit}>
                <Pencil />
                Edit
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
              <Trash2 />
              Delete
            </Button>
            {event.htmlLink && (
              <Button size="sm" variant="ghost" className="ml-auto" asChild>
                <a href={event.htmlLink} target="_blank" rel="noopener noreferrer">
                  Google Calendar
                  <ExternalLink />
                </a>
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
