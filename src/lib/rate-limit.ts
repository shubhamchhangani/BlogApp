import "server-only";

import { db } from "@/lib/firebase-admin";

/** Simple Firestore-backed fixed-window rate limiter, one bucket per kind of
 * mutation (see docs/03-backend-architecture-design-doc.md §7) — spam/DoS
 * protection, deliberately distinct from (and not a substitute for) the
 * editorial moderation queue the user explicitly declined for personal
 * posts. Not perfectly race-safe under concurrent requests from the same
 * uid (a transaction would be, but that's not a realistic threat model for
 * one person's own rapid clicking) — adequate at this scale, same reasoning
 * already applied to the view-counter's plain FieldValue.increment. */
const LIMITS = {
  posts: { windowMs: 60 * 60 * 1000, max: 10 },
  responses: { windowMs: 60 * 60 * 1000, max: 20 },
  uploads: { windowMs: 60 * 60 * 1000, max: 30 },
  // Lower than uploads — each call makes this server fetch an
  // attacker-influenceable URL (see fetch-link-preview.ts); rate-limiting
  // it isn't just spam protection here, it also bounds how fast the SSRF
  // validation logic itself could be probed.
  link_preview: { windowMs: 60 * 60 * 1000, max: 30 },
} satisfies Record<string, { windowMs: number; max: number }>;

/** Throws nothing; returns whether the caller is currently allowed to
 * proceed. `bucket:uid` as the doc id keeps every bucket's counters
 * independent under the same `rate_limits` collection (and its existing,
 * unchanged `allow read, write: if false` rule already covers any doc id
 * shape in that collection). */
export async function checkAndConsumeRateLimit(bucket: keyof typeof LIMITS, uid: string): Promise<{ allowed: boolean; retryAfterMs?: number }> {
  const { windowMs, max } = LIMITS[bucket];
  const ref = db.collection("rate_limits").doc(`${bucket}:${uid}`);
  const snap = await ref.get();
  const now = Date.now();

  if (!snap.exists) {
    await ref.set({ windowStart: now, count: 1 });
    return { allowed: true };
  }

  const data = snap.data() as { windowStart: number; count: number };
  const windowAge = now - data.windowStart;

  if (windowAge > windowMs) {
    await ref.set({ windowStart: now, count: 1 });
    return { allowed: true };
  }

  if (data.count >= max) {
    return { allowed: false, retryAfterMs: windowMs - windowAge };
  }

  await ref.update({ count: data.count + 1 });
  return { allowed: true };
}
