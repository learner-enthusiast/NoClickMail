import type { gsap } from "~/lib/gsap";

/** Idle movement costs battery, so it only runs while its drawing is on screen. Returns a stop. */
export function playWhileVisible(target: Element, animation: gsap.core.Animation) {
  animation.pause();
  const watch = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) animation.play();
    else animation.pause();
  });
  watch.observe(target);
  return () => watch.disconnect();
}
