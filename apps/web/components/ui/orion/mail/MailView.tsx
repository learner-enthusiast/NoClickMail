"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, Search, X } from "lucide-react";
import { toast } from "sonner";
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
import { type MailSource, useMailActions, useMailList } from "~/hooks/gmail/lists";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "~/components/ui/resizable";
import { useMarkDone } from "~/hooks/assistant";
import { collapseRow } from "~/lib/gsap";
import type { MailSummary } from "~/lib/mail";
import { cn } from "~/lib/utils";
import { SidePane } from "../workspace/SidePane";
import { isTypingTarget, useListPane } from "../workspace/WorkspaceProvider";
import { MailList } from "./MailList";
import { formatWhen } from "../workspace/PickTime";
import { type MailFolderKind, MailReader } from "./MailReader";

export type MailViewProps = {
  title: string;
  folder: MailFolderKind;
  source: MailSource;
  emptyText: string;
  /** Shown under the search box, for example the inbox categories. */
  filters?: React.ReactNode;
  /** Replaces the plain message when the list is empty or still being prepared. */
  empty?: React.ReactNode;
};

export function MailView(props: MailViewProps) {
  const q = useSearchParams().get("q") ?? "";
  // A new folder or search starts with a fresh list and nothing selected.
  return <MailFolder key={`${JSON.stringify(props.source)}|${q}`} {...props} q={q} />;
}

