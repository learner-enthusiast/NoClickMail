"use client";

import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import { Today } from "~/components/ui/orion/today/Today";

export default function TodayPage() {
  return (
    <RequireConnection require="gmail">
      <Today />
    </RequireConnection>
  );
}
