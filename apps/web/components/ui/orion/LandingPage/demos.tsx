"use client";

import { useRef, useState } from "react";
import { AlarmClock, CalendarClock, Check, MousePointer2, Search, Send, Video } from "lucide-react";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import { OrionBelt } from "../workspace/OrionBelt";
import { whenSeen } from "./story";

/** Each demo acts itself out once when you reach it. The markup is how it looks when it is done. */
function useScene(build: (timeline: gsap.core.Timeline) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return;
      build(gsap.timeline({ scrollTrigger: whenSeen(ref.current) }));
    },
    { scope: ref },
  );
  return ref;
}

const Words = ({ text }: { text: string }) =>
  text.split(" ").map((word, index) => (
    <span key={`${word}${index}`} data-word>
      {word}{" "}
    </span>
  ));

const CHIP =
  "h-8 cursor-pointer rounded-md border border-border bg-background px-3 text-sm transition-colors outline-none hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground";
const BUTTON =
  "inline-flex h-8 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground";

const DRAFTS = {
  "Your style":
    "Hey Priya! Thursday at 11 is perfect. Could you send me the deck before then? Would love to read it first. Asha",
  Shorter: "Thursday at 11 works! Send the deck over when you can. Asha",
  "More formal":
    "Hello Priya, thank you for checking. Thursday at 11 suits me well. I would be grateful to receive the deck in advance. Kind regards, Asha",
};

export function DraftDemo() {
  const [tone, setTone] = useState<keyof typeof DRAFTS>("Your style");
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=mail]", { x: -30, opacity: 0, duration: 0.45 })
      .from("[data-in=draft]", { y: 24, opacity: 0, duration: 0.45 }, "+=0.15")
      .from("[data-word]", { opacity: 0, duration: 0.05, stagger: 0.045 })
      .from("[data-in=tones] > *", {
        scale: 0.7,
        opacity: 0,
        duration: 0.3,
        stagger: 0.07,
        ease: "back.out(2)",
      });
  });
  const text = useRef<HTMLParagraphElement>(null);
  const first = useRef(true);
  useGSAP(
    () => {
      if (first.current) {
        first.current = false;
        return;
      }
      if (prefersReducedMotion()) return;
      gsap.from("[data-word]", { opacity: 0, y: 5, duration: 0.2, stagger: 0.02 });
    },
    { scope: text, dependencies: [tone] },
  );

  return (
    <div ref={scene} className="space-y-4">
      <div
        data-in="mail"
        className="max-w-[85%] rounded-lg rounded-tl-none bg-muted px-4 py-3 text-sm leading-relaxed"
      >
        <p className="font-medium">Priya</p>
        Hi, does Thursday at 11 still work for the kickoff?
      </div>
      <div
        data-in="draft"
        className="ml-auto max-w-[92%] rounded-lg rounded-br-none border border-ai-accent/40 bg-background px-4 py-3 text-sm leading-relaxed"
      >
        <p className="mb-1 flex items-center gap-2 font-medium">
          <OrionBelt />
          Your reply, ready to edit
        </p>
        <p ref={text} key={tone} className="min-h-[5.5em] sm:min-h-[4.2em]">
          <Words text={DRAFTS[tone]} />
        </p>
      </div>
      <div
        data-in="tones"
        role="group"
        aria-label="Change the tone"
        className="flex flex-wrap justify-end gap-2"
      >
        {(Object.keys(DRAFTS) as (keyof typeof DRAFTS)[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tone === name}
            onClick={() => setTone(name)}
            className={CHIP}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FollowUpDemo() {
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=line]", { scaleX: 0, transformOrigin: "0% 50%", duration: 1.5, ease: "none" })
      .from(
        "[data-in=day]",
        { scale: 0, duration: 0.3, stagger: 0.34, ease: "back.out(2.5)" },
        0.05,
      )
      .from("[data-in=silence]", { opacity: 0, duration: 0.3 }, 1.4)
      .from("[data-in=nudge]", { y: 34, opacity: 0, duration: 0.5, ease: "back.out(1.4)" }, 1.75)
      .from("[data-word]", { opacity: 0, duration: 0.05, stagger: 0.05 });
  });
  return (
    <div ref={scene}>
      <div className="relative grid grid-cols-5 text-center text-xs text-muted-foreground">
        <span
          data-in="line"
          className="absolute top-2.5 right-[10%] left-[10%] h-0.5 bg-ai-accent/40"
        />
        {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, index) => (
          <div key={day} className="relative">
            <span
              data-in="day"
              className={cn(
                "mx-auto mb-2 flex size-5 items-center justify-center rounded-full border-2 border-ai-accent bg-card",
                (index === 0 || index === 4) && "bg-ai-accent",
              )}
            />
            {day}
            {index === 0 && <p className="mt-0.5 font-medium text-foreground">Quote sent</p>}
            {index === 4 && (
              <p data-in="silence" className="mt-0.5 font-medium text-foreground">
                No answer
              </p>
            )}
          </div>
        ))}
      </div>
      <div
        data-in="nudge"
        className="mt-7 rounded-lg border border-ai-accent/40 bg-background p-4 text-sm"
      >
        <p className="flex items-center gap-2 font-medium">
          <OrionBelt />
          Dev hasn’t replied about the quote
        </p>
        <p className="mt-2 leading-relaxed">
          <Words text="Hi Dev, did you get a chance to look at the quote from Monday? Happy to walk through it." />
        </p>
        <span className={cn(BUTTON, "mt-3")}>Review nudge</span>
      </div>
    </div>
  );
}

