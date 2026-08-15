import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { authErrorResponse, verifyOptionalRequest } from "@/lib/server-auth";
import { getAuthorBySlug, getAuthorByUid } from "@/lib/blog-data";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const author = await getAuthorBySlug(slug);
    if (!author) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const visibility = author.followers_visibility ?? "public";
    
    if (visibility === "private") {
      const decoded = await verifyOptionalRequest(request);
      if (!decoded || decoded.uid !== author.uid) {
        return NextResponse.json({ private: true, items: [] });
      }
    }

    const snapshot = await db
      .collection("blog_authors")
      .doc(author.uid)
      .collection("followers")
      .orderBy("created_at", "desc")
      .limit(100)
      .get();

    const followerPromises = snapshot.docs.map(async (doc) => {
      const uid = doc.id;
      const profile = await getAuthorByUid(uid);
      if (!profile) return null;
      return {
        uid: profile.uid,
        slug: profile.slug,
        display_name: profile.display_name,
        title: profile.title,
        photo_url: profile.photo_url,
      };
    });

    const items = (await Promise.all(followerPromises)).filter(Boolean);

    return NextResponse.json({ private: false, items });
  } catch (err) {
    return authErrorResponse(err, "GET /api/authors/[slug]/followers");
  }
}
