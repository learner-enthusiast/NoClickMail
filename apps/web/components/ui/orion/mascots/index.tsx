"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "~/lib/gsap";
import { cn } from "~/lib/utils";
import { playWhileVisible } from "./play";

/** Shut and straight back open, with the pause in between spent looking at you. */
const blink = (eyes: Element[], every: number) =>
  gsap
    .timeline({ repeat: -1, repeatDelay: every })
    .to(eyes, { scaleY: 0.08, transformOrigin: "50% 50%", duration: 0.08 })
    .to(eyes, { scaleY: 1, duration: 0.12 });

type MascotProps = { className?: string };

/** Moss keeps the hill. It holds your mail until you are ready for it, and watches your pointer. */
export function Moss({ className, letter = true }: MascotProps & { letter?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);

  const { contextSafe } = useGSAP(
    (_context, safe) => {
      const svg = ref.current;
      if (!svg || prefersReducedMotion()) return;
      const q = gsap.utils.selector(svg);

      const idle = gsap.timeline();
      idle.add(
        gsap.to(q("[data-m=body]"), {
          scaleY: 1.022,
          scaleX: 0.992,
          svgOrigin: "150 284",
          duration: 1.9,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        }),
        0,
      );
      idle.add(blink(q("[data-m=eye]"), 3.4), 1.2);
      idle.add(
        gsap.to(q("[data-m=antlers]"), {
          rotation: 2,
          svgOrigin: "150 92",
          duration: 2.4,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        }),
        0,
      );
      const stop = playWhileVisible(svg, idle);

      const lookX = gsap.quickTo(q("[data-m=look]"), "x", { duration: 0.5 });
      const lookY = gsap.quickTo(q("[data-m=look]"), "y", { duration: 0.5 });
      const onMove = safe!((event: PointerEvent) => {
        const box = svg.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return;
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height * 0.55);
        const reach = Math.hypot(dx, dy) || 1;
        lookX((dx / reach) * Math.min(5, reach / 40));
        lookY((dy / reach) * Math.min(4, reach / 40));
      }) as (event: PointerEvent) => void;
      window.addEventListener("pointermove", onMove, { passive: true });
      return () => {
        stop();
        window.removeEventListener("pointermove", onMove);
      };
    },
    { scope: ref },
  );

  const hop = contextSafe(() => {
    if (prefersReducedMotion() || gsap.isTweening(ref.current)) return;
    gsap
      .timeline()
      .to(ref.current, { scaleY: 0.9, scaleX: 1.05, transformOrigin: "50% 100%", duration: 0.14 })
      .to(ref.current, { y: -34, scaleY: 1.05, scaleX: 0.97, duration: 0.26, ease: "power2.out" })
      .to(ref.current, { y: 0, scaleY: 1, scaleX: 1, duration: 0.55, ease: "bounce.out" });
  });

  return (
    <svg
      ref={ref}
      viewBox="0 0 300 300"
      aria-hidden
      onClick={hop}
      className={cn("story-art overflow-visible", className)}
    >
      <g data-m="body">
        <g
          data-m="antlers"
          fill="none"
          stroke="var(--art-twig)"
          strokeWidth="7"
          strokeLinecap="round"
        >
          <path d="M112 92C104 66 96 52 78 40M98 62C86 62 76 66 68 74M102 70C108 56 108 44 104 32" />
          <path d="M188 92C196 66 204 52 222 40M202 62C214 62 224 66 232 74M198 70C192 56 192 44 196 32" />
          <g fill="var(--art-leaf)" stroke="none">
            <ellipse
              className="art-sway"
              cx="72"
              cy="34"
              rx="8"
              ry="13"
              transform="rotate(-40 72 34)"
            />
            <ellipse
              className="art-sway"
              cx="62"
              cy="78"
              rx="7"
              ry="11"
              transform="rotate(-70 62 78)"
            />
            <ellipse cx="103" cy="24" rx="7" ry="12" />
            <ellipse
              className="art-sway"
              cx="228"
              cy="34"
              rx="8"
              ry="13"
              transform="rotate(40 228 34)"
            />
            <ellipse cx="238" cy="78" rx="7" ry="11" transform="rotate(70 238 78)" />
            <ellipse className="art-sway" cx="197" cy="24" rx="7" ry="12" />
          </g>
        </g>
        {/* Broad and low like the hill it came from. */}
        <path
          fill="var(--art-moss)"
          d="M22 282C10 204 34 84 150 82S290 204 278 282C276 294 24 294 22 282Z"
        />
        <path
          fill="var(--art-moss-deep)"
          opacity=".5"
          d="M22 282C14 232 20 178 48 138C40 200 50 250 74 290C44 291 24 290 22 282Z"
        />
        <g
          fill="none"
          stroke="var(--art-moss-light)"
          strokeOpacity=".45"
          strokeWidth="4"
          strokeLinecap="round"
        >
          <path d="M70 122l6 9M84 110l5 9M222 118l-6 9M236 136l-6 8M244 236l-8 7M56 242l8 7M250 210l-9 5M48 214l9 5" />
        </g>
        <path
          fill="var(--art-moss-light)"
          d="M76 168C76 128 112 118 150 130C188 118 224 128 224 168C224 204 190 212 150 212S76 204 76 168Z"
        />
        <g fill="var(--art-blush)" opacity=".75">
          <ellipse cx="96" cy="184" rx="12" ry="7" />
          <ellipse cx="204" cy="184" rx="12" ry="7" />
        </g>
        <g data-m="look">
          {[118, 182].map((x) => (
            <g key={x} data-m="eye">
              <circle cx={x} cy="162" r="11" fill="var(--art-ink)" />
              <circle cx={x + 4} cy="158" r="3.6" fill="#fff" />
            </g>
          ))}
          <ellipse cx="150" cy="172" rx="7" ry="5" fill="var(--art-ink)" />
          <path
            d="M138 184Q144 191 150 184Q156 191 162 184"
            fill="none"
            stroke="var(--art-ink)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        </g>
        {/* Mushrooms, because it has not moved in a while. */}
        <g>
          <path d="M241 138v-16" stroke="var(--art-paper)" strokeWidth="7" strokeLinecap="round" />
          <path d="M224 122C226 104 256 104 258 122Z" fill="var(--art-blush)" />
          <circle cx="236" cy="115" r="2.6" fill="var(--art-paper)" />
          <circle cx="247" cy="117" r="2" fill="var(--art-paper)" />
        </g>
        {letter && (
          <g data-m="letter">
            <rect x="106" y="222" width="88" height="56" rx="5" fill="var(--art-paper)" />
            <path
              d="M107 226L150 256L193 226"
              fill="none"
              stroke="var(--art-paper-fold)"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="150" cy="255" r="8" fill="var(--orion-ai-accent)" />
          </g>
        )}
        <g fill="var(--art-moss-deep)">
          <ellipse cx="96" cy="250" rx="21" ry="15" transform="rotate(18 96 250)" />
          <ellipse cx="204" cy="250" rx="21" ry="15" transform="rotate(-18 204 250)" />
          <ellipse cx="100" cy="290" rx="27" ry="10" />
          <ellipse cx="200" cy="290" rx="27" ry="10" />
        </g>
      </g>
    </svg>
  );
}

