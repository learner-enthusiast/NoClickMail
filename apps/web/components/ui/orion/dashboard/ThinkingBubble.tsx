import { OrionBelt } from "../workspace/OrionBelt";

export function ThinkingBubble() {
  return (
    <p role="status" className="flex items-center gap-2.5 text-sm text-muted-foreground">
      <OrionBelt busy className="size-5" />
      Working on it
    </p>
  );
}
