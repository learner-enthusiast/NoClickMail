"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "~/components/ui/orion/authProvider";
import { connectionStatus } from "~/hooks/connections";
import { trpc } from "~/trpc/client";

export const MAIL_CHANGED_EVENT = "orion:mail-changed";
/** Coming back to the tab after this long is worth another look. */
const STALE_AFTER_MS = 5 * 60_000;
/** Enough for a first visit, and a stop if the server ever keeps reporting more to do. */
const MAX_ROUNDS = 8;

type SyncState = {
  sorting: boolean;
  /** Conversations still to sort on this pass. */
  remaining: number;
  error: string | null;
  syncNow: () => void;
};

const SyncContext = createContext<SyncState | null>(null);

/**
 * Sorts mail while you are here. Running it from the open app rather than on a server schedule
 * means nothing is spent, on AI or on the database, while nobody is using Orion.
 */
export function AssistantSyncProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { data: connections } = connectionStatus();
  const ready = isAuthenticated && Boolean(connections?.gmail);

  const utils = trpc.useUtils();
  const { mutateAsync: sync } = trpc.assistant.sync.useMutation();
  const { mutateAsync: prepareDrafts } = trpc.assistant.prepareDrafts.useMutation();
  const [sorting, setSorting] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const again = useRef(false);
  const lastRun = useRef(0);

  const syncNow = useCallback(async () => {
    if (!ready) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setSorting(true);
    setError(null);

    const refresh = () =>
      Promise.all([
        utils.assistant.triage.invalidate(),
        utils.assistant.brief.invalidate(),
        utils.assistant.thread.invalidate(),
      ]);

    try {
      do {
        again.current = false;
        for (let round = 0; round < MAX_ROUNDS; round++) {
          const result = await sync();
          setRemaining(result.remaining);
          await refresh();
          if (result.rulesApplied > 0) {
            void utils.gmail.invalidate();
            void utils.assistant.rules.invalidate();
          }
          if (result.remaining === 0) break;
        }
      } while (again.current);
      setSorting(false);
      // Drafts are a bonus: if they fail, the sorted mail is still right.
      for (let round = 0; round < 3; round++) {
        const { written } = await prepareDrafts().catch(() => ({ written: 0 }));
        if (written === 0) break;
        await refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Orion couldn’t sort your mail.");
    } finally {
      lastRun.current = Date.now();
      running.current = false;
      setSorting(false);
      setRemaining(0);
    }
  }, [prepareDrafts, ready, sync, utils]);

  useEffect(() => {
    if (!ready) return;
    void syncNow();
    const onMailChanged = () => void syncNow();
    const onVisible = () => {
      if (!document.hidden && Date.now() - lastRun.current > STALE_AFTER_MS) void syncNow();
    };
    window.addEventListener(MAIL_CHANGED_EVENT, onMailChanged);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(MAIL_CHANGED_EVENT, onMailChanged);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready, syncNow]);

  const value = useMemo(
    () => ({ sorting, remaining, error, syncNow: () => void syncNow() }),
    [sorting, remaining, error, syncNow],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useAssistantSync() {
  const context = useContext(SyncContext);
  if (!context) throw new Error("useAssistantSync must be used within AssistantSyncProvider");
  return context;
}
