import { NextResponse } from "next/server";

import { db, FieldValue } from "@/lib/firebase-admin";
import { listSubmissionsByPublication } from "@/lib/blog-data";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { BlogAuthor, BlogPost, Notification, Publication, PublicationSubmission } from "@/lib/types";

// GET — the review queue itself. This app has no server session/cookie
// (only client-side Firebase Auth + Bearer-token API calls, see
// owner-actions.tsx's own comment on the same limitation) — so a truly
// SSR-gated page (this doc's original "editors only" recommendation assumed
// a session) isn't actually possible here without adding one. Same fix
// /following and /library already needed for the identical reason: an
// authenticated GET route, called from a client component gated on
// useAuth(), is the real editor check — `publications/{pubId}/submissions`
// stays `allow read, write: if false` for the client SDK either way.
export async function GET(request: Request, { params }: { params: Promise<{ pubId: string }> }) {
  const { pubId } = await params;
  try {
    const decoded = await verifyRequest(request);
    const pubSnap = await db.collection("publications").doc(pubId).get();
    if (!pubSnap.exists) throw new AuthError(404, "Publication not found");
    const publication = pubSnap.data() as Publication;
    if (!publication.editor_uids.includes(decoded.uid)) {
      throw new AuthError(403, "Only an editor of this Publication may view its submissions");
    }

    const submissions = await listSubmissionsByPublication(pubId);
    return NextResponse.json({ submissions });
  } catch (err) {
    return authErrorResponse(err, "GET /api/publications/[pubId]/submissions");
  }
}

interface SubmitBody {
  post_slug?: string;
}

// POST — an author submits their OWN published post to a Publication they
// don't necessarily edit — docs/02-database-design-doc.md §3's workflow.
// Only PUBLISHED posts are submittable (not drafts): Publication curation
// is a Boost-style upgrade on an already-public post
// (docs/01-frontend-design-doc.md §15), not a gate on going public in the
// first place — the schema has no "pending Publication review, not yet
// public" post status, and this pass doesn't add one.
export async function POST(request: Request, { params }: { params: Promise<{ pubId: string }> }) {
  const { pubId } = await params;
  try {
    const decoded = await verifyRequest(request);
    const body = (await request.json()) as SubmitBody;
    const postSlug = (body.post_slug ?? "").trim();
    if (!postSlug) throw new AuthError(400, "post_slug is required");

    const pubSnap = await db.collection("publications").doc(pubId).get();
    if (!pubSnap.exists) throw new AuthError(404, "Publication not found");
    const publication = pubSnap.data() as Publication;
    if (publication.status !== "active") throw new AuthError(400, "This Publication isn't accepting submissions");

    const postSnap = await db.collection("blog_posts").doc(postSlug).get();
    if (!postSnap.exists) throw new AuthError(404, "Post not found");
    const post = postSnap.data() as BlogPost;
    if (post.owner_uid !== decoded.uid) throw new AuthError(403, "You can only submit your own posts");
    if (post.status !== "published") throw new AuthError(400, "Only published posts can be submitted");
    if (post.publication_id) throw new AuthError(400, "This post is already published in a Publication");

    const submissionRef = pubSnap.ref.collection("submissions").doc(postSlug);
    const existing = await submissionRef.get();
    if (existing.exists && (existing.data() as PublicationSubmission).status === "pending") {
      throw new AuthError(400, "This post already has a pending submission to this Publication");
    }

    const submission: PublicationSubmission = {
      post_slug: postSlug,
      submitted_by_uid: decoded.uid,
      submitted_at: new Date().toISOString(),
      status: "pending",
      reviewed_by_uid: null,
      reviewed_at: null,
      review_note: null,
      post_title: post.title,
    };
    await submissionRef.set(submission);

    // Notify every editor of this publication — inline Admin SDK write,
    // same pattern as blogClapNotifier (route handler already has Admin
    // SDK access, no extra Cloud Function trigger needed).
    const submitterSnap = await db.collection("blog_authors").doc(decoded.uid).get();
    const submitter = submitterSnap.exists ? (submitterSnap.data() as BlogAuthor) : null;
    const notificationBase: Omit<Notification, "notification_id"> = {
      type: "publication_submission",
      actor_uid: decoded.uid,
      actor_display_name: submitter?.display_name ?? null,
      actor_photo_url: submitter?.photo_url ?? null,
      actor_slug: submitter?.slug ?? null,
      post_slug: postSlug,
      post_title: post.title,
      publication_id: pubId,
      created_at: FieldValue.serverTimestamp(),
      read: false,
      read_at: null,
    };
    await Promise.all(
      publication.editor_uids.map((editorUid) => {
        const notifRef = db.collection("blog_authors").doc(editorUid).collection("notifications").doc();
        return notifRef.set({ ...notificationBase, notification_id: notifRef.id });
      }),
    );

    return NextResponse.json({ submission }, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "POST /api/publications/[pubId]/submissions");
  }
}
