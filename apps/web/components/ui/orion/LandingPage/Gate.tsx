"use client";

import { useRef, useState } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { Demo } from "./Demo";
import { Hush, Runner } from "../mascots";

/** The promise that matters most, and a chance to test it. */
export function Gate() {
  const ref = useRef<HTMLElement>(null);
  const [approved, setApproved] = useState(false);

  useGSAP(
    () => {
      if (!approved || prefersReducedMotion()) return;
      // You said yes, so the letter may leave.
      gsap
        .timeline()
        .set("[data-gone]", { opacity: 1, x: 0, y: 0 })
        .to(
          "[data-gone]",
          { x: () => ref.current!.offsetWidth * 0.55, duration: 2, ease: "power2.in" },
          0.45,
        )
        .to("[data-gone]", { y: -26, duration: 0.2, yoyo: true, repeat: 7, ease: "sine.out" }, 0.45)
        .set("[data-gone]", { opacity: 0 });
    },
    { scope: ref, dependencies: [approved] },
  );

  return (
    <section
      ref={ref}
      id="try-it"
      className="story-art mx-auto max-w-6xl scroll-mt-10 overflow-x-clip px-6 pt-28 md:pt-36"
    >
      <div className="flex items-end gap-6 md:gap-12">
        <div className="relative shrink-0">
          <Hush approved={approved} className="w-28 sm:w-36 md:w-52" />
          <div data-gone aria-hidden className="absolute right-0 bottom-2 w-12 opacity-0 md:w-14">
            <Runner className="w-full" />
          </div>
        </div>
        <div className="pb-2 md:pb-8">
          <h2 className="max-w-[16ch] text-3xl leading-[1.1] font-semibold tracking-tight sm:text-4xl md:text-5xl">
            Nothing leaves without your yes
          </h2>
          <p className="mt-3 max-w-[52ch] leading-relaxed text-muted-foreground max-sm:hidden md:text-lg">
            Orion writes and plans, then stops at the gate. Emails and invites wait there until you
            approve them. Press the button and see.
          </p>
        </div>
      </div>
      <p className="mt-5 leading-relaxed text-muted-foreground sm:hidden">
        Orion writes and plans, then stops at the gate. Emails and invites wait there until you
        approve them. Press the button and see.
      </p>
      <div className="mt-8">
        <Demo onApprove={setApproved} />
      </div>
    </section>
  );
}
