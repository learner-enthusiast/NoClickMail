import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { RouterOutputs } from "@repo/trpc/client";
import { useAccounts } from "~/hooks/accounts";
import { useWorkspace } from "~/components/ui/orion/workspace/WorkspaceProvider";
import { buildReply, type MailDetail } from "~/lib/mail";
import { trpc } from "~/trpc/client";

export type TriageItem = RouterOutputs["assistant"]["triage"]["messages"][number];
export type TriageCategory = Exclude<TriageItem["category"], "none">;
export type Brief = RouterOutputs["assistant"]["brief"];

/** Put a prepared reply into the compose window, addressed and quoted like any other reply. */
export function useOpenDraft() {
  const utils = trpc.useUtils();
  const ownEmail = useAccounts().current?.email ?? undefined;
  const { startDraft } = useWorkspace();
  const { mutateAsync: write } = trpc.assistant.draft.useMutation();
  const [openingId, setOpeningId] = useState<string | null>(null);

  const compose = useCallback(
    (message: MailDetail, text: string) => {
      const reply = buildReply(message, { all: false, ownEmail });
      startDraft({ ...reply, body: `${text}${reply.body}` });
    },
    [startDraft, ownEmail],
  );

  const openDraft = useCallback(
    async (threadId: string) => {
      setOpeningId(threadId);
      try {
        const [{ draft, messageId }, thread] = await Promise.all([
          write({ threadId }),
          utils.gmail.thread.fetch({ id: threadId, includeTrash: false }),
        ]);
        const message =
          thread.messages.find((item) => item.id === messageId) ?? thread.messages.at(-1);
        if (message) compose(message, draft);
        void utils.assistant.thread.invalidate({ threadId });
      } catch (error) {
        toast.error("The reply didn’t open", {
          description: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setOpeningId(null);
      }
    },
    [compose, utils, write],
  );

  return { openDraft, compose, openingId };
}

/** Take a conversation off your plate, with undo. It comes back if someone writes again. */
export function useMarkDone() {
  const utils = trpc.useUtils();
  const { mutateAsync } = trpc.assistant.markDone.useMutation();

  return useCallback(
    async (threadId: string, done = true) => {
      await mutateAsync({ threadId, done });
      await Promise.all([utils.assistant.triage.invalidate(), utils.assistant.brief.invalidate()]);
    },
    [mutateAsync, utils],
  );
}

/** Your own calendar day. The server doesn't know your time zone. */
export function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}
