"use client";

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { formatListDate, type MailSummary, parseAddress, splitAddresses } from "~/lib/mail";
import { cn } from "~/lib/utils";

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

  return (
    <ul className="divide-y divide-border">
      {messages.map((message) => {
        const selected = message.id === selectedId;
        const unread = showUnread && message.unread;
        const name =
          peer === "from"
            ? parseAddress(message.from).name
            : splitAddresses(message.to)
                .map((address) => parseAddress(address).name)
                .join(", ") || "No recipient";

        return (
          <li key={message.id}>
            <button
              ref={selected ? selectedRef : undefined}
              type="button"
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(message)}
              className={cn(
                "relative w-full cursor-pointer py-3 pr-4 pl-7 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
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
              <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                {message.snippet}
              </span>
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
