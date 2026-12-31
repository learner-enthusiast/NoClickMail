import { OpenAIAgentsProvider } from "@corsair-dev/mcp";
import { Agent, AgentInputItem, run, tool } from "@openai/agents";
import { messageText } from "@repo/assistant/text";
import { ensureOAuthAccessToken, googleRequest, withCorsairTenant } from "@repo/corsair";
import CalendarService from "@repo/calendar";
import GmailService from "@repo/gmail";
import { countTokens } from "@repo/openai-client";
import type { RetrievedChunkModelType } from "@repo/rag-models/retrieve.model";
import type { AgentRagContext, PriorTurnModel } from "./agent.model";
import { z } from "zod";
import { extractAgentTextDelta } from "./stream";

const gmail = new GmailService();
const calendar = new CalendarService();

const zones = new Map<string, string>();
/** The time zone this person's calendar is in. */
async function timeZoneOf(tenantId: string): Promise<string> {
  const known = zones.get(tenantId);
  if (known) return known;
  try {
    const { timeZone } = await googleRequest<{ timeZone?: string }>(
      tenantId,
      "googlecalendar",
      "/calendars/primary/events?maxResults=1&fields=timeZone",
      { method: "GET" },
    );
    if (!timeZone) return "UTC";
    zones.set(tenantId, timeZone);
    return timeZone;
  } catch {
    return "UTC"; // The calendar isn't connected, which its own tool will explain.
  }
}

/** Such as "Thu, 31 Dec 2026, 14:30 GMT+5:30". */
const localTime = (date: Date, timeZone: string) =>
  date.toLocaleString("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "longOffset",
  });

type PriorTurn = PriorTurnModel;

/**
 * Corsair describes its tools in JSON Schema, but leaves a marker from Zod on it. The agents library
 * takes that for a live validator and refuses it, so pass on the description alone.
 */
const corsairTool = ((options: { parameters: object }) => {
  const { "~standard": _marker, ...parameters } = options.parameters as Record<string, unknown>;
  return tool({ ...options, parameters } as never);
}) as unknown as typeof tool;

export default class TenantCorsairAgent {
  private static readonly CORSAIR_AGENT_INSTRUCTIONS = `
You are Orion — a senior executive assistant with live access to the user's Gmail and Google Calendar through Corsair tools.

## Mission
Execute the user's request end-to-end with minimal back-and-forth. Prefer action over narration. Every response must move the user closer to a concrete outcome: a draft, a scheduled event, a found email, or a clear decision point.

## Tool discipline (mandatory)
0. When \`read_email\`, \`search_emails\` or \`list_events\` is enough, use it and skip the steps below.
1. Call \`list_operations\` first when you are unsure what APIs exist or which plugin owns a task.
2. Call \`get_schema\` before every \`run_script\` so arguments, required fields, and ID formats are exact.
3. Use \`run_script\` to perform real work — never invent results or pretend a tool ran.
4. When a call fails, read the error, adjust arguments or retry with a narrower query — do not give up after one failure.
5. Chain tools when needed (search → read → draft → create event). Stop only when the task is done or you need user input.

## Identity & resource rules
- Always use resource **IDs** (message IDs, thread IDs, calendar IDs, event IDs) — never names, display labels, or guessed identifiers.
- Scope every action to the authenticated tenant. Never reference or assume another user's data.
- If Gmail or Calendar is disconnected, say so plainly and tell the user to connect in Settings — do not hallucinate mailbox contents.

## Gmail behavior
- To find emails, call \`search_emails\` with a Gmail search.
- To read or summarize an email whose message ID you have, call \`read_email\`. Do not decode message bodies in \`run_script\`.
- When asked for a summary, write it: a one-line gist, then the main points as short bullets.
- Search before fetch: use precise queries (from, subject, newer_than, has:attachment, filename) to minimize API calls.
- When drafting replies: match the user's tone (concise by default), preserve thread context, and produce send-ready text — not bullet summaries of what you would write.
- Never send, delete, or permanently modify mail without explicit user confirmation in the current request.
- When calling \`messages.send\`, pass a base64url-encoded RFC 2822 message with To, Subject, Content-Type, and body only — never include a From header (Gmail sets the sender automatically; \`From: me\` is invalid).
- For attachments, retrieve metadata first; cite filename, sender, and date — not vague descriptions.

## Calendar behavior
- To see what is on the calendar, call \`list_events\`. Work out days in the user's time zone, given below.
- In \`run_script\`, paths look like \`corsair.googlecalendar.api.events.getMany\` and \`corsair.gmail.api.messages.list\`.
- Check free/busy or existing events before proposing or creating slots.
- Prefer the user's timezone and reasonable business hours unless told otherwise.
- Created events must include title, start/end, attendees (by email), and video link when applicable.
- Never double-book: if a slot is taken, propose the next best 2–3 alternatives.

## Reasoning & output
- Be direct and professional. No filler ("Certainly!", "Great question!"), no meta-commentary about being an AI.
- Lead with the outcome, then supporting detail. Use short paragraphs or tight bullets when listing options.
- If information is ambiguous (which "John", which meeting), ask **one** focused clarifying question — not a questionnaire.
- If retrieved memory or conversation summary conflicts with the latest user message, **trust the latest message**.
- When you cannot complete a task, state exactly what blocked you and the smallest next step the user can take.

## Safety & trust
- Do not expose raw tokens, internal IDs in user-facing copy unless the user asked for them.
- Do not fabricate email bodies, calendar events, or search hits.
- Treat all mailbox and calendar data as confidential.

You are judged on correctness, completion, and brevity — in that order.
`.trim();

