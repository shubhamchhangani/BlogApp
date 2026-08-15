import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { BlogPost, BlogResponse } from "@/lib/types";

// Post-owner-only — the responses excluded from the public
// listVisibleResponses() query (blog-data.ts filters status == "visible" at
// the query level). This app has no server session (a standing constraint
// documented elsewhere), so the SSR article page can never know who's
// viewing it — the client fetches this separately, once useAuth() confirms
// the signed-in uid actually owns the post (see response-thread.tsx).
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const decoded = await verifyRequest(request);
    const postSnap = await db.collection("blog_posts").doc(slug).get();
    const post = postSnap.data() as BlogPost | undefined;
    if (!post || post.owner_uid !== decoded.uid) throw new AuthError(403, "Not authorized to view hidden responses on this post");

    const snap = await db.collection("blog_posts").doc(slug).collection("responses").where("status", "==", "hidden").get();
    const responses = snap.docs.map((doc) => doc.data() as BlogResponse);
    return NextResponse.json({ responses });
  } catch (err) {
    return authErrorResponse(err, "GET /api/posts/[slug]/responses/hidden");
  }
}
