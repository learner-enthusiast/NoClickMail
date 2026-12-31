import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);
gsap.defaults({ ease: "power3.out", duration: 0.35 });

export { gsap, useGSAP };

export const prefersReducedMotion = () =>
  typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fold a list row away before it is removed, so you see where the email went. */
export async function collapseRow(id: string): Promise<void> {
  const row = document.querySelector<HTMLElement>(`[data-mail-id="${CSS.escape(id)}"]`);
  if (!row || prefersReducedMotion()) return;
  gsap.set(row, { overflow: "hidden", pointerEvents: "none" });
  await gsap
    .timeline()
    .to(row, { x: 28, opacity: 0, duration: 0.16, ease: "power2.in" })
    .to(row, { height: 0, duration: 0.2, ease: "power2.inOut" }, "-=0.04");
}
