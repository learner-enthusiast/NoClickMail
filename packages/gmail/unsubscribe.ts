import { request } from "node:https";
import { lookup } from "node:dns";
import { BlockList, isIP } from "node:net";

export type UnsubscribeMethod =
  | { kind: "one_click" | "link"; url: string }
  | { kind: "email"; to: string; subject: string; body: string };

const TIMEOUT_MS = 10_000;

/** Read the List-Unsubscribe headers (RFC 2369 and RFC 8058), best way first. */
export function parseUnsubscribe(
  header: string | null,
  postHeader: string | null,
): UnsubscribeMethod | null {
  const targets = [...(header ?? "").matchAll(/<([^<>]+)>/g)].map((m) => m[1]!.trim());
  const url = targets.find((target) => /^https:\/\//i.test(target) && URL.canParse(target));
  if (url && /List-Unsubscribe=One-Click/i.test(postHeader ?? "")) return { kind: "one_click", url };

  const mailto = targets.find((target) => /^mailto:/i.test(target) && URL.canParse(target));
  if (mailto) {
    const { pathname, searchParams } = new URL(mailto);
    let to = pathname;
    try {
      to = decodeURIComponent(pathname);
    } catch {
      // Not encoded after all.
    }
    // One plain address only: this header is written by a stranger and we send mail to it.
    if (/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) {
      return {
        kind: "email",
        to,
        subject: searchParams.get("subject")?.slice(0, 200) || "Unsubscribe",
        body: searchParams.get("body")?.slice(0, 1000) || "Please unsubscribe me from this list.",
      };
    }
  }
  return url ? { kind: "link", url } : null;
}

const internal = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  internal.addSubnet(net, bits, "ipv4");
}

/** IPv6 is refused altogether: every mailing service also has an IPv4 address. */
export const isPublicAddress = (address: string) =>
  isIP(address) === 4 && !internal.check(address, "ipv4");

/**
 * Press the sender's unsubscribe button. The address comes from an email, so it may only reach
 * the public internet: the check runs on the address actually connected to, not on a lookup before.
 */
export function postOneClick(url: string): Promise<boolean> {
  const target = new URL(url);
  if (target.protocol !== "https:" || isIP(target.hostname.replace(/^\[|\]$/g, ""))) {
    return Promise.resolve(false);
  }
  const body = "List-Unsubscribe=One-Click";
  return new Promise((resolve) => {
    const req = request(
      target,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(body),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        lookup: (hostname, _options, done) =>
          lookup(hostname, { family: 4, all: true }, (err, addresses) => {
            if (err) return done(err, []);
            const allowed = addresses.filter(({ address }) => isPublicAddress(address));
            if (allowed.length !== addresses.length || allowed.length === 0) {
              return done(new Error("Not a public address"), []);
            }
            // Node asks for every address or just one, depending on its version and settings.
            if ((_options as { all?: boolean }).all) return done(null, allowed);
            (done as unknown as (e: null, a: string, f: number) => void)(null, allowed[0]!.address, 4);
          }),
      },
      (res) => {
        res.resume();
        const status = res.statusCode ?? 500;
        resolve(status >= 200 && status < 400);
      },
    );
    req.on("error", () => resolve(false));
    req.end(body);
  });
}
