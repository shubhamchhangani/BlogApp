import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { generateUniqueAuthorSlug } from "@/lib/slug";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import { isValidHttpUrl } from "@/lib/url-validation";
import type { BlogAuthor } from "@/lib/types";

// customers/{uid}.photoUrl (analyst-client-v20-standalone's canonical photo
// field — see user-profile.ts) is the primary source of truth for a photo,
// but blog_authors/{uid}.photo_url is what every read site in this app
// actually renders from (post cards, author pages, header, settings) —
// changing all of those to a cross-collection read isn't worth it. Instead,
// reconcile lazily, right here, on every profile fetch: if the two disagree,
// patch blog_authors to match customers before responding. This replaces the
// old one-time-prefill-at-signup-only behavior (see customer-profile.ts) — a
// photo set on the main SaaS app now propagates here on next load, not just
// once at signup.
async function reconcilePhotoFromCustomer(uid: string, profile: BlogAuthor | null): Promise<BlogAuthor | null> {
  const customerSnap = await db.collection("customers").doc(uid).get();
  if (!customerSnap.exists) return profile;
  const customerPhotoUrl = (customerSnap.data() as { photoUrl?: string }).photoUrl ?? "";
  if (!customerPhotoUrl || !profile || customerPhotoUrl === profile.photo_url) return profile;

  const updated = { ...profile, photo_url: customerPhotoUrl };
  await db.collection("blog_authors").doc(uid).set({ photo_url: customerPhotoUrl, updated_at: FieldValue.serverTimestamp() }, { merge: true });
  return updated;
}

export async function GET(request: Request) {
  try {
    const decoded = await verifyRequest(request);
    const doc = await db.collection("blog_authors").doc(decoded.uid).get();
    const profile = doc.exists ? (doc.data() as BlogAuthor) : null;
    return NextResponse.json({ profile: await reconcilePhotoFromCustomer(decoded.uid, profile) });
  } catch (err) {
    return authErrorResponse(err, "GET /api/authors/me");
  }
}

interface UpsertBody {
  display_name?: string;
  title?: string;
  bio?: string;
  photo_url?: string;
  followers_visibility?: "public" | "private";
  social_links?: unknown;
}

// Drops invalid entries silently rather than rejecting the whole save (a
// malformed row shouldn't block saving a display-name/bio edit made at the
// same time) — same "defensive, best-effort" discipline as the rest of this
// route. Capped at 6: plenty for real credential links, keeps the Person
// JSON-LD's `sameAs` array (author/[slug]/page.tsx) bounded.
function sanitizeSocialLinks(links: unknown): { platform: string; url: string }[] {
  if (!Array.isArray(links)) return [];
  return links
    .filter((l): l is Record<string, unknown> => !!l && typeof l === "object")
    .map((l) => ({
      platform: typeof l.platform === "string" ? l.platform.trim().slice(0, 40) : "",
      url: typeof l.url === "string" ? l.url.trim() : "",
    }))
    .filter((l) => l.platform && l.url && isValidHttpUrl(l.url))
    .slice(0, 6);
}

export async function POST(request: Request) {
  try {
    const decoded = await verifyRequest(request);
    const body = (await request.json()) as UpsertBody;

    const displayName = (body.display_name ?? "").trim();
    if (!displayName) {
      throw new AuthError(400, "display_name is required");
    }
    const title = (body.title ?? "").trim().slice(0, 120);
    const bio = (body.bio ?? "").trim().slice(0, 600);
    const photoUrl = (body.photo_url ?? "").trim();
    // Only set when explicitly one of the two valid values — same
    // "omit rather than write garbage/undefined" whitelist discipline as
    // every other field here, and lets {merge:true} leave an untouched
    // profile's existing value alone when this field isn't part of THIS
    // particular save (e.g. a plain bio edit from AccountTab).
    const followersVisibility: BlogAuthor["followers_visibility"] =
      body.followers_visibility === "public" || body.followers_visibility === "private" ? body.followers_visibility : undefined;

    const ref = db.collection("blog_authors").doc(decoded.uid);
    const existing = await ref.get();

    // slug is generated ONCE at first-creation and is immutable afterward —
    // a documented, deliberate constraint (not an oversight) to avoid
    // breaking /author/[slug] links on a later name change.
    const slug = existing.exists ? (existing.data() as BlogAuthor).slug : await generateUniqueAuthorSlug(displayName, decoded.uid);

    const profile: BlogAuthor = {
      uid: decoded.uid,
      display_name: displayName,
      title,
      bio,
      photo_url: photoUrl,
      slug,
      // Unconditional, unlike followers_visibility below — an empty array is
      // a legitimate "removed all links" state, so it should always be
      // resent on every save (same treatment as bio/title), not skipped
      // when absent from this particular request.
      social_links: sanitizeSocialLinks(body.social_links),
      ...(followersVisibility ? { followers_visibility: followersVisibility } : {}),
    };
    await ref.set({ ...profile, updated_at: FieldValue.serverTimestamp() }, { merge: true });

    return NextResponse.json({ profile });
  } catch (err) {
    return authErrorResponse(err, "POST /api/authors/me");
  }
}
