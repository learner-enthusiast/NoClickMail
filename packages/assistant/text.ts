import type { GmailMessageDetailType } from "@repo/gmail/model";

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};

function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name] ?? " ");
}

/** The whole message as plain text, short enough for a model to read. */
export function messageText(message: GmailMessageDetailType, limit: number): string {
  const text = message.bodyText?.trim()
    ? message.bodyText
    : message.bodyHtml
      ? htmlToText(message.bodyHtml)
      : message.snippet;
  return text
    .replace(/https?:\/\/\S{80,}/g, "") // Tracking links, longer than what they are attached to.
    .replace(/&(zwnj|zwj|shy|#847|#8199|#8203);|[\u00ad\u034f\u200b-\u200d\ufeff]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*\n\s*/g, "\n\n")
    .trim()
    .slice(0, limit);
}

/** What the sender wrote in this message, without the conversation quoted below it. */
export function newText(message: GmailMessageDetailType, limit: number): string {
  const text = message.bodyText?.trim()
    ? message.bodyText
    : message.bodyHtml
      ? htmlToText(message.bodyHtml)
      : message.snippet;
  const quoteStart = text.search(
    /^(?:>|On .{5,200}wrote:\s*$|-{3,} ?(?:Original|Forwarded) message)/im,
  );
  // A message that starts with a quote has its answer below or inside it, so keep everything.
  const own = quoteStart > 0 && text.slice(0, quoteStart).trim() ? text.slice(0, quoteStart) : text;
  return own.replace(/[ \t]+/g, " ").replace(/\s*\n\s*\n\s*/g, "\n\n").trim().slice(0, limit);
}

export function emailOf(header: string | null): string {
  return (header?.match(/<([^>]+)>/)?.[1] ?? header ?? "").trim().toLowerCase();
}

/** `YYYY-MM-DD` from a model, or null if it is not a real date. Due at the end of that day, UTC. */
export function parseDueDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T23:59:59Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

/** Keep a rule inside the inbox, so a loose search can never touch archived mail. */
export function inboxQuery(query: string): string {
  return `in:inbox (${query})`;
}

/** Reject searches that would match everything or reach outside the inbox. */
export function ruleQueryProblem(query: string): string | null {
  if (/[(){}]/.test(query) && !balanced(query)) return "That search has unmatched brackets.";
  if (/\bin:(?!inbox\b)\w+/i.test(query)) return "Rules only work on your inbox.";
  const meaningful = query.replace(/\b(in:inbox|is:unread|is:read|AND|OR)\b/gi, "").trim();
  if (meaningful.replace(/[\s(){}*"-]/g, "").length < 2) {
    return "That would match almost everything. Say which emails you mean.";
  }
  return null;
}

function balanced(text: string): boolean {
  const closers: Record<string, string> = { ")": "(", "}": "{" };
  const open: string[] = [];
  for (const char of text) {
    if (char === "(" || char === "{") open.push(char);
    else if (closers[char] && open.pop() !== closers[char]) return false;
  }
  return open.length === 0;
}
