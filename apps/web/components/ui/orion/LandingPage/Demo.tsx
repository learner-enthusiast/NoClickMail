"use client";

import { useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import { OrionBelt } from "../workspace/OrionBelt";

type Scene = {
  label: string;
  /** What is already on screen when you ask. */
  context: { name: string; title: string; lines: string[] };
  ask: string;
  result: { heading: string; details: [string, string][]; body?: string };
  action: string;
  done: string;
};

const SCENES: Scene[] = [
  {
    label: "Reply to an email",
    context: {
      name: "Priya Sharma",
      title: "Kickoff on Thursday?",
      lines: [
        "Hi, does Thursday at 11 still work for the kickoff?",
        "I have the deck nearly ready and can send it over whenever it helps.",
      ],
    },
    ask: "Confirm Thursday and ask for the deck beforehand.",
    result: {
      heading: "Draft reply",
      details: [["To", "Priya Sharma"]],
      body: "Hi Priya, Thursday at 11 works. Could you send the deck over beforehand so I can read it first?",
    },
    action: "Send",
    done: "Sent, because you pressed Send",
  },
  {
    label: "Schedule a meeting",
    context: {
      name: "Arjun Mehta",
      title: "Quick sync next week",
      lines: [
        "Can we find half an hour next week to go through the numbers?",
        "Afternoons are best for me.",
      ],
    },
    ask: "Find 30 minutes with Arjun on Tuesday afternoon.",
    result: {
      heading: "New event",
      details: [
        ["What", "Sync with Arjun"],
        ["When", "Tuesday, 2:00 to 2:30 PM"],
        ["Guests", "Arjun Mehta"],
      ],
    },
    action: "Add to calendar",
    done: "Added, because you approved it",
  },
  {
    label: "Catch up on a thread",
    context: {
      name: "Maya Fernandes",
      title: "Contract redlines",
      lines: [
        "Two clauses still need your call before I send this back.",
        "I would accept clause 4 and push back on clause 9. Can you let me know by Wednesday?",
      ],
    },
    ask: "What does Maya need from me?",
    result: {
      heading: "Summary",
      details: [
        ["Decide", "Accept clause 4? Push back on clause 9?"],
        ["By", "Wednesday"],
      ],
    },
    action: "Draft a reply",
    done: "Next, Orion drafts it for you to check",
  },
];

/** The product's one loop, playable: Orion prepares, nothing happens until you press the button. */
export function Demo({ onApprove }: { onApprove?: (approved: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const scene = SCENES[index]!;

  const stageRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useGSAP(
    () => {
      // The first scene is already on the page when you arrive.
      if (first.current) {
        first.current = false;
        return;
      }
      if (prefersReducedMotion()) return;
      gsap
        .timeline()
        .from("[data-scene=context]", { opacity: 0, x: -12, duration: 0.3 })
        .from("[data-scene=ask]", { opacity: 0, y: 12, scale: 0.96, duration: 0.3 }, "-=0.1")
        .from("[data-scene=result]", { opacity: 0, y: 16, duration: 0.4 }, "+=0.15");
    },
    { scope: stageRef, dependencies: [index], revertOnUpdate: true },
  );

  return (
    <div>
      <div role="group" aria-label="Choose an example" className="flex flex-wrap gap-x-6 gap-y-1">
        {SCENES.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={i === index}
            onClick={() => {
              setIndex(i);
              setDone(false);
              onApprove?.(false);
            }}
            className={cn(
              "h-10 cursor-pointer border-b-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
              i === index
                ? "border-primary font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        ref={stageRef}
        className="mt-4 grid overflow-hidden rounded-lg border border-border bg-background md:grid-cols-[1.15fr_1fr]"
      >
        <div data-scene="context" className="p-6 md:p-8">
          <p className="text-lg font-semibold tracking-tight">{scene.context.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{scene.context.name}</p>
          <div className="mt-6 max-w-[52ch] space-y-4 leading-relaxed">
            {scene.context.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-5 border-t border-border bg-card p-6 md:min-h-[22rem] md:border-t-0 md:border-l">
          <p
            data-scene="ask"
            className="ml-auto max-w-[85%] rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground"
          >
            {scene.ask}
          </p>
          <div data-scene="result" className="rounded-lg border border-border bg-background p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <OrionBelt />
              {scene.result.heading}
            </p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {scene.result.details.map(([term, value]) => (
                <div key={term} className="contents">
                  <dt className="text-muted-foreground">{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {scene.result.body && (
              <p className="mt-3 text-sm leading-relaxed">{scene.result.body}</p>
            )}
            <div className="mt-4 flex min-h-9 items-center" aria-live="polite">
              {done ? (
                <p className="text-sm text-chart-5">{scene.done}</p>
              ) : (
                <Button
                  size="sm"
                  onClick={() => {
                    setDone(true);
                    onApprove?.(true);
                  }}
                >
                  {scene.action}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
