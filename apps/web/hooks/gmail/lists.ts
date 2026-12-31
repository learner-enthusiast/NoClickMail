import { useCallback, useMemo, useState } from "react";
import { type QueryClient, type QueryKey, useQueryClient } from "@tanstack/react-query";
import type { RouterInputs, RouterOutputs } from "@repo/trpc/client";
import { MAIL_CHANGED_EVENT } from "~/components/ui/orion/workspace/AssistantSync";
import type { MailSummary } from "~/lib/mail";
import { trpc } from "~/trpc/client";

const PAGE_SIZE = 25;
/** The request every folder starts with. Prefetching must use the same one to be of any use. */
export const FIRST_PAGE = { maxResults: PAGE_SIZE, pageToken: undefined, q: undefined };
/** Push updates arrive over SSE; this is the fallback when that connection is down. */
const LIST_STALE_MS = 60_000;

type MailPage = RouterOutputs["gmail"]["inbox"];
type ListProcedure =
  | "inbox"
  | "listSentMessages"
  | "listDraftMessages"
  | "listTrash"
  | "listByCategory"
  | "listByLabel"
  | "triage";

const LIST_PROCEDURES: ListProcedure[] = [
  "inbox",
  "listSentMessages",
  "listDraftMessages",
  "listTrash",
  "listByCategory",
  "listByLabel",
  "triage",
];

export type MailSource =
  | { kind: "inbox" | "sent" | "drafts" | "trash" }
  | { kind: "category"; category: RouterInputs["gmail"]["listByCategory"]["category"] }
  | { kind: "label"; labelId: string }
  /** Sorted by Orion rather than by Gmail. */
  | { kind: "triage"; category: RouterInputs["assistant"]["triage"]["category"] };

/** Loads a folder page by page. Render it with a `key` per source so paging starts over. */
export function useMailList(source: MailSource, q?: string) {
  const [pageTokens, setPageTokens] = useState<(string | undefined)[]>([undefined]);

  const pages = trpc.useQueries((t) =>
    pageTokens.map((pageToken) => {
      const input = { maxResults: PAGE_SIZE, pageToken, q: q || undefined };
      const options = { staleTime: LIST_STALE_MS };
      switch (source.kind) {
        case "inbox":
          return t.gmail.inbox(input, options);
        case "sent":
          return t.gmail.listSentMessages(input, options);
        case "drafts":
          return t.gmail.listDraftMessages(input, options);
        case "trash":
          return t.gmail.listTrash(input, options);
        case "category":
          return t.gmail.listByCategory({ ...input, category: source.category }, options);
        case "label":
          return t.gmail.listByLabel({ ...input, labelId: source.labelId }, options);
        case "triage":
          // Refreshed after each sort. Gmail's own changes are not in it until then.
          return t.assistant.triage({ category: source.category }) as unknown as ReturnType<
            typeof t.gmail.inbox
          >;
      }
    }),
  );

  // New mail shifts page boundaries, so the same message can briefly appear on two pages.
  const messages: MailSummary[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    for (const message of (page.data as MailPage | undefined)?.messages ?? []) {
      if (seen.has(message.id)) continue;
      seen.add(message.id);
      messages.push(message);
    }
  }

  const first = pages[0]!;
  const last = pages[pages.length - 1]!;
  const nextPageToken = (last.data as MailPage | undefined)?.nextPageToken;

  return {
    messages,
    isPending: first.isPending,
    isError: first.isError,
    error: first.error,
    isRefreshing: pages.some((page) => page.isFetching),
    hasMore: Boolean(nextPageToken),
    isLoadingMore: pages.length > 1 && last.isPending,
    loadMoreFailed: pages.length > 1 && last.isError,
    loadMore: () => {
      if (last.isError) void last.refetch();
      else if (nextPageToken) setPageTokens((tokens) => [...tokens, nextPageToken]);
    },
    refetch: () => void Promise.all(pages.map((page) => page.refetch())),
  };
}

type Snapshot = [QueryKey, MailPage | undefined][];

function isListQuery(queryKey: QueryKey, procedures: ListProcedure[]) {
  const path = queryKey[0];
  return (
    Array.isArray(path) &&
    (path[0] === "gmail" || path[0] === "assistant") &&
    procedures.includes(path[1] as ListProcedure)
  );
}

