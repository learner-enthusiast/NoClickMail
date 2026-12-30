"use client";

import { MailView } from "~/components/ui/orion/mail/MailView";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";

export default function DraftsPage() {
  return (
    <RequireConnection require="gmail">
      <MailView title="Drafts" folder="drafts" source={{ kind: "drafts" }} emptyText="You have no drafts." />
    </RequireConnection>
  );
}
