import type { Metadata } from "next";
import { TrendingUp } from "lucide-react";

import { PostCard } from "@/components/post-card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { WhoToFollow } from "@/components/who-to-follow";
import { listPosts } from "@/lib/blog-data";
import { sortByHotScore } from "@/lib/ranking";

// This read benefits from and should use the normal ISR cache — it only
// needs to run once per revalidate window, not once per visitor (unlike the
// view-counter WRITE, which deliberately must NOT be cached — see
// ViewTracker / api/posts/[slug]/view). Computed over a bounded recent
// window fetched via the same listPosts() as the homepage, sorted
// in-memory server-side — appropriate at current scale, not a stored/
// scheduled ranking pipeline.
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Trending",
  description: "The most-read Bright Analyst Blog posts right now, ranked by recency-weighted engagement.",
};

export default async function TrendingPage() {
  const posts = sortByHotScore(await listPosts(200));

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-col md:flex-row gap-12 lg:gap-16">
        {/* Main Feed Column */}
        <div className="flex-1 min-w-0 max-w-2xl">
          <h1 className="font-serif text-2xl font-bold">Trending</h1>
          <p className="mt-2 opacity-70">Ranked by views, weighted so a good analysis doesn&apos;t vanish the day after it&apos;s posted.</p>

          <div className="mt-6 md:hidden">
            <WhoToFollow />
          </div>

          {posts.length === 0 && (
            <Empty className="mt-10 border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <TrendingUp />
                </EmptyMedia>
                <EmptyTitle>No posts yet</EmptyTitle>
                <EmptyDescription>Check back soon.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}

          <div className="mt-8 divide-y divide-border">
            {posts.map((post) => (
              <PostCard key={post.slug} post={post} />
            ))}
          </div>
        </div>

        {/* Right Rail */}
        <div className="hidden md:block md:w-72 lg:w-80 shrink-0">
          <div className="sticky top-24 space-y-8">
            <WhoToFollow />
          </div>
        </div>
      </div>
    </div>
  );
}
