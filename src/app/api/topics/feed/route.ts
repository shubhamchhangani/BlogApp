import { NextResponse } from "next/server";

import { listPostsByTopics } from "@/lib/blog-data";

// Public, unauthenticated — the result is just published posts (already
// public data, same sensitivity as /topics/[topic] itself), and the topic
// IDs come from whatever the caller already knows (their own topic_follows,
// itself a publicly-readable collection — see firestore.rules). No reason
// to require a token for a read this cheap and this public. Powers
// /following's topic-follows merge — see blog-data.ts's listPostsByTopics
// for why this goes through the Admin SDK (server-side) rather than a
// direct client Firestore query: a client-side query combining
// array-contains-any with the status=="published" filter Firestore
// security rules would require for a LIST operation needs its own new
// composite index, whereas this route reuses the one already deployed for
// /topics/[topic] by filtering status in-memory instead, the same pattern
// every other blog-data.ts query already uses.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const topicIds = (searchParams.get("topics") ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const posts = await listPostsByTopics(topicIds);
  return NextResponse.json({ posts });
}
