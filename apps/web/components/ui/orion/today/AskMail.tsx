"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUp } from "lucide-react";
import type { RouterOutputs } from "@repo/trpc/client";
import { formatListDate, type MailSummary, parseAddress } from "~/lib/mail";
import { cn } from "~/lib/utils";
import { trpc } from "~/trpc/client";
import { MailReader } from "../mail/MailReader";
import { Runner, Whale } from "../mascots";
import { Entrance } from "../motion/Entrance";

type Answer = RouterOutputs["assistant"]["ask"];
type Turn = { id: number; question: string; answer?: Answer; error?: string };

const EXAMPLES = [
  "What did we agree on price?",
  "When does my next booking start?",
  "Who still owes me a document?",
];

export function AskMail() {
  const fromUrl = useSearchParams().get("q");
  const { mutateAsync: ask, isPending } = trpc.assistant.ask.useMutation();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [reading, setReading] = useState<MailSummary | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const asked = useRef<string | null>(null);
  const nextId = useRef(0);

  async function submit(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3 || isPending) return;
    const id = nextId.current++;
    setQuestion("");
    setTurns((all) => [...all, { id, question: trimmed }]);
    const finish = (result: Partial<Turn>) =>
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)));
    try {
      finish({ answer: await ask({ question: trimmed }) });
    } catch (error) {
      finish({ error: error instanceof Error ? error.message : "That didn’t work. Try again." });
    }
  }

  // A question typed into the command menu arrives in the address. Ask it once.
  useEffect(() => {
    if (!fromUrl || asked.current === fromUrl) return;
    asked.current = fromUrl;
    void submit(fromUrl);
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns]);

  if (reading) {
    return (
      <MailReader
        key={reading.id}
        summary={reading}
        folder={reading.inInbox ? "inbox" : "sent"}
        onBack={() => setReading(null)}
        alwaysBack
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 py-10">
          {turns.length === 0 && <Whale className="mb-8 w-44" />}
          <h1 className="text-2xl font-semibold tracking-tight">Ask your mail</h1>
          <p className="mt-2 text-muted-foreground">
            Orion searches your whole mailbox and shows which emails the answer came from.
          </p>

          {turns.length === 0 && (
            <Entrance className="mt-8 flex flex-col items-start gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  data-enter
                  type="button"
                  onClick={() => void submit(example)}
                  className="cursor-pointer rounded-md border border-border bg-card px-4 py-2.5 text-left text-sm transition-colors outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {example}
                </button>
              ))}
            </Entrance>
          )}

          <div className="mt-8 space-y-10" aria-live="polite">
            {turns.map((turn) => (
              <Entrance key={turn.id} as="section">
                <h2 className="text-lg font-medium">{turn.question}</h2>
                {turn.error ? (
                  <p role="alert" className="mt-3 text-sm text-destructive">
                    {turn.error}
                  </p>
                ) : !turn.answer ? (
                  <p
                    role="status"
                    className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"
                  >
                    <Runner className="w-8" />
                    Reading your mail
                  </p>
                ) : (
                  <AnswerView answer={turn.answer} onRead={setReading} />
                )}
              </Entrance>
            ))}
          </div>
          <div ref={endRef} />
        </div>
      </div>

      <form
        className="mx-auto w-full max-w-2xl px-4 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(question);
        }}
      >
        <div className="relative">
          <input
            autoFocus
            aria-label="Your question"
            placeholder="What do you want to know?"
            maxLength={500}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            className="h-12 w-full rounded-lg border border-border bg-card pr-12 pl-4 outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button
            type="submit"
            aria-label="Ask"
            disabled={question.trim().length < 3 || isPending}
            className="absolute top-2 right-2 flex size-8 cursor-pointer items-center justify-center rounded-md bg-primary text-primary-foreground transition active:scale-95 disabled:cursor-default disabled:opacity-40"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}

function AnswerView({ answer, onRead }: { answer: Answer; onRead: (mail: MailSummary) => void }) {
  return (
    <div className="mt-3">
      <p
        className={cn(
          "leading-relaxed whitespace-pre-wrap",
          !answer.found && "text-muted-foreground",
        )}
      >
        {answer.answer.split(/(\[\d+\])/).map((part, index) => {
          const source = answer.sources[Number(part.match(/^\[(\d+)\]$/)?.[1]) - 1];
          return source ? (
            <button
              key={index}
              type="button"
              aria-label={`Open source: ${source.subject || "no subject"}`}
              onClick={() => onRead(source)}
              className="mx-0.5 inline-flex h-5 min-w-5 cursor-pointer items-center justify-center rounded bg-ai-accent/15 px-1 align-text-bottom text-xs font-medium text-ai-accent hover:bg-ai-accent/25"
            >
              {part.slice(1, -1)}
            </button>
          ) : (
            part
          );
        })}
      </p>
      {answer.sources.length > 0 && <SourceList sources={answer.sources} onRead={onRead} />}
      {!answer.found && answer.searched.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Searched for: {answer.searched.join("; ")}
        </p>
      )}
    </div>
  );
}

export function SourceList({
  sources,
  onRead,
}: {
  sources: MailSummary[];
  onRead: (mail: MailSummary) => void;
}) {
  return (
    <ol className="mt-4 divide-y divide-border border-y border-border text-sm">
      {sources.map((source, index) => (
        <li key={source.id}>
          <button
            type="button"
            onClick={() => onRead(source)}
            className="flex w-full cursor-pointer items-baseline gap-3 py-2 text-left outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="w-4 shrink-0 text-xs text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {source.subject || "(no subject)"}
              <span className="text-muted-foreground">
                , {source.sent ? "you" : parseAddress(source.from).name}
              </span>
            </span>
            <time className="shrink-0 text-xs text-muted-foreground">
              {formatListDate(source.date)}
            </time>
          </button>
        </li>
      ))}
    </ol>
  );
}
