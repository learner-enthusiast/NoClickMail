"use client";

import { MailView } from "~/components/ui/orion/mail/MailView";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";

export default function SentPage() {
  return (
    <RequireConnection require="gmail">
      <MailView title="Sent" folder="sent" source={{ kind: "sent" }} emptyText="Emails you send will appear here." />
    </RequireConnection>
  );
}