/** Hush is a folded letter that stands at the gate. Its lantern turns green when you say yes. */
export function Hush({ className, approved = false }: MascotProps & { approved?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);

  useGSAP(
    () => {
      const svg = ref.current;
      if (!svg || prefersReducedMotion()) return;
      const q = gsap.utils.selector(svg);
      const idle = gsap.timeline();
      idle.add(
        gsap.to(q("[data-h=spirit]"), {
          y: -9,
          duration: 2.1,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        }),
        0,
      );
      idle.add(
        gsap.fromTo(
          q("[data-h=lantern]"),
          { rotation: -7 },
          {
            rotation: 7,
            svgOrigin: "176 146",
            duration: 1.7,
            ease: "sine.inOut",
            yoyo: true,
            repeat: -1,
          },
        ),
        0,
      );
      idle.add(
        gsap.to(q("[data-h=glow]"), {
          scale: 1.16,
          transformOrigin: "50% 50%",
          duration: 1.3,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        }),
        0,
      );
      idle.add(blink(q("[data-h=eye]"), 4.1), 2);
      return playWhileVisible(svg, idle);
    },
    { scope: ref },
  );

  useGSAP(
    () => {
      if (!approved || prefersReducedMotion()) return;
      gsap
        .timeline()
        .to("[data-h=bow]", { rotation: -13, svgOrigin: "100 236", duration: 0.32 })
        .to("[data-h=bow]", { rotation: 0, duration: 0.7, ease: "elastic.out(1, 0.5)" }, "+=0.28");
    },
    { scope: ref, dependencies: [approved] },
  );

  const light = approved ? "var(--chart-5)" : "var(--art-light)";
  return (
    <svg
      ref={ref}
      viewBox="0 0 230 262"
      aria-hidden
      className={cn("story-art overflow-visible", className)}
    >
      <ellipse cx="100" cy="252" rx="58" ry="6" fill="var(--art-ink)" opacity=".12" />
      <g data-h="bow">
        <g data-h="spirit">
          <path
            fill="var(--art-paper)"
            stroke="var(--art-paper-fold)"
            strokeWidth="3"
            strokeLinejoin="round"
            d="M40 94L160 94L178 234Q160 222 142 238Q121 224 100 238Q79 224 58 238Q40 222 22 234Z"
          />
          <path fill="var(--art-paper-fold)" d="M40 94L100 156L160 94Z" />
          <path
            fill="var(--art-paper)"
            stroke="var(--art-paper-fold)"
            strokeWidth="3"
            strokeLinejoin="round"
            d="M36 95Q66 36 100 20Q134 36 164 95Q100 114 36 95Z"
          />
          <g fill="var(--art-ink)">
            <ellipse data-h="eye" cx="84" cy="76" rx="5" ry="8" />
            <ellipse data-h="eye" cx="116" cy="76" rx="5" ry="8" />
          </g>
          <g fill="var(--art-blush)" opacity=".7">
            <ellipse cx="70" cy="89" rx="8" ry="4.5" />
            <ellipse cx="130" cy="89" rx="8" ry="4.5" />
          </g>
          <circle cx="100" cy="156" r="17" fill="var(--orion-ai-accent)" />
          <path
            fill="var(--art-paper)"
            d="M100 145c1.5 7 4 9.5 11 11c-7 1.5-9.5 4-11 11c-1.5-7-4-9.5-11-11c7-1.5 9.5-4 11-11Z"
          />
          <path
            d="M156 168Q172 164 176 146"
            fill="none"
            stroke="var(--art-paper-fold)"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <g data-h="lantern">
            <circle
              data-h="glow"
              cx="176"
              cy="180"
              r="38"
              fill={light}
              opacity=".22"
              className="transition-[fill] duration-500"
            />
            <path d="M176 146v12" stroke="var(--art-ink)" strokeWidth="3" />
            <rect
              x="161"
              y="158"
              width="30"
              height="40"
              rx="9"
              fill={light}
              className="transition-[fill] duration-500"
            />
            <path
              d="M160 160h32M160 197h32M171 161v35M181 161v35"
              stroke="var(--art-ink)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** The mail whale. Slow, punctual, and big enough for everyone's letters. */
export function Whale({ className }: MascotProps) {
  const ref = useRef<SVGSVGElement>(null);

  useGSAP(
    () => {
      const svg = ref.current;
      if (!svg || prefersReducedMotion()) return;
      const q = gsap.utils.selector(svg);
      const sway = { ease: "sine.inOut", yoyo: true, repeat: -1 };
      const idle = gsap.timeline();
      idle.add(gsap.to(svg, { y: -14, rotation: -1.6, duration: 2.8, ...sway }), 0);
      idle.add(
        gsap.fromTo(
          q("[data-w=tail]"),
          { rotation: -9 },
          { rotation: 10, svgOrigin: "78 118", duration: 1.4, ...sway },
        ),
        0,
      );
      idle.add(
        gsap.fromTo(
          q("[data-w=fin]"),
          { rotation: -7 },
          { rotation: 15, svgOrigin: "214 152", duration: 1.6, ...sway },
        ),
        0,
      );
      idle.add(
        gsap.fromTo(
          q("[data-w=flag]"),
          { skewY: -7 },
          { skewY: 9, transformOrigin: "0% 50%", duration: 0.55, ...sway },
        ),
        0,
      );
      idle.add(
        gsap.fromTo(
          q("[data-w=sack]"),
          { rotation: -4 },
          { rotation: 5, transformOrigin: "50% 0%", duration: 1.2, stagger: 0.2, ...sway },
        ),
        0,
      );
      idle.add(blink(q("[data-w=eye]"), 4.6), 1);
      return playWhileVisible(svg, idle);
    },
    { scope: ref },
  );

  return (
    <svg
      ref={ref}
      viewBox="0 -34 420 260"
      aria-hidden
      className={cn("story-art overflow-visible", className)}
    >
      <g data-w="tail">
        <path
          fill="var(--art-whale-deep)"
          d="M92 132C56 128 24 104 6 66C32 68 52 80 64 98C58 76 64 52 84 36C98 64 100 92 96 116Z"
        />
      </g>
      {/* The post office rides on top. */}
      <g>
        <path d="M184 52V30M276 52V30" stroke="var(--art-twig)" strokeWidth="6" />
        <rect x="172" y="6" width="116" height="46" rx="7" fill="var(--art-paper)" />
        <path d="M162 9L186 -13H274L298 9Z" fill="var(--art-blush)" />
        {[184, 219, 254].map((x) => (
          <rect key={x} x={x} y="18" width="22" height="20" rx="4" fill="var(--art-light)" />
        ))}
        <path d="M230 -13V-32" stroke="var(--art-twig)" strokeWidth="3.5" strokeLinecap="round" />
        <path data-w="flag" d="M231 -32h26l-6 7l6 7h-26Z" fill="var(--orion-ai-accent)" />
      </g>
      <path
        fill="var(--art-whale)"
        d="M66 118C100 62 200 40 292 50C366 58 404 98 400 132C394 176 306 190 222 184C148 178 96 160 66 118Z"
      />
      <path
        fill="var(--art-belly)"
        d="M400 130C396 176 306 190 222 184C176 180 140 172 112 156C206 170 330 166 400 130Z"
      />
      <path
        fill="none"
        stroke="var(--art-whale-deep)"
        strokeOpacity=".35"
        strokeWidth="3"
        strokeLinecap="round"
        d="M214 178C262 182 316 178 356 164M190 170C250 176 320 170 374 152"
      />
      <g fill="var(--art-belly)" opacity=".5">
        <circle cx="152" cy="92" r="4" />
        <circle cx="170" cy="80" r="3" />
        <circle cx="136" cy="106" r="3" />
      </g>
      <g data-w="eye">
        <circle cx="338" cy="108" r="8" fill="var(--art-ink)" />
        <circle cx="341" cy="105" r="2.8" fill="#fff" />
      </g>
      <ellipse cx="322" cy="126" rx="11" ry="6" fill="var(--art-blush)" opacity=".7" />
      <path
        d="M372 130Q360 142 344 136"
        fill="none"
        stroke="var(--art-ink)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        data-w="fin"
        fill="var(--art-whale-deep)"
        d="M238 150C236 184 208 210 176 216C188 194 188 172 198 148Z"
      />
      {[118, 262].map((x) => (
        <g key={x} data-w="sack">
          <path d={`M${x} 168v14`} stroke="var(--art-twig)" strokeWidth="4" />
          <path
            fill="var(--art-paper-fold)"
            d={`M${x - 11} 182h22c9 14 9 28-11 28s-20-14-11-28Z`}
          />
        </g>
      ))}
    </svg>
  );
}

/** A letter that got tired of waiting and grew legs. */
export function Runner({
  className,
  seal = "var(--orion-ai-accent)",
}: MascotProps & { seal?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useGSAP(
    () => {
      const svg = ref.current;
      if (!svg || prefersReducedMotion()) return;
      const q = gsap.utils.selector(svg);
      const step = { duration: 0.2, ease: "sine.inOut", yoyo: true, repeat: -1 };
      const run = gsap.timeline();
      run.add(
        gsap.fromTo(
          q("[data-r=a]"),
          { rotation: 34 },
          { rotation: -34, svgOrigin: "24 42", ...step },
        ),
        0,
      );
      run.add(
        gsap.fromTo(
          q("[data-r=b]"),
          { rotation: -34 },
          { rotation: 34, svgOrigin: "40 42", ...step },
        ),
        0,
      );
      run.add(gsap.to(q("[data-r=body]"), { y: -3, ...step, duration: 0.1 }), 0);
      return playWhileVisible(svg, run);
    },
    { scope: ref },
  );
  return (
    <svg
      ref={ref}
      viewBox="0 0 64 62"
      aria-hidden
      className={cn("story-art overflow-visible", className)}
    >
      <g
        stroke="var(--art-ink)"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
        className="dark:stroke-[var(--art-paper)]"
      >
        <path data-r="a" d="M24 42v13h5" />
        <path data-r="b" d="M40 42v13h5" />
      </g>
      <g data-r="body">
        <rect
          x="6"
          y="8"
          width="52"
          height="36"
          rx="5"
          fill="var(--art-paper)"
          stroke="var(--art-paper-fold)"
          strokeWidth="2"
        />
        <path d="M8 11L32 27L56 11" fill="none" stroke="var(--art-paper-fold)" strokeWidth="3" />
        <circle cx="25" cy="33" r="2.6" fill="var(--art-ink)" />
        <circle cx="39" cy="33" r="2.6" fill="var(--art-ink)" />
        <circle cx="32" cy="25" r="4.5" fill={seal} />
      </g>
    </svg>
  );
}
