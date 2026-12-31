"use client";

import { useEffect, useRef } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { formatListDate, type MailSummary, parseAddress, splitAddresses } from "~/lib/mail";
import type { TriageItem } from "~/hooks/assistant";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { OrionBelt } from "../workspace/OrionBelt";

/** Resting on a row this long usually means a click is coming. */
const PREFETCH_AFTER_MS = 120;

const asTriaged = (message: MailSummary) => ("reason" in message ? (message as TriageItem) : null);

export function DueChip({ dueAt }: { dueAt: string }) {
  const due = new Date(dueAt);
  const late = due.getTime() < Date.now();
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-xs",
        late ? "text-destructive" : "text-muted-foreground",
      )}
    >
      <CalendarClock className="size-3.5" />
      {late ? "Was due" : "Due"}{" "}
      {/* Saved as the end of a UTC day, so read it back in UTC to get the same date. */}
      {due.toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" })}
    </span>
  );
}

export function MailList({
  messages,
  selectedId,
  peer,
  showUnread,
  onSelect,
  hasMore,
  isLoadingMore,
  loadMoreFailed,
  onLoadMore,
}: {
  messages: MailSummary[];
  selectedId: string | null;
  /** Who to name on each row: the sender, or the recipients for mail you wrote. */
  peer: "from" | "to";
  showUnread: boolean;
  onSelect: (message: MailSummary) => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMoreFailed: boolean;
  onLoadMore: () => void;
}) {
  const selectedRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const utils = trpc.useUtils();
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const listRef = useRef<HTMLUListElement>(null);
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const rows = gsap.utils.toArray<HTMLElement>("[data-mail-id]").slice(0, 14);
      if (rows.length === 0) return;
      gsap.from(rows, {
        y: 10,
        opacity: 0,
        duration: 0.32,
        stagger: 0.022,
        clearProps: "transform,opacity",
      });
    },
    { scope: listRef },
  );

  return (
    <ul ref={listRef} className="divide-y divide-border">
      {messages.map((message) => {
        const selected = message.id === selectedId;
        const unread = showUnread && message.unread;
        const triaged = asTriaged(message);
        const name =
          peer === "from" && !(triaged && message.sent)
            ? parseAddress(message.from).name
            : splitAddresses(message.to)
                .map((address) => parseAddress(address).name)
                .join(", ") || "No recipient";

        return (
          <li
            key={message.id}
            data-mail-id={message.id}
            onPointerEnter={() => {
              if (!message.threadId || message.draft) return;
              hoverTimer.current = setTimeout(() => {
                void utils.gmail.thread.prefetch({
                  id: message.threadId,
                  includeTrash: message.trashed,
                });
              }, PREFETCH_AFTER_MS);
            }}
            onPointerLeave={() => clearTimeout(hoverTimer.current)}
          >
            <button
              ref={selected ? selectedRef : undefined}
              type="button"
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(message)}
              className={cn(
                "relative w-full cursor-pointer py-3 pr-4 pl-7 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                selected ? "bg-secondary" : "hover:bg-secondary/50",
              )}
            >
              {unread && (
                <span className="absolute top-[18px] left-3 size-2 rounded-full bg-primary">
                  <span className="sr-only">Unread</span>
                </span>
              )}
              <span className="flex items-baseline justify-between gap-3">
                <span
                  className={cn(
                    "truncate text-sm",
                    unread ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {name}
                </span>
                <time className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatListDate(message.date)}
                </time>
              </span>
              <span className={cn("mt-0.5 block truncate text-sm", unread && "font-medium")}>
                {message.subject || "(no subject)"}
              </span>
              {triaged ? (
                <>
                  <span className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                    <OrionBelt className="mt-0.5 size-3.5" />
                    <span className="line-clamp-2">{triaged.reason}</span>
                  </span>
                  {(triaged.dueAt || triaged.hasDraft) && (
                    <span className="mt-1.5 flex items-center gap-3 pl-5">
                      {triaged.dueAt && <DueChip dueAt={triaged.dueAt} />}
                      {triaged.hasDraft && (
                        <span className="text-xs font-medium text-ai-accent">Reply ready</span>
                      )}
                    </span>
                  )}
                </>
              ) : (
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                  {message.snippet}
                </span>
              )}
            </button>
          </li>
        );
      })}
      {(hasMore || isLoadingMore || loadMoreFailed) && (
        <li className="p-3">
          <Button variant="ghost" className="w-full" disabled={isLoadingMore} onClick={onLoadMore}>
            {isLoadingMore && <Loader2 className="animate-spin" />}
            {isLoadingMore ? "Loading" : loadMoreFailed ? "Didn’t load. Try again" : "Load older"}
          </Button>
        </li>
      )}
    </ul>
  );
}
