import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicAddress, parseUnsubscribe, postOneClick } from "../../../packages/gmail/unsubscribe";

const ONE_CLICK = "List-Unsubscribe=One-Click";

test("prefers one click, then email, then a page", () => {
  const both = "<mailto:leave@list.example?subject=bye>, <https://list.example/u/1>";
  assert.deepEqual(parseUnsubscribe(both, ONE_CLICK), {
    kind: "one_click",
    url: "https://list.example/u/1",
  });
  assert.deepEqual(parseUnsubscribe(both, null), {
    kind: "email",
    to: "leave@list.example",
    subject: "bye",
    body: "Please unsubscribe me from this list.",
  });
  assert.equal(parseUnsubscribe("<https://list.example/u/1>", null)?.kind, "link");
});

test("ignores headers that are missing, insecure or aimed at someone else", () => {
  assert.equal(parseUnsubscribe(null, ONE_CLICK), null);
  assert.equal(parseUnsubscribe("<http://list.example/u>", ONE_CLICK), null);
  assert.equal(parseUnsubscribe("<javascript:alert(1)>", null), null);
  assert.equal(parseUnsubscribe("<mailto:a@b.example,victim@c.example>", null), null);
  assert.equal(parseUnsubscribe("<mailto:a@b.example%0d%0aBcc:x@y.example>", null), null);
});

test("only the public internet can be reached", async () => {
  for (const address of [
    "127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1",
    "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("142.250.1.1"), true);
  assert.equal(await postOneClick("https://127.0.0.1/u"), false);
  assert.equal(await postOneClick("https://[::1]/u"), false);
  assert.equal(await postOneClick("https://localhost/u"), false);
  assert.equal(await postOneClick("http://list.example/u"), false);
});
