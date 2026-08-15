import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { authErrorResponse, verifyRequest } from "@/lib/server-auth";

// "Remove a follower" (Instagram/Twitter's own term, researched first) —
// silent (no notification), one-directional, distinct from Block: the
// removed follower isn't told, can still view public content, and can
// follow again immediately. Server-mediated because firestore.rules'
// following/{followeeUid} `allow delete: if isOwner(uid)` only lets the
// FOLLOWER delete their own doc — the followee (calling this route) has no
// client-side path to end someone else's follow. Deletes
// blog_authors/{followerUid}/following/{callerUid} via Admin SDK on the
// follower's behalf; blogFollowMirror's trigger fires identically for this
// as a self-unfollow (it's a plain onDocumentWritten with no
// actor-awareness), so the mirror doc + follower_count/following_count on
// both sides clean up automatically — no separate cleanup logic needed here.
export async function DELETE(request: Request, { params }: { params: Promise<{ followerUid: string }> }) {
  const { followerUid } = await params;
  try {
    const decoded = await verifyRequest(request);
    await db.doc(`blog_authors/${followerUid}/following/${decoded.uid}`).delete();
    return NextResponse.json({ removed: true });
  } catch (err) {
    return authErrorResponse(err, "DELETE /api/authors/me/followers/[followerUid]");
  }
}
