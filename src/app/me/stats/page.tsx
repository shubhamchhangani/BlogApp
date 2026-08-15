"use client";

import Link from "next/link";
import { BarChart2, Eye, MessageSquare, ThumbsUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { useGetMyPostsQuery } from "@/lib/api/blog-api";

interface PostStats {
  slug: string;
  title: string;
  published_at: string;
  view_count: number;
  clap_total: number;
  response_count: number;
}

function StatPill({ icon: Icon, value, label }: { icon: React.ElementType; value: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5 text-sm opacity-70" title={label}>
      <Icon className="size-3.5 shrink-0" />
      <span className="tabular-nums">{value.toLocaleString("en-US")}</span>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default function StatsPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const { data: postsData } = useGetMyPostsQuery(undefined, { skip: !user });
  // Pure derivation from postsData — no state/effect needed, the API
  // already returns per-post stats alongside the post list (see
  // GET /api/posts/mine), so this is just a map+sort, not an async fetch.
  const stats: PostStats[] | null = postsData
    ? postsData.posts
        .filter((p) => p.status === "published")
        .map((post): PostStats => {
          const postStats = postsData.stats?.[post.slug] ?? { clap_total: 0, response_count: 0 };
          return {
            slug: post.slug,
            title: post.title || "Untitled",
            published_at: post.published_at,
            view_count: post.view_count ?? 0,
            clap_total: postStats.clap_total,
            response_count: postStats.response_count,
          };
        })
        .sort((a, b) => +new Date(b.published_at) - +new Date(a.published_at))
    : null;

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to see your stats</h1>
        <p className="mt-2 opacity-70">Per-post analytics for your published work.</p>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Your stats</h1>
          <p className="mt-1 text-sm opacity-60">Engagement on your published posts.</p>
        </div>
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/me">← Posts</Link>} />
      </div>

      {/* Aggregate totals */}
      {stats !== null && stats.length > 0 && (
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            {
              icon: Eye,
              value: stats.reduce((s, p) => s + p.view_count, 0),
              label: "Total views",
            },
            {
              icon: ThumbsUp,
              value: stats.reduce((s, p) => s + p.clap_total, 0),
              label: "Total claps",
            },
            {
              icon: MessageSquare,
              value: stats.reduce((s, p) => s + p.response_count, 0),
              label: "Total responses",
            },
          ].map(({ icon: Icon, value, label }) => (
            <div key={label} className="rounded-lg border border-border p-4">
              <div className="flex items-center gap-2 text-xs opacity-60">
                <Icon className="size-3.5" />
                {label}
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums">{value.toLocaleString("en-US")}</p>
            </div>
          ))}
        </div>
      )}

      {/* Skeleton while loading */}
      {stats === null && (
        <div className="mt-8 space-y-0">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center justify-between gap-4 py-4 border-b border-border">
              <div className="space-y-2 min-w-0 grow">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-3 w-32" />
              </div>
              <div className="flex gap-4 shrink-0">
                <Skeleton className="h-4 w-12" />
                <Skeleton className="h-4 w-12" />
              </div>
            </div>
          ))}
        </div>
      )}

      {stats?.length === 0 && (
        <Empty className="mt-12 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BarChart2 />
            </EmptyMedia>
            <EmptyTitle>No published posts yet</EmptyTitle>
            <EmptyDescription>Stats will appear here once you publish your first post.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {/* Per-post table */}
      {stats && stats.length > 0 && (
        <div className="mt-6 divide-y divide-border">
          {/* Header row — hidden on mobile, shown on sm+ */}
          <div className="hidden sm:grid grid-cols-[1fr_auto_auto_auto] gap-4 py-2 text-xs font-medium opacity-50">
            <span>Post</span>
            <span className="flex items-center gap-1">
              <Eye className="size-3" /> Views
            </span>
            <span className="flex items-center gap-1">
              <ThumbsUp className="size-3" /> Claps
            </span>
            <span className="flex items-center gap-1">
              <MessageSquare className="size-3" /> Responses
            </span>
          </div>

          {stats.map((post) => (
            <div
              key={post.slug}
              className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[1fr_auto_auto_auto] sm:gap-4 sm:items-center"
            >
              <div className="min-w-0">
                <Link href={`/${post.slug}`} className="font-medium hover:text-primary transition-colors truncate block">
                  {post.title}
                </Link>
                <p className="text-xs opacity-50 mt-0.5">
                  {new Date(post.published_at).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
              <div className="flex gap-4 sm:contents">
                <StatPill icon={Eye} value={post.view_count} label="Views" />
                <StatPill icon={ThumbsUp} value={post.clap_total} label="Claps" />
                <StatPill icon={MessageSquare} value={post.response_count} label="Responses" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Deep-analytics callout */}
      <div className="mt-10 rounded-lg border border-border/50 bg-muted/20 p-4">
        <p className="text-sm font-medium">Deeper analytics</p>
        <p className="mt-1 text-sm opacity-60">
          Google Analytics 4 and PostHog integration is planned. For now, visit{" "}
          <a
            href="https://console.firebase.google.com/project/analystauth/firestore"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:opacity-80"
          >
            Firebase Console
          </a>{" "}
          for raw data.
        </p>
      </div>
    </div>
  );
}
