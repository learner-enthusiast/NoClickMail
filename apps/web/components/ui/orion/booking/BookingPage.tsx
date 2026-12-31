"use client";

import { useId, useState } from "react";
import { ArrowLeft, Clock, Globe, Loader2, Video } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { byDay, formatDay, formatTime, localTimeZone } from "~/lib/slots";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { Hush, Moss } from "../mascots";

const FIELD =
  "mt-1.5 w-full rounded-md border border-border bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

export function BookingPage({ slug }: { slug: string }) {
  const page = trpc.booking.page.useQuery({ slug }, { retry: false, staleTime: 60_000 });
  const [slot, setSlot] = useState<string | null>(null);
  const [booked, setBooked] = useState<{ slot: string; email: string } | null>(null);

  if (page.isError) {
    const missing = page.error.data?.code === "NOT_FOUND";
    return (
      <Centered>
        <Hush className="mx-auto w-28" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          {missing ? "This booking page isn’t open" : "The free times didn’t load"}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {missing
            ? "Check the link, or ask the person who sent it for a new one."
            : "Wait a moment and try again."}
        </p>
        {!missing && (
          <Button className="mt-6" onClick={() => void page.refetch()}>
            Try again
          </Button>
        )}
      </Centered>
    );
  }

  if (booked) {
    return (
      <Centered>
        <Moss className="mx-auto w-40" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">You’re booked in</h1>
        <p className="mt-2">
          {formatDay(new Date(booked.slot).toDateString())} at {formatTime(booked.slot)}
        </p>
        <p className="mt-2 text-muted-foreground">
          The invitation is on its way to {booked.email}.
        </p>
      </Centered>
    );
  }

  const { data } = page;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-4xl gap-8 px-6 py-10 md:grid-cols-[16rem_minmax(0,1fr)] md:gap-14 md:py-16">
        <div>
          {data ? (
            <>
              <p className="text-muted-foreground">{data.host}</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight break-words">
                {data.title}
              </h1>
              <ul className="mt-5 space-y-2.5 text-sm text-muted-foreground">
                <Fact icon={Clock}>{data.durationMinutes} minutes</Fact>
                {data.addMeet && <Fact icon={Video}>Google Meet</Fact>}
                <Fact icon={Globe}>Times are in {localTimeZone().replaceAll("_", " ")}</Fact>
              </ul>
            </>
          ) : (
            <div aria-label="Loading" className="space-y-3">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-9 w-48" />
              <Skeleton className="h-5 w-32" />
            </div>
          )}
        </div>
        {!data ? (
          <Skeleton className="h-72 w-full" />
        ) : slot ? (
          <Details
            slug={slug}
            slot={slot}
            onBack={() => {
              setSlot(null);
              void page.refetch();
            }}
            onBooked={(email) => setBooked({ slot, email })}
          />
        ) : (
          <Times slots={data.slots} onPick={setSlot} />
        )}
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div role="status" className="mx-auto max-w-md px-6 py-16 text-center">
        {children}
      </div>
    </div>
  );
}

function Fact({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Times({ slots, onPick }: { slots: string[]; onPick: (slot: string) => void }) {
  const days = byDay(slots);
  const [chosen, setChosen] = useState<string | null>(null);
  const [day, times] = days.find(([key]) => key === chosen) ?? days[0] ?? [];

  if (!day || !times) {
    return <p className="text-muted-foreground">No times are free in the next three weeks.</p>;
  }
  return (
    <div className="min-w-0">
      <h2 className="font-medium">Pick a day</h2>
      <ul className="-mx-6 mt-3 flex gap-2 overflow-x-auto px-6 py-1 md:mx-0 md:flex-wrap md:px-0">
        {days.map(([key]) => {
          const date = new Date(key);
          const on = key === day;
          return (
            <li key={key} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                aria-label={formatDay(key)}
                onClick={() => setChosen(key)}
                className={cn(
                  "flex h-18 w-15 cursor-pointer flex-col items-center justify-center rounded-lg border text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border hover:border-primary/50",
                )}
              >
                {date.toLocaleDateString([], { weekday: "short" })}
                <span className="text-lg leading-tight font-semibold tabular-nums">
                  {date.getDate()}
                </span>
                <span className="text-xs">{date.toLocaleDateString([], { month: "short" })}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <h2 className="mt-8 font-medium">{formatDay(day)}</h2>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {times.map((slot) => (
          <li key={slot}>
            <Button variant="outline" className="h-11 w-full" onClick={() => onPick(slot)}>
              {formatTime(slot)}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Details({
  slug,
  slot,
  onBack,
  onBooked,
}: {
  slug: string;
  slot: string;
  onBack: () => void;
  onBooked: (email: string) => void;
}) {
  const id = useId();
  const book = trpc.booking.book.useMutation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) return setError("Add your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError("Add a valid email address, so the invitation reaches you.");
    }
    setError(null);
    try {
      await book.mutateAsync({ slug, start: slot, name, email: email.trim(), note });
      onBooked(email.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn’t go through. Try again.");
    }
  }

  return (
    <form
      noValidate
      className="min-w-0 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div>
        <Button type="button" variant="ghost" size="sm" className="-ml-2.5" onClick={onBack}>
          <ArrowLeft />
          Other times
        </Button>
        <h2 className="mt-2 text-lg font-medium">
          {formatDay(new Date(slot).toDateString())} at {formatTime(slot)}
        </h2>
      </div>
      <div>
        <label htmlFor={`${id}-name`} className="text-sm font-medium">
          Your name
        </label>
        <input
          id={`${id}-name`}
          autoFocus
          autoComplete="name"
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={cn(FIELD, "h-10")}
        />
      </div>
      <div>
        <label htmlFor={`${id}-email`} className="text-sm font-medium">
          Email
        </label>
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="email"
          maxLength={255}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={cn(FIELD, "h-10")}
        />
      </div>
      <div>
        <label htmlFor={`${id}-note`} className="text-sm font-medium">
          What’s it about? <span className="font-normal text-muted-foreground">Optional</span>
        </label>
        <textarea
          id={`${id}-note`}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={cn(FIELD, "resize-none py-2")}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-10 px-5" disabled={book.isPending}>
        {book.isPending && <Loader2 className="animate-spin" />}
        Book this time
      </Button>
    </form>
  );
}
