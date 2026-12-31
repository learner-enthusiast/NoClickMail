"use client";

import { useRef } from "react";
import { gsap, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import { Runner } from "../mascots";
import { scroller } from "./story";

const PILES = [
  {
    name: "Needs reply",
    hint: "Someone is waiting for you",
    color: "var(--primary)",
    mail: [
      ["Priya", "Asks if Thursday at 11 still works"],
      ["Maya", "Wants your call on two clauses"],
      ["Arjun", "Needs the numbers by Friday"],
    ],
  },
  {
    name: "Waiting on them",
    hint: "You wrote, they went quiet",
    color: "var(--orion-ai-accent)",
    mail: [
      ["Dev", "Hasn’t answered your quote"],
      ["Landlord", "Promised the lease on Monday"],
      ["Sara", "Still owes you feedback"],
    ],
  },
  {
    name: "FYI",
    hint: "Good to know, nothing to do",
    color: "var(--chart-5)",
    mail: [
      ["Airline", "Your gate moved to 14"],
      ["Bank", "Your statement is ready"],
      ["School", "Sports day is on the 9th"],
    ],
  },
  {
    name: "Noise",
    hint: "Read it never",
    color: "var(--muted-foreground)",
    mail: [
      ["Shoe shop", "Another 20% off"],
      ["Newsletter", "Ten tips you didn’t ask for"],
      ["Some app", "It misses you"],
    ],
  },
];

/** A messy morning that tidies itself as you scroll. The tidy version is the real layout. */
export function SortStory() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        const stage = ref.current!.querySelector<HTMLElement>("[data-stage]")!;
        const cards = gsap.utils.toArray<HTMLElement>("[data-card]");
        // Where a card would be if it sat in the middle of the heap, from its own tidy place.
        const heap = (axis: "x" | "y") => (index: number, card: HTMLElement) => {
          const spread = axis === "x" ? stage.offsetWidth * 0.32 : stage.offsetHeight * 0.3;
          const scatter = Math.sin((index + 1) * (axis === "x" ? 12.99 : 78.23)) * spread;
          let offset = axis === "x" ? card.offsetWidth / 2 : card.offsetHeight / 2;
          for (
            let el: HTMLElement | null = card;
            el && el !== stage;
            el = el.offsetParent as HTMLElement | null
          ) {
            offset += axis === "x" ? el.offsetLeft : el.offsetTop;
          }
          return (axis === "x" ? stage.offsetWidth : stage.offsetHeight) / 2 - offset + scatter;
        };

        gsap
          .timeline({
            defaults: { ease: "power2.inOut" },
            scrollTrigger: {
              trigger: ref.current,
              scroller: scroller(),
              start: "top top",
              end: "bottom bottom",
              scrub: 0.6,
            },
          })
          .to("[data-before]", { yPercent: -110, duration: 0.5 }, 0.55)
          .from("[data-after]", { yPercent: 110, duration: 0.5 }, 0.6)
          .from(
            cards,
            {
              x: heap("x"),
              y: heap("y"),
              rotation: (index: number) => Math.sin(index * 5.3) * 34,
              duration: 1,
              immediateRender: true,
              stagger: { amount: 0.7, from: "random" },
            },
            0.25,
          )
          .from("[data-why]", { opacity: 0, duration: 0.4, stagger: { amount: 0.4 } }, 1.35)
          .from("[data-pile]", { opacity: 0, y: 14, duration: 0.4, stagger: 0.12 }, 1.1)
          .to({}, { duration: 0.35 });
      });
    },
    { scope: ref },
  );

  return (
    <section ref={ref} id="sorting" className="story-art relative motion-safe:h-[290vh]">
      <div className="flex flex-col justify-center overflow-hidden px-6 py-20 motion-safe:sticky motion-safe:top-0 motion-safe:h-[calc(100svh-4rem)] motion-safe:py-6">
        <div className="mx-auto w-full max-w-6xl">
          <h2 className="grid overflow-hidden pb-1 text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">
            <span data-before className="[grid-area:1/1] motion-reduce:hidden">
              This is your inbox at 8&nbsp;a.m.
            </span>
            <span data-after className="[grid-area:1/1]">
              This is your inbox with Orion.
            </span>
          </h2>
          <p className="mt-3 max-w-[58ch] leading-relaxed text-muted-foreground md:text-lg">
            Every conversation goes to one of four places, with a line saying why. You start with
            the people who need you, not with whatever arrived last.
          </p>

          <div
            data-stage
            className="relative mt-6 grid grid-cols-2 gap-x-3 gap-y-5 md:mt-10 md:gap-6 lg:grid-cols-4"
          >
            {PILES.map(({ name, hint, color, mail }) => (
              <div key={name} className="min-w-0">
                <div
                  data-pile
                  className="flex items-end gap-2 border-b-2 pb-2"
                  style={{ borderColor: color }}
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold md:text-base">{name}</h3>
                    <p className="truncate text-xs text-muted-foreground max-sm:hidden">{hint}</p>
                  </div>
                  <Runner seal={color} className="w-7 shrink-0 md:w-9" />
                </div>
                <ul className="mt-2.5 space-y-2 md:mt-3 md:space-y-2.5">
                  {mail.map(([from, why], index) => (
                    <li
                      key={from}
                      data-card
                      className={cn(
                        "rounded-md border border-border bg-card px-3 py-2 shadow-sm will-change-transform md:py-3",
                        index === 2 && "[@media(max-height:700px)]:hidden max-lg:hidden",
                      )}
                    >
                      <p className="truncate text-sm font-medium">{from}</p>
                      <p
                        data-why
                        className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground md:text-sm"
                      >
                        {why}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
