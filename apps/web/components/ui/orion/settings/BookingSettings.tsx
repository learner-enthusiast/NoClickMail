"use client";

import { useEffect, useId, useState } from "react";
import type { RouterInputs } from "@repo/trpc/client";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useAuth } from "~/components/ui/orion/authProvider";
import { localTimeZone } from "~/lib/slots";
import { trpc } from "~/trpc/client";

type Settings = RouterInputs["booking"]["save"];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const FIELD =
  "h-9 w-full rounded-md border border-border bg-transparent px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring dark:scheme-dark";

const toTime = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const toMinute = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

function suggested(name: string): Settings {
  const words = name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);
  return {
    // Hard to guess, so only people you give the link to find it.
    slug: `${words || "meet"}-${Math.random().toString(36).slice(2, 7)}`.replace(/-+/g, "-"),
    title: "Meeting",
    enabled: true,
    durationMinutes: 30,
    timeZone: localTimeZone(),
    days: [1, 2, 3, 4, 5],
    startMinute: 540,
    endMinute: 1020,
    noticeHours: 12,
    addMeet: true,
  };
}

export function BookingSettings() {
  const { data, isPending, isError, refetch } = trpc.booking.settings.useQuery();
  const [creating, setCreating] = useState(false);
  const { user } = useAuth();

  return (
    <section>
      <h2 className="font-medium">Booking page</h2>
      <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
        A link where people pick a time you’re free. They see open times only, never what’s in your
        calendar.
      </p>
      <div className="mt-4">
        {isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : isError ? (
          <p role="alert" className="text-sm text-destructive">
            Your booking page didn’t load.{" "}
            <button type="button" className="cursor-pointer underline" onClick={() => void refetch()}>
              Try again
            </button>
          </p>
        ) : data ? (
          <Form saved={data} initial={data} />
        ) : creating ? (
          <Form saved={null} initial={suggested(user?.fullName ?? "")} />
        ) : (
          <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
            Set up a booking page
          </Button>
        )}
      </div>
    </section>
  );
}

function Form({ saved, initial }: { saved: Settings | null; initial: Settings }) {
  const id = useId();
  const utils = trpc.useUtils();
  const save = trpc.booking.save.useMutation();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const set = (changes: Partial<Settings>) => {
    setForm((current) => ({ ...current, ...changes }));
    setError(null);
  };
  const changed = JSON.stringify(form) !== JSON.stringify(saved);

  async function submit() {
    if (form.days.length === 0) return setError("Pick at least one day.");
    if (form.endMinute - form.startMinute < form.durationMinutes) {
      return setError("The day has to end after it starts, with room for one meeting.");
    }
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(form.slug)) {
      return setError("The link needs 3 to 40 small letters, numbers or dashes.");
    }
    if (!form.title.trim()) return setError("Give the meeting a name.");
    try {
      const next = await save.mutateAsync(form);
      utils.booking.settings.setData(undefined, next);
      setForm(next);
      toast.success(next.enabled ? "Booking page is on" : "Booking page saved, and switched off");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn’t save. Try again.");
    }
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {saved?.enabled && (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-secondary py-2 pr-2 pl-4">
          <a
            href={`/book/${saved.slug}`}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-sm text-primary underline underline-offset-4"
          >
            {origin.replace(/^https?:\/\//, "")}/book/{saved.slug}
          </a>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                .writeText(`${origin}/book/${saved.slug}`)
                .then(() => toast.success("Link copied"))
                .catch(() => toast.error("Couldn’t copy. Select the link instead."))
            }
          >
            <Copy />
            Copy link
          </Button>
        </div>
      )}

      <Check
        label="People can book with this link"
        checked={form.enabled}
        onChange={(enabled) => set({ enabled })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-title`} label="Meeting name">
          <input
            id={`${id}-title`}
            maxLength={80}
            value={form.title}
            onChange={(event) => set({ title: event.target.value })}
            className={FIELD}
          />
        </Field>
        <Field id={`${id}-slug`} label="Link ending">
          <input
            id={`${id}-slug`}
            maxLength={40}
            autoCapitalize="none"
            spellCheck={false}
            value={form.slug}
            onChange={(event) => set({ slug: event.target.value.toLowerCase() })}
            className={FIELD}
          />
        </Field>
        <Field id={`${id}-length`} label="Length">
          <select
            id={`${id}-length`}
            value={form.durationMinutes}
            onChange={(event) =>
              set({ durationMinutes: Number(event.target.value) as Settings["durationMinutes"] })
            }
            className={FIELD}
          >
            {[15, 30, 45, 60].map((minutes) => (
              <option key={minutes} value={minutes} className="bg-popover">
                {minutes} minutes
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-notice`} label="Earliest booking">
          <select
            id={`${id}-notice`}
            value={form.noticeHours}
            onChange={(event) => set({ noticeHours: Number(event.target.value) })}
            className={FIELD}
          >
            {[
              [1, "1 hour ahead"],
              [4, "4 hours ahead"],
              [12, "12 hours ahead"],
              [24, "1 day ahead"],
              [48, "2 days ahead"],
            ].map(([hours, label]) => (
              <option key={hours} value={hours} className="bg-popover">
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-from`} label="From">
          <input
            id={`${id}-from`}
            type="time"
            step={900}
            value={toTime(form.startMinute)}
            onChange={(event) => set({ startMinute: toMinute(event.target.value) })}
            className={FIELD}
          />
        </Field>
        <Field id={`${id}-to`} label="Until">
          <input
            id={`${id}-to`}
            type="time"
            step={900}
            value={toTime(form.endMinute)}
            onChange={(event) => set({ endMinute: toMinute(event.target.value) })}
            className={FIELD}
          />
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Days</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {WEEK.map((day) => {
            const on = form.days.includes(day);
            return (
              <Button
                key={day}
                type="button"
                size="sm"
                variant={on ? "default" : "outline"}
                aria-pressed={on}
                onClick={() =>
                  set({ days: on ? form.days.filter((d) => d !== day) : [...form.days, day].sort() })
                }
              >
                {DAYS[day]}
              </Button>
            );
          })}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Hours are in {form.timeZone.replaceAll("_", " ")} time.
          {form.timeZone !== localTimeZone() && (
            <>
              {" "}
              <button
                type="button"
                className="cursor-pointer text-primary underline underline-offset-4"
                onClick={() => set({ timeZone: localTimeZone() })}
              >
                Use {localTimeZone().replaceAll("_", " ")} instead
              </button>
            </>
          )}
        </p>
      </fieldset>
      <Check
        label="Add a Google Meet link"
        checked={form.addMeet}
        onChange={(addMeet) => set({ addMeet })}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="sm" disabled={!changed || save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" />}
        Save booking page
      </Button>
    </form>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-9 w-fit cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-primary"
      />
      {label}
    </label>
  );
}
