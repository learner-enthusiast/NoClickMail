"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, Loader2, Minus, Paperclip, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { gmailSentContacts } from "~/hooks/gmail";
import {
  type ComposeDraft,
  formatSize,
  MAX_ATTACHMENT_BYTES,
  parseAddress,
  splitAddresses,
  toBase64,
} from "~/lib/mail";
import { trpc } from "~/trpc/client";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { FreeTimes } from "./FreeTimes";
import { formatWhen, PickTime } from "./PickTime";
import { useWorkspace } from "./WorkspaceProvider";

/** The server waits ten seconds before it sends. Stop offering Undo just before that. */
const UNDO_MS = 9_000;

const FIELD =
  "h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground";

function invalidAddress(value: string): string | undefined {
  return splitAddresses(value).find(
    (address) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parseAddress(address).email),
  );
}

const attachedSize = (draft: ComposeDraft) =>
  [...(draft.files ?? []), ...(draft.forwarded ?? [])].reduce((sum, file) => sum + file.size, 0);

export function Compose() {
  const { draft, composeOpen } = useWorkspace();
  return draft && composeOpen ? <ComposeWindow /> : null;
}

function ComposeWindow() {
  const { draft, updateDraft, minimizeCompose, discardDraft, startDraft, hasDraft } =
    useWorkspace();
  const utils = trpc.useUtils();
  const { mutateAsync: send } = trpc.later.send.useMutation();
  const { mutateAsync: cancel } = trpc.later.cancel.useMutation();
  const [isSending, setIsSending] = useState(false);
  const [picking, setPicking] = useState<"later" | "free" | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: contacts } = gmailSentContacts({ maxMessages: 50, limit: 30 });
  const [showCc, setShowCc] = useState(Boolean(draft?.cc));
  const [error, setError] = useState<string | null>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  useEffect(() => {
    if (toRef.current?.value) {
      // A reply quotes the original below, so start typing above it.
      bodyRef.current?.focus();
      bodyRef.current?.setSelectionRange(0, 0);
      bodyRef.current?.scrollTo({ top: 0 });
    } else {
      toRef.current?.focus();
    }
  }, []);

  const windowRef = useRef<HTMLElement>(null);
  useGSAP(() => {
    if (prefersReducedMotion()) return;
    gsap.from(windowRef.current, { y: 48, opacity: 0, duration: 0.32, clearProps: "all" });
  }, []);

  if (!draft) return null;

  function attach(files: File[]) {
    if (!draft || files.length === 0) return;
    const next = { ...draft, files: [...(draft.files ?? []), ...files] };
    if (attachedSize(next) > MAX_ATTACHMENT_BYTES) {
      setError("Attachments can add up to 18 MB. Share bigger files as a link.");
      return;
    }
    if (next.files.length > 20) {
      setError("You can attach up to 20 files.");
      return;
    }
    setError(null);
    updateDraft({ files: next.files });
  }

  function insert(text: string) {
    const field = bodyRef.current;
    if (!draft || !field) return;
    const at = field.selectionStart;
    const before = draft.body.slice(0, at);
    const lead = before && !before.endsWith("\n") ? "\n\n" : "";
    updateDraft({ body: `${before}${lead}${text}\n${draft.body.slice(field.selectionEnd)}` });
  }

  /** Runs from a toast after this window has gone, so it only uses what it was given. */
  async function undo(id: string, sent: ComposeDraft) {
    const busy = hasDraft();
    try {
      await cancel({ id, keepDraft: busy });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t stop the email");
      return;
    }
    void utils.later.list.invalidate();
    if (busy) toast.message("Not sent. It’s in Drafts, because you’re writing another email.");
    else startDraft(sent);
  }

  async function handleSend(sendAt?: Date) {
    if (!draft || isSending) return;
    if (splitAddresses(draft.to).length === 0) {
      setError("Add at least one recipient.");
      toRef.current?.focus();
      return;
    }
    const invalid = invalidAddress(draft.to) ?? invalidAddress(draft.cc);
    if (invalid) {
      setError(`“${invalid}” isn’t a valid email address.`);
      return;
    }
    setError(null);
    setIsSending(true);
    let item: Awaited<ReturnType<typeof send>>;
    try {
      const files = await Promise.all(
        (draft.files ?? []).map(async (file) => ({
          filename: file.name,
          mimeType: file.type,
          data: await toBase64(file),
        })),
      );
      item = await send({
        to: draft.to,
        cc: draft.cc || undefined,
        subject: draft.subject,
        body: draft.body,
        threadId: draft.threadId,
        inReplyTo: draft.inReplyTo,
        references: draft.references,
        files,
        forwarded: draft.forwarded?.map(({ messageId, partId }) => ({ messageId, partId })),
        sendAt: sendAt?.toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The email wasn’t sent. Try again.");
      return;
    } finally {
      setIsSending(false);
    }
    const sent = draft;
    discardDraft();
    void utils.later.list.invalidate();
    toast.success(sendAt ? `Goes out ${formatWhen(sendAt)}` : "Email sent", {
      duration: UNDO_MS,
      action: { label: "Undo", onClick: () => void undo(item.id, sent) },
    });
    if (sendAt) return;
    // The server also announces this, unless that connection is down.
    setTimeout(() => {
      void utils.later.list.invalidate();
      void utils.gmail.listSentMessages.invalidate();
      if (sent.threadId) void utils.gmail.thread.invalidate({ id: sent.threadId });
    }, 13_000);
  }

  const attached = [
    ...(draft.forwarded ?? []).map((file) => ({
      key: `${file.messageId}-${file.partId}`,
      name: file.filename,
      size: file.size,
      remove: () => updateDraft({ forwarded: draft.forwarded?.filter((f) => f !== file) }),
    })),
    ...(draft.files ?? []).map((file, index) => ({
      key: `${index}-${file.name}`,
      name: file.name,
      size: file.size,
      remove: () => updateDraft({ files: draft.files?.filter((f) => f !== file) }),
    })),
  ];

  return (
    <section
      ref={windowRef}
      aria-label={draft.threadId ? "Reply" : "New email"}
      onKeyDown={(event) => {
        // Keys pressed in a dialog opened from here arrive here too.
        if (picking) return;
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void handleSend();
        if (event.key === "Escape") minimizeCompose();
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(false);
        attach([...event.dataTransfer.files]);
      }}
      className="fixed inset-0 z-50 flex flex-col bg-card sm:inset-auto sm:right-6 sm:bottom-0 sm:h-[min(560px,85svh)] sm:w-[540px] sm:rounded-t-lg sm:border sm:border-b-0 sm:border-border sm:shadow-2xl"
    >
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border pr-2 pl-4">
        <h2 className="text-sm font-medium">{draft.threadId ? "Reply" : "New email"}</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Minimize" onClick={minimizeCompose}>
          <Minus />
        </Button>
      </header>

      <div className="shrink-0 px-4">
        <div className="flex items-center gap-3 border-b border-border">
          <label htmlFor={`${id}-to`} className="w-14 text-sm text-muted-foreground">
            To
          </label>
          <input
            ref={toRef}
            id={`${id}-to`}
            list={`${id}-contacts`}
            autoComplete="off"
            value={draft.to}
            onChange={(event) => updateDraft({ to: event.target.value })}
            className={FIELD}
          />
          {!showCc && (
            <Button variant="ghost" size="xs" onClick={() => setShowCc(true)}>
              Add Cc
            </Button>
          )}
        </div>
        <datalist id={`${id}-contacts`}>
          {contacts?.contacts.map((contact) => (
            <option key={contact.email} value={contact.email}>
              {contact.name ?? contact.email}
            </option>
          ))}
        </datalist>
        {showCc && (
          <div className="flex items-center gap-3 border-b border-border">
            <label htmlFor={`${id}-cc`} className="w-14 text-sm text-muted-foreground">
              Cc
            </label>
            <input
              id={`${id}-cc`}
              list={`${id}-contacts`}
              autoComplete="off"
              value={draft.cc}
              onChange={(event) => updateDraft({ cc: event.target.value })}
              className={FIELD}
            />
          </div>
        )}
        <div className="flex items-center gap-3 border-b border-border">
          <label htmlFor={`${id}-subject`} className="w-14 text-sm text-muted-foreground">
            Subject
          </label>
          <input
            id={`${id}-subject`}
            value={draft.subject}
            onChange={(event) => updateDraft({ subject: event.target.value })}
            className={FIELD}
          />
        </div>
      </div>

      <textarea
        ref={bodyRef}
        aria-label="Message"
        value={draft.body}
        onChange={(event) => updateDraft({ body: event.target.value })}
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          // Text copied from a document can carry a picture of itself. Keep the text.
          if (files.length === 0 || event.clipboardData.types.includes("text/plain")) return;
          event.preventDefault();
          attach(files);
        }}
        className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-[15px] leading-relaxed outline-none"
      />

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-primary bg-card/90 text-sm font-medium">
          Drop files to attach them
        </div>
      )}
      {attached.length > 0 && (
        <ul
          aria-label="Attachments"
          className="flex max-h-28 shrink-0 flex-wrap gap-2 overflow-y-auto px-4 pb-3"
        >
          {attached.map(({ key, name, size, remove }) => (
            <li
              key={key}
              className="flex h-8 max-w-full items-center gap-2 rounded-md border border-border pl-3 text-sm"
            >
              <span className="min-w-0 truncate">{name}</span>
              <span className="shrink-0 text-muted-foreground">{formatSize(size)}</span>
              <button
                type="button"
                aria-label={`Remove ${name}`}
                disabled={isSending}
                onClick={remove}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="px-4 pb-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <footer className="flex shrink-0 items-center justify-between border-t border-border p-3">
        <div className="flex items-center gap-1">
          <div className="mr-1 flex">
            <Button
              onClick={() => void handleSend()}
              disabled={isSending}
              title="Send (Ctrl Enter)"
              className="rounded-r-none"
            >
              {isSending && <Loader2 className="animate-spin" />}
              {isSending ? "Sending" : "Send"}
            </Button>
            <Button
              size="icon"
              aria-label="Send later"
              title="Send later"
              disabled={isSending}
              onClick={() => setPicking("later")}
              className="w-8 rounded-l-none border-l border-primary-foreground/25"
            >
              <ChevronDown />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Attach files"
            title="Attach files"
            disabled={isSending}
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip />
          </Button>
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              attach([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Offer times"
            title="Offer times you’re free"
            disabled={isSending}
            onClick={() => setPicking("free")}
          >
            <CalendarPlus />
          </Button>
        </div>
        <PickTime
          open={picking === "later"}
          onOpenChange={(open) => setPicking(open ? "later" : null)}
          title="Send later"
          description="It goes out on time even when Orion is closed."
          action="Schedule"
          onPick={(date) => void handleSend(date)}
        />
        <FreeTimes
          open={picking === "free"}
          onOpenChange={(open) => setPicking(open ? "free" : null)}
          onInsert={insert}
        />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Discard email"
          title="Discard email"
          disabled={isSending}
          onClick={() => {
            const discarded = draft;
            discardDraft();
            if (discarded.to || discarded.subject || discarded.body.trim() || attached.length) {
              toast.message("Email discarded");
            }
          }}
        >
          <Trash2 />
        </Button>
      </footer>
    </section>
  );
}
