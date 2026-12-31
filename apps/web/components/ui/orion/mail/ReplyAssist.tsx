"use client";

import { useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useOpenDraft } from "~/hooks/assistant";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import type { MailDetail } from "~/lib/mail";
import { trpc } from "~/trpc/client";
import { OrionBelt } from "../workspace/OrionBelt";
import { DueChip } from "./MailList";

const TWEAKS = ["Shorter", "Warmer", "More formal"];

/** What Orion makes of this conversation, and a reply that is ready to edit. */
export function ReplyAssist({ latest }: { latest: MailDetail }) {
  const { threadId } = latest;
  const utils = trpc.useUtils();
  const { compose } = useOpenDraft();
  const { data: insight } = trpc.assistant.thread.useQuery({ threadId });
  const write = trpc.assistant.draft.useMutation({
    onSuccess: () => {
      void utils.assistant.thread.invalidate({ threadId });
      void utils.assistant.triage.invalidate();
    },
  });
  const [instruction, setInstruction] = useState("");

  // A draft for an older message would answer the wrong thing.
  const saved = insight?.messageId === latest.id ? insight.draft : null;
  const draft = write.data?.messageId === latest.id ? write.data.draft : saved;

  const textRef = useRef<HTMLParagraphElement>(null);
  useGSAP(
    () => {
      if (!draft || prefersReducedMotion()) return;
      gsap.fromTo(
        textRef.current,
        { clipPath: "inset(0 0 100% 0)", opacity: 0.4 },
        { clipPath: "inset(0 0 0% 0)", opacity: 1, duration: 0.6, clearProps: "clipPath,opacity" },
      );
    },
    { dependencies: [draft] },
  );

  function rewrite(text: string) {
    write.mutate({ threadId, instruction: text, fresh: true });
    setInstruction("");
  }

  return (
    <section
      aria-label="Orion’s suggestion"
      className="my-2 rounded-lg border border-ai-accent/25 bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <OrionBelt busy={write.isPending} />
        <span className="font-medium">
          {insight?.reason || (latest.sent ? "Follow up" : "Reply with Orion")}
        </span>
        {insight?.dueAt && <DueChip dueAt={insight.dueAt} />}
      </div>

      {write.isPending ? (
        <div className="mt-3 space-y-2" role="status" aria-label="Writing">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ) : (
        draft && (
          <p
            ref={textRef}
            className="mt-3 max-w-[70ch] text-[15px] leading-relaxed whitespace-pre-wrap"
          >
            {draft}
          </p>
        )
      )}
      {write.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {write.error.message}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {draft ? (
          <>
            <Button size="sm" disabled={write.isPending} onClick={() => compose(latest, draft)}>
              Edit and send
            </Button>
            {TWEAKS.map((tweak) => (
              <Button
                key={tweak}
                size="sm"
                variant="outline"
                disabled={write.isPending}
                onClick={() => rewrite(`Make it ${tweak.toLowerCase()}. Keep what it says.`)}
              >
                {tweak}
              </Button>
            ))}
          </>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={write.isPending}
            onClick={() => write.mutate({ threadId })}
          >
            {latest.sent ? "Write a follow-up" : "Write a reply"}
          </Button>
        )}
        <form
          className="relative min-w-52 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (instruction.trim()) rewrite(instruction.trim());
          }}
        >
          <input
            aria-label="Tell Orion what to say"
            placeholder="Or tell Orion what to say"
            value={instruction}
            maxLength={500}
            onChange={(event) => setInstruction(event.target.value)}
            className="h-8 w-full rounded-md border border-border bg-background pr-9 pl-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="submit"
            aria-label="Write it"
            disabled={!instruction.trim() || write.isPending}
            className="absolute top-0 right-0 flex size-8 cursor-pointer items-center justify-center text-ai-accent disabled:cursor-default disabled:text-muted-foreground/50"
          >
            <ArrowUp className="size-4" />
          </button>
        </form>
      </div>
    </section>
  );
}
