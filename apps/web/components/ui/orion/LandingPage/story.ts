import { ScrollTrigger } from "gsap/ScrollTrigger";
import { gsap } from "~/lib/gsap";

gsap.registerPlugin(ScrollTrigger);

/** The home page scrolls inside its own panel, not the window. Every trigger has to say so. */
export const scroller = () =>
  document.querySelector<HTMLElement>("[data-scroll-root]") ?? document.documentElement;

/** Play a scene once, when enough of it has been scrolled into view. */
export const whenSeen = (trigger: Element, start = "top 72%"): ScrollTrigger.Vars => ({
  trigger,
  scroller: scroller(),
  start,
  once: true,
});

export { ScrollTrigger };
