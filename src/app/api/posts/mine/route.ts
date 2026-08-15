import { NextResponse } from "next/server";

import { AggregateField } from "firebase-admin/firestore";

import { db } from "@/lib/firebase-admin";
import { authErrorResponse, verifyRequest } from "@/lib/server-auth";
import type { BlogPost } from "@/lib/types";

// The caller's own posts, every status (draft/published/deleted) included —
// this is the one place a full, unfiltered view of a user's own content is
// exposed, gated purely on the verified token's uid server-side (never a
// client-supplied filter).
//
// Two separate queries, merged: owner_uid (posts editable/deletable via
// this web app's /write UI — user_submitted content) AND author_uid (posts
// attributed to this byline regardless of who published them — includes
// ai_pipeline/house content, which has owner_uid: null by design, see
// BlogPost's own type comment). Without the author_uid half, an author
// whose byline is used by the marketing-engine AI pipeline (house content
// published outside this web app entirely) would see an empty dashboard
// despite having real, published, publicly-visible posts — confirmed via a
// direct Firestore check against a real account. A plain composite `or`
// filter would need a matching index; two queries + a slug-keyed merge
// avoids that at this scale. The client (me/stories, me/stats) is
// responsible for only offering Edit/Delete on posts it actually owns
// (owner_uid truthy) — house content renders view-only.
export async function GET(request: Request) {
  try {
    const decoded = await verifyRequest(request);
    const [ownedSnap, authoredSnap] = await Promise.all([
      db.collection("blog_posts").where("owner_uid", "==", decoded.uid).get(),
      db.collection("blog_posts").where("author_uid", "==", decoded.uid).get(),
    ]);
    const bySlug = new Map<string, BlogPost>();
    for (const doc of [...ownedSnap.docs, ...authoredSnap.docs]) {
      bySlug.set(doc.id, doc.data() as BlogPost);
    }
    const posts = [...bySlug.values()].sort(
      (a, b) => +new Date(b.date_modified ?? b.published_at) - +new Date(a.date_modified ?? a.published_at),
    );

    const stats: Record<string, { clap_total: number; response_count: number }> = {};
    await Promise.all(
      posts
        .filter((p) => p.status === "published")
        .map(async (p) => {
          const [clapsResult, responsesResult] = await Promise.allSettled([
            db.collection("blog_posts").doc(p.slug).collection("claps").aggregate({ total: AggregateField.sum("count") }).get(),
            db.collection("blog_posts").doc(p.slug).collection("responses").count().get(),
          ]);
          stats[p.slug] = {
            clap_total: clapsResult.status === "fulfilled" ? (clapsResult.value.data().total || 0) : 0,
            response_count: responsesResult.status === "fulfilled" ? (responsesResult.value.data().count || 0) : 0,
          };
        })
    );

    return NextResponse.json({ posts, stats });
  } catch (err) {
    return authErrorResponse(err, "GET /api/posts/mine");
  }
}
