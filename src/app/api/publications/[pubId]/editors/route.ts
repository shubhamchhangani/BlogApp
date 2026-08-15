import { getAuth } from "firebase-admin/auth";
import { NextResponse } from "next/server";

import { adminApp, db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { Publication } from "@/lib/types";

interface AddEditorBody {
  email?: string;
}

// Owner-only. Adds by EMAIL, not uid — an owner realistically knows a
// colleague's email, not their Firebase uid, so this resolves email →
// Auth user → uid via the Admin SDK (getAuth().getUserByEmail), same "look
// the identity up server-side, never trust a client-supplied uid for
// someone else's account" reasoning as every other identity-sensitive
// route in this app.
export async function POST(request: Request, { params }: { params: Promise<{ pubId: string }> }) {
  const { pubId } = await params;
  try {
    const decoded = await verifyRequest(request);
    const ref = db.collection("publications").doc(pubId);
    const snap = await ref.get();
    if (!snap.exists) throw new AuthError(404, "Publication not found");
    const publication = snap.data() as Publication;
    if (publication.owner_uid !== decoded.uid) throw new AuthError(403, "Only the owner may manage editors");

    const body = (await request.json()) as AddEditorBody;
    const email = (body.email ?? "").trim();
    if (!email) throw new AuthError(400, "email is required");

    let user;
    try {
      user = await getAuth(adminApp).getUserByEmail(email);
    } catch {
      throw new AuthError(404, "No Bright Analyst account found with that email");
    }
    if (publication.editor_uids.includes(user.uid)) throw new AuthError(400, "Already an editor");

    const editorUids = [...publication.editor_uids, user.uid];
    await ref.update({ editor_uids: editorUids });
    return NextResponse.json({ editor_uids: editorUids });
  } catch (err) {
    return authErrorResponse(err, "POST /api/publications/[pubId]/editors");
  }
}
