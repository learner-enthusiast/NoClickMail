"use client";

import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import { Scheduled } from "~/components/ui/orion/today/Scheduled";

export default function ScheduledPage() {
  return (
    <RequireConnection require="gmail">
      <Scheduled />
    </RequireConnection>
  );
}
