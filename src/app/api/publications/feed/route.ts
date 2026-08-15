import { NextResponse } from "next/server";

import { listPostsByPublications } from "@/lib/blog-data";

// Public, unauthenticated — exact same shape and reasoning as
// /api/topics/feed: the result is just published posts (already public
// data), and the Publication IDs come from whatever the caller already
// knows (their own `following` docs, itself publicly readable — see
// firestore.rules). Powers /following's publication-follow merge.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pubIds = (searchParams.get("pubs") ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const posts = await listPostsByPublications(pubIds);
  return NextResponse.json({ posts });
}