/** Update a message in every cached list, or drop it by returning null. */
function patchLists(
  queryClient: QueryClient,
  id: string,
  patch: (message: MailSummary) => MailSummary | null,
  procedures = LIST_PROCEDURES,
): Snapshot {
  const filter = {
    predicate: (query: { queryKey: QueryKey }) => isListQuery(query.queryKey, procedures),
  };
  const snapshot = queryClient.getQueriesData<MailPage>(filter);
  queryClient.setQueriesData<MailPage>(
    filter,
    (page) =>
      page && {
        ...page,
        messages: page.messages.flatMap((message) => {
          if (message.id !== id) return [message];
          const next = patch(message);
          return next ? [next] : [];
        }),
      },
  );
  return snapshot;
}

/** Mail changes that show immediately and roll back if Gmail refuses them. */
export function useMailActions() {
  const queryClient = useQueryClient();
  const utils = trpc.useUtils();
  const { mutateAsync: markRead } = trpc.gmail.markMessageRead.useMutation();
  const { mutateAsync: archive } = trpc.gmail.archiveMessage.useMutation();
  const { mutateAsync: remove } = trpc.gmail.deleteMessage.useMutation();
  const { mutateAsync: snooze } = trpc.later.snooze.useMutation();
  const { mutateAsync: cancelLater } = trpc.later.cancel.useMutation();
  const { mutateAsync: restore } = trpc.gmail.restoreMessage.useMutation();

  const refreshLists = useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({
          predicate: (query) => isListQuery(query.queryKey, LIST_PROCEDURES),
        }),
        utils.gmail.listLabels.invalidate(),
      ]),
    [queryClient, utils],
  );

  return useMemo(() => {
    async function optimistic(
      id: string,
      patch: (message: MailSummary) => MailSummary | null,
      save: () => Promise<unknown>,
      procedures?: ListProcedure[],
    ) {
      const snapshot = patchLists(queryClient, id, patch, procedures);
      try {
        await save();
      } catch (error) {
        for (const [key, page] of snapshot) queryClient.setQueryData(key, page);
        throw error;
      }
    }

    return {
      setUnread: (id: string, unread: boolean) =>
        optimistic(
          id,
          (message) => ({ ...message, unread }),
          async () => {
            await markRead({ id, read: !unread });
            void utils.gmail.listLabels.invalidate();
          },
        ),
      archive: (id: string) =>
        optimistic(
          id,
          () => null,
          () => archive({ id, archived: true }),
          ["inbox", "listByCategory", "triage"],
        ),
      /** Out of the inbox until then. Resolves to a function that brings it straight back. */
      snooze: async (message: MailSummary, until: Date) => {
        const { id, threadId, subject, from } = message;
        let itemId = "";
        await optimistic(
          id,
          () => null,
          async () => {
            const item = await snooze({
              threadId,
              messageId: id,
              subject: (subject ?? "").slice(0, 500),
              person: (from ?? "").slice(0, 500),
              until: until.toISOString(),
            });
            itemId = item.id;
          },
          ["inbox", "listByCategory", "triage"],
        );
        void utils.later.list.invalidate();
        return async () => {
          await cancelLater({ id: itemId });
          await Promise.all([refreshLists(), utils.later.list.invalidate()]);
          window.dispatchEvent(new Event(MAIL_CHANGED_EVENT));
        };
      },
      unarchive: async (id: string) => {
        await archive({ id, archived: false });
        await refreshLists();
      },
      trash: (id: string) =>
        optimistic(
          id,
          () => null,
          async () => {
            await remove({ id, permanent: false, isDraft: false });
            void utils.gmail.listTrash.invalidate();
          },
        ),
      restore: async (id: string) => {
        await optimistic(
          id,
          () => null,
          () => restore({ id }),
          ["listTrash"],
        );
        await refreshLists();
      },
      deleteForever: (id: string, isDraft: boolean) =>
        optimistic(
          id,
          () => null,
          () => remove({ id, permanent: !isDraft, isDraft }),
        ),
    };
  }, [archive, cancelLater, markRead, queryClient, refreshLists, remove, restore, snooze, utils]);
}
