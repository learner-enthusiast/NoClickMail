"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "~/lib/gsap";

const START_EVENT = "orion:navigate";

/** Call before navigating from code. Clicks on links are picked up automatically. */
export function announceNavigation(href: string) {
  window.dispatchEvent(new CustomEvent(START_EVENT, { detail: href }));
}

export function NavProgress() {
  const barRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    function start(href: string) {
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname)
        return;
      gsap
        .timeline({ overwrite: true })
        .set(barRef.current, { scaleX: 0, autoAlpha: 1 })
        .to(barRef.current, { scaleX: 0.7, duration: 0.5 })
        .to(barRef.current, { scaleX: 0.94, duration: 8, ease: "power1.out" });
    }
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (link instanceof HTMLAnchorElement && link.target !== "_blank") start(link.href);
    }
    const onAnnounce = (event: Event) => start((event as CustomEvent<string>).detail);
    document.addEventListener("click", onClick, true);
    window.addEventListener(START_EVENT, onAnnounce);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(START_EVENT, onAnnounce);
    };
  }, []);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || Number(gsap.getProperty(bar, "scaleX")) === 0) return;
    gsap.killTweensOf(bar);
    gsap
      .timeline()
      .to(bar, { scaleX: 1, duration: 0.18 })
      .to(bar, { autoAlpha: 0, duration: 0.2 })
      .set(bar, { scaleX: 0 });
  }, [pathname]);

  return <div ref={barRef} aria-hidden className="nav-progress" />;
}
