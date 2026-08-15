import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { authErrorResponse, verifyOptionalRequest } from "@/lib/server-auth";
import { getAuthorBySlug, getAuthorByUid, getPublicationBySlug } from "@/lib/blog-data";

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
      .collection("following")
      .orderBy("created_at", "desc")
      .limit(100)
      .get();

    const followingPromises = snapshot.docs.map(async (doc) => {
      const targetId = doc.id;
      const data = doc.data();
      const type = data.followee_type as "author" | "publication";

      if (type === "publication") {
        const pub = await getPublicationBySlug(targetId);
        if (!pub) return null;
        return {
          type: "publication",
          uid: pub.pub_id, // For publications we reuse uid field to be the target ID in the list
          slug: pub.slug,
          display_name: pub.name,
          title: pub.description,
          photo_url: pub.logo_url,
        };
      } else {
        const profile = await getAuthorByUid(targetId);
        if (!profile) return null;
        return {
          type: "author",
          uid: profile.uid,
          slug: profile.slug,
          display_name: profile.display_name,
          title: profile.title,
          photo_url: profile.photo_url,
        };
      }
    });

    const items = (await Promise.all(followingPromises)).filter(Boolean);

    return NextResponse.json({ private: false, items });
  } catch (err) {
    return authErrorResponse(err, "GET /api/authors/[slug]/following");
  }
}
