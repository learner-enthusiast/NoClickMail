"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import type { TriageCategory } from "~/hooks/assistant";
import type { MailSource } from "~/hooks/gmail/lists";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { Moss, Runner } from "../mascots";
import { useAssistantSync } from "../workspace/AssistantSync";
import { MailView } from "./MailView";

const TABS: { label: string; source: MailSource; emptyText: string }[] = [
  {
    label: "Needs reply",
    source: { kind: "triage", category: "needs_reply" },
    emptyText: "Nobody is waiting for you.",
  },
  {
    label: "Waiting on them",
    source: { kind: "triage", category: "waiting" },
    emptyText: "You’re not waiting for any replies.",
  },
  {
    label: "FYI",
    source: { kind: "triage", category: "fyi" },
    emptyText: "Nothing new to know.",
  },
  {
    label: "Noise",
    source: { kind: "triage", category: "noise" },
    emptyText: "No newsletters or promotions.",
  },
  { label: "All mail", source: { kind: "inbox" }, emptyText: "Your inbox is empty." },
  {
    label: "Unread",
    source: { kind: "category", category: "primary_unread" },
    emptyText: "You’ve read everything in Primary.",
  },
];
const ALL_MAIL = 4;

export function Inbox() {
  const searching = Boolean(useSearchParams().get("q"));
  const [chosen, setChosen] = useState(0);
  const { data } = trpc.assistant.triage.useQuery({ category: "needs_reply" });

  // Search runs in Gmail, so it covers every email and not only the sorted ones.
  const index = searching && TABS[chosen]!.source.kind === "triage" ? ALL_MAIL : chosen;
  const tab = TABS[index]!;
  const isTriage = tab.source.kind === "triage";

  return (
    <MailView
      title="Inbox"
      folder="inbox"
      source={tab.source}
      emptyText={tab.emptyText}
      empty={
        isTriage ? (
          <TriageEmpty text={tab.emptyText} onShowAll={() => setChosen(ALL_MAIL)} />
        ) : undefined
      }
      filters={
        <div
          role="group"
          aria-label="Filter inbox"
          className="flex gap-1 overflow-x-auto px-3 [scrollbar-width:none]"
        >
          {TABS.map(({ label, source }, i) => {
            const count =
              source.kind === "triage" ? data?.counts[source.category as TriageCategory] : 0;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={i === index}
                onClick={() => setChosen(i)}
                className={cn(
                  "flex h-9 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  i === index
                    ? "border-primary font-medium"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
                {count ? (
                  <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      }
    />
  );
}

function TriageEmpty({ text, onShowAll }: { text: string; onShowAll: () => void }) {
  const { sorting, error, syncNow } = useAssistantSync();

  if (sorting) {
    return (
      <div className="p-6" role="status">
        <p className="flex items-center gap-2 text-sm">
          <Runner className="w-8" />
          Orion is sorting your mail
        </p>
        <div className="mt-6 space-y-6">
          {[0, 1, 2].map((row) => (
            <div key={row} className="space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3.5 w-4/5" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="p-6 text-sm">
      {!error && <Moss className="mb-5 w-28 cursor-pointer" />}
      <p className={error ? "font-medium" : "text-muted-foreground"}>
        {error ? "Orion couldn’t sort your mail" : text}
      </p>
      {error && <p className="mt-1 text-muted-foreground">{error}</p>}
      <div className="mt-4 flex gap-2">
        {error && (
          <Button size="sm" onClick={syncNow}>
            Try again
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={onShowAll}>
          See all mail
        </Button>
      </div>
    </div>
  );
}
