"use client";

import { MailView } from "~/components/ui/orion/mail/MailView";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";

export default function TrashPage() {
  return (
    <RequireConnection require="gmail">
      <MailView title="Trash" folder="trash" source={{ kind: "trash" }} emptyText="Trash is empty." />
    </RequireConnection>
  );
}
