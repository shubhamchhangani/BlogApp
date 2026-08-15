import "server-only";

import { randomBytes } from "crypto";

import { db } from "@/lib/firebase-admin";

function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Shared candidate-generation loop: try `base`, then `base-xxxx` suffixes,
 * calling `exists(candidate)` each attempt. This is a cheap PRE-FILTER only
 * — it narrows down to a plausible-looking candidate but does not, on its
 * own, close the race between "checked available" and "wrote it." Callers
 * that need a real correctness guarantee (not just "narrow the odds") must
 * pair this with an atomic conditional write at the actual write site — see
 * generateUniquePostSlug's caller in app/api/posts/route.ts, which retries
 * this loop on a genuine collision detected by Firestore's own `.create()`
 * rather than trusting this pre-filter alone. */
async function withUniqueSlug(baseText: string, fallback: string, exists: (candidate: string) => Promise<boolean>): Promise<string> {
  const base = slugify(baseText) || slugify(fallback) || "post";
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
    if (!(await exists(candidate))) return candidate;
  }
  // Exhausted retries (extremely unlikely) — fall back to a fully unique suffix.
  return `${base}-${Date.now().toString(36)}`;
}

/** blog_posts/{slug} — slug IS the document id. Every post's slug gets a
 * random 12-hex-char suffix ALWAYS appended (not only when an actual
 * collision occurs) — matches Medium's own URL scheme (`…-7130506fe37e`)
 * rather than this app's previous "clean slug, unless there's a real
 * collision, in which case an ugly random/timestamp suffix" behavior. 48
 * bits of entropy makes a genuine collision astronomically unlikely, which
 * is also why the old check-then-retry pre-filter loop (`withUniqueSlug`,
 * still used by the two functions below) isn't needed here anymore — the
 * REAL correctness guarantee was never that pre-filter anyway, it's the
 * atomic `.create()` at the call site (POST /api/posts), which is
 * unchanged and still retries on a genuine (now vanishingly rare)
 * collision.
 *
 * Existing published posts are NOT migrated by this change — their slugs
 * stay exactly as they are, permanently; only posts created after this
 * shipped get the new suffixed shape. No redirect logic needed since this
 * app already never changes a slug after creation (title edits only ever
 * touch the `title` field, see app/api/posts/[slug]/route.ts). */
export async function generateUniquePostSlug(baseText: string, fallback = "post"): Promise<string> {
  const base = slugify(baseText) || slugify(fallback) || "post";
  return `${base}-${randomBytes(6).toString("hex")}`;
}

/** blog_authors/{uid} — uid (not slug) is the doc id, so unlike posts there
 * is no `.create()`-on-the-slug-itself guarantee available here; two users
 * completing their profile in the same instant with the same display name
 * could both pass this pre-filter and end up with the same public `slug`
 * field on two different docs. Narrower and less harmful than the posts
 * case (both profiles still exist under their own uid; only the pretty
 * /author/{slug} URL collides, and getAuthorBySlug() would return whichever
 * one Firestore's `.limit(1)` happens to find) — left as an accepted,
 * narrow edge case rather than adding a second real fix, since it doesn't
 * lose data the way an unguarded post-slug collision would. */
export async function generateUniqueAuthorSlug(baseText: string, fallback = "author"): Promise<string> {
  return withUniqueSlug(
    baseText,
    fallback,
    async (candidate) => !(await db.collection("blog_authors").where("slug", "==", candidate).limit(1).get()).empty,
  );
}

/** publications/{pubId} — pub_id IS the doc id IS the slug, same shape and
 * same real guarantee (`.create()` at the call site, POST /api/publications)
 * as generateUniquePostSlug above. */
export async function generateUniquePublicationSlug(baseText: string, fallback = "publication"): Promise<string> {
  return withUniqueSlug(baseText, fallback, async (candidate) => (await db.collection("publications").doc(candidate).get()).exists);
}
