import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { Publication } from "@/lib/types";

// Owner-only. Can't remove the owner themselves — editor_uids always
// includes owner_uid by construction (set at creation, see POST
// /api/publications), and removing it would leave the Publication with an
// owner who isn't in its own editor list, breaking the `editor_uids.includes(uid)`
// check every other Publications route relies on for authorization.
export async function DELETE(request: Request, { params }: { params: Promise<{ pubId: string; uid: string }> }) {
  const { pubId, uid: targetUid } = await params;
  try {
    const decoded = await verifyRequest(request);
    const ref = db.collection("publications").doc(pubId);
    const snap = await ref.get();
    if (!snap.exists) throw new AuthError(404, "Publication not found");
    const publication = snap.data() as Publication;
    if (publication.owner_uid !== decoded.uid) throw new AuthError(403, "Only the owner may manage editors");
    if (targetUid === publication.owner_uid) throw new AuthError(400, "Can't remove the owner");

    const editorUids = publication.editor_uids.filter((uid) => uid !== targetUid);
    await ref.update({ editor_uids: editorUids });
    return NextResponse.json({ editor_uids: editorUids });
  } catch (err) {
    return authErrorResponse(err, "DELETE /api/publications/[pubId]/editors/[uid]");
  }
}