function MailFolder({
  title,
  folder,
  source,
  emptyText,
  filters,
  empty,
  q,
}: MailViewProps & { q: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { listOpen, setListOpen } = useListPane();
  const markDone = useMarkDone();
  const sorted = source.kind === "triage";
  const list = useMailList(source, q);
  const actions = useMailActions();
  const { messages } = list;

  const [selected, setSelected] = useState<MailSummary | null>(null);
  const [search, setSearch] = useState(q);
  const [confirming, setConfirming] = useState<MailSummary | null>(null);
  const showUnread = folder === "inbox" || folder === "label";

  function open(message: MailSummary) {
    setSelected(message);
    if (showUnread && message.unread) {
      actions
        .setUnread(message.id, false)
        .catch(() => toast.error("Couldn’t mark the email as read"));
    }
  }

  /** Move to the neighbour before the current email leaves the list. */
  function advanceFrom(message: MailSummary) {
    const index = messages.findIndex((item) => item.id === message.id);
    const next = messages[index + 1] ?? messages[index - 1] ?? null;
    if (selected?.id !== message.id) return;
    // On small screens the reader covers the list, so go back to it instead.
    if (next && window.innerWidth >= 1024) open(next);
    else setSelected(null);
  }

  function undoable(message: string, undo: () => Promise<unknown>) {
    toast.success(message, {
      action: {
        label: "Undo",
        onClick: () => void undo().catch(() => toast.error("Couldn’t undo that")),
      },
    });
  }

  async function archive(message: MailSummary) {
    advanceFrom(message);
    try {
      await collapseRow(message.id);
      // Mail you sent isn't in the inbox, so there is nothing to archive, only to tick off.
      const inInbox = message.inInbox || !sorted;
      await Promise.all([
        inInbox && actions.archive(message.id),
        sorted && markDone(message.threadId),
      ]);
      undoable(inInbox ? "Archived" : "Done", () =>
        Promise.all([
          inInbox && actions.unarchive(message.id),
          sorted && markDone(message.threadId, false),
        ]),
      );
    } catch {
      toast.error("Couldn’t archive the email");
    }
  }

  async function snooze(message: MailSummary, until: Date) {
    advanceFrom(message);
    try {
      await collapseRow(message.id);
      const bringBack = await actions.snooze(message, until);
      undoable(`Snoozed until ${formatWhen(until)}`, bringBack);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t snooze the email");
    }
  }

  async function trash(message: MailSummary) {
    advanceFrom(message);
    try {
      await collapseRow(message.id);
      await actions.trash(message.id);
      undoable("Moved to trash", () => actions.restore(message.id));
    } catch {
      toast.error("Couldn’t move the email to trash");
    }
  }

  async function restore(message: MailSummary) {
    advanceFrom(message);
    try {
      await actions.restore(message.id);
      toast.success("Restored");
    } catch {
      toast.error("Couldn’t restore the email");
    }
  }

  async function deleteForever(message: MailSummary) {
    setConfirming(null);
    advanceFrom(message);
    try {
      await actions.deleteForever(message.id, folder === "drafts");
      toast.success(folder === "drafts" ? "Draft deleted" : "Deleted forever");
    } catch {
      toast.error("Couldn’t delete that");
    }
  }

  function markUnread(message: MailSummary) {
    setSelected(null);
    actions.setUnread(message.id, true).catch(() => toast.error("Couldn’t mark it as unread"));
  }

  const canArchive = folder === "inbox";
  const canTrash = folder === "inbox" || folder === "label" || folder === "sent";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event)) return;
      const index = selected ? messages.findIndex((item) => item.id === selected.id) : -1;
      const next = messages[index + 1];
      const previous = messages[index - 1];

      if (event.key === "j" && next) open(next);
      else if (event.key === "k" && previous) open(previous);
      else if (event.key === "/") document.getElementById("mail-search")?.focus();
      else if (event.key === "Escape" && selected) setSelected(null);
      else if (event.key === "e" && selected && canArchive) void archive(selected);
      else if (event.key === "#" && selected && canTrash) void trash(selected);
      else if (event.key === "u" && selected && showUnread) markUnread(selected);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function applySearch(value: string) {
    const text = value.trim();
    router.replace(text ? `${pathname}?q=${encodeURIComponent(text)}` : pathname);
  }

  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="orion.mail" className="min-h-0">
      <SidePane
        id="mail-list"
        order={1}
        defaultSize={36}
        minSize={24}
        maxSize={60}
        open={listOpen}
        onOpenChange={setListOpen}
        // On small screens the list and the email take turns filling the page.
        className={cn("max-lg:!flex-1", selected && "max-lg:hidden")}
      >
        <section aria-label={title} className="flex h-full min-h-0 min-w-64 flex-col">
          <header className="shrink-0 border-b border-border">
            <div className="flex h-14 items-center gap-1 pr-2 pl-4">
              <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">
                {title}
              </h1>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Refresh"
                title="Refresh"
                className="text-muted-foreground"
                onClick={list.refetch}
              >
                <RefreshCw
                  className={cn(list.isRefreshing && "animate-spin motion-reduce:animate-none")}
                />
              </Button>
            </div>
            <form
              role="search"
              className="relative mx-4 mb-3"
              onSubmit={(event) => {
                event.preventDefault();
                applySearch(search);
              }}
            >
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <input
                id="mail-search"
                aria-label={`Search ${title.toLowerCase()}`}
                placeholder={`Search ${title.toLowerCase()}`}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-9 w-full rounded-md bg-secondary pr-9 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              />
              {(search || q) && (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="absolute top-0 right-0 flex size-9 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearch("");
                    if (q) applySearch("");
                  }}
                >
                  <X className="size-4" />
                </button>
              )}
            </form>
            {filters}
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.isPending ? (
              <ListSkeleton />
            ) : list.isError ? (
              <div className="p-6 text-sm">
                <p className="font-medium">{title} didn’t load</p>
                <p className="mt-1 text-muted-foreground">{list.error?.message}</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={list.refetch}>
                  Try again
                </Button>
              </div>
            ) : messages.length === 0 && !list.hasMore ? (
              (empty ?? (
                <p className="p-6 text-sm text-muted-foreground">
                  {q ? `Nothing in ${title.toLowerCase()} matches “${q}”.` : emptyText}
                </p>
              ))
            ) : (
              <MailList
                messages={messages}
                selectedId={selected?.id ?? null}
                peer={folder === "sent" || folder === "drafts" ? "to" : "from"}
                showUnread={showUnread}
                onSelect={open}
                hasMore={list.hasMore}
                isLoadingMore={list.isLoadingMore}
                loadMoreFailed={list.loadMoreFailed}
                onLoadMore={list.loadMore}
              />
            )}
          </div>
        </section>
      </SidePane>
      <ResizableHandle className="max-lg:hidden" />

      <ResizablePanel
        id="mail-reader"
        order={2}
        minSize={40}
        className={cn("min-w-0 max-lg:!flex-1", !selected && "max-lg:hidden")}
      >
        {selected ? (
          <MailReader
            key={selected.id}
            summary={selected}
            folder={folder}
            onBack={() => setSelected(null)}
            onArchive={canArchive ? () => void archive(selected) : undefined}
            onSnooze={canArchive ? (until) => void snooze(selected, until) : undefined}
            onTrash={canTrash ? () => void trash(selected) : undefined}
            onRestore={folder === "trash" ? () => void restore(selected) : undefined}
            onDeleteForever={
              folder === "trash" || folder === "drafts" ? () => setConfirming(selected) : undefined
            }
            onMarkUnread={showUnread ? () => markUnread(selected) : undefined}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-8">
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 text-sm text-muted-foreground">
              {[
                ["J / K", "Next or previous email"],
                ["C", "Compose"],
                ["/", "Search this folder"],
                ["Ctrl K", "Go anywhere"],
                ["Ctrl J", "Ask Orion"],
                ["Ctrl B", "Show or hide the sidebar"],
                ["Ctrl \\", "Show or hide the list"],
              ].map(([keys, action]) => (
                <div key={keys} className="contents">
                  <dt className="text-right font-medium text-foreground">{keys}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </ResizablePanel>

      <Dialog open={confirming !== null} onOpenChange={(isOpen) => !isOpen && setConfirming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {folder === "drafts" ? "Delete this draft?" : "Delete this email forever?"}
            </DialogTitle>
            <DialogDescription>
              “{confirming?.subject || "(no subject)"}” will be removed from Gmail. This can’t be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              onClick={() => confirming && void deleteForever(confirming)}
            >
              {folder === "drafts" ? "Delete draft" : "Delete forever"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ResizablePanelGroup>
  );
}

function ListSkeleton() {
  return (
    <div aria-label="Loading" className="divide-y divide-border">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="space-y-2 py-3.5 pr-4 pl-7">
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="h-3.5 w-3/5" />
        </div>
      ))}
    </div>
  );
}
