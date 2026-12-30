"use client";

import { Inbox } from "~/components/ui/orion/mail/Inbox";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";

export default function InboxPage() {
  return (
    <RequireConnection require="gmail">
      <Inbox />
    </RequireConnection>
  );
}
