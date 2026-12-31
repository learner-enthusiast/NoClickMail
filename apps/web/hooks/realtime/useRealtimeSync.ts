"use client";

import { useEffect } from "react";
import { useAuth } from "~/components/ui/orion/authProvider";
import { MAIL_CHANGED_EVENT } from "~/components/ui/orion/workspace/AssistantSync";
import { API_BASE } from "~/lib/connect";
import { trpc } from "~/trpc/client";

/** Gmail sends several notifications for one change, so wait for them to settle. */
const SETTLE_MS = 1_500;
/** A tab left in the background stops listening after this long, so it costs the server nothing. */
const HIDDEN_GRACE_MS = 60_000;

export function useRealtimeSync() {
  const { isAuthenticated, isLoading } = useAuth();
  const utils = trpc.useUtils();

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;

    let mailTimer: ReturnType<typeof setTimeout> | undefined;
    let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
    let events: EventSource | undefined;
    let dropped = false;

    const refreshMail = () => {
      clearTimeout(mailTimer);
      mailTimer = setTimeout(() => {
        void utils.gmail.invalidate();
        window.dispatchEvent(new Event(MAIL_CHANGED_EVENT));
      }, SETTLE_MS);
    };
    const refreshCalendar = () => void utils.calendar.events.invalidate();

    const connect = () => {
      events = new EventSource(`${API_BASE}/events/stream`, { withCredentials: true });
      events.addEventListener("gmail.inbox.changed", refreshMail);
      events.addEventListener("calendar.events.changed", refreshCalendar);
      events.onerror = () => {
        dropped = true;
      };
      events.onopen = () => {
        // The browser reconnects by itself, but anything sent in between was missed.
        if (!dropped) return;
        dropped = false;
        refreshMail();
        refreshCalendar();
      };
    };

    const onVisibilityChange = () => {
      clearTimeout(hiddenTimer);
      if (document.hidden) {
        hiddenTimer = setTimeout(() => {
          events?.close();
          events = undefined;
          dropped = true;
        }, HIDDEN_GRACE_MS);
      } else if (!events) {
        connect();
      }
    };

    if (!document.hidden) connect();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearTimeout(mailTimer);
      clearTimeout(hiddenTimer);
      events?.close();
    };
  }, [isAuthenticated, isLoading, utils]);
}
