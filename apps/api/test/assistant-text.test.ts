import assert from "node:assert/strict";
import test from "node:test";
import type { GmailMessageDetailType } from "@repo/gmail/model";
import {
  emailOf,
  inboxQuery,
  newText,
  parseDueDate,
  ruleQueryProblem,
} from "../../../packages/assistant/text";

const message = (fields: Partial<GmailMessageDetailType>) =>
  ({ bodyText: null, bodyHtml: null, snippet: "", ...fields }) as GmailMessageDetailType;

test("newText drops the quoted conversation", () => {
  const bodyText = "Works for me.\n\nOn Mon, 28 Dec 2026, Priya wrote:\n> Thursday?";
  assert.equal(newText(message({ bodyText }), 500), "Works for me.");
});

test("newText keeps answers written under a quote", () => {
  const bodyText = "> Thursday?\nYes, at 11.";
  assert.match(newText(message({ bodyText }), 500), /Yes, at 11/);
});

test("newText reads HTML-only mail without its styles or scripts", () => {
  const bodyHtml = "<style>p{color:red}</style><p>Hi&nbsp;there</p><script>x()</script><p>Bye</p>";
  assert.equal(newText(message({ bodyHtml }), 500), "Hi there\nBye");
});

test("emailOf reads both header forms", () => {
  assert.equal(emailOf('"Shah, Priya" <Priya@X.com>'), "priya@x.com");
  assert.equal(emailOf("a@b.co"), "a@b.co");
});

test("parseDueDate rejects anything that is not a real day", () => {
  assert.equal(parseDueDate("2026-12-31")?.toISOString(), "2026-12-31T23:59:59.000Z");
  for (const bad of ["2026-02-31", "Friday", "", null]) assert.equal(parseDueDate(bad), null);
});

test("rules stay inside the inbox and must be specific", () => {
  assert.equal(inboxQuery("from:a OR from:b"), "in:inbox (from:a OR from:b)");
  assert.equal(ruleQueryProblem("{category:promotions unsubscribe} is:unread older_than:30d"), null);
  // Closing the bracket early would let the rest of the search escape the inbox.
  for (const bad of ["is:unread", "*", "in:inbox", "from:a) OR (in:anywhere", "x) OR (y", "in:sent a"]) {
    assert.ok(ruleQueryProblem(bad), bad);
  }
});
