"use client";

import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import { AskMail } from "~/components/ui/orion/today/AskMail";

export default function AskPage() {
  return (
    <RequireConnection require="gmail">
      <AskMail />
    </RequireConnection>
  );
}
