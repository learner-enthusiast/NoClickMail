"use client";

import { useRef } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { FeatureTour } from "./FeatureTour";
import { Gate } from "./Gate";
import { Hero } from "./Hero";
import { Hush, Moss, Runner, Whale } from "../mascots";
import { FarHills, NearHill, Sky } from "./Scenery";
import { SortStory } from "./SortStory";
import { StartButton } from "./StartButton";
import { scroller } from "./story";

const STEPS = [
  {
    title: "Connect Google",
    text: "Sign in and choose what to connect: Gmail, Google Calendar or both. Orion never sees your password.",
  },
  {
    title: "Let it read",
    text: "Orion sorts your recent mail while you watch, learns how you write and prepares your first brief.",
  },
  {
    title: "Check it, then send",
    text: "Edit anything you like. Emails and invites wait until you say yes.",
  },
];

const FAQS = [
  {
    question: "Will Orion send emails or invites without my approval?",
    answer:
      "No. Drafts and calendar invites are prepared for you to review. Nothing leaves your account until you confirm it. The one exception is a booking page, if you switch it on: guests who pick a free time get their invitation right away.",
  },
  {
    question: "How does Orion connect to Gmail and Calendar?",
    answer:
      "You sign in with Google and grant the access you want. The connection runs through Corsair, which handles Google sign-in and the Gmail and Calendar APIs, so you never share a password.",
  },
  {
    question: "What happens to my email data?",
    answer:
      "Orion only accesses what you authorize. While it’s open, it sends new inbox mail to OpenAI to sort it and write drafts, and keeps the short notes and drafts it makes. Your mail is not sold, and it is not used to train public models.",
  },
  {
    question: "Can I use it with more than one Google account?",
    answer:
      "Yes. Add up to four more and switch between them from the bottom of the sidebar. Each one keeps its own inbox, calendar, rules and booking page.",
  },
  {
    question: "Can I stop using it at any time?",
    answer:
      "Yes. In Settings you can disconnect Gmail or Calendar, or delete your Orion account and everything it stored. Your Google account and your mail stay as they are.",
  },
];

export function Landing() {
  return (
    <>
      <Hero />
      <SortStory />
      <FeatureTour />
      <Gate />
      <Steps />
      <section
        id="faq"
        className="mx-auto grid max-w-6xl scroll-mt-10 gap-6 px-6 pt-28 md:grid-cols-[1fr_2fr] md:gap-8 md:pt-36"
      >
        <h2 className="text-3xl font-semibold tracking-tight">Questions</h2>
        <Accordion type="single" collapsible className="w-full min-w-0">
          {FAQS.map(({ question, answer }) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger className="cursor-pointer text-left text-base hover:no-underline">
                {question}
              </AccordionTrigger>
              <AccordionContent className="max-w-[65ch] text-base leading-relaxed text-muted-foreground">
                {answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
      <Finale />
    </>
  );
}

/** Three steps, walked by a letter as you scroll. */
function Steps() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      gsap
        .matchMedia()
        .add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
          const track = ref.current!.querySelector<HTMLElement>("[data-track]")!;
          gsap
            .timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: track,
                scroller: scroller(),
                start: "top 82%",
                end: "top 28%",
                scrub: 0.5,
                invalidateOnRefresh: true,
              },
            })
            .from("[data-line]", { scaleX: 0, transformOrigin: "0% 50%" }, 0)
            .fromTo("[data-walker]", { x: 0 }, { x: () => track.offsetWidth - 56 }, 0);
        });
    },
    { scope: ref },
  );

  return (
    <section
      ref={ref}
      id="how-it-works"
      className="story-art mx-auto max-w-6xl scroll-mt-10 px-6 pt-28 md:pt-36"
    >
      <h2 className="text-3xl font-semibold tracking-tight md:text-5xl">
        Up and running in three steps
      </h2>
      <div data-track className="relative mt-16 h-0.5 bg-border max-md:hidden">
        <div data-line className="h-full bg-primary" />
        <div data-walker className="absolute bottom-0 left-0 w-14">
          <Runner className="w-full" />
        </div>
      </div>
      <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-12">
        {STEPS.map(({ title, text }, index) => (
          <li key={title}>
            <h3 className="text-lg font-medium">
              {index + 1}. {title}
            </h3>
            <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Everyone on the same hill, and the post leaving with the last delivery. */
function Finale() {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const scrollTrigger = {
        trigger: ref.current,
        scroller: scroller(),
        start: "top 75%",
        end: "bottom bottom",
        scrub: 0.8,
      };
      gsap
        .timeline({ scrollTrigger, defaults: { ease: "none" } })
        .fromTo(
          "[data-end=whale]",
          { xPercent: -120, yPercent: 30 },
          { xPercent: 0, yPercent: 0 },
          0,
        )
        .from("[data-end=moss]", { yPercent: 60 }, 0)
        .from("[data-end=hush]", { yPercent: 75 }, 0.08)
        .from("[data-hill=far]", { yPercent: 24 }, 0)
        .from("[data-hill=mid]", { yPercent: 34 }, 0);
    },
    { scope: ref },
  );

  return (
    <section
      ref={ref}
      id="pricing"
      className="story-art relative isolate mt-28 scroll-mt-0 overflow-hidden md:mt-36"
    >
      <Sky className="-z-10" />
      <div className="mx-auto max-w-6xl px-6 pt-20 text-center">
        <h2 className="text-4xl font-semibold tracking-tight md:text-6xl">
          Free during early access
        </h2>
        <p className="mx-auto mt-4 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
          We haven’t settled on pricing yet. Until we do, everything is ₹0 and you don’t need a
          card.
        </p>
        <div className="mt-7 flex justify-center">
          <StartButton />
        </div>
      </div>
      <div className="relative mt-10 h-80 md:h-[26rem]">
        <FarHills />
        <div data-end="whale" className="absolute top-0 right-[4%] w-40 md:right-[12%] md:w-72">
          <Whale className="w-full" />
        </div>
        <div
          data-end="hush"
          className="absolute bottom-10 left-[46%] w-24 md:bottom-16 md:left-[47%] md:w-36"
        >
          <Hush className="w-full" />
        </div>
        <div
          data-end="moss"
          className="absolute bottom-5 left-[4%] w-40 md:bottom-8 md:left-[20%] md:w-64"
        >
          <Moss className="w-full cursor-pointer" />
        </div>
        <NearHill />
      </div>
    </section>
  );
}
