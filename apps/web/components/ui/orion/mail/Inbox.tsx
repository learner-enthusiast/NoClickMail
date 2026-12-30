"use client";

import { useState } from "react";
import type { MailSource } from "~/hooks/gmail/lists";
import { cn } from "~/lib/utils";
import { MailView } from "./MailView";

const FILTERS: { label: string; source: MailSource; emptyText: string }[] = [
  { label: "All", source: { kind: "inbox" }, emptyText: "Your inbox is empty." },
  {
    label: "Unread",
    source: { kind: "category", category: "primary_unread" },
    emptyText: "You’ve read everything in Primary.",
  },
  {
    label: "Updates",
    source: { kind: "category", category: "updates" },
    emptyText: "No updates.",
  },
  {
    label: "Social",
    source: { kind: "category", category: "social" },
    emptyText: "No social email.",
  },
  {
    label: "Promotions",
    source: { kind: "category", category: "promotions" },
    emptyText: "No promotions.",
  },
  {
    label: "Subscriptions",
    source: { kind: "category", category: "subscriptions" },
    emptyText: "No subscriptions.",
  },
];

export function Inbox() {
  const [index, setIndex] = useState(0);
  const filter = FILTERS[index]!;

  return (
    <MailView
      title="Inbox"
      folder="inbox"
      source={filter.source}
      emptyText={filter.emptyText}
      filters={
        <div
          role="group"
          aria-label="Filter inbox"
          className="flex gap-1 overflow-x-auto px-3 [scrollbar-width:none]"
        >
          {FILTERS.map(({ label }, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                "h-9 shrink-0 cursor-pointer border-b-2 px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                i === index
                  ? "border-primary font-medium"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      }
    />
  );
}
