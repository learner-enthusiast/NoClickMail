import { randomBytes } from "node:crypto";
import type { SendMessageRuntimeInputModelType } from "./model";

/** Header values must stay on one line, otherwise a line break could inject extra headers. */
function headerValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** Headers are ASCII only; encode anything else as RFC 2047 words of at most 75 characters. */
function encodeHeaderText(value: string): string {
  const text = headerValue(value);
  if (/^[\x20-\x7e]*$/.test(text)) return text;

  const words: string[] = [];
  let chunk = "";
  for (const char of text) {
    if (Buffer.byteLength(chunk + char) > 45) {
      words.push(chunk);
      chunk = "";
    }
    chunk += char;
  }
  words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString("base64")}?=`).join("\r\n ");
}

/** Encode display names only: the `<address>` part has to stay readable to mail servers. */
function encodeAddresses(value: string): string {
  // Split on commas that are not inside a quoted name such as "Doe, Jane".
  const addresses = headerValue(value).match(/(?:"[^"]*"|[^,"])+/g) ?? [];
  return addresses
    .map((address) => {
      const [, name, email] = address.match(/^(.*)<([^<>]+)>\s*$/) ?? [];
      if (!name || !email || /^[\x20-\x7e]*$/.test(name)) return address.trim();
      return `${encodeHeaderText(name.trim().replace(/^"|"$/g, ""))} <${email.trim()}>`;
    })
    .filter(Boolean)
    .join(", ");
}

/** Build the base64url RFC 822 message Gmail's send endpoint expects. */
export function buildRawMessage(input: SendMessageRuntimeInputModelType): string {
  const attachments = input.attachments ?? [];

  const headers = ["MIME-Version: 1.0", `To: ${encodeAddresses(input.to)}`];
  if (input.cc?.trim()) headers.push(`Cc: ${encodeAddresses(input.cc)}`);
  headers.push(`Subject: ${encodeHeaderText(input.subject)}`);
  if (input.inReplyTo) headers.push(`In-Reply-To: ${headerValue(input.inReplyTo)}`);
  if (input.references) headers.push(`References: ${headerValue(input.references)}`);

  const textPart = [
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    (Buffer.from(input.body).toString("base64").match(/.{1,76}/g) ?? []).join("\r\n"),
  ];

  if (attachments.length === 0) {
    return Buffer.from([...headers, ...textPart].join("\r\n")).toString("base64url");
  }

  const boundary = `----=_Part_${randomBytes(16).toString("hex")}`;
  const parts = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    ...textPart,
  ];

  for (const attachment of attachments) {
    const filename = encodeHeaderText(attachment.filename.replace(/"/g, "'"));
    parts.push(
      `--${boundary}`,
      `Content-Type: ${headerValue(attachment.mimeType)}; name="${filename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${filename}"`,
      "",
      attachment.content.toString("base64"),
    );
  }

  parts.push(`--${boundary}--`, "");
  return Buffer.from(parts.join("\r\n")).toString("base64url");
}
