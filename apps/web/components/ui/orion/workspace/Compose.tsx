"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, Minus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import { gmailSentContacts } from "~/hooks/gmail";
import { splitAddresses, parseAddress } from "~/lib/mail";
import { trpc } from "~/trpc/client";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { useWorkspace } from "./WorkspaceProvider";

const FIELD =
  "h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground";

function invalidAddress(value: string): string | undefined {
  return splitAddresses(value).find(
    (address) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parseAddress(address).email),
  );
}

export function Compose() {
  const { draft, composeOpen } = useWorkspace();
  return draft && composeOpen ? <ComposeWindow /> : null;
}

function ComposeWindow() {
  const { draft, updateDraft, minimizeCompose, discardDraft } = useWorkspace();
  const utils = trpc.useUtils();
  const { mutateAsync: send, isPending: isSending } = trpc.gmail.send.useMutation();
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

  async function handleSend() {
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
    try {
      await send({
        to: draft.to,
        cc: draft.cc || undefined,
        subject: draft.subject,
        body: draft.body,
        threadId: draft.threadId,
        inReplyTo: draft.inReplyTo,
        references: draft.references,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The email wasn’t sent. Try again.");
      return;
    }
    discardDraft();
    toast.success("Email sent");
    void utils.gmail.listSentMessages.invalidate();
    if (draft.threadId) void utils.gmail.thread.invalidate({ id: draft.threadId });
  }

  return (
    <section
      ref={windowRef}
      aria-label={draft.threadId ? "Reply" : "New email"}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void handleSend();
        if (event.key === "Escape") minimizeCompose();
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
        className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-[15px] leading-relaxed outline-none"
      />

      {Boolean(draft.droppedAttachments?.length) && (
        <p className="px-4 pb-2 text-sm text-muted-foreground">
          Attachments aren’t forwarded yet: {draft.droppedAttachments!.join(", ")}
        </p>
      )}
      {error && (
        <p role="alert" className="px-4 pb-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <footer className="flex shrink-0 items-center justify-between border-t border-border p-3">
        <Button onClick={() => void handleSend()} disabled={isSending} title="Send (Ctrl Enter)">
          {isSending && <Loader2 className="animate-spin" />}
          {isSending ? "Sending" : "Send"}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Discard email"
          title="Discard email"
          disabled={isSending}
          onClick={() => {
            const discarded = draft;
            discardDraft();
            if (discarded.to || discarded.subject || discarded.body.trim()) {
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