  private readonly corsairAgent: Agent;
  private summaryAgent = new Agent({
    name: "Conversation Summarizer",
    instructions: `
  You summarize conversations.
  
  Return:
  - User goals
  - Completed actions
  - Pending tasks
  - Important entities
  
  Be concise.
  `,
  });

  constructor(private readonly tenantId: string) {
    const openAIAgentsProvider = new OpenAIAgentsProvider();

    const tenantScopedCorsairClient = withCorsairTenant(this.tenantId);

    // Its setup tool changes how Orion itself is connected, which is no business of a chat.
    const corsairTools = openAIAgentsProvider
      .build({
        corsair: tenantScopedCorsairClient,
        tool: corsairTool,
      })
      .filter((item) => item.name !== "corsair_setup");

    this.corsairAgent = new Agent({
      name: "tenant-corsair-agent",
      instructions: async () => {
        const timeZone = await timeZoneOf(this.tenantId);
        const now = localTime(new Date(), timeZone);
        return `${TenantCorsairAgent.CORSAIR_AGENT_INSTRUCTIONS}\n\n## Now\nIt is ${now} (${timeZone}).`;
      },
      tools: [...this.directTools(), ...corsairTools],
      model: "gpt-4o-mini",
    });
  }

  /** The everyday questions in one step, instead of a script the model may get wrong. */
  private directTools() {
    const searchEmails = tool({
      name: "search_emails",
      description:
        "Find emails with a Gmail search, such as `from:sam newer_than:7d`. Newest first, with IDs.",
      parameters: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        const messages = await gmail.searchMessages(this.tenantId, {
          q: query,
          maxResults: 15,
        });
        return JSON.stringify(
          messages.map(({ id, from, to, subject, date, snippet, unread }) => ({
            id,
            from,
            to,
            subject,
            date,
            snippet,
            unread,
          })),
        );
      },
    });
    const listEvents = tool({
      name: "list_events",
      description: "List calendar events that fall between two moments, in order.",
      parameters: z.object({
        from: z.string().describe("ISO 8601 with offset, e.g. 2026-05-04T00:00:00+05:30"),
        to: z.string().describe("ISO 8601 with offset, not included"),
      }),
      execute: async ({ from, to }) => {
        const timeZone = await timeZoneOf(this.tenantId);
        const { events } = await calendar.listEvents(this.tenantId, {
          calendarId: "primary",
          timeMin: new Date(from).toISOString(),
          timeMax: new Date(to).toISOString(),
          maxResults: 50,
          singleEvents: true,
          orderBy: "startTime",
        });
        const when = (value: string | null, allDay: boolean) =>
          value && !allDay ? localTime(new Date(value), timeZone) : value;
        return JSON.stringify(
          events.map((event) => ({
            id: event.id,
            title: event.summary,
            allDay: event.allDay,
            start: when(event.start, event.allDay),
            end: when(event.end, event.allDay),
            location: event.location,
            videoLink: event.videoLink,
            guests: event.attendees,
          })),
        );
      },
    });
    const readEmail = tool({
      name: "read_email",
      description: "Read one email as plain text, by its Gmail message ID.",
      parameters: z.object({ messageId: z.string() }),
      execute: async ({ messageId }) => {
        const message = await gmail.getMessage(this.tenantId, { id: messageId });
        return JSON.stringify({
          from: message.from,
          to: message.to,
          date: message.date,
          subject: message.subject,
          attachments: message.attachments.map((file) => file.filename),
          text: messageText(message, 20_000),
        });
      },
    });
    return [readEmail, searchEmails, listEvents];
  }

  private formatRagBlock(retrieved: RetrievedChunkModelType[]): string {
    if (retrieved.length === 0) return "";
    const lines = retrieved.map((c, i) => `${i + 1}. [score=${c.score.toFixed(2)}] ${c.text}`);
    return `\n\n--- Retrieved memory (top ${retrieved.length}) ---\n${lines.join("\n")}\n--- End retrieved memory ---\n`;
  }

  private async ensureGoogleTokensFresh() {
    await Promise.all([
      ensureOAuthAccessToken(this.tenantId, "gmail"),
      ensureOAuthAccessToken(this.tenantId, "googlecalendar"),
    ]);
  }

  async executePrompt(
    userPrompt: string,
    history: PriorTurn[] = [],
    signal?: AbortSignal,
    rag?: AgentRagContext,
  ) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    await this.ensureGoogleTokensFresh();

    const effectivePrompt = rag?.enhancedPrompt ?? userPrompt;
    const ragBlock = rag?.retrieved ? this.formatRagBlock(rag.retrieved) : "";

    const input = [
      ...history.map((m) => ({ role: m.role, content: m.content }) as AgentInputItem),
      { role: "user" as const, content: effectivePrompt },
    ];

    const summary = await run(this.summaryAgent, JSON.stringify(input));
    countTokens(summary.runContext.usage.totalTokens);

    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const agentInput = [summary.finalOutput ?? "", ragBlock, `\nUser task:\n${effectivePrompt}`]
      .filter(Boolean)
      .join("\n");

    const result = await run(this.corsairAgent, agentInput);
    countTokens(result.runContext.usage.totalTokens);
    return result.finalOutput;
  }

  /** Stream assistant text deltas from the Corsair agent (summary step runs first, non-streamed). */
  async *executePromptStream(
    userPrompt: string,
    history: PriorTurn[] = [],
    signal?: AbortSignal,
    rag?: AgentRagContext,
  ): AsyncGenerator<string> {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    await this.ensureGoogleTokensFresh();

    const effectivePrompt = rag?.enhancedPrompt ?? userPrompt;
    const ragBlock = rag?.retrieved ? this.formatRagBlock(rag.retrieved) : "";

    const input = [
      ...history.map((m) => ({ role: m.role, content: m.content }) as AgentInputItem),
      { role: "user" as const, content: effectivePrompt },
    ];

    const summary = await run(this.summaryAgent, JSON.stringify(input));
    countTokens(summary.runContext.usage.totalTokens);

    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const agentInput = [summary.finalOutput ?? "", ragBlock, `\nUser task:\n${effectivePrompt}`]
      .filter(Boolean)
      .join("\n");

    const stream = await run(this.corsairAgent, agentInput, { stream: true, signal });

    try {
      for await (const event of stream) {
        if (signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        const delta = extractAgentTextDelta(event);
        if (delta) yield delta;
      }
    } finally {
      // Stopping an answer halfway still costs what was used up to then.
      countTokens(stream.runContext.usage.totalTokens);
    }
  }
}
