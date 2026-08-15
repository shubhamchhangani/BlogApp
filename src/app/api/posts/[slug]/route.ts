import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { sanitizePostHtml } from "@/lib/sanitize-html";
import { AuthError, authErrorResponse, verifyRequest, verifyRequestForPublish } from "@/lib/server-auth";
import { MAX_TOPICS_PER_POST, topicById } from "@/lib/topics";
import type { BlogPost } from "@/lib/types";

// Same validation as POST /api/posts — see that route for the reasoning.
function sanitizeTopics(topics: unknown): string[] {
  if (!Array.isArray(topics)) return [];
  return topics.filter((t): t is string => typeof t === "string" && !!topicById(t)).slice(0, MAX_TOPICS_PER_POST);
}

/** Loads the doc and asserts `uid` is authorized to mutate it — the check
 * every mutating handler below needs. Two independent, deliberate paths:
 *
 * 1. `source === "user_submitted" && owner_uid === uid` — an ordinary
 *    customer editing their own post. This is the ONLY path for
 *    user-submitted content; uid-matching alone is checked against
 *    `owner_uid` specifically, never inferred from anything else.
 *
 * 2. `source === "ai_pipeline" && author_uid === uid` — the one, fixed
 *    institutional account marketing-engine attributes every AI-generated
 *    post to (config.BLOG_DEFAULT_AUTHOR_UID there), signed into THIS app
 *    with that same uid, opening the internal tool's "Edit in Blog Editor"
 *    handoff to polish a published AI draft in the real editor. Scoped
 *    deliberately narrow: every ai_pipeline post shares that one author_uid,
 *    so this can only ever match when that specific institutional account is
 *    signed in — no ordinary customer's uid can ever satisfy it, even if it
 *    happened to coincide with some post's author_uid (which is exactly the
 *    coincidence this two-part check as a whole still guards against, same
 *    as before — a customer can never piggyback on this path via source
 *    alone). This does NOT relax path 1 — marketing-engine's own privileged
 *    (Admin SDK) write path is still the only way an ai_pipeline post gets
 *    CREATED or attributed in the first place.
 */
async function loadOwnedUserPost(slug: string, uid: string) {
  const ref = db.collection("blog_posts").doc(slug);
  const snap = await ref.get();
  if (!snap.exists) throw new AuthError(404, "Post not found");
  const post = snap.data() as BlogPost;
  const ownsAsUserSubmitted = post.source === "user_submitted" && post.owner_uid === uid;
  const ownsAsInstitutionalAuthor = post.source === "ai_pipeline" && post.author_uid === uid;
  if (!ownsAsUserSubmitted && !ownsAsInstitutionalAuthor) {
    throw new AuthError(403, "Not authorized to modify this post");
  }
  return { ref, post };
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const snap = await db.collection("blog_posts").doc(slug).get();
    if (!snap.exists) throw new AuthError(404, "Post not found");
    const post = snap.data() as BlogPost;

    if (post.status === "published" || post.status === "unlisted") {
      return NextResponse.json({ post });
    }
    // Draft (or deleted) — only the owner may fetch it, via a verified token.
    const decoded = await verifyRequest(request);
    if (post.source !== "user_submitted" || post.owner_uid !== decoded.uid) {
      throw new AuthError(404, "Post not found");
    }
    return NextResponse.json({ post });
  } catch (err) {
    return authErrorResponse(err, "GET /api/posts/[slug]");
  }
}

interface PatchBody {
  title?: string;
  subheadline?: string;
  html_content?: string;
  entities?: string[];
  topics?: string[];
  conflict_of_interest?: string;
  disclaimer_ack?: boolean;
  status?: "draft" | "published" | "unlisted";
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const body = (await request.json()) as PatchBody;
    const willBePublic = body.status === "published" || body.status === "unlisted";
    
    // Verify first (cheap), full ownership check happens against the fresh
    // read below either way — but a publish-resulting edit needs the
    // verified-email floor, same reasoning as creation.
    const decoded = willBePublic ? await verifyRequestForPublish(request) : await verifyRequest(request);
    const { ref, post } = await loadOwnedUserPost(slug, decoded.uid);

    if (post.status === "deleted") {
      throw new AuthError(403, "Cannot modify a deleted post");
    }

    const update: Partial<BlogPost> = { date_modified: new Date().toISOString() };
    if (body.title !== undefined) update.title = body.title.trim();
    if (body.subheadline !== undefined) {
      update.subheadline = body.subheadline.trim().slice(0, 300);
      update.meta_description = update.subheadline;
    }
    if (body.html_content !== undefined) update.html_content = sanitizePostHtml(body.html_content);
    if (body.entities !== undefined) {
      if (!Array.isArray(body.entities)) throw new AuthError(400, "entities must be an array");
      update.entities = body.entities.map((e) => e.trim()).filter(Boolean).slice(0, 10);
    }
    if (body.topics !== undefined) update.topics = sanitizeTopics(body.topics);
    // disclosure.tickers_discussed mirrors entities, so either field being
    // edited means the disclosure block needs recomputing (falling back to
    // whatever's already stored for the half not being touched this call).
    if (body.entities !== undefined || body.conflict_of_interest !== undefined) {
      update.disclosure = {
        tickers_discussed: update.entities ?? post.disclosure?.tickers_discussed ?? post.entities ?? [],
        conflict_of_interest:
          body.conflict_of_interest !== undefined ? body.conflict_of_interest.trim().slice(0, 500) : (post.disclosure?.conflict_of_interest ?? ""),
      };
    }
    if (body.status !== undefined) {
      update.status = body.status;
      // First time going public — this IS the real "published" moment, not
      // whenever the draft was originally started (see POST handler, which
      // sets published_at at draft-creation time as a created_at stand-in).
      // The disclaimer ack is required on THIS transition only, not on
      // every subsequent "Save & publish" of an already-published post —
      // see docs/03-backend-architecture-design-doc.md §8.
      if (post.status === "draft" && (body.status === "published" || body.status === "unlisted")) {
        update.published_at = new Date().toISOString();
        if (!body.disclaimer_ack) throw new AuthError(400, "You must acknowledge the disclaimer before publishing");
        update.disclaimer_ack_at = new Date().toISOString();
      }
    }

    await ref.update(update);
    return NextResponse.json({ post: { ...post, ...update } });
  } catch (err) {
    return authErrorResponse(err, "PATCH /api/posts/[slug]");
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const decoded = await verifyRequest(request);
    const { ref } = await loadOwnedUserPost(slug, decoded.uid);
    // Soft delete only — a real delete breaks permalinks/backlinks/SEO on a
    // public platform. The [slug] page checks status and renders a
    // "removed" notice rather than a bare 404 for status === "deleted".
    await ref.update({ status: "deleted", date_modified: new Date().toISOString() });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return authErrorResponse(err, "DELETE /api/posts/[slug]");
  }
}
