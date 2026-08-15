import "server-only";

import crypto from "crypto";

import { db } from "@/lib/firebase-admin";

const SECRET = process.env.VIEW_DEDUP_HMAC_SECRET;

// Catches well-behaved crawlers/bots/unfurl-preview fetchers — defense in
// depth only. It is NOT the layer doing the real work; the IP+day dedup
// below is what actually resists someone deliberately gaming view_count
// (which directly feeds /trending's hot_score — see ranking.ts). A missing
// User-Agent is itself treated as suspicious rather than assumed human.
const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|discordbot|slackbot|curl|wget|python-requests|headlesschrome/i;

export function isLikelyBot(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return BOT_UA_PATTERN.test(userAgent);
}

/** Cloud Run's front end (Google's GFE) sets X-Forwarded-For with the real
 * connecting client IP as the FIRST entry, appending any further hops after
 * it — trust only that first position. A naive full-header read (or trusting
 * a later entry) would let a client spoof its own X-Forwarded-For value. */
export function getClientIp(request: Request): string | null {
  const xff = request.headers.get("x-forwarded-for");
  if (!xff) return null;
  return xff.split(",")[0]?.trim() || null;
}

function dedupKey(ip: string, slug: string): string {
  // HMAC with a server-side secret, not a bare hash — a bare hash (SHA-256
  // etc.) of an IPv4 address is trivially reversible (the input space is
  // small enough — ~4B addresses x known slug x known day — that anyone
  // with Firestore read access could brute-force back to the real IP per
  // (slug, day)). HMAC with a secret key closes that off; without the key,
  // the stored value isn't reversible even knowing the exact plaintext format.
  if (!SECRET) throw new Error("VIEW_DEDUP_HMAC_SECRET is not configured");
  const day = new Date().toISOString().slice(0, 10); // YYYY-MM-DD, UTC
  return crypto.createHmac("sha256", SECRET).update(`${ip}:${slug}:${day}`).digest("hex");
}

/** Whether this request's view should be counted — not a bot, and not
 * already seen from this IP for this post today. Best-effort and fails
 * OPEN (counts the view) on any missing config or Firestore error: this is
 * a ranking-integrity signal, not a security boundary, so availability
 * matters more here than perfect precision. Sharing an IP (office NAT,
 * mobile carrier CGNAT) under-counts genuinely distinct visitors slightly —
 * an accepted tradeoff, not a bug, since undercounting shared-IP traffic is
 * strictly better for ranking integrity than leaving the endpoint ungated. */
export async function shouldCountView(request: Request, slug: string): Promise<boolean> {
  if (isLikelyBot(request.headers.get("user-agent"))) return false;

  const ip = getClientIp(request);
  if (!ip || !SECRET) return true; // can't dedup without these — fail open, don't block real traffic

  try {
    const ref = db.collection("view_dedup").doc(dedupKey(ip, slug));
    const snap = await ref.get();
    if (snap.exists) return false;

    // expires_at drives a Firestore TTL policy (configured on the
    // view_dedup collection separately — see MANUAL.md) so cleanup is
    // automatic infrastructure, not a cron job to remember to write. Set
    // ~25h out so a key created near midnight UTC still outlives the full
    // calendar day it's scoped to.
    const expiresAt = new Date(Date.now() + 25 * 60 * 60 * 1000);
    await ref.set({ expires_at: expiresAt, slug, created_at: new Date().toISOString() });
    return true;
  } catch (err) {
    console.error("[view-dedup] dedup check failed, counting view anyway", err);
    return true;
  }
}
