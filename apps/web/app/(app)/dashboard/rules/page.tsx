"use client";

import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import { Rules } from "~/components/ui/orion/today/Rules";

export default function RulesPage() {
  return (
    <RequireConnection require="gmail">
      <Rules />
    </RequireConnection>
  );
}
