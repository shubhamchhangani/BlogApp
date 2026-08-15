import { NextResponse } from "next/server";

import { db, FieldValue } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { BlogAuthor, BlogPost, Notification, Publication, PublicationSubmission } from "@/lib/types";

interface DecideBody {
  decision?: "approved" | "rejected";
  review_note?: string;
}

// An editor of the Publication approves or rejects a pending submission —
// docs/02-database-design-doc.md §3. Approval atomically sets
// blog_posts/{slug}.publication_id AND the submission's status in the same
// batch, so a post never shows a Publication byline without a
// corresponding approved submission record (and vice versa — the audit
// trail the compliance "structured guardrails" decision wants).
export async function POST(request: Request, { params }: { params: Promise<{ pubId: string; slug: string }> }) {
  const { pubId, slug } = await params;
  try {
    const decoded = await verifyRequest(request);
    const body = (await request.json()) as DecideBody;
    if (body.decision !== "approved" && body.decision !== "rejected") {
      throw new AuthError(400, "decision must be 'approved' or 'rejected'");
    }

    const pubRef = db.collection("publications").doc(pubId);
    const pubSnap = await pubRef.get();
    if (!pubSnap.exists) throw new AuthError(404, "Publication not found");
    const publication = pubSnap.data() as Publication;
    if (!publication.editor_uids.includes(decoded.uid)) {
      throw new AuthError(403, "Only an editor of this Publication may review submissions");
    }

    const submissionRef = pubRef.collection("submissions").doc(slug);
    const submissionSnap = await submissionRef.get();
    if (!submissionSnap.exists) throw new AuthError(404, "Submission not found");
    const submission = submissionSnap.data() as PublicationSubmission;
    if (submission.status !== "pending") throw new AuthError(400, "This submission has already been reviewed");

    const now = new Date().toISOString();
    const reviewNote = body.review_note?.trim().slice(0, 500) || null;
    const batch = db.batch();

    if (body.decision === "approved") {
      const postRef = db.collection("blog_posts").doc(slug);
      const postSnap = await postRef.get();
      if (!postSnap.exists) throw new AuthError(404, "Post no longer exists");
      // Guards the race this schema's own comment flags: the same post could
      // have been submitted to a DIFFERENT Publication's queue at the same
      // time (different doc path, no shared uniqueness constraint) and
      // already approved there first.
      const post = postSnap.data() as BlogPost;
      if (post.publication_id) throw new AuthError(400, "This post was already claimed by a Publication");
      batch.update(postRef, { publication_id: pubId, publication_name: publication.name });
    }

    batch.update(submissionRef, {
      status: body.decision,
      reviewed_by_uid: decoded.uid,
      reviewed_at: now,
      review_note: reviewNote,
    });
    await batch.commit();

    // Notify the submitting author of the decision.
    const reviewerSnap = await db.collection("blog_authors").doc(decoded.uid).get();
    const reviewer = reviewerSnap.exists ? (reviewerSnap.data() as BlogAuthor) : null;
    const notifRef = db.collection("blog_authors").doc(submission.submitted_by_uid).collection("notifications").doc();
    const notif: Notification = {
      notification_id: notifRef.id,
      type: "publication_decision",
      actor_uid: decoded.uid,
      actor_display_name: reviewer?.display_name ?? null,
      actor_photo_url: reviewer?.photo_url ?? null,
      actor_slug: reviewer?.slug ?? null,
      post_slug: slug,
      post_title: submission.post_title,
      publication_id: pubId,
      created_at: FieldValue.serverTimestamp(),
      read: false,
      read_at: null,
    };
    await notifRef.set(notif);

    return NextResponse.json({ decided: body.decision });
  } catch (err) {
    return authErrorResponse(err, "POST /api/publications/[pubId]/submissions/[slug]/decide");
  }
}
