import type { RouterOutputs } from "@repo/trpc/client";

export type MailSummary = RouterOutputs["gmail"]["inbox"]["messages"][number];
export type MailDetail = RouterOutputs["gmail"]["thread"]["messages"][number];

export type MailAttachment = MailDetail["attachments"][number];
export type ForwardedFile = MailAttachment & { messageId: string };

export type ComposeDraft = {
  to: string;
  cc: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
  files?: File[];
  /** Attachments of the email being forwarded. The server copies them, so they aren't downloaded. */
  forwarded?: ForwardedFile[];
};

export const EMPTY_DRAFT: ComposeDraft = { to: "", cc: "", subject: "", body: "" };

export function parseAddress(value: string | null): { name: string; email: string } {
  if (!value) return { name: "Unknown sender", email: "" };
  const match = value.match(/^(.*)<([^>]+)>\s*$/);
  if (!match) return { name: value.trim(), email: value.trim() };
  const email = match[2]!.trim();
  return { name: match[1]!.trim().replace(/^"|"$/g, "") || email, email };
}

/** Split an address header on commas, ignoring commas inside quoted names. */
export function splitAddresses(value: string | null): string[] {
  return (value?.match(/(?:"[^"]*"|[^,"])+/g) ?? []).map((part) => part.trim()).filter(Boolean);
}

export function formatListDate(value: string | null): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export function formatFullDate(value: string | null): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function plainText(message: MailDetail): string {
  if (message.bodyText) return message.bodyText.trim();
  if (!message.bodyHtml) return message.snippet;
  const doc = new DOMParser().parseFromString(message.bodyHtml, "text/html");
  doc.querySelectorAll("style, script, title").forEach((node) => node.remove());
  doc.querySelectorAll("br, p, div, tr, li, h1, h2, h3").forEach((node) => node.append("\n"));
  return (doc.body.textContent ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*\n\s*/g, "\n\n").trim();
}

function withPrefix(prefix: "Re" | "Fwd", subject: string | null): string {
  const text = subject ?? "";
  const existing = prefix === "Re" ? /^re:/i : /^(fwd?|fw):/i;
  return existing.test(text) ? text : `${prefix}: ${text}`.trim();
}

/** Everyone else on the message, for "Reply all". */
export function otherRecipients(message: MailDetail, ownEmail: string | undefined): string[] {
  const skip = new Set(
    [ownEmail, parseAddress(message.replyTo ?? message.from).email].map((e) => e?.toLowerCase()),
  );
  return [...splitAddresses(message.to), ...splitAddresses(message.cc)].filter(
    (address) => !skip.has(parseAddress(address).email.toLowerCase()),
  );
}

export function buildReply(
  message: MailDetail,
  options: { all: boolean; ownEmail: string | undefined },
): ComposeDraft {
  const quoted = plainText(message)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  // Replying to something you sent continues the conversation with its recipients.
  const to = message.sent ? (message.to ?? "") : (message.replyTo ?? message.from ?? "");
  const cc = message.sent
    ? options.all
      ? (message.cc ?? "")
      : ""
    : options.all
      ? otherRecipients(message, options.ownEmail).join(", ")
      : "";

  return {
    to,
    cc,
    subject: withPrefix("Re", message.subject),
    body: `\n\nOn ${formatFullDate(message.date)}, ${parseAddress(message.from).name} wrote:\n${quoted}`,
    threadId: message.threadId,
    inReplyTo: message.messageIdHeader ?? undefined,
    references:
      [message.references, message.messageIdHeader].filter(Boolean).join(" ") || undefined,
  };
}

export function buildForward(message: MailDetail): ComposeDraft {
  const header = [
    "---------- Forwarded message ----------",
    `From: ${message.from ?? ""}`,
    `Date: ${formatFullDate(message.date)}`,
    `Subject: ${message.subject ?? ""}`,
    `To: ${message.to ?? ""}`,
  ].join("\n");
  return {
    ...EMPTY_DRAFT,
    subject: withPrefix("Fwd", message.subject),
    body: `\n\n${header}\n\n${plainText(message)}`,
    forwarded: message.attachments.map((file) => ({ ...file, messageId: message.id })),
  };
}

/** Make an email safe to show: no scripts, forms or redirects, and links open in a new tab. */
export function prepareEmailHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc
    .querySelectorAll("script, base, meta[http-equiv], iframe, object, embed, link")
    .forEach((node) => node.remove());
  doc.querySelectorAll("a[href], area[href]").forEach((link) => {
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  });
  doc.head.insertAdjacentHTML(
    "afterbegin",
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https: data:; form-action 'none'">
     <meta name="referrer" content="no-referrer">
     <style>body{margin:0;font:15px/1.55 system-ui,sans-serif;color:#17212b;overflow-wrap:break-word}img{max-width:100%;height:auto}</style>`,
  );
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

/** Gmail's limit is 25 MB once encoded, which leaves this much for the files themselves. */
export const MAX_ATTACHMENT_BYTES = 18 * 1024 * 1024;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export async function toBase64(file: File): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error(`“${file.name}” couldn’t be read. Attach it again.`));
    reader.readAsDataURL(file);
  });
  return url.slice(url.indexOf(",") + 1);
}

export function saveFile(file: { filename: string; data: string }) {
  const bytes = Uint8Array.from(atob(file.data), (char) => char.charCodeAt(0));
  // Never opened in the page: an attached web page could otherwise run as part of Orion.
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
