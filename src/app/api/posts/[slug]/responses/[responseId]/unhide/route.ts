import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { BlogPost, BlogResponse } from "@/lib/types";

// Post-owner-only — the reverse of the DELETE route's "hidden" branch.
// Deliberately doesn't accept the response author reversing their own
// "removed" self-delete — Medium's actual model only makes the OWNER's hide
// action reversible, not a self-delete undo, and this app doesn't need the
// extra surface of a "restore my own deleted comment" feature nobody asked
// for.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string; responseId: string }> }) {
  const { slug, responseId } = await params;
  try {
    const decoded = await verifyRequest(request);
    const postSnap = await db.collection("blog_posts").doc(slug).get();
    const post = postSnap.data() as BlogPost | undefined;
    if (!post || post.owner_uid !== decoded.uid) throw new AuthError(403, "Not authorized to unhide responses on this post");

    const ref = db.collection("blog_posts").doc(slug).collection("responses").doc(responseId);
    const snap = await ref.get();
    if (!snap.exists) throw new AuthError(404, "Response not found");
    const response = snap.data() as BlogResponse;
    if (response.status !== "hidden") throw new AuthError(400, "This response isn't hidden");

    await ref.update({ status: "visible" });
    return NextResponse.json({ response: { ...response, status: "visible" } });
  } catch (err) {
    return authErrorResponse(err, "POST /api/posts/[slug]/responses/[responseId]/unhide");
  }
}
