"use client";

import type { RouterOutputs } from "@repo/trpc/client";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { parseAddress, splitAddresses } from "~/lib/mail";
import { trpc } from "~/trpc/client";
import { Whale } from "../mascots";
import { formatWhen } from "../workspace/PickTime";

type Item = RouterOutputs["later"]["list"][number];

const people = (value: string) =>
  splitAddresses(value)
    .map((address) => parseAddress(address).name)
    .join(", ");

export function Scheduled() {
  const utils = trpc.useUtils();
  const { data, isPending, isError, error, refetch } = trpc.later.list.useQuery(undefined, {
    refetchOnMount: "always",
  });
  const cancel = trpc.later.cancel.useMutation();
  const runNow = trpc.later.runNow.useMutation();

  async function act(item: Item, done: string, action: () => Promise<unknown>) {
    try {
      await action();
      utils.later.list.setData(undefined, (all) => all?.filter((other) => other.id !== item.id));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn’t work. Try again.");
    }
    void utils.later.list.invalidate();
    void utils.gmail.invalidate();
  }

  const stop = (item: Item, done: string) =>
    act(item, done, () => cancel.mutateAsync({ id: item.id }));
  const start = (item: Item, done: string) =>
    act(item, done, () => runNow.mutateAsync({ id: item.id }));
  const busy = cancel.isPending || runNow.isPending;

  const items = data ?? [];
  const failed = items.filter((item) => item.status === "failed");
  const sends = items.filter((item) => item.kind === "send" && item.status !== "failed");
  const snoozed = items.filter((item) => item.kind === "unsnooze" && item.status !== "failed");

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-10 px-4 py-8 lg:px-8">
        <h1 className="text-xl font-semibold tracking-tight">Scheduled</h1>

        {isPending && (
          <div aria-label="Loading" className="space-y-4">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        )}
        {isError && (
          <div className="text-sm">
            <p role="alert" className="text-destructive">
              This didn’t load. {error.message}
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}
        {data && items.length === 0 && (
          <div className="flex flex-col items-center gap-5 pt-10 text-center">
            <Whale className="w-44" />
            <p className="max-w-[42ch] text-sm text-muted-foreground">
              Nothing is waiting. Use the arrow beside Send to pick a later time, or press H on an
              email to snooze it.
            </p>
          </div>
        )}

        <Group title="Didn’t go through" items={failed}>
          {(item) => (
            <>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void start(item, "Trying again now")}
              >
                Try again
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void stop(item, "Removed from this list")}
              >
                Dismiss
              </Button>
            </>
          )}
        </Group>
        <Group title="To send" items={sends}>
          {(item) => (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void start(item, "Sending now")}
              >
                Send now
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void stop(item, "Not sent. It’s in Drafts.")}
              >
                Cancel
              </Button>
            </>
          )}
        </Group>
        <Group title="Snoozed" items={snoozed}>
          {(item) => (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void stop(item, "Back in your inbox")}
            >
              Bring back now
            </Button>
          )}
        </Group>
      </div>
    </div>
  );
}

function Group({
  title,
  items,
  children,
}: {
  title: string;
  items: Item[];
  children: (item: Item) => React.ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="font-medium">{title}</h2>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <p className="truncate text-sm font-medium">{item.subject || "(no subject)"}</p>
              <p className="truncate text-sm text-muted-foreground">
                {item.kind === "send" ? "To" : "From"} {people(item.person)}
              </p>
              {item.error ? (
                <p className="text-sm text-destructive">{item.error}</p>
              ) : (
                <p className="text-sm">
                  {item.kind === "send" ? "Goes out" : "Comes back"}{" "}
                  {formatWhen(new Date(item.runAt))}
                </p>
              )}
            </div>
            <div className="flex gap-2">{children(item)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
