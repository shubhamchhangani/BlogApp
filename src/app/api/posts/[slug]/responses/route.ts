import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { checkAndConsumeRateLimit } from "@/lib/rate-limit";
import { buildResponseHtml } from "@/lib/sanitize-html";
import { AuthError, authErrorResponse, verifyRequestForPublish } from "@/lib/server-auth";
import type { BlogPost, BlogResponse } from "@/lib/types";

interface CreateResponseBody {
  text?: string;
  parent_response_id?: string | null;
  highlight_id?: string | null;
}

// Server-mediated — see docs/02-database-design-doc.md §5: responses need
// HTML sanitization + rate limiting, so (unlike claps) they don't qualify
// for a direct client write.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    // Same identity-hygiene floor as publishing a post (email_verified) —
    // there's no separate moderation queue for personal-post responses.
    const decoded = await verifyRequestForPublish(request);
    const body = (await request.json()) as CreateResponseBody;

    const text = (body.text ?? "").trim();
    if (!text) throw new AuthError(400, "Response text is required");

    const postRef = db.collection("blog_posts").doc(slug);
    const postSnap = await postRef.get();
    if (!postSnap.exists) throw new AuthError(404, "Post not found");
    const post = postSnap.data() as BlogPost;
    if (post.status !== "published") throw new AuthError(404, "Post not found");

    // Blocked (added 2026-08-08, researched against Instagram/Twitter/Medium
    // first) — a post owner blocking someone stops them responding, same as
    // it stops them following. Self-authored posts (owner_uid absent/equal
    // to the responder, e.g. house content) never hit this, same as every
    // other owner-only check in this app.
    if (post.owner_uid && post.owner_uid !== decoded.uid) {
      const blockedSnap = await db.doc(`blog_authors/${post.owner_uid}/blocked/${decoded.uid}`).get();
      if (blockedSnap.exists) throw new AuthError(403, "You can't respond to this post");
    }

    // One level of nesting only — matches the "Hide replies" collapse UI
    // (docs/02-database-design-doc.md §5). A reply's parent must itself be
    // a top-level response.
    let parentResponseId: string | null = null;
    if (body.parent_response_id) {
      const parentSnap = await postRef.collection("responses").doc(body.parent_response_id).get();
      const parent = parentSnap.exists ? (parentSnap.data() as BlogResponse) : null;
      if (!parent || parent.status !== "visible") throw new AuthError(400, "Can't reply to that response");
      if (parent.parent_response_id) throw new AuthError(400, "Replies can't be nested more than one level deep");
      parentResponseId = body.parent_response_id;
    }

    // "Comment on a highlight" — the highlight must actually exist on THIS
    // post (not trusted blindly from the client, same defensiveness as
    // parent_response_id above). Doesn't need to belong to the responder;
    // anyone can discuss any public highlight.
    let highlightId: string | null = null;
    if (body.highlight_id) {
      const highlightSnap = await postRef.collection("highlights").doc(body.highlight_id).get();
      if (!highlightSnap.exists) throw new AuthError(400, "That highlight no longer exists");
      highlightId = body.highlight_id;
    }

    const { allowed, retryAfterMs } = await checkAndConsumeRateLimit("responses", decoded.uid);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many responses posted recently — try again later." },
        { status: 429, headers: retryAfterMs ? { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } : undefined },
      );
    }

    const responseRef = postRef.collection("responses").doc();
    const response: BlogResponse = {
      response_id: responseRef.id,
      author_uid: decoded.uid,
      html_content: buildResponseHtml(text),
      parent_response_id: parentResponseId,
      highlight_id: highlightId,
      created_at: new Date().toISOString(),
      status: "visible",
    };
    // Auto-generated Firestore doc IDs are effectively collision-proof —
    // unlike blog_posts' human-chosen slugs, no retry-on-collision loop
    // (see slug.ts) is needed here.
    await responseRef.set(response);

    return NextResponse.json({ response }, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "POST /api/posts/[slug]/responses");
  }
}
