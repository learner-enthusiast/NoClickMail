"use client";

import { gmailListLabels } from "~/hooks/gmail";
import { MailView } from "./MailView";

export function LabelMail({ labelId }: { labelId: string }) {
  const { data } = gmailListLabels();
  const name = data?.labels.find((label) => label.id === labelId)?.name;
  return (
    <MailView
      title={name ?? "Label"}
      folder="label"
      source={{ kind: "label", labelId }}
      emptyText="No emails have this label."
    />
  );
}
