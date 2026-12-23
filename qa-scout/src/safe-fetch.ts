import dns from "node:dns";
import net from "node:net";
import { Agent, fetch, type Response } from "undici";

/**
 * Fetching a URL a stranger typed in is a server-side request forgery risk: without a guard,
 * anyone could make this server read internal addresses (cloud metadata, localhost, the
 * private network). Every request here, and every redirect hop, is checked against the
 * blocked ranges below. The check runs when the socket connects, on the address actually
 * used, so a hostname that resolves to a private address (or changes between lookups) is
 * still refused.
 */

const V4_BLOCKED: Array<[string, number]> = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
const V6_BLOCKED: Array<[string, number]> = [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001:db8::", 32],
  ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
];

const blockList = new net.BlockList();
for (const [a, p] of V4_BLOCKED) blockList.addSubnet(a, p, "ipv4");
for (const [a, p] of V6_BLOCKED) blockList.addSubnet(a, p, "ipv6");

export function isBlockedIp(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").split("%")[0]!.toLowerCase();
  const kind = net.isIP(ip);
  if (kind === 4) return blockList.check(ip, "ipv4");
  if (kind === 6) {
    // IPv4-mapped (::ffff:10.0.0.1) and IPv4-compatible forms carry an IPv4 address inside.
    const mapped = /^(?:0{0,4}:){0,5}(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (mapped) return blockList.check(mapped[1]!, "ipv4");
    const hexMapped = /^(?:0{0,4}:){0,5}ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1]!, 16), lo = parseInt(hexMapped[2]!, 16);
      return blockList.check(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`, "ipv4");
    }
    return blockList.check(ip, "ipv6");
  }
  return true; // not an IP at all: refuse rather than guess
}

export class BlockedAddressError extends Error {
  constructor(public readonly target: string) {
    super(`Refused: ${target} is a private, local or reserved address`);
    this.name = "BlockedAddressError";
  }
}

export interface FetchPolicy {
  /** Decides whether an IP may be contacted. Tests swap this; production uses isBlockedIp. */
  isBlocked: (ip: string) => boolean;
  userAgent: string;
}

export const defaultPolicy: FetchPolicy = {
  isBlocked: isBlockedIp,
  userAgent: "QAScout/1.0 (+https://github.com/TheApeAcademy/qa-engineering-portfolio/tree/main/qa-scout)",
};

const agents = new WeakMap<FetchPolicy, Agent>();
function agentFor(policy: FetchPolicy): Agent {
  let agent = agents.get(policy);
  if (!agent) {
    const lookup: net.LookupFunction = (hostname, options, callback) => {
      dns.lookup(hostname, { all: true, family: options.family ?? 0 }, (err, addresses) => {
        if (err) return callback(err, "", 4);
        const list = addresses as dns.LookupAddress[];
        const bad = list.find((a) => policy.isBlocked(a.address));
        if (bad || list.length === 0) return callback(new BlockedAddressError(hostname), "", 4);
        if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
        callback(null, list[0]!.address, list[0]!.family);
      });
    };
    agent = new Agent({ connect: { lookup, timeout: 5000 }, headersTimeout: 10_000, bodyTimeout: 10_000 });
    agents.set(policy, agent);
  }
  return agent;
}

export class InvalidTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTargetError";
  }
}

/** Throws unless the URL is http(s), on a standard port, with no credentials and a public-looking host. */
export function checkTarget(raw: string | URL, policy: FetchPolicy = defaultPolicy): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InvalidTargetError("That is not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new InvalidTargetError("Only http and https URLs can be scanned");
  if (url.username || url.password) throw new InvalidTargetError("URLs with a username or password are not allowed");
  if (url.port && url.port !== "80" && url.port !== "443" && !process.env.QA_SCOUT_ALLOW_ANY_PORT) {
    throw new InvalidTargetError("Only the standard web ports (80 and 443) can be scanned");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && policy.isBlocked(host)) throw new BlockedAddressError(host);
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal)$/i.test(host) && policy.isBlocked("127.0.0.1")) throw new BlockedAddressError(host);
  return url;
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: Headers;
  redirects: string[];
  ms: number;
  response: Response;
}

/** Fetches with manual redirects (max 5), re-checking every hop. */
export async function safeFetch(
  raw: string | URL,
  init: { method?: "GET" | "HEAD"; timeoutMs: number; accept?: string },
  policy: FetchPolicy = defaultPolicy,
): Promise<SafeResponse> {
  const started = performance.now();
  const redirects: string[] = [];
  let url = checkTarget(raw, policy);
  const signal = AbortSignal.timeout(init.timeoutMs);
  for (let hop = 0; ; hop++) {
    const response = await fetch(url, {
      method: init.method ?? "GET",
      redirect: "manual",
      signal,
      dispatcher: agentFor(policy),
      headers: { "user-agent": policy.userAgent, accept: init.accept ?? "*/*" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      if (hop >= 5) throw new Error("Too many redirects (more than 5)");
      url = checkTarget(new URL(location, url), policy);
      redirects.push(url.href);
      continue;
    }
    return { url: url.href, status: response.status, headers: response.headers as unknown as Headers, redirects, ms: Math.round(performance.now() - started), response };
  }
}

/** Reads at most maxBytes of the body, so a huge or endless response cannot exhaust memory. */
export async function readCapped(response: Response, maxBytes: number): Promise<{ text: string; bytes: number; truncated: boolean }> {
  if (!response.body) return { text: "", bytes: 0, truncated: false };
  const chunks: Uint8Array[] = [];
  let bytes = 0, truncated = false;
  for await (const chunk of response.body) {
    const c = chunk as Uint8Array;
    if (bytes + c.byteLength > maxBytes) {
      chunks.push(c.subarray(0, maxBytes - bytes));
      bytes = maxBytes;
      truncated = true;
      break;
    }
    chunks.push(c);
    bytes += c.byteLength;
  }
  if (truncated) await response.body.cancel().catch(() => {});
  return { text: Buffer.concat(chunks).toString("utf8"), bytes, truncated };
}
