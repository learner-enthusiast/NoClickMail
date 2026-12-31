"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";

/**
 * Brings in its `[data-enter]` children one after another, once, when it appears.
 * Without any, it brings itself in as a whole.
 */
export function Entrance({
  children,
  className,
  distance = 10,
  as: Tag = "div",
}: {
  children: React.ReactNode;
  className?: string;
  distance?: number;
  as?: "div" | "section" | "ul";
}) {
  const ref = useRef<HTMLDivElement & HTMLUListElement>(null);

  useGSAP(
    () => {
      if (!ref.current || prefersReducedMotion()) return;
      const items = ref.current.querySelectorAll("[data-enter]");
      gsap.from(items.length ? items : ref.current, {
        y: distance,
        autoAlpha: 0,
        duration: 0.4,
        // A long list should not take longer to arrive than a short one.
        stagger: { amount: Math.min(0.28, items.length * 0.04) },
        clearProps: "transform,opacity,visibility",
      });
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  );
}
