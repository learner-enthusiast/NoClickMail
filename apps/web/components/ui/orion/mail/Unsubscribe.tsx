"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { type MailDetail, parseAddress } from "~/lib/mail";
import { trpc } from "~/trpc/client";
import { MAIL_CHANGED_EVENT } from "../workspace/AssistantSync";

const HOW = {
  one_click: "Orion tells the sender to take you off the list.",
  email: "Orion sends the sender an email from your address asking to take you off the list.",
  link: "This sender only does it on their own page. Orion gives you the link.",
};

export function Unsubscribe({ message }: { message: MailDetail }) {
  const sender = parseAddress(message.from);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const leave = trpc.gmail.unsubscribe.useMutation();
  const archive = trpc.gmail.archiveSender.useMutation();
  const busy = leave.isPending || archive.isPending;

  async function run(archiveToo: boolean) {
    setError(null);
    let link: string | null;
    try {
      ({ link } = await leave.mutateAsync({ messageId: message.id }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn’t work. Try again.");
      return;
    }
    let moved = "";
    if (archiveToo) {
      try {
        const { archived } = await archive.mutateAsync({ email: sender.email });
        moved = archived === 1 ? "1 email archived." : `${archived} emails archived.`;
        void utils.gmail.invalidate();
        window.dispatchEvent(new Event(MAIL_CHANGED_EVENT));
      } catch {
        moved = "Their emails couldn’t be archived.";
      }
    }
    setOpen(false);
    if (link) {
      const page = link;
      toast.message(`Finish on ${sender.name}’s page`, {
        description: moved || "They ask you to confirm it there.",
        duration: 30_000,
        action: {
          label: "Open page",
          onClick: () => window.open(page, "_blank", "noopener,noreferrer"),
        },
      });
    } else {
      setDone(true);
      toast.success(`Unsubscribed from ${sender.name}`, { description: moved || undefined });
    }
  }

  if (done) return <p className="mt-2 text-sm text-muted-foreground">You’ve unsubscribed.</p>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 cursor-pointer rounded text-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        Unsubscribe from this list
      </button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unsubscribe from {sender.name}?</DialogTitle>
            <DialogDescription>{HOW[message.unsubscribe ?? "link"]}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => void run(true)}>
              Unsubscribe and archive all
            </Button>
            <Button disabled={busy} onClick={() => void run(false)}>
              {busy && <Loader2 className="animate-spin" />}
              Unsubscribe
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
