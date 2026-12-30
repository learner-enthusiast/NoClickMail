"use client";

import { use } from "react";
import { RequireConnection } from "~/components/ui/orion/glitches/RequireConnection";
import { LabelMail } from "~/components/ui/orion/mail/LabelMail";

export default function LabelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const labelId = decodeURIComponent(id);

  return (
    <RequireConnection require="gmail">
      <LabelMail labelId={labelId} />
    </RequireConnection>
  );
}
