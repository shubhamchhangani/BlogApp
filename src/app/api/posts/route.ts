import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { checkAndConsumeRateLimit } from "@/lib/rate-limit";
import { sanitizePostHtml } from "@/lib/sanitize-html";
import { AuthError, authErrorResponse, verifyRequest, verifyRequestForPublish } from "@/lib/server-auth";
import { generateUniquePostSlug } from "@/lib/slug";
import { MAX_TOPICS_PER_POST, topicById } from "@/lib/topics";
import type { BlogPost } from "@/lib/types";

interface CreateBody {
  title?: string;
  subheadline?: string;
  html_content?: string;
  entities?: string[];
  topics?: string[];
  conflict_of_interest?: string;
  disclaimer_ack?: boolean;
  status?: "draft" | "published";
}

// Validates against the curated, admin-managed taxonomy (src/lib/topics.ts)
// rather than trusting arbitrary client-supplied strings — unlike entities/
// hashtags, topics are meant to stay a small, coherent, navigable list
// (docs/01-frontend-design-doc.md §15), so a client sending an unknown
// topic_id is silently dropped, not stored as a new ad hoc category.
function sanitizeTopics(topics: unknown): string[] {
  if (!Array.isArray(topics)) return [];
  return topics.filter((t): t is string => typeof t === "string" && !!topicById(t)).slice(0, MAX_TOPICS_PER_POST);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateBody;
    const wantsPublish = body.status === "published";

    // Draft creation only needs a signed-in account; actually going public
    // needs the email_verified safety floor too (see server-auth.ts docstring
    // — identity hygiene, not moderation, since there's no approval queue).
    const decoded = wantsPublish ? await verifyRequestForPublish(request) : await verifyRequest(request);

    const title = (body.title ?? "").trim();
    if (!title) throw new AuthError(400, "title is required");

    // Structured-guardrails compliance gate (docs/00-product-decisions.md
    // #8) — required before a post may go live, not before it can be
    // drafted. The timestamp is stamped here, server-side, never trusted
    // from the client.
    if (wantsPublish && !body.disclaimer_ack) {
      throw new AuthError(400, "You must acknowledge the disclaimer before publishing");
    }

    const { allowed, retryAfterMs } = await checkAndConsumeRateLimit("posts", decoded.uid);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many posts created recently — try again later." },
        { status: 429, headers: retryAfterMs ? { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } : undefined },
      );
    }

    const now = new Date().toISOString();
    const entities = Array.isArray(body.entities) ? body.entities.map((e) => e.trim()).filter(Boolean).slice(0, 10) : [];
    const topics = sanitizeTopics(body.topics);

    // generateUniquePostSlug() is a cheap pre-filter, not the real guarantee
    // — the actual correctness comes from .create() below, which fails
    // atomically (ALREADY_EXISTS, gRPC code 6) if two concurrent requests
    // land on the same candidate slug at the same instant. On that specific
    // collision, and only that one, generate a fresh candidate and retry —
    // bounded so a genuinely broken Firestore doesn't loop forever.
    let doc: BlogPost | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = await generateUniquePostSlug(attempt === 0 ? title : `${title}-${attempt}`, decoded.uid);
      const candidate: BlogPost = {
        slug,
        job_id: null,
        title,
        subheadline: (body.subheadline ?? "").trim().slice(0, 300),
        html_content: sanitizePostHtml(body.html_content ?? ""),
        meta_description: (body.subheadline ?? "").trim().slice(0, 300),
        content_type: "ticker", // community posts don't distinguish ticker/compare/sector — see BlogPost docstring in write UI
        entities,
        topics,
        hashtags: [],
        images: [],
        data: {},
        chart_requests: [],
        published_at: now,
        date_modified: now,
        source: "user_submitted",
        status: wantsPublish ? "published" : "draft",
        owner_uid: decoded.uid, // AUTHORIZATION field — derived from the verified token, never trusted from the request body
        author_uid: decoded.uid, // DISPLAY field — resolved against blog_authors/{uid} at render time
        view_count: 0,
        disclosure: {
          tickers_discussed: entities,
          conflict_of_interest: (body.conflict_of_interest ?? "").trim().slice(0, 500),
        },
        ...(wantsPublish ? { disclaimer_ack_at: now } : {}),
      };
      try {
        await db.collection("blog_posts").doc(slug).create(candidate);
        doc = candidate;
        break;
      } catch (writeErr) {
        const code = (writeErr as { code?: number })?.code;
        if (code !== 6) throw writeErr; // 6 = ALREADY_EXISTS; anything else is a real failure, not a slug collision
        console.warn("[POST /api/posts] slug collision on create, retrying", { slug, attempt, uid: decoded.uid });
      }
    }
    if (!doc) throw new AuthError(500, "Could not create post — please try again");

    return NextResponse.json({ post: doc }, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "POST /api/posts");
  }
}
