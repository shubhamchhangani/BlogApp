import type { Metadata } from "next";
import { Newspaper } from "lucide-react";

import { PostCard } from "@/components/post-card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { WhoToFollow } from "@/components/who-to-follow";
import { listPosts } from "@/lib/blog-data";

// Was previously at `/` — moved here so `/` could become the signed-out
// marketing landing page (see docs/01-frontend-design-doc.md §14). Behavior
// is otherwise unchanged from the old homepage.
export const revalidate = 60; // ISR — new posts show up within a minute without a full rebuild

export const metadata: Metadata = {
  title: "Latest",
  description: "The newest Bright Analyst Blog posts — house research and community insight, together.",
};

export default async function LatestPage() {
  const posts = await listPosts();

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-col md:flex-row gap-12 lg:gap-16">
        {/* Main Feed Column */}
        <div className="flex-1 min-w-0 max-w-2xl">
          <h1 className="font-serif text-2xl font-bold">Latest analysis</h1>
          <p className="mt-2 opacity-70">Data-driven ticker, sector, and market analysis — house research and community insight, together.</p>

          <div className="mt-6 md:hidden">
            <WhoToFollow />
          </div>

          {posts.length === 0 && (
            <Empty className="mt-10 border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Newspaper />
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
