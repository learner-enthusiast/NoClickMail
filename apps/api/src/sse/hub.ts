import type { Response } from "express";

export type RealtimeEvent =
  | { type: "gmail.inbox.changed"; account: string; historyId?: string }
  | { type: "calendar.events.changed"; account: string; calendarId?: string }
  | { type: "later.changed"; account: string };

type Client = { res: Response; heartbeat: NodeJS.Timeout };

class SseHub {
  // userId → open SSE connections for THAT user only
  private clients = new Map<string, Set<Client>>();

  subscribe(userId: string, res: Response) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // nginx
    });
    res.write(": connected\n\n"); // comment line keeps connection alive

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 25_000);

    const client = { res, heartbeat };
    const set = this.clients.get(userId) ?? new Set();
    set.add(client);
    this.clients.set(userId, set);

    res.on("close", () => {
      clearInterval(heartbeat);
      set.delete(client);
      if (set.size === 0) this.clients.delete(userId);
    });
  }

  /** Is anyone at all looking at the app right now? */
  hasClients(): boolean {
    return this.clients.size > 0;
  }

  isOnline(userId: string): boolean {
    return this.clients.has(userId);
  }

  notify(userId: string, event: RealtimeEvent) {
    const set = this.clients.get(userId);
    if (!set) return; // user not online — fine

    const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const { res } of set) {
      res.write(payload);
    }
  }
}

export const sseHub = new SseHub();
