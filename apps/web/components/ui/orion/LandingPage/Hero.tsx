"use client";

import { useRef } from "react";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { Button } from "~/components/ui/button";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { Moss, Runner, Whale } from "../mascots";
import { FarHills, NearHill, Sky } from "./Scenery";
import { StartButton } from "./StartButton";
import { playWhileVisible } from "../mascots/play";
import { scroller } from "./story";

gsap.registerPlugin(MotionPathPlugin);

export const FOUNDER_VIDEO =
  "https://drive.google.com/file/d/1cSbsF04Gzvs6Jt0ESqq7HwHsbd1Gd5KI/view?usp=sharing";

export function Hero() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const section = ref.current!;
      // Before the timeline, which reads these as the values to end on.
      gsap.set("[data-hero]", { opacity: 1, animation: "none" });

      gsap
        .timeline({ defaults: { ease: "power4.out" } })
        .from("[data-hill=far]", { yPercent: 45, duration: 1.3 }, 0)
        .from("[data-hill=mid]", { yPercent: 60, duration: 1.3 }, 0.08)
        .from("[data-near]", { yPercent: 50, duration: 1.2 }, 0.14)
        .from("[data-hero-line]", { yPercent: 110, duration: 0.95, stagger: 0.12 }, 0.15)
        .from("[data-hero-rest]", { y: 16, opacity: 0, duration: 0.6, stagger: 0.09 }, 0.6)
        // Moss gets up from behind the hill once the hill is there.
        .from("[data-moss]", { yPercent: 95, duration: 1, ease: "back.out(1.5)" }, 0.7)
        .from(
          "[data-whale]",
          { x: () => -window.innerWidth * 0.9, y: 90, duration: 3.4, ease: "power2.out" },
          0.3,
        );

      // The post: a letter leaves the whale and floats down to Moss, again and again.
      const post = gsap.timeline({ repeat: -1, repeatDelay: 1.6, delay: 3 });
      const letter = section.querySelector<HTMLElement>("[data-post]")!;
      const place = (selector: string, x: number, y: number) => {
        const home = section.getBoundingClientRect();
        const box = section.querySelector(selector)!.getBoundingClientRect();
        return { x: box.left - home.left + box.width * x, y: box.top - home.top + box.height * y };
      };
      const fall = () => {
        const from = place("[data-whale]", 0.55, 0.78);
        const to = place("[data-moss]", 0.5, 0.7);
        const drift = (to.y - from.y) / 3;
        gsap.set(letter, {
          ...from,
          xPercent: -50,
          yPercent: -50,
          scale: 0.4,
          opacity: 0,
          rotation: 0,
        });
        return gsap
          .timeline()
          .to(letter, { opacity: 1, scale: 1, duration: 0.35 })
          .to(
            letter,
            {
              duration: 3.6,
              ease: "sine.inOut",
              motionPath: {
                curviness: 1.4,
                path: [
                  from,
                  { x: from.x - 46, y: from.y + drift },
                  { x: to.x + 44, y: from.y + drift * 2 },
                  to,
                ],
              },
            },
            0,
          )
          .to(
            letter,
            { keyframes: { rotation: [0, -16, 14, -10, 0] }, duration: 3.6, ease: "none" },
            0,
          )
          .to(letter, { scale: 0.5, opacity: 0, duration: 0.25 }, 3.4)
          .to(
            "[data-moss]",
            { scaleY: 0.95, transformOrigin: "50% 100%", duration: 0.12, yoyo: true, repeat: 1 },
            3.5,
          );
      };
      // Measured afresh for each letter, so it still lands after the window is resized.
      post.call(() => void fall(), undefined, 0).to({}, { duration: 4 });
      const stop = playWhileVisible(section, post);

      gsap.to("[data-cloud]", {
        x: 46,
        duration: 14,
        ease: "sine.inOut",
        yoyo: true,
        repeat: -1,
        stagger: 2,
      });

      // Walking away from the hill: the near things leave faster than the far ones.
      const leave = {
        trigger: section,
        scroller: scroller(),
        start: "top top",
        end: "bottom top",
        scrub: true,
      };
      gsap.to("[data-depth=far]", { yPercent: 22, ease: "none", scrollTrigger: leave });
      gsap.to("[data-depth=whale]", {
        xPercent: 45,
        yPercent: -30,
        ease: "none",
        scrollTrigger: leave,
      });
      return stop;
    },
    { scope: ref },
  );

  return (
    <section
      ref={ref}
      className="story-art relative isolate flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden"
    >
      <Sky className="-z-10" />
      <div className="mx-auto w-full max-w-6xl px-6 pt-12 md:pt-[9svh]">
        <h1
          data-hero
          className="reveal text-[2.75rem] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-6xl xl:text-7xl"
        >
          {["Orion writes the email.", "You press send."].map((line) => (
            // Room below the baseline, so the mask doesn't cut off letters like y and p.
            <span key={line} className="-mb-[0.18em] block overflow-hidden pb-[0.18em]">
              <span data-hero-line className="block">
                {line}
              </span>
            </span>
          ))}
        </h1>
        <p
          data-hero
          data-hero-rest
          className="reveal mt-6 max-w-[46ch] text-lg leading-relaxed text-muted-foreground"
        >
          Orion is an AI assistant for Gmail and Google Calendar. It sorts your inbox, drafts your
          replies in your own style, chases the people who forgot you and gets you ready for every
          meeting.
        </p>
        <div data-hero data-hero-rest className="reveal mt-7 flex flex-wrap gap-3">
          <StartButton />
          <Button size="lg" variant="outline" className="bg-background" asChild>
            <a href={FOUNDER_VIDEO} target="_blank" rel="noopener noreferrer">
              Watch the founder video
            </a>
          </Button>
        </div>
      </div>

      <div className="relative mt-auto h-[22rem] shrink-0 md:h-[40svh] md:min-h-72">
        <div data-depth="far" className="absolute inset-0">
          <FarHills />
        </div>
        <div
          data-depth="whale"
          className="absolute top-6 left-[3%] w-40 sm:left-[14%] sm:w-56 md:top-[-14%] md:left-[33%] md:w-72 xl:left-[36%] xl:w-80"
        >
          <div data-whale>
            <Whale className="w-full" />
          </div>
        </div>
        <div
          data-moss
          className="absolute right-[5%] bottom-5 w-40 md:right-[9%] md:bottom-8 md:w-[min(19rem,34svh)]"
        >
          <Moss className="w-full cursor-pointer" />
        </div>
        <div data-near className="absolute inset-0">
          <NearHill />
        </div>
      </div>
      <div
        data-post
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 w-9 opacity-0 md:w-12"
      >
        <Runner className="w-full" />
      </div>
    </section>
  );
}
