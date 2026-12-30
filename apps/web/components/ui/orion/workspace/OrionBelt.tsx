import { cn } from "~/lib/utils";

/** Three stars in a line, after Orion's belt. Marks everything the assistant does. */
export function OrionBelt({ busy = false, className }: { busy?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden
      className={cn("size-4 shrink-0 text-ai-accent", busy && "belt-busy", className)}
    >
      <circle cx="2.8" cy="12" r="1.8" />
      <circle cx="8" cy="8.2" r="2.3" />
      <circle cx="13.4" cy="4" r="1.8" />
    </svg>
  );
}
