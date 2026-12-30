import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRawMessage } from "../../../packages/gmail/raw-message";

const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");
const base = { to: "a@example.com", subject: "Hello", body: "Hi" };

test("a reply carries the headers that keep it in its conversation", () => {
  const message = decode(
    buildRawMessage({ ...base, cc: "b@example.com", inReplyTo: "<2@x>", references: "<1@x> <2@x>" }),
  );
  assert.match(message, /^Cc: b@example\.com\r$/m);
  assert.match(message, /^In-Reply-To: <2@x>\r$/m);
  assert.match(message, /^References: <1@x> <2@x>\r$/m);
});

test("line breaks in a header cannot add another header", () => {
  const message = decode(buildRawMessage({ ...base, subject: "Hi\r\nBcc: evil@example.com" }));
  assert.doesNotMatch(message, /^Bcc:/m);
});

test("non-English text survives in subject, names and body", () => {
  const subject = "নমস্কার, আগামীকালের মিটিং কি ঠিক আছে? 👋 ".repeat(3).trim();
  const message = decode(
    buildRawMessage({ to: '"Müller, Jörg" <j@example.com>, plain@example.com', subject, body: "শুভ" }),
  );
  const words = message.match(/^Subject: ((?:.*)(?:\r\n .*)*)/m)![1]!.split(/\r\n /);
  assert.ok(words.every((word) => word.length <= 75));
  const decoded = words.map((w) => Buffer.from(w.slice(10, -2), "base64").toString()).join("");
  assert.equal(decoded, subject);
  assert.match(message, /^To: =\?UTF-8\?B\?[^ ]+\?= <j@example\.com>, plain@example\.com\r$/m);
  assert.equal(Buffer.from(message.split("\r\n\r\n")[1]!, "base64").toString(), "শুভ");
});
