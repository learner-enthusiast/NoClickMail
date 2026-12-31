"use client";

import { useRef } from "react";
import Link from "next/link";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Button } from "~/components/ui/button";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { useAuth } from "../authProvider";
import { Demo } from "./Demo";

gsap.registerPlugin(ScrollTrigger);

const FOUNDER_VIDEO =
  "https://drive.google.com/file/d/1cSbsF04Gzvs6Jt0ESqq7HwHsbd1Gd5KI/view?usp=sharing";

const STEPS = [
  {
    title: "Connect Google",
    text: "Sign in and choose what to connect: Gmail, Google Calendar or both. Orion never sees your password.",
  },
  {
    title: "Ask in plain words",
    text: "Open an email and say what you want. Orion reads the conversation, checks your calendar and prepares the reply or the invite.",
  },
  {
    title: "Check it, then send",
    text: "Edit anything you like. Emails and invites wait in Approvals until you say yes.",
  },
];

const FEATURES = [
  {
    title: "Sorted by what it needs",
    text: "Needs reply, waiting on them, worth knowing, or noise. Each email comes with one line saying why.",
  },
  {
    title: "Replies already written",
    text: "Orion drafts in the way you write. Edit it, ask for a shorter one, or start over.",
  },
  {
    title: "Nobody left hanging",
    text: "See who still owes you an answer and what you promised, with a nudge ready to go.",
  },
  {
    title: "Your day in a paragraph",
    text: "Open Orion to a short brief: what’s due, who’s waiting and which meetings are coming.",
  },
  {
    title: "Ready for the meeting",
    text: "Open an event to get what you last agreed with each guest and what’s still undecided.",
  },
  {
    title: "Ask your whole mailbox",
    text: "“What did we agree on price?” gets an answer, with links to the emails it came from.",
  },
  {
    title: "Rules in your own words",
    text: "Say what to archive, label or star. You see which emails match before anything changes.",
  },
  {
    title: "A calendar you can move",
    text: "Drag events, invite guests, add a video call and answer invitations without leaving.",
  },
];

const FAQS = [
  {
    question: "Will Orion send emails or invites without my approval?",
    answer:
      "No. Drafts and calendar invites are prepared for you to review. Nothing leaves your account until you confirm it.",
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
    question: "Can I stop using it at any time?",
    answer:
      "Yes. You can remove Orion’s access from your Google Account permissions whenever you like.",
  },
];

function StartButton() {
  const { isAuthenticated } = useAuth();
  return (
    <Button size="lg" asChild>
      <Link href={isAuthenticated ? "/dashboard/today" : "/api-auth/login"}>
        {isAuthenticated ? "Open Orion" : "Sign in with Google"}
      </Link>
    </Button>
  );
}

export function Landing() {
  const pageRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      // Before the timeline, which reads these as the values to end on.
      gsap.set("[data-hero]", { opacity: 1, animation: "none" });
      gsap
        .timeline({ defaults: { ease: "power4.out" } })
        // Each line of the headline rises out of its own baseline.
        .from("[data-hero-line]", { yPercent: 110, duration: 0.9, stagger: 0.12 })
        .from("[data-hero-rest]", { y: 16, opacity: 0, duration: 0.6, stagger: 0.08 }, "-=0.55");
      // The steps are a sequence, so the line above them is drawn in order as you scroll.
      gsap.from("[data-step-line]", {
        scaleX: 0,
        transformOrigin: "left",
        ease: "none",
        stagger: 0.5,
        scrollTrigger: { trigger: "#how-it-works", start: "top 75%", end: "top 25%", scrub: 0.5 },
      });
    },
    { scope: pageRef },
  );

  return (
    <div ref={pageRef} className="mx-auto max-w-6xl px-6">
      <section className="pt-16 md:pt-24">
        <div className="flex items-end justify-between gap-8">
          <div>
            <h1
              data-hero
              className="reveal text-5xl leading-[1.05] font-semibold tracking-[-0.035em] md:text-7xl"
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
              className="reveal mt-6 max-w-[52ch] text-lg leading-relaxed text-muted-foreground"
            >
              An assistant for Gmail and Google Calendar that reads the thread, drafts the reply and
              finds the time. Nothing goes out until you approve it.
            </p>
            <div data-hero data-hero-rest className="reveal mt-8 flex flex-wrap gap-3">
              <StartButton />
              <Button size="lg" variant="outline" asChild>
                <a href={FOUNDER_VIDEO} target="_blank" rel="noopener noreferrer">
                  Watch the founder video
                </a>
              </Button>
            </div>
          </div>
          <video
            className="pointer-events-none hidden h-44 shrink-0 motion-reduce:hidden lg:block"
            src="/mascot.webm"
            autoPlay
            loop
            muted
            playsInline
            aria-hidden
          />
        </div>
        <div id="try-it" data-hero data-hero-rest className="reveal mt-14 scroll-mt-20">
          <Demo />
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 pt-28">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-12">
          {STEPS.map(({ title, text }, index) => (
            <li key={title} className="relative pt-5">
              <span
                data-step-line
                aria-hidden
                className="absolute inset-x-0 top-0 h-0.5 bg-primary"
              />
              <h3 className="font-medium">
                {index + 1}. {title}
              </h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="features" className="scroll-mt-20 pt-28">
        <h2 className="max-w-[24ch] text-3xl font-semibold tracking-tight text-balance">
          It does the reading, so you can do the answering
        </h2>
        <dl className="mt-8 divide-y divide-border border-y border-border">
          {FEATURES.map(({ title, text }) => (
            <div key={title} className="grid gap-1 py-5 md:grid-cols-[1fr_2fr] md:gap-8">
              <dt className="font-medium">{title}</dt>
              <dd className="max-w-[65ch] leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="faq" className="grid scroll-mt-20 gap-6 pt-28 md:grid-cols-[1fr_2fr] md:gap-8">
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

      <section
        id="pricing"
        className="my-28 flex scroll-mt-20 flex-wrap items-center justify-between gap-6 rounded-lg border border-border bg-card p-8 md:p-10"
      >
        <div>
          <h2 className="text-3xl font-semibold tracking-tight">Free during early access</h2>
          <p className="mt-2 max-w-[52ch] leading-relaxed text-muted-foreground">
            We haven’t settled on pricing yet. Until we do, everything is ₹0 and you don’t need a
            card.
          </p>
        </div>
        <StartButton />
      </section>
    </div>
  );
}