export function BriefDemo() {
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=sun]", { yPercent: 120, duration: 1, ease: "power3.out" })
      .from("[data-in=hello]", { opacity: 0, y: 10, duration: 0.4 }, 0.45)
      .from("[data-word]", { opacity: 0, duration: 0.05, stagger: 0.04 }, 0.7)
      .from("[data-in=todo]", { x: -20, opacity: 0, duration: 0.35, stagger: 0.12 });
  });
  return (
    <div ref={scene}>
      <div className="relative -mx-5 -mt-5 h-24 overflow-hidden border-b border-border sm:-mx-7 sm:-mt-7">
        <div
          data-in="sun"
          className="absolute bottom-[-3.2rem] left-1/2 size-28 -translate-x-1/2 rounded-full bg-[var(--art-light)]"
        />
        <svg
          viewBox="0 0 400 40"
          preserveAspectRatio="none"
          aria-hidden
          className="absolute bottom-0 h-8 w-full"
        >
          <path fill="var(--art-hill-mid)" d="M0 26C80 0 150 12 220 20S340 6 400 18V40H0Z" />
        </svg>
      </div>
      <p data-in="hello" className="mt-5 text-lg font-semibold">
        Good morning, Asha
      </p>
      <p className="mt-1.5 leading-relaxed">
        <Words text="Maya needs your decision on two clauses by tomorrow. Priya is waiting to confirm Thursday. Your design review is at 10." />
      </p>
      <ul className="mt-4 divide-y divide-border border-y border-border text-sm">
        {[
          ["Decide on clauses 4 and 9", "Draft reply"],
          ["Confirm Thursday with Priya", "Review reply"],
        ].map(([task, action]) => (
          <li key={task} data-in="todo" className="flex items-center gap-3 py-2.5">
            <span className="size-4 shrink-0 rounded-full border border-muted-foreground/50" />
            <span className="min-w-0 flex-1">{task}</span>
            <span className="shrink-0 font-medium text-primary">{action}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MeetingDemo() {
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=event]", { scale: 0.9, opacity: 0, duration: 0.4, ease: "back.out(1.6)" })
      .from(
        "[data-in=notes]",
        { height: 0, opacity: 0, duration: 0.6, ease: "power3.inOut" },
        "+=0.25",
      )
      .from("[data-in=note]", { x: 18, opacity: 0, duration: 0.35, stagger: 0.16 }, "-=0.2");
  });
  return (
    <div ref={scene}>
      <div
        data-in="event"
        className="flex items-center gap-3 rounded-md border-l-4 border-primary bg-primary/10 px-4 py-3"
      >
        <div className="min-w-0 flex-1">
          <p className="font-medium">Design review with Priya and Maya</p>
          <p className="text-sm text-muted-foreground">Today, 10:00 to 11:00</p>
        </div>
        <Video className="size-5 shrink-0 text-primary" />
      </div>
      <div data-in="notes" className="overflow-hidden">
        <dl className="space-y-3.5 pt-5 text-sm leading-relaxed">
          {[
            ["Priya", "Has the deck nearly ready. Prefers to decide in the call, not after it."],
            ["Maya", "Agreed to clause 4 last week, still unsure about clause 9."],
            ["Still open", "Who presents to the client, and when?"],
          ].map(([term, note]) => (
            <div key={term} data-in="note" className="grid gap-x-4 sm:grid-cols-[6rem_1fr]">
              <dt className="font-medium">{term}</dt>
              <dd className="text-muted-foreground">{note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function AskDemo() {
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=ask] [data-word]", { opacity: 0, duration: 0.05, stagger: 0.09 })
      .to("[data-in=beam]", { xPercent: 420, duration: 0.8, ease: "power1.inOut", repeat: 1 })
      .to("[data-in=beam]", { opacity: 0, duration: 0.2 })
      .from("[data-in=answer]", { opacity: 0, y: 12, duration: 0.4 }, "-=0.1")
      .from("[data-in=source]", { x: -22, opacity: 0, duration: 0.35, stagger: 0.18 });
  });
  const cite =
    "mx-0.5 inline-flex size-5 items-center justify-center rounded bg-ai-accent/15 text-xs font-medium text-ai-accent";
  return (
    <div ref={scene}>
      <p
        data-in="ask"
        className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-background px-4 py-3"
      >
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <span>
          <Words text="What did we agree on price?" />
        </span>
        <span
          data-in="beam"
          className="absolute bottom-0 left-[-25%] h-0.5 w-1/4 bg-ai-accent motion-reduce:hidden"
        />
      </p>
      <p data-in="answer" className="mt-5 leading-relaxed">
        You agreed on ₹80,000 <span className={cite}>1</span>, paid in two parts: half now, half
        when the site is live <span className={cite}>2</span>.
      </p>
      <ol className="mt-4 divide-y divide-border border-y border-border text-sm">
        {[
          ["Re: Quote for the website", "Dev, Dec 4"],
          ["Payment terms", "You, Dec 6"],
        ].map(([subject, from], index) => (
          <li key={subject} data-in="source" className="flex items-center gap-2 py-2.5">
            <span className={cite}>{index + 1}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{subject}</span>
            <span className="shrink-0 text-muted-foreground">{from}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function RuleDemo() {
  const [on, setOn] = useState(false);
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=rule] [data-word]", { opacity: 0, duration: 0.05, stagger: 0.08 })
      .from("[data-in=match]", { opacity: 0, x: -16, duration: 0.3, stagger: 0.09 }, "+=0.2")
      .from("[data-in=switch]", { opacity: 0, duration: 0.3 });
  });
  return (
    <div ref={scene}>
      <p data-in="rule" className="rounded-lg border border-border bg-background px-4 py-3">
        <Words text="Archive newsletters I haven’t opened in a month" />
      </p>
      <p className="mt-5 text-sm font-medium" aria-live="polite">
        {on ? "3 emails archived" : "3 emails match. Nothing has changed yet."}
      </p>
      <ul className="mt-2 h-[8.4rem] text-sm">
        {["Ten tips for better meetings", "Your weekly digest", "The autumn sale starts now"].map(
          (subject, index) => (
            <li key={subject} data-in="match" className="border-t border-border">
              <span
                style={{ transitionDelay: `${index * 90}ms` }}
                className={cn(
                  "flex h-11 items-center gap-3 transition duration-500 ease-in",
                  on && "translate-x-[60%] opacity-0",
                )}
              >
                <span className="size-2 shrink-0 rounded-full bg-muted-foreground/50" />
                <span className="truncate">{subject}</span>
              </span>
            </li>
          ),
        )}
      </ul>
      <div data-in="switch" className="flex items-center gap-3 border-t border-border pt-4">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Turn on the example rule"
          onClick={() => setOn(!on)}
          className={cn(
            "relative h-6 w-11 cursor-pointer rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            on ? "bg-primary" : "bg-muted-foreground/40",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform",
              on && "translate-x-5",
            )}
          />
        </button>
        <span className="text-sm">
          {on ? "On. Switch it off any time." : "Try it: turn the rule on"}
        </span>
      </div>
    </div>
  );
}

export function CalendarDemo() {
  const scene = useScene((timeline) => {
    const step = () => {
      const grid = scene.current!.querySelector<HTMLElement>("[data-in=grid]")!;
      return grid.offsetWidth / 4;
    };
    timeline
      .from("[data-in=block]", {
        scaleY: 0,
        transformOrigin: "50% 0%",
        duration: 0.4,
        stagger: 0.1,
      })
      .from("[data-in=hand]", { x: 90, y: 90, opacity: 0, duration: 0.6 })
      .to("[data-in=hand]", { scale: 0.85, duration: 0.12 })
      .fromTo(
        "[data-in=moving]",
        { x: () => -step(), y: -44 },
        { x: 0, y: 0, duration: 0.95, ease: "power2.inOut" },
        "+=0.05",
      )
      .fromTo(
        "[data-in=lift]",
        { rotation: 0 },
        { rotation: -3, duration: 0.3, yoyo: true, repeat: 1, repeatDelay: 0.35 },
        "<",
      )
      .to("[data-in=hand]", { scale: 1, duration: 0.12 })
      .from("[data-in=toast]", { y: 22, opacity: 0, duration: 0.4, ease: "back.out(1.8)" });
  });
  const block = "absolute inset-x-1 rounded border-l-[3px] px-2 py-1 text-xs font-medium";
  return (
    <div ref={scene}>
      <div className="grid grid-cols-4 border-b border-border pb-2 text-center text-xs text-muted-foreground">
        {["Mon 4", "Tue 5", "Wed 6", "Thu 7"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div
        data-in="grid"
        className="relative grid h-52 grid-cols-4 divide-x divide-border bg-[repeating-linear-gradient(to_bottom,transparent_0_43px,var(--border)_43px_44px)]"
      >
        <div className="relative">
          <div data-in="block" className={cn(block, "top-11 h-10 border-chart-5 bg-chart-5/20")}>
            Focus
          </div>
        </div>
        <div className="relative">
          <div
            data-in="block"
            className={cn(block, "top-[8.2rem] h-10 border-chart-4 bg-chart-4/20")}
          >
            Lunch
          </div>
        </div>
        <div className="relative">
          <div data-in="moving" className="absolute inset-x-1 top-[5.5rem] z-10 h-[4.6rem]">
            <div
              data-in="lift"
              className="h-full rounded border-l-[3px] border-primary bg-[color-mix(in_srgb,var(--primary)_22%,var(--card))] px-2 py-1 text-xs font-medium shadow-lg"
            >
              Kickoff
            </div>
            <MousePointer2
              data-in="hand"
              className="absolute right-1 bottom-0 size-5 fill-foreground text-background"
            />
          </div>
        </div>
        <div className="relative">
          <div data-in="block" className={cn(block, "top-0 h-20 border-ai-accent bg-ai-accent/15")}>
            Offsite
          </div>
        </div>
      </div>
      <div
        data-in="toast"
        className="mx-auto mt-4 flex w-fit items-center gap-4 rounded-md border border-border bg-background px-4 py-2 text-sm shadow-sm"
      >
        <span className="flex items-center gap-2">
          <Check className="size-4 text-chart-5" />
          Moved to Wednesday, 2 PM
        </span>
        <span className="font-medium text-primary">Undo</span>
      </div>
    </div>
  );
}

const PANES = ["Sidebar", "List", "Orion"] as const;

export function PanesDemo() {
  const [open, setOpen] = useState({ Sidebar: true, List: true, Orion: true });
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=pane-0]", { xPercent: -100, opacity: 0, duration: 0.5 })
      .from("[data-in=pane-1]", { xPercent: -40, opacity: 0, duration: 0.5 }, 0.12)
      .from("[data-in=pane-2]", { xPercent: 100, opacity: 0, duration: 0.5 }, 0.24);
  });
  const bar = (width: string) => (
    <span className="block h-1.5 rounded-full bg-muted-foreground/30" style={{ width }} />
  );
  const pane =
    "overflow-hidden transition-[flex-grow,opacity] duration-500 ease-[cubic-bezier(.22,1,.36,1)] basis-0 min-w-0";
  return (
    <div ref={scene}>
      <div className="flex h-60 overflow-hidden rounded-md border border-border bg-background">
        <div
          data-in="pane-0"
          className={pane}
          style={{ flexGrow: open.Sidebar ? 1.1 : 0, opacity: open.Sidebar ? 1 : 0 }}
        >
          <div className="h-full space-y-3 border-r border-border p-3">
            {["80%", "60%", "72%", "50%"].map((w) => (
              <div key={w}>{bar(w)}</div>
            ))}
          </div>
        </div>
        <div
          data-in="pane-1"
          className={pane}
          style={{ flexGrow: open.List ? 1.7 : 0, opacity: open.List ? 1 : 0 }}
        >
          <div className="h-full divide-y divide-border border-r border-border">
            {["70%", "55%", "80%", "62%"].map((w, index) => (
              <div key={w} className={cn("space-y-2 p-3", index === 0 && "bg-primary/10")}>
                {bar(w)}
                {bar("90%")}
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 basis-0 space-y-3 overflow-hidden p-4" style={{ flexGrow: 2.4 }}>
          <span className="block h-2.5 w-3/5 rounded-full bg-foreground/60" />
          {["95%", "88%", "92%", "40%"].map((w) => (
            <div key={w}>{bar(w)}</div>
          ))}
        </div>
        <div
          data-in="pane-2"
          className={pane}
          style={{ flexGrow: open.Orion ? 1.6 : 0, opacity: open.Orion ? 1 : 0 }}
        >
          <div className="flex h-full flex-col gap-3 border-l border-border p-3">
            <OrionBelt />
            <span className="ml-auto block h-5 w-3/4 rounded bg-primary/80" />
            {bar("90%")}
            {bar("70%")}
          </div>
        </div>
      </div>
      <div role="group" aria-label="Show or hide panes" className="mt-4 flex flex-wrap gap-2">
        {PANES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={open[name]}
            onClick={() => setOpen({ ...open, [name]: !open[name] })}
            className={CHIP}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

const WAYS = {
  Send: { icon: Send, said: "Email sent", undone: "Back in your hands. Nothing went out." },
  "Send later": {
    icon: CalendarClock,
    said: "Goes out Monday, 8 AM",
    undone: "Not sent. It’s in Drafts.",
  },
  Snooze: {
    icon: AlarmClock,
    said: "Back in your inbox tomorrow, 8 AM",
    undone: "Straight back in your inbox.",
  },
} as const;

export function LaterDemo() {
  const [way, setWay] = useState<keyof typeof WAYS>("Send");
  const [undone, setUndone] = useState(false);
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=mail]", { x: -30, opacity: 0, duration: 0.45 })
      .from("[data-in=ways] > *", {
        scale: 0.7,
        opacity: 0,
        duration: 0.3,
        stagger: 0.09,
        ease: "back.out(2)",
      });
  });
  const bar = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (prefersReducedMotion() || undone) return;
      gsap.from(bar.current, { y: 16, opacity: 0, duration: 0.35, ease: "back.out(1.8)" });
      gsap.fromTo("[data-time]", { scaleX: 1 }, { scaleX: 0, duration: 9, ease: "none" });
    },
    { scope: bar, dependencies: [way, undone], revertOnUpdate: true },
  );
  return (
    <div ref={scene}>
      <div data-in="mail" className="rounded-lg bg-muted px-4 py-3 text-sm leading-relaxed">
        <p className="font-medium">To Dev, about the website quote</p>
        Just checking you saw this. Happy to talk it through.
      </div>
      <div data-in="ways" role="group" aria-label="What to do" className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(WAYS) as (keyof typeof WAYS)[]).map((name) => {
          const Icon = WAYS[name].icon;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={way === name}
              className={cn(CHIP, "flex items-center gap-2")}
              onClick={() => {
                setWay(name);
                setUndone(false);
              }}
            >
              <Icon className="size-4" />
              {name}
            </button>
          );
        })}
      </div>
      <div
        ref={bar}
        aria-live="polite"
        className="relative mt-6 flex min-h-12 items-center justify-between gap-4 overflow-hidden rounded-md border border-border bg-background px-4 text-sm"
      >
        {undone ? WAYS[way].undone : WAYS[way].said}
        {!undone && (
          <>
            <button
              type="button"
              onClick={() => setUndone(true)}
              className="cursor-pointer rounded font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Undo
            </button>
            <span
              data-time
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary"
            />
          </>
        )}
      </div>
    </div>
  );
}

const OPEN_TIMES = {
  "Tue 5": ["9:00", "9:30", "14:00", "16:30"],
  "Wed 6": ["10:00", "11:30", "15:00"],
  "Fri 8": ["9:30", "13:00", "13:30", "17:00"],
};

export function BookingDemo() {
  const [day, setDay] = useState<keyof typeof OPEN_TIMES>("Tue 5");
  const [time, setTime] = useState<string | null>(null);
  const scene = useScene((timeline) => {
    timeline
      .from("[data-in=link]", { opacity: 0, y: 14, duration: 0.4 })
      .from("[data-in=days] > *", { opacity: 0, y: 18, duration: 0.35, stagger: 0.08 })
      .from("[data-in=times] > *", {
        scale: 0.7,
        opacity: 0,
        duration: 0.3,
        stagger: 0.06,
        ease: "back.out(2)",
      });
  });
  return (
    <div ref={scene}>
      <p data-in="link" className="text-sm">
        <span className="text-muted-foreground">Pick a time that suits you: </span>
        <span className="text-primary underline underline-offset-4">orion/book/asha</span>
      </p>
      <div data-in="days" role="group" aria-label="Day" className="mt-5 flex flex-wrap gap-2">
        {(Object.keys(OPEN_TIMES) as (keyof typeof OPEN_TIMES)[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={day === name}
            className={CHIP}
            onClick={() => {
              setDay(name);
              setTime(null);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div data-in="times" role="group" aria-label="Time" className="mt-3 flex flex-wrap gap-2">
        {OPEN_TIMES[day].map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={time === name}
            className={cn(CHIP, "tabular-nums")}
            onClick={() => setTime(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-5 flex min-h-6 items-center gap-2 text-sm">
        {time ? (
          <>
            <Check className="size-4 shrink-0 text-chart-5" />
            Booked for {day} at {time}. You both get the invitation and a Meet link.
          </>
        ) : (
          <span className="text-muted-foreground">Try it: choose a time as your guest would.</span>
        )}
      </p>
    </div>
  );
}
