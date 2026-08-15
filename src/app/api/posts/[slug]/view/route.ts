import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { shouldCountView } from "@/lib/view-dedup";

// Deliberately a separate, genuinely dynamic route — NOT part of the
// ISR-cached [slug] page render. If this increment lived inside that cached
// Server Component, it would only execute once per revalidate window
// (~60s), not once per real visitor. See <ViewTracker>, which POSTs here on
// mount from a client component specifically to dodge that cache. No auth
// required — anonymous readers are the entire point of a view counter —
// but shouldCountView() (bot filtering + IP+day dedup) gates the actual
// increment, since this feeds /trending's ranking directly and an
// ungated counter is trivially gameable (see view-dedup.ts).
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    if (await shouldCountView(request, slug)) {
      await db.collection("blog_posts").doc(slug).update({ view_count: FieldValue.increment(1) });
    }
  } catch (err) {
    // Never let a view-counter failure be visible to the READER — this is
    // purely a ranking signal, not something that should surface as a user-
    // facing error — but it must still be logged server-side, since this
    // route directly feeds ranking and a silently-broken increment would
    // otherwise be invisible.
    console.error("[POST /api/posts/[slug]/view] failed", { slug, err });
  }
  return NextResponse.json({ ok: true });
}
