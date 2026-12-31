"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Check, Loader2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useAuth } from "~/components/ui/orion/authProvider";
import {
  type Brief,
  todayRange,
  type TriageItem,
  useMarkDone,
  useOpenDraft,
} from "~/hooks/assistant";
import { collapseRow } from "~/lib/gsap";
import { formatListDate, parseAddress, splitAddresses } from "~/lib/mail";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { DueChip } from "../mail/MailList";
import { MailReader } from "../mail/MailReader";
import { Moss, Runner } from "../mascots";
import { Entrance } from "../motion/Entrance";
import { useAssistantSync } from "../workspace/AssistantSync";
import { OrionBelt } from "../workspace/OrionBelt";

function greeting(now: Date) {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function Today() {
  const { user } = useAuth();
  const { sorting, error: syncError, syncNow } = useAssistantSync();
  // The page is prebuilt, so the time and date can only be known once it is in the browser.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const day = now?.toDateString();
  const [range, setRange] = useState(todayRange);
  useEffect(() => setRange(todayRange()), [day]);

  const brief = trpc.assistant.brief.useQuery(range, { staleTime: 60_000 });
  const summary = trpc.assistant.briefSummary.useQuery(range, {
    // Wait for the mail to be sorted, so the summary is written once and about the right things.
    enabled: brief.isSuccess && !sorting,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const [selected, setSelected] = useState<TriageItem | null>(null);
  const markDone = useMarkDone();

  async function done(item: TriageItem) {
    setSelected(null);
    try {
      await collapseRow(item.id);
      await markDone(item.threadId);
      toast.success("Done", {
        action: {
          label: "Undo",
          onClick: () =>
            void markDone(item.threadId, false).catch(() => toast.error("Couldn’t undo that")),
        },
      });
    } catch {
      toast.error("Couldn’t mark that as done");
      void brief.refetch();
    }
  }

  if (selected) {
    return (
      <MailReader
        key={selected.id}
        summary={selected}
        folder={selected.inInbox ? "inbox" : "sent"}
        onBack={() => setSelected(null)}
        alwaysBack
      />
    );
  }

  const data = brief.data;
  const nothing = data && !data.needsReply.length && !data.followUps.length;
  const firstName = user?.fullName?.split(" ")[0];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 lg:px-10 lg:py-12">
        <Entrance>
          <p data-enter className="min-h-5 text-sm text-muted-foreground">
            {now && format(now, "EEEE, MMMM d")}
          </p>
          <h1 data-enter className="mt-1 text-3xl font-semibold tracking-tight">
            {now ? greeting(now) : "Hello"}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <div
            data-enter
            className="mt-4 flex min-h-14 max-w-[60ch] items-start gap-3 text-lg leading-relaxed"
          >
            {sorting && !summary.data ? (
              <Runner className="-mt-1 w-9 shrink-0" />
            ) : (
              <OrionBelt busy={summary.isFetching} className="mt-1.5" />
            )}
            {sorting && !summary.data ? (
              <p role="status">Orion is going through your mail.</p>
            ) : summary.data ? (
              <p>{summary.data.text}</p>
            ) : syncError || summary.isError ? (
              <p className="text-base text-muted-foreground">
                {syncError ?? summary.error?.message}{" "}
                <button
                  type="button"
                  className="cursor-pointer text-primary underline underline-offset-4"
                  onClick={syncNow}
                >
                  Try again
                </button>
              </p>
            ) : (
              <span
                className="mt-2 w-full space-y-2"
                role="status"
                aria-label="Preparing your brief"
              >
                <Skeleton className="h-4 w-11/12" />
                <Skeleton className="h-4 w-1/2" />
              </span>
            )}
          </div>
        </Entrance>

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0 space-y-10">
            {brief.isPending ? (
              <RowsSkeleton />
            ) : brief.isError ? (
              <div className="text-sm">
                <p className="font-medium">Your brief didn’t load</p>
                <p className="mt-1 text-muted-foreground">{brief.error.message}</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-4"
                  onClick={() => void brief.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : nothing ? (
              sorting ? (
                <RowsSkeleton />
              ) : (
                <div className="flex flex-wrap items-center gap-6 rounded-lg border border-border bg-card p-6">
                  <Moss className="w-28 cursor-pointer" />
                  <div className="min-w-48 flex-1">
                    <p className="font-medium">You’re all caught up</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Nobody is waiting for you, and nothing is overdue.
                    </p>
                    <Button size="sm" variant="outline" className="mt-4" asChild>
                      <Link href="/dashboard/inbox">Open inbox</Link>
                    </Button>
                  </div>
                </div>
              )
            ) : (
              <>
                <ItemList
                  title="Due and follow-ups"
                  items={data!.followUps}
                  onOpen={setSelected}
                  onDone={done}
                />
                <ItemList
                  title="Needs your reply"
                  items={data!.needsReply}
                  total={data!.counts.needs_reply}
                  onOpen={setSelected}
                  onDone={done}
                />
              </>
            )}
          </div>
          <Schedule meetings={data?.meetings} loading={brief.isPending} now={now} />
        </div>
      </div>
    </div>
  );
}

function ItemList({
  title,
  items,
  total,
  onOpen,
  onDone,
}: {
  title: string;
  items: TriageItem[];
  total?: number;
  onOpen: (item: TriageItem) => void;
  onDone: (item: TriageItem) => void;
}) {
  const { openDraft, openingId } = useOpenDraft();
  if (items.length === 0) return null;

  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-semibold">{title}</h2>
        {total !== undefined && total > items.length && (
          <Link
            href="/dashboard/inbox"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            See all {total}
          </Link>
        )}
      </div>
      <Entrance as="ul" className="mt-3 divide-y divide-border border-y border-border">
        {items.map((item) => {
          const person = item.sent
            ? splitAddresses(item.to)
                .map((address) => parseAddress(address).name)
                .join(", ")
            : parseAddress(item.from).name;
          const opening = openingId === item.threadId;
          return (
            <li
              key={item.id}
              data-enter
              data-mail-id={item.id}
              className="group flex items-start gap-2 py-3.5"
            >
              <button
                type="button"
                aria-label={`Mark “${item.reason}” as done`}
                title="Done"
                onClick={() => onDone(item)}
                className="mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-muted-foreground/40 text-transparent transition-colors outline-none hover:border-chart-5 hover:text-chart-5 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Check className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => onOpen(item)}
                className="min-w-0 flex-1 cursor-pointer rounded-sm px-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="block font-medium group-hover:text-primary">{item.reason}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                  <span className="max-w-full truncate">
                    {person}, “{item.subject || "no subject"}”
                  </span>
                  {item.dueAt ? (
                    <DueChip dueAt={item.dueAt} />
                  ) : (
                    <time className="text-xs">{formatListDate(item.date)}</time>
                  )}
                </span>
              </button>
              <Button
                size="sm"
                variant={item.hasDraft ? "default" : "outline"}
                disabled={openingId !== null}
                onClick={() => void openDraft(item.threadId)}
              >
                {opening && <Loader2 className="animate-spin" />}
                {opening
                  ? "Opening"
                  : item.hasDraft
                    ? "Review reply"
                    : item.sent
                      ? "Follow up"
                      : "Draft reply"}
              </Button>
            </li>
          );
        })}
      </Entrance>
    </section>
  );
}

function Schedule({
  meetings,
  loading,
  now,
}: {
  meetings: Brief["meetings"] | undefined;
  loading: boolean;
  now: Date | null;
}) {
  return (
    <aside aria-label="Today’s schedule">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Schedule</h2>
        <Link
          href="/dashboard/calendar"
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          Calendar
        </Link>
      </div>
      {loading ? (
        <div className="mt-4 space-y-4">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-10 w-full" />
          ))}
        </div>
      ) : !meetings ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Connect Google Calendar in{" "}
          <Link href="/dashboard/settings" className="text-primary underline underline-offset-4">
            Settings
          </Link>{" "}
          to see your day here.
        </p>
      ) : meetings.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing scheduled today.</p>
      ) : (
        <ol className="mt-3 space-y-1">
          {meetings.map((event) => {
            const start = event.start ? parseISO(event.start) : null;
            const end = event.end ? parseISO(event.end) : null;
            const past = !event.allDay && now && end && end < now;
            const live = !event.allDay && now && start && end && start <= now && now < end;
            return (
              <li key={event.id} className={cn("relative rounded-md", live && "bg-primary/10")}>
                <Link
                  href={`/dashboard/calendar?event=${encodeURIComponent(event.id)}`}
                  className={cn(
                    "grid grid-cols-[4.25rem_1fr] gap-2 rounded-md px-2 py-2 text-sm outline-none hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring",
                    past && "opacity-50",
                  )}
                >
                  <span className="text-muted-foreground tabular-nums">
                    {event.allDay || !start ? "All day" : format(start, "p")}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {event.summary || "(no title)"}
                    </span>
                    {live && <span className="text-xs text-primary">Now</span>}
                  </span>
                </Link>
                {event.videoLink && !past && (
                  <a
                    href={event.videoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Join ${event.summary || "the call"}`}
                    title="Join call"
                    className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded text-primary hover:bg-primary/15"
                  >
                    <Video className="size-3.5" />
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}

function RowsSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="space-y-2">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3.5 w-2/5" />
        </div>
      ))}
    </div>
  );
}
