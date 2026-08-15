"use client";

import Link from "next/link";
import { useState } from "react";
import { PenLine, ExternalLink } from "lucide-react";

import { DeletePostDialog } from "@/components/delete-post-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { useGetMyPostsQuery } from "@/lib/api/blog-api";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "drafts", label: "Drafts" },
  { id: "published", label: "Published" },
  { id: "unlisted", label: "Unlisted" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function MeStoriesPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const { data, isLoading } = useGetMyPostsQuery(undefined, { skip: !user });
  const [activeTab, setActiveTab] = useState<TabId>("drafts");
  // Deletion isn't part of the RTK Query migration (deletePost stays in
  // api-client.ts, unmigrated) — layer a local "hide these slugs" set on
  // top of the query's cached data instead of touching its cache directly.
  const [deletedSlugs, setDeletedSlugs] = useState<Set<string>>(new Set());
  const posts = isLoading ? null : (data?.posts ?? []).filter((p) => !deletedSlugs.has(p.slug));

  if (loading) return null;

  if (!user) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to manage your stories</h1>
        <p className="mt-2 opacity-70">Use your existing Bright Analyst account.</p>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  const filteredPosts = posts?.filter((p) => p.status !== "deleted") ?? [];
  const drafts = filteredPosts.filter((p) => p.status === "draft");
  const published = filteredPosts.filter((p) => p.status === "published" || (!p.status));
  const unlisted = filteredPosts.filter((p) => p.status === "unlisted");

  const displayPosts = activeTab === "drafts" ? drafts : activeTab === "published" ? published : unlisted;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Your stories</h1>
        <Button size="sm" nativeButton={false} render={<Link href="/write">New story</Link>} />
      </div>

      <nav className="mt-8 flex gap-1 border-b border-border overflow-x-auto whitespace-nowrap scrollbar-hide">
        {TABS.map((tab) => {
          const count = tab.id === "drafts" ? drafts.length : tab.id === "published" ? published.length : unlisted.length;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                activeTab === tab.id
                  ? "border-primary text-foreground"
                  : "border-transparent opacity-60 hover:opacity-100 hover:border-border",
              )}
            >
              {tab.label} {posts !== null && <span className="opacity-60 ml-1 text-xs">{count}</span>}
            </button>
          );
        })}
      </nav>

      {posts === null && (
        <div className="mt-4 grid gap-4 divide-y divide-border">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0 grow grid gap-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-7 w-32 shrink-0" />
            </div>
          ))}
        </div>
      )}
      
      {posts !== null && displayPosts.length === 0 && (
        <Empty className="mt-4 border-0 py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PenLine />
            </EmptyMedia>
            <EmptyTitle>Nothing here yet</EmptyTitle>
            <EmptyDescription>You have no {activeTab} stories.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {posts !== null && displayPosts.length > 0 && (
        <div className="mt-4 divide-y divide-border">
          {displayPosts.map((post) => {
            // House/AI-pipeline content is attributed to this byline
            // (author_uid) but not editable through this web app — it has
            // no owner_uid by design (see GET /api/posts/mine's own
            // comment), since marketing-engine's pipeline publishes it
            // directly, not through /write. Show it so the account can see
            // its own published work, but only offer Edit/Delete for posts
            // actually owned here.
            const isOwned = !!post.owner_uid;
            return (
              <div key={post.slug} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link href={post.status === "draft" ? `/write/${post.slug}` : `/${post.slug}`} className="group flex items-start gap-2 max-w-xl">
                      <span className="font-semibold text-lg leading-tight group-hover:underline truncate">{post.title || "Untitled"}</span>
                    </Link>
                    {!isOwned && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium opacity-70">House content</span>
                    )}
                  </div>
                  {post.subheadline && <p className="text-sm opacity-70 mt-1 truncate max-w-xl">{post.subheadline}</p>}

                  <div className="flex items-center gap-3 mt-2 text-xs opacity-60">
                    <span className="flex items-center gap-1.5">
                      Last edited {new Date(post.date_modified ?? post.published_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                    {(post.status === "published" || post.status === "unlisted") && (
                      <span className="flex items-center gap-1.5">
                        · {post.view_count || 0} views
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 mt-2 sm:mt-0">
                  {isOwned && (
                    <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/write/${post.slug}`}><PenLine className="size-3.5 mr-1.5" /> Edit</Link>} />
                  )}
                  {(post.status === "published" || post.status === "unlisted") && (
                    <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/${post.slug}`}><ExternalLink className="size-3.5 mr-1.5" /> View</Link>} />
                  )}
                  {isOwned && (
                    <DeletePostDialog slug={post.slug} onDeleted={() => setDeletedSlugs((prev) => new Set(prev).add(post.slug))} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
