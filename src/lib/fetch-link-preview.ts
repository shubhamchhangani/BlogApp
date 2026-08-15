import "server-only";

import { lookup } from "node:dns/promises";
import { isIPv4, isIPv6 } from "node:net";

const FETCH_TIMEOUT_MS = 5000;
const MAX_BYTES = 300 * 1024; // <head> metadata is always near the top — no need to ever read a full page
const MAX_REDIRECTS = 3;
const MAX_TITLE = 300;
const MAX_DESCRIPTION = 500;

export interface LinkPreviewResult {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string;
}

// The ONE place in this app that fetches an attacker-influenceable URL
// server-side (everything else — YouTube/X/TradingView embeds — only ever
// loads a fixed, trusted script/iframe origin with a validated id
// substituted in; see parse-embed-url.ts). SSRF is the real threat model
// here: a pasted "link" could point at localhost, an internal service, or a
// cloud metadata endpoint (169.254.169.254) hoping our server fetches it on
// the attacker's behalf. Every check below exists for that reason.
function isPrivateOrReservedIp(ip: string): boolean {
  if (isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 127) return true; // loopback
    if (a === 169 && b === 254) return true; // link-local — includes cloud metadata endpoints
    if (a === 0) return true; // "this network"
    if (a >= 224) return true; // multicast + reserved
    return false;
  }
  if (isIPv6(ip)) {
    const v6 = ip.toLowerCase();
    if (v6 === "::1") return true; // loopback
    if (v6.startsWith("fe80:")) return true; // link-local
    if (v6.startsWith("fc") || v6.startsWith("fd")) return true; // unique-local, fc00::/7
    if (v6.startsWith("::ffff:")) {
      const embedded = v6.split(":").pop();
      if (embedded && isIPv4(embedded)) return isPrivateOrReservedIp(embedded);
    }
    return false;
  }
  return true; // unrecognized shape — fail closed
}

/** Resolves `hostname` and rejects if ANY resolved address is private/
 * reserved, or if resolution fails/returns nothing. Note: this checks the
 * hostname at validation time, and `fetch()` below re-resolves it
 * independently when connecting a moment later — a classic DNS-rebinding
 * TOCTOU gap (a sufficiently active attacker's DNS could serve a public IP
 * here and a private one moments later). Accepted, documented limitation
 * for this feature's risk level — full protection needs pinning the
 * validated IP into the actual connection (a custom `dns.lookup`/dispatcher
 * override), a bigger lift than this editor convenience warrants today. */
async function isSafeHostname(hostname: string): Promise<boolean> {
  if (hostname === "localhost") return false;
  let addresses: string[];
  try {
    addresses = (await lookup(hostname, { all: true })).map((r) => r.address);
  } catch {
    return false;
  }
  return addresses.length > 0 && addresses.every((addr) => !isPrivateOrReservedIp(addr));
}

async function validateUrl(raw: string): Promise<URL | null> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return (await isSafeHostname(url.hostname)) ? url : null;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/gi, "'");
}

function extractFirst(html: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeEntities(match[1].trim());
  }
  return null;
}

/** Reads at most `MAX_BYTES` of the response body — streamed, not
 * buffered-then-truncated, so a multi-GB response never gets fully
 * downloaded just to be discarded. */
async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let received = 0;
  let out = "";
  while (received < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    out += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return out;
}

/** Never throws — every failure mode (invalid URL, blocked host, timeout,
 * non-HTML response, no metadata found) returns `null`, letting the caller
 * decide the graceful-degradation fallback (see the API route). */
export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreviewResult | null> {
  let current = await validateUrl(rawUrl);
  if (!current) return null;

  let html = "";
  let finalUrl = current;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(current.toString(), {
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": "BrightAnalystLinkPreview/1.0 (+https://brightanalyst.com)" },
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) return null;
      // Re-run the FULL validation on the redirect target — never just
      // trust it because the original URL passed. This is what actually
      // closes the "attacker's server 302s to an internal IP" bypass.
      let next: URL | null;
      try {
        next = await validateUrl(new URL(location, current).toString());
      } catch {
        next = null;
      }
      if (!next) return null;
      current = next;
      continue;
    }

    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("text/html")) return null;

    html = await readCapped(res);
    finalUrl = current;
    break;
  }

  if (!html) return null;

  const headEnd = html.toLowerCase().indexOf("</head>");
  const head = headEnd === -1 ? html : html.slice(0, headEnd);

  const title =
    extractFirst(head, [
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i,
      /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:title["']/i,
    ]) ?? extractFirst(head, [/<title[^>]*>([^<]*)<\/title>/i]);

  const description = extractFirst(head, [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i,
    /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:description["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i,
    /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i,
  ]);

  const imageRaw = extractFirst(head, [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["']/i,
    /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:image["']/i,
  ]);
  let image: string | null = null;
  if (imageRaw) {
    try {
      const absolute = new URL(imageRaw, finalUrl);
      if (absolute.protocol === "http:" || absolute.protocol === "https:") image = absolute.toString();
    } catch {
      image = null;
    }
  }

  const siteName = extractFirst(head, [/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']*)["']/i]) ?? finalUrl.hostname;

  return {
    url: finalUrl.toString(),
    title: title ? title.slice(0, MAX_TITLE) : null,
    description: description ? description.slice(0, MAX_DESCRIPTION) : null,
    image,
    siteName,
  };
}
