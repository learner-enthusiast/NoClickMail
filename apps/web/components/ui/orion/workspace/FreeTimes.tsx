"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Skeleton } from "~/components/ui/skeleton";
import { connectionStatus } from "~/hooks/connections";
import { byDay, formatDay, formatTime, localTimeZone } from "~/lib/slots";
import { trpc } from "~/trpc/client";

const LENGTHS = [15, 30, 45, 60];

/** Offer times you are free, as plain text anyone can answer. */
export function FreeTimes({
  open,
  onOpenChange,
  onInsert,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (text: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85svh] flex-col sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Offer times</DialogTitle>
          <DialogDescription>
            Pick some times you’re free. They go into your email as text.
          </DialogDescription>
        </DialogHeader>
        <Picker
          onInsert={(text) => {
            onOpenChange(false);
            onInsert(text);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function Picker({ onInsert }: { onInsert: (text: string) => void }) {
  const [minutes, setMinutes] = useState(30);
  const [picked, setPicked] = useState<string[]>([]);
  const { data: connections } = connectionStatus();
  const connected = connections?.googlecalendar !== false;
  const timeZone = localTimeZone();
  const free = trpc.calendar.freeTimes.useQuery(
    { timeZone, durationMinutes: minutes },
    { enabled: connected, staleTime: 60_000 },
  );
  const { data: page } = trpc.booking.settings.useQuery();

  if (!connected) {
    return (
      <p className="text-sm text-muted-foreground">
        Connect Google Calendar in{" "}
        <Link href="/dashboard/settings" className="text-primary underline underline-offset-4">
          Settings
        </Link>{" "}
        so Orion can see when you’re free.
      </p>
    );
  }

  function insertTimes() {
    const lines = byDay([...picked].sort()).map(
      ([day, times]) => `- ${formatDay(day)}: ${times.map(formatTime).join(", ")}`,
    );
    onInsert(
      `Would one of these times work for ${minutes} minutes?\n${lines.join("\n")}\n(times in ${timeZone.replaceAll("_", " ")})`,
    );
  }

  return (
    <>
      <div role="group" aria-label="Length" className="flex flex-wrap gap-2">
        {LENGTHS.map((length) => (
          <Button
            key={length}
            size="sm"
            variant={minutes === length ? "default" : "outline"}
            aria-pressed={minutes === length}
            onClick={() => {
              setMinutes(length);
              setPicked([]);
            }}
          >
            {length} min
          </Button>
        ))}
      </div>

      <div className="-mx-6 min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-1">
        {free.isPending && (
          <div aria-label="Loading your free times" className="space-y-3">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-14 w-full" />
            ))}
          </div>
        )}
        {free.isError && (
          <p role="alert" className="text-sm text-destructive">
            Your free times didn’t load. {free.error.message}
          </p>
        )}
        {free.data?.slots.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nothing is free for {minutes} minutes in the next ten days. Try a shorter meeting.
          </p>
        )}
        {byDay(free.data?.slots ?? []).map(([day, times]) => (
          <section key={day}>
            <h3 className="text-sm font-medium">{formatDay(day)}</h3>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {times.map((slot) => {
                const on = picked.includes(slot);
                return (
                  <Button
                    key={slot}
                    size="sm"
                    variant={on ? "default" : "outline"}
                    aria-pressed={on}
                    onClick={() =>
                      setPicked(on ? picked.filter((s) => s !== slot) : [...picked, slot])
                    }
                  >
                    {formatTime(slot)}
                  </Button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <DialogFooter>
        {page?.enabled && (
          <Button
            variant="outline"
            onClick={() =>
              onInsert(`Pick a time that suits you: ${window.location.origin}/book/${page.slug}`)
            }
          >
            Use my booking link
          </Button>
        )}
        <Button disabled={picked.length === 0} onClick={insertTimes}>
          {picked.length > 1 ? `Add ${picked.length} times` : "Add time"}
        </Button>
      </DialogFooter>
    </>
  );
}
