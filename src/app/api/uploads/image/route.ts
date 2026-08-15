import { randomBytes } from "crypto";

import { getStorage } from "firebase-admin/storage";
import { NextResponse } from "next/server";

import { adminApp } from "@/lib/firebase-admin";
import { checkAndConsumeRateLimit } from "@/lib/rate-limit";
import { AuthError, authErrorResponse, verifyRequestForPublish } from "@/lib/server-auth";

const MAX_BYTES = 8 * 1024 * 1024; // 8MB — generous for a photo, small enough that one runaway upload doesn't matter
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// Not tied to a specific post slug — the editor can upload an image before
// a new post has ever been saved (no slug exists yet). The association
// with a post is implicit: the returned URL just ends up inside that
// post's html_content once saved, same as any other embedded resource.
export async function POST(request: Request) {
  try {
    // Same identity-hygiene floor as publishing/responding — see server-auth.ts.
    const decoded = await verifyRequestForPublish(request);

    const { allowed, retryAfterMs } = await checkAndConsumeRateLimit("uploads", decoded.uid);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many uploads recently — try again later." },
        { status: 429, headers: retryAfterMs ? { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } : undefined },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new AuthError(400, "No file provided");
    if (file.size > MAX_BYTES) throw new AuthError(400, "Image is too large (8MB max)");
    const ext = ALLOWED_TYPES[file.type];
    if (!ext) throw new AuthError(400, "Only JPEG, PNG, WebP, or GIF images are allowed");

    const buffer = Buffer.from(await file.arrayBuffer());
    // Random filename, not the original — avoids path traversal, collisions,
    // and leaking the uploader's local filesystem structure.
    const fileName = `${randomBytes(12).toString("hex")}.${ext}`;
    const path = `blog_post_images/${decoded.uid}/${fileName}`;

    const bucket = getStorage(adminApp).bucket(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET);
    await bucket.file(path).save(buffer, { metadata: { contentType: file.type } });

    // Firebase Storage's standard public-download URL shape. No download
    // token needed/generated — storage.rules grants `allow read: if true`
    // on this exact path, so the request succeeds without one; a token
    // would only be necessary if the path required authentication to read.
    const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media`;

    return NextResponse.json({ url: publicUrl }, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "POST /api/uploads/image");
  }
}
