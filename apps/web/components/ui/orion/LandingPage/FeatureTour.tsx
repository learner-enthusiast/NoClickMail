"use client";

import { useRef, useState } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import {
  AskDemo,
  BookingDemo,
  BriefDemo,
  CalendarDemo,
  DraftDemo,
  FollowUpDemo,
  LaterDemo,
  MeetingDemo,
  PanesDemo,
  RuleDemo,
} from "./demos";
import { Runner } from "../mascots";
import { ScrollTrigger, scroller } from "./story";

const FEATURES = [
  {
    id: "drafts",
    name: "Replies already written",
    text: "Orion learns how you write from the mail you’ve sent, then has a reply waiting before you open the email. Make it shorter, warmer or more formal, or tell it what to say.",
    Demo: DraftDemo,
  },
  {
    id: "follow-ups",
    name: "Nobody left hanging",
    text: "It remembers who still owes you an answer and what you promised to others. When it’s been too long, a polite nudge is ready to send.",
    Demo: FollowUpDemo,
  },
  {
    id: "later",
    name: "Send it, stop it, save it for later",
    text: "Every email waits ten seconds in case you change your mind. Pick Monday morning and it goes out then, even with Orion closed. Snooze what you can’t deal with yet and it comes back when you can.",
    Demo: LaterDemo,
  },
  {
    id: "brief",
    name: "Your day in a paragraph",
    text: "Open Orion and read a few sentences instead of forty emails: what’s due, who’s waiting and where you need to be. Each item has a button that deals with it.",
    Demo: BriefDemo,
  },
  {
    id: "meetings",
    name: "Ready for every meeting",
    text: "Open an event and Orion reads the mail you’ve exchanged with each guest. You walk in knowing what was agreed and what is still undecided.",
    Demo: MeetingDemo,
  },
  {
    id: "ask",
    name: "Ask your whole mailbox",
    text: "Ask a question the way you’d ask a colleague. Orion searches your mail and shows the emails the answer came from, so you can check it.",
    Demo: AskDemo,
  },
  {
    id: "rules",
    name: "Rules in your own words",
    text: "Describe what should happen and see exactly which emails match before you turn it on. Rules archive, star, label or mark as read. They never delete or send.",
    Demo: RuleDemo,
  },
  {
    id: "calendar",
    name: "A calendar you can grab",
    text: "Drag events to move them, repeat them, add guests and a Meet call, or answer an invitation. Orion asks before it emails your guests, and most moves can be undone.",
    Demo: CalendarDemo,
  },
  {
    id: "booking",
    name: "Meetings without the back and forth",
    text: "Drop a few free times into an email, or share a link where people book one themselves. They only ever see when you’re free, never what’s in your calendar.",
    Demo: BookingDemo,
  },
  {
    id: "workspace",
    name: "A workspace that folds",
    text: "Mail, calendar and assistant sit side by side. Drag the edges, close what you don’t need, and it’s all where you left it next time.",
    Demo: PanesDemo,
  },
];

const ALSO = [
  ["Find anything", "Ctrl K jumps to any page or searches your mail."],
  ["Hands on the keyboard", "J and K to move, E to archive, R to reply, C to write."],
  ["Read long threads fast", "One click sums up a whole conversation."],
  ["Chat with files", "Attach a PDF or an image and ask what’s inside."],
  ["Mention people", "Type @ to pull in someone you’ve written to."],
  ["Undo", "Archived something by mistake? Bring it straight back."],
  ["Send any file", "Drop files into an email. Forwards keep their attachments."],
  ["Leave a mailing list", "One click asks the sender to stop, and clears out the rest."],
  ["Work and personal", "Add up to five Google accounts and switch between them."],
  ["Leave when you like", "Disconnect Google or delete everything from Settings."],
  ["Live updates", "New mail and calendar changes show up on their own."],
  ["Phone, tablet, desktop", "The same Orion on every screen, in light or dark."],
];

export function FeatureTour() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useGSAP(
    () => {
      gsap.utils.toArray<HTMLElement>("[data-feature]").forEach((row, index) =>
        ScrollTrigger.create({
          trigger: row,
          scroller: scroller(),
          start: "top 35%",
          end: "bottom 35%",
          onToggle: ({ isActive }) => isActive && setActive(index),
        }),
      );
      if (prefersReducedMotion()) return;
      gsap.from("[data-also]", {
        opacity: 0,
        y: 18,
        duration: 0.5,
        stagger: 0.05,
        scrollTrigger: {
          trigger: "[data-also-list]",
          scroller: scroller(),
          start: "top 80%",
          once: true,
        },
      });
    },
    { scope: ref },
  );

  // The runner travels down the list beside whichever feature you are reading.
  useGSAP(
    () => {
      const link = ref.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
      if (!link) return;
      gsap.to("[data-marker]", {
        y: link.offsetTop + link.offsetHeight / 2,
        duration: prefersReducedMotion() ? 0 : 0.55,
        ease: "back.out(1.5)",
      });
    },
    { scope: ref, dependencies: [active] },
  );

  return (
    <section
      ref={ref}
      id="features"
      className="story-art mx-auto max-w-6xl scroll-mt-10 px-6 pt-24 md:pt-32"
    >
      <h2 className="max-w-[18ch] text-4xl leading-[1.08] font-semibold tracking-tight md:text-6xl">
        It does the reading, so you can do the answering
      </h2>

      <div className="mt-12 lg:mt-20 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-20">
        <nav aria-label="Features" className="max-lg:hidden">
          <ul className="sticky top-24 space-y-0.5 pl-12">
            <li aria-hidden data-marker className="absolute top-0 left-0 -mt-5 w-9">
              <Runner className="w-full" />
            </li>
            {FEATURES.map(({ id, name }, index) => (
              <li key={id} data-index={index}>
                <a
                  href={`#${id}`}
                  aria-current={active === index ? "true" : undefined}
                  className={cn(
                    "block rounded py-2 text-[15px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active === index
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-20 md:space-y-32">
          {FEATURES.map(({ id, name, text, Demo }) => (
            <article key={id} id={id} data-feature className="scroll-mt-24">
              <h3 className="text-2xl font-semibold tracking-tight md:text-3xl">{name}</h3>
              <p className="mt-3 max-w-[60ch] leading-relaxed text-muted-foreground md:text-lg">
                {text}
              </p>
              <div className="mt-7 overflow-hidden rounded-xl border border-border bg-card p-5 sm:p-7">
                <Demo />
              </div>
            </article>
          ))}
        </div>
      </div>

      <h3 className="mt-28 text-2xl font-semibold tracking-tight md:text-3xl">
        And the everyday things, done well
      </h3>
      <dl data-also-list className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
        {ALSO.map(([name, text]) => (
          <div key={name} data-also>
            <dt className="font-medium">{name}</dt>
            <dd className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
