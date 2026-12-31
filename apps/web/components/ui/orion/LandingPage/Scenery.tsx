import { cn } from "~/lib/utils";

/** Fixed places rather than random ones, so the server and the browser draw the same picture. */
const BLADES = Array.from({ length: 54 }, (_, i) => ({
  x: 14 + i * 30 + ((i * 37) % 19),
  height: 16 + ((i * 53) % 22),
  delay: -((i * 31) % 26) / 10,
}));
const STARS = Array.from({ length: 46 }, (_, i) => ({
  left: (i * 61.8) % 100,
  top: (i * 37.3 + (i % 5) * 9) % 78,
  size: 1 + (i % 3) * 0.7,
  delay: -((i * 17) % 34) / 10,
}));
/** Orion itself: shoulders, belt, feet. */
const ORION = [
  [22, 14],
  [78, 22],
  [40, 58],
  [50, 54],
  [60, 50],
  [30, 104],
  [82, 96],
] as const;

export function Sky({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <div className="absolute inset-0 hidden dark:block">
        {STARS.map(({ left, top, size, delay }, index) => (
          <span
            key={index}
            className="art-twinkle absolute rounded-full bg-white"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: size,
              height: size,
              animationDelay: `${delay}s`,
            }}
          />
        ))}
        <svg
          viewBox="0 0 104 120"
          className="absolute top-[8%] left-[76%] h-52 max-md:top-[2%] max-md:left-[78%] max-md:h-20"
        >
          <path
            d="M22 14L40 58L50 54L60 50L78 22M40 58L30 104M60 50L82 96"
            fill="none"
            stroke="var(--primary)"
            strokeOpacity=".4"
            strokeWidth=".8"
          />
          {ORION.map(([x, y], index) => (
            <circle key={index} cx={x} cy={y} r={index > 1 && index < 5 ? 2 : 2.6} fill="#fff" />
          ))}
        </svg>
      </div>
      <svg
        viewBox="0 0 1600 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full dark:opacity-60"
      >
        <g fill="var(--art-cloud)">
          <g data-cloud>
            <ellipse cx="1160" cy="130" rx="90" ry="24" />
            <ellipse cx="1130" cy="114" rx="46" ry="30" />
            <ellipse cx="1190" cy="118" rx="38" ry="24" />
          </g>
          <g data-cloud>
            <ellipse cx="1420" cy="250" rx="110" ry="24" />
            <ellipse cx="1390" cy="230" rx="52" ry="32" />
            <ellipse cx="1462" cy="236" rx="40" ry="24" />
          </g>
          <g data-cloud>
            <ellipse cx="640" cy="330" rx="80" ry="18" />
            <ellipse cx="620" cy="318" rx="38" ry="22" />
          </g>
        </g>
      </svg>
    </div>
  );
}

const LAYER = "pointer-events-none absolute inset-x-0 bottom-0 h-full w-full";

export function FarHills({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1600 360"
      preserveAspectRatio="xMidYMax slice"
      className={cn(LAYER, className)}
    >
      <path
        data-hill="far"
        fill="var(--art-hill-far)"
        d="M-40 250C160 120 330 150 520 214S900 90 1120 130S1480 240 1640 150V420H-40Z"
      />
      <path
        data-hill="mid"
        fill="var(--art-hill-mid)"
        d="M-40 290C200 210 380 250 620 276S1040 170 1290 196S1560 270 1640 236V420H-40Z"
      />
    </svg>
  );
}

export function NearHill({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1600 360"
      preserveAspectRatio="xMidYMax slice"
      className={cn(LAYER, className)}
    >
      <path
        fill="var(--art-hill-near)"
        d="M-40 336C240 288 520 322 820 316S1340 286 1640 316V420H-40Z"
      />
      <g fill="none" stroke="var(--art-grass)" strokeWidth="5" strokeLinecap="round">
        {BLADES.map(({ x, height, delay }) => (
          <path
            key={x}
            className="art-sway"
            style={{ animationDelay: `${delay}s` }}
            d={`M${x} 350q3-${height / 2} ${(x % 9) - 4}-${height}`}
          />
        ))}
      </g>
    </svg>
  );
}
