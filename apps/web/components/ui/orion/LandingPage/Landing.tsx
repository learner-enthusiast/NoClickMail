"use client";

import Link from "next/link";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Button } from "~/components/ui/button";
import { useAuth } from "../authProvider";
import { Demo } from "./Demo";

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
    title: "Whole conversations",
    text: "Read a thread from top to bottom, then reply, reply all or forward from the same place.",
  },
  {
    title: "Hands on the keyboard",
    text: "Press J and K to move, E to archive, R to reply. Ctrl K takes you anywhere.",
  },
  {
    title: "Calendar alongside",
    text: "See your month, week or day without leaving the app, and ask Orion to find a time.",
  },
  {
    title: "Your files, understood",
    text: "Attach a PDF or an image to the chat and ask about what’s inside.",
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
      "Orion only accesses what you authorize for the features you use. Mail and calendar data is used to power your assistant workflows. It is not sold, and it is not used to train public models.",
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
      <Link href={isAuthenticated ? "/dashboard/inbox" : "/api-auth/login"}>
        {isAuthenticated ? "Open inbox" : "Sign in with Google"}
      </Link>
    </Button>
  );
}

export function Landing() {
  return (
    <div className="mx-auto max-w-6xl px-6">
      <section className="pt-16 md:pt-24">
        <div className="flex items-end justify-between gap-8">
          <div>
            <h1 className="text-5xl leading-[1.05] font-semibold tracking-[-0.035em] md:text-7xl">
              <span className="block">Orion writes the email.</span>
              <span className="block">You press send.</span>
            </h1>
            <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
              An assistant for Gmail and Google Calendar that reads the thread, drafts the reply and
              finds the time. Nothing goes out until you approve it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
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
        <div id="try-it" className="mt-14 scroll-mt-20">
          <Demo />
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 pt-28">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-12">
          {STEPS.map(({ title, text }, index) => (
            <li key={title} className="border-t-2 border-primary pt-5">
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
          A full inbox, even when you don’t need the assistant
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
        className="my-28 flex scroll-mt-20 flex-wrap items-center justify-between gap-6 rounded-lg bg-sidebar p-8 md:p-10"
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
