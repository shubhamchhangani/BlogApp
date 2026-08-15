import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";

import { FollowButton } from "@/components/follow-button";
import { SizedImage } from "@/components/sized-image";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { listAuthors } from "@/lib/blog-data";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Authors",
  description: "Browse and follow authors on the Bright Analyst Blog.",
};

// Closes the discovery gap noted in docs/04-backlog.md: previously the only
// way to reach an author's page was clicking a byline on one of their
// articles — no directory existed. Sorted most-followed first, the same
// "Who to follow" framing Medium itself uses (see that backlog entry's
// research). Not a substitute for /search's author facet once Algolia
// exists — this is the thing that closes the gap TODAY, pure Firestore, no
// external dependency.
export default async function AuthorsDirectoryPage() {
  const authors = await listAuthors();

  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="font-serif text-2xl font-bold">Authors</h1>
      <p className="mt-2 opacity-70">Discover and follow writers on the Bright Analyst Blog.</p>

      {authors.length === 0 && (
        <Empty className="mt-10 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>No authors yet</EmptyTitle>
            <EmptyDescription>Check back once the community starts publishing.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <div className="mt-8 divide-y divide-border">
        {authors.map((author) => (
          <div key={author.uid} className="flex items-center justify-between gap-4 py-4">
            <Link href={`/author/${author.slug}`} className="flex min-w-0 items-center gap-3 hover:opacity-80">
              {author.photo_url ? (
                <SizedImage src={author.photo_url} alt="" className="size-11 shrink-0 rounded-full" />
              ) : (
                <div className="size-11 shrink-0 rounded-full bg-muted" aria-hidden />
              )}
              <div className="min-w-0">
                <p className="font-medium truncate">{author.display_name}</p>
                {author.title && <p className="truncate text-sm opacity-60">{author.title}</p>}
                {typeof author.follower_count === "number" && author.follower_count > 0 && (
                  <p className="text-xs opacity-50">
                    {author.follower_count} {author.follower_count === 1 ? "follower" : "followers"}
                  </p>
                )}
              </div>
            </Link>
            <FollowButton authorUid={author.uid} />
          </div>
        ))}
      </div>
    </div>
  );
}
