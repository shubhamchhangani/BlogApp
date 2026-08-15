import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { getAuthorByUid } from "@/lib/blog-data";
import { authErrorResponse, verifyRequest } from "@/lib/server-auth";

// Always the caller's OWN blocked list — no slug/visibility branching
// needed the way /api/authors/[slug]/followers has (blocked lists are
// never public, firestore.rules already enforces owner-only read on the
// raw collection; this route exists to resolve the blocked uids into
// display profiles the same way the followers/following routes do).
export async function GET(request: Request) {
  try {
    const decoded = await verifyRequest(request);

    const snapshot = await db.collection("blog_authors").doc(decoded.uid).collection("blocked").orderBy("created_at", "desc").limit(100).get();

    const items = (
      await Promise.all(
        snapshot.docs.map(async (doc) => {
          const profile = await getAuthorByUid(doc.id);
          if (!profile) return null;
          return { uid: profile.uid, slug: profile.slug, display_name: profile.display_name, title: profile.title, photo_url: profile.photo_url };
        }),
      )
    ).filter((item) => item !== null);

    return NextResponse.json({ items });
  } catch (err) {
    return authErrorResponse(err, "GET /api/authors/me/blocked");
  }
}
