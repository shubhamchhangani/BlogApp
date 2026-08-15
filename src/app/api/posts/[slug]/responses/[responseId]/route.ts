import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { BlogPost, BlogResponse } from "@/lib/types";

// Two distinct actors can reach this route, with two distinct (both
// reachable via the same "remove this from the thread" UI action, but
// semantically different) outcomes:
//  - the response's OWN author → "removed" (self-delete, permanent from the
//    UI's perspective — unchanged from before).
//  - the POST's owner, moderating someone ELSE's response → "hidden"
//    (Medium's own reversible "Hiding Responses" model, confirmed via their
//    Help Center — stays recoverable via the unhide route below).
// Neither can touch the other's response for the other's reason (a post
// owner can't "remove" — only "hide" — someone else's response; a response
// author who isn't the post owner can't hide anyone else's).
export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string; responseId: string }> }) {
  const { slug, responseId } = await params;
  try {
    const decoded = await verifyRequest(request);
    const ref = db.collection("blog_posts").doc(slug).collection("responses").doc(responseId);
    const snap = await ref.get();
    if (!snap.exists) throw new AuthError(404, "Response not found");
    const response = snap.data() as BlogResponse;

    if (response.author_uid === decoded.uid) {
      await ref.update({ status: "removed" });
      return NextResponse.json({ deleted: true });
    }

    const postSnap = await db.collection("blog_posts").doc(slug).get();
    const post = postSnap.data() as BlogPost | undefined;
    if (post?.owner_uid === decoded.uid) {
      await ref.update({ status: "hidden" });
      return NextResponse.json({ hidden: true });
    }

    throw new AuthError(403, "Not authorized to remove this response");
  } catch (err) {
    return authErrorResponse(err, "DELETE /api/posts/[slug]/responses/[responseId]");
  }
}
