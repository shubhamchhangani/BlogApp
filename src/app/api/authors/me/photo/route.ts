import { randomBytes } from "crypto";

import { FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { NextResponse } from "next/server";

import { adminApp, db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// Uploads to profile_photos/{uid}/... — the exact same Storage path
// convention analyst-client-v20-standalone's user-profile.ts already uses,
// so both apps' photos live in one consistent place. Writes the resulting
// URL to customers/{uid}.photoUrl (the main app's canonical field — see
// api/authors/me/route.ts's reconcilePhotoFromCustomer for the read side)
// AND blog_authors/{uid}.photo_url (this app's own denormalized read path),
// so the change is visible in both apps immediately, not just on next
// reconciled read.
export async function POST(request: Request) {
  try {
    const decoded = await verifyRequest(request);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new AuthError(400, "No file provided");
    if (file.size > MAX_BYTES) throw new AuthError(400, "Image is too large (8MB max)");
    const ext = ALLOWED_TYPES[file.type];
    if (!ext) throw new AuthError(400, "Only JPEG, PNG, WebP, or GIF images are allowed");

    const buffer = Buffer.from(await file.arrayBuffer());
    const path = `profile_photos/${decoded.uid}/${Date.now()}_${randomBytes(6).toString("hex")}.${ext}`;

    const bucket = getStorage(adminApp).bucket(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET);
    await bucket.file(path).save(buffer, { metadata: { contentType: file.type } });
    const photoUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media`;

    // Only touch customers/{uid} if it already exists — never client-create
    // it from here (a blog-only user with no SaaS account shouldn't get a
    // partial customers doc; see analyst-client-v20-standalone's own
    // UserService.saveUser, which follows the same rule).
    const customerRef = db.collection("customers").doc(decoded.uid);
    const customerSnap = await customerRef.get();
    if (customerSnap.exists) {
      await customerRef.set({ photoUrl, updatedAt: new Date().toISOString() }, { merge: true });
    }

    // Same guard for blog_authors/{uid}: only patch it here if it already
    // exists (created by POST /api/authors/me's upsert, which sets slug/
    // display_name/uid together). A brand-new author with no profile yet
    // gets the URL back in the response only — PublishingTab holds it in
    // local state and includes it the next time it calls that upsert route,
    // so a doc is never created here missing the fields that route always
    // sets together.
    const authorRef = db.collection("blog_authors").doc(decoded.uid);
    const authorSnap = await authorRef.get();
    if (authorSnap.exists) {
      await authorRef.set({ photo_url: photoUrl, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    }

    return NextResponse.json({ photo_url: photoUrl }, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "POST /api/authors/me/photo");
  }
}
