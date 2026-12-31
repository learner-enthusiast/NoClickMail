"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlarmClock,
  Archive,
  ArrowLeft,
  ExternalLink,
  Forward,
  MailOpen,
  Reply,
  ReplyAll,
  Trash2,
  Undo2,
} from "lucide-react";
import { Avatar, AvatarFallback } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useAccounts } from "~/hooks/accounts";
import {
  buildForward,
  buildReply,
  formatFullDate,
  formatListDate,
  type MailDetail,
  type MailSummary,
  otherRecipients,
  parseAddress,
  splitAddresses,
} from "~/lib/mail";
import { trpc } from "~/trpc/client";
import { OrionBelt } from "../workspace/OrionBelt";
import { isTypingTarget, useWorkspace } from "../workspace/WorkspaceProvider";
import { Entrance } from "../motion/Entrance";
import { PickTime } from "../workspace/PickTime";
import { Attachments } from "./Attachments";
import { MailBody } from "./MailBody";
import { ReplyAssist } from "./ReplyAssist";
import { Unsubscribe } from "./Unsubscribe";

export type MailFolderKind = "inbox" | "sent" | "drafts" | "trash" | "label";

export type MailReaderProps = {
  summary: MailSummary;
  folder: MailFolderKind;
  onBack: () => void;
  onArchive?: () => void;
  onSnooze?: (until: Date) => void;
  onTrash?: () => void;
  onRestore?: () => void;
  onDeleteForever?: () => void;
  onMarkUnread?: () => void;
  /** Keep the back button on wide screens, for pages without a list beside the email. */
  alwaysBack?: boolean;
};

function ToolbarButton({
  label,
  shortcut,
  onClick,
  children,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      onClick={onClick}
      className="text-muted-foreground hover:text-foreground"
    >
      {children}
    </Button>
  );
}

