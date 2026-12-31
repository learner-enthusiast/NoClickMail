"use client";

import { useId, useState } from "react";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";

const pad = (value: number) => String(value).padStart(2, "0");
/** The form a date and time field expects, in local time. */
const toField = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function formatWhen(date: Date): string {
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = new Date();
  if (date.toDateString() === day.toDateString()) return `today at ${time}`;
  day.setDate(day.getDate() + 1);
  if (date.toDateString() === day.toDateString()) return `tomorrow at ${time}`;
  return `${date.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

function suggestions(now: Date) {
  const at = (days: number, hour: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  const inThree = new Date(now.getTime() + 3 * 60 * 60_000);
  inThree.setMinutes(Math.ceil(inThree.getMinutes() / 15) * 15, 0, 0);
  return [
    ...(now.getHours() < 19 ? [{ label: "In three hours", date: inThree }] : []),
    { label: "Tomorrow morning", date: at(1, 8) },
    { label: "Tomorrow afternoon", date: at(1, 13) },
    // On a Sunday that is tomorrow already.
    ...(now.getDay() === 0 ? [] : [{ label: "Monday morning", date: at(8 - now.getDay(), 8) }]),
  ];
}

type PickTimeProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** What the button for a time of your own does, e.g. "Snooze". */
  action: string;
  onPick: (date: Date) => void;
};

export function PickTime({ open, onOpenChange, title, description, ...form }: PickTimeProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Times {...form} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Times({
  action,
  onPick,
  close,
}: Pick<PickTimeProps, "action" | "onPick"> & { close: () => void }) {
  const id = useId();
  const [now] = useState(() => new Date());
  const [own, setOwn] = useState("");
  const [error, setError] = useState<string | null>(null);

  function pick(date: Date) {
    close();
    onPick(date);
  }

  return (
    <div className="min-w-0">
      <ul className="divide-y divide-border border-y border-border">
        {suggestions(now).map(({ label, date }) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => pick(date)}
              className="flex h-12 w-full cursor-pointer items-center justify-between gap-4 px-1 text-sm outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
            >
              {label}
              <span className="text-muted-foreground">
                {date.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <form
        noValidate
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          const date = new Date(own);
          if (Number.isNaN(date.getTime())) setError("Choose a date and a time.");
          else if (date <= new Date()) setError("That time has already passed.");
          else pick(date);
        }}
      >
        <label htmlFor={id} className="text-sm font-medium">
          Another time
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id={id}
            type="datetime-local"
            min={toField(now)}
            value={own}
            onChange={(event) => {
              setOwn(event.target.value);
              setError(null);
            }}
            className="h-9 min-w-0 flex-1 rounded-md border border-border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring dark:scheme-dark"
          />
          <Button type="submit" variant="outline">
            {action}
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
