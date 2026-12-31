"use client";

import { useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";

/** A short settle on each page change. Quick enough that the page is usable straight away. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        ref.current,
        { y: 8, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.28, clearProps: "transform,opacity" },
      );
    },
    { dependencies: [pathname] },
  );

  return (
    <div ref={ref} className="h-full">
      {children}
    </div>
  );
}