export function MailReader({
  summary,
  folder,
  onBack,
  onArchive,
  onSnooze,
  onTrash,
  onRestore,
  onDeleteForever,
  onMarkUnread,
  alwaysBack = false,
}: MailReaderProps) {
  const isDraft = folder === "drafts";
  const ownEmail = useAccounts().current?.email ?? undefined;
  const [snoozing, setSnoozing] = useState(false);
  const { startDraft, askOrion, setOpenMail } = useWorkspace();

  const thread = trpc.gmail.thread.useQuery(
    { id: summary.threadId, includeTrash: folder === "trash" },
    { enabled: !isDraft && Boolean(summary.threadId) },
  );
  const draft = trpc.gmail.getDraftMessage.useQuery({ id: summary.id }, { enabled: isDraft });
  const { isPending, isError, refetch } = isDraft ? draft : thread;

  const messages: MailDetail[] = useMemo(
    () => (isDraft ? (draft.data ? [draft.data] : []) : (thread.data?.messages ?? [])),
    [isDraft, draft.data, thread.data],
  );
  const latest = messages[messages.length - 1];
  const canReplyAll = Boolean(
    latest &&
    (latest.sent
      ? splitAddresses(latest.cc).length > 0
      : otherRecipients(latest, ownEmail).length > 0),
  );

  const subject = summary.subject || "(no subject)";
  useEffect(() => {
    if (isDraft) return;
    setOpenMail({ id: summary.id, from: parseAddress(summary.from).name, subject });
    return () => setOpenMail(null);
  }, [isDraft, setOpenMail, subject, summary.from, summary.id]);

  function reply(all: boolean) {
    if (latest) startDraft(buildReply(latest, { all, ownEmail }));
  }
  function forward() {
    if (latest) startDraft(buildForward(latest));
  }

  useEffect(() => {
    if (isDraft || !latest) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event)) return;
      if (event.key === "r") reply(false);
      else if (event.key === "h" && onSnooze) setSnoozing(true);
      else if (event.key === "a" && canReplyAll) reply(true);
      else if (event.key === "f") forward();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <article className="flex h-full min-h-0 flex-col" aria-label={subject}>
      <div className="flex h-14 shrink-0 items-center gap-0.5 border-b border-border px-2 lg:px-4">
        <span className={alwaysBack ? undefined : "lg:hidden"}>
          <ToolbarButton label="Back to list" onClick={onBack}>
            <ArrowLeft />
          </ToolbarButton>
        </span>
        {onArchive && (
          <ToolbarButton label="Archive" shortcut="E" onClick={onArchive}>
            <Archive />
          </ToolbarButton>
        )}
        {onSnooze && (
          <>
            <ToolbarButton label="Snooze" shortcut="H" onClick={() => setSnoozing(true)}>
              <AlarmClock />
            </ToolbarButton>
            <PickTime
              open={snoozing}
              onOpenChange={setSnoozing}
              title="Snooze until"
              description="It leaves your inbox and comes back unread."
              action="Snooze"
              onPick={onSnooze}
            />
          </>
        )}
        {onRestore && (
          <ToolbarButton label="Restore from trash" onClick={onRestore}>
            <Undo2 />
          </ToolbarButton>
        )}
        {onTrash && (
          <ToolbarButton label="Move to trash" shortcut="#" onClick={onTrash}>
            <Trash2 />
          </ToolbarButton>
        )}
        {onDeleteForever && (
          <ToolbarButton
            label={isDraft ? "Delete draft" : "Delete forever"}
            onClick={onDeleteForever}
          >
            <Trash2 />
          </ToolbarButton>
        )}
        {onMarkUnread && (
          <ToolbarButton label="Mark as unread" shortcut="U" onClick={onMarkUnread}>
            <MailOpen />
          </ToolbarButton>
        )}
        {!isDraft && (
          <Button
            variant="ghost"
            className="ml-auto text-ai-accent hover:text-ai-accent"
            onClick={() =>
              askOrion(
                `Summarize the email “${subject}” from ${parseAddress(summary.from).name}. (Gmail message ID: ${summary.id})`,
              )
            }
          >
            <OrionBelt />
            Summarize
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <Entrance className="mx-auto max-w-3xl px-4 py-6 lg:px-8">
          <h1 className="text-xl leading-snug font-semibold tracking-tight text-balance break-words">
            {subject}
          </h1>

          {!isDraft && latest?.unsubscribe && folder !== "trash" && (
            <Unsubscribe message={latest} />
          )}

          {isPending && (
            <div className="mt-6 space-y-3" aria-label="Loading email">
              <Skeleton className="h-10 w-64" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          )}
          {isError && (
            <div className="mt-6 text-sm">
              <p className="text-destructive">This email didn’t load.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          )}

          <div className="mt-4 divide-y divide-border">
            {messages.map((message, index) => (
              <ThreadMessage
                key={message.id}
                message={message}
                startOpen={index === messages.length - 1 || message.id === summary.id}
              />
            ))}
          </div>

          {isDraft && latest && (
            <Button variant="outline" asChild>
              <a
                href="https://mail.google.com/mail/#drafts"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink />
                Edit in Gmail
              </a>
            </Button>
          )}
          {!isDraft && folder !== "trash" && latest && <ReplyAssist latest={latest} />}
          {!isDraft && latest && (
            <div className="flex flex-wrap gap-2 pt-2 pb-8">
              <Button variant="outline" title="Reply (R)" onClick={() => reply(false)}>
                <Reply />
                Reply
              </Button>
              {canReplyAll && (
                <Button variant="outline" title="Reply all (A)" onClick={() => reply(true)}>
                  <ReplyAll />
                  Reply all
                </Button>
              )}
              <Button variant="outline" title="Forward (F)" onClick={forward}>
                <Forward />
                Forward
              </Button>
            </div>
          )}
        </Entrance>
      </div>
    </article>
  );
}

function ThreadMessage({ message, startOpen }: { message: MailDetail; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const from = parseAddress(message.from);
  const recipients = [...splitAddresses(message.to), ...splitAddresses(message.cc)]
    .map((address) => parseAddress(address).name)
    .join(", ");

  return (
    <section className="py-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Avatar className="size-9">
          <AvatarFallback className="bg-secondary text-sm">
            {from.name.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-medium">{from.name}</span>
            <time
              className="shrink-0 text-xs text-muted-foreground"
              title={formatFullDate(message.date)}
            >
              {formatListDate(message.date)}
            </time>
          </span>
          <span className="block truncate text-sm text-muted-foreground">
            {open ? (recipients ? `To ${recipients}` : from.email) : message.snippet}
          </span>
        </span>
      </button>

      {open && (
        <div className="pt-5">
          <MailBody message={message} />
          {/* A draft is listed by its own id, which can't be used to fetch its files. */}
          <Attachments messageId={message.draft ? null : message.id} files={message.attachments} />
        </div>
      )}
    </section>
  );
}
