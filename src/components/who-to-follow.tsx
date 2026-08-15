import Link from "next/link";

import { FollowButton } from "@/components/follow-button";
import { SizedImage } from "@/components/sized-image";
import { listAuthors } from "@/lib/blog-data";

// "Who to Follow" — docs/04-backlog.md's discover-system entry, researched
// against Medium's own real "Who to follow" framing (most-followed first,
// same as listAuthors()'s existing sort). No real right-rail LAYOUT exists
// in this app (checked: /latest is a single centered column, not a
// two-column shell) — adapted as a compact horizontal strip rather than
// forcing a bigger layout rework just for this widget. Server component:
// listAuthors() already does the sorting/scanning work /authors reuses,
// no reason to duplicate that client-side.
export async function WhoToFollow({ limit = 4 }: { limit?: number }) {
  const authors = (await listAuthors()).slice(0, limit);
  if (authors.length === 0) return null;

  return (
    <div className="rounded-lg border border-border p-4">
      <h2 className="text-sm font-semibold opacity-70">Who to follow</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-1">
        {authors.map((author) => (
          <div key={author.uid} className="flex items-center justify-between gap-2">
            <Link href={`/author/${author.slug}`} className="flex min-w-0 items-center gap-2 hover:opacity-80">
              {author.photo_url ? (
                <SizedImage src={author.photo_url} alt="" className="size-8 shrink-0 rounded-full" />
              ) : (
                <div className="size-8 shrink-0 rounded-full bg-muted" aria-hidden />
              )}
              <span className="truncate text-sm font-medium">{author.display_name}</span>
            </Link>
            <FollowButton authorUid={author.uid} />
          </div>
        ))}
      </div>
    </div>
  );
}
