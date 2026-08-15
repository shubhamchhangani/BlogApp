import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";
import { SizedImage } from "@/components/sized-image";
import { TopicFollowButton } from "@/components/topic-follow-button";
import { TopicMuteButton } from "@/components/topic-mute-button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { getTopAuthorsByTopic, getTopicById, listCuratedPostsByTopic, listPostsByTopic, listTopics } from "@/lib/blog-data";
import { sortByHotScore } from "@/lib/ranking";
import { breadcrumbJsonLd, safeJsonLd } from "@/lib/json-ld";
import { Tags } from "lucide-react";

export const revalidate = 60;

export async function generateStaticParams() {
  const topics = await listTopics();
  return topics.map((topic) => ({ topic: topic.topic_id }));
}

export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }): Promise<Metadata> {
  const { topic: topicId } = await params;
  const topic = await getTopicById(topicId);
  if (!topic) return {};
  return {
    title: topic.name,
    description: topic.description ?? `${topic.name} coverage on the Bright Analyst Blog.`,
    alternates: { canonical: `/topics/${topic.topic_id}` },
  };
}

export default async function TopicHubPage({ params }: { params: Promise<{ topic: string }> }) {
  const { topic: topicId } = await params;
  const topic = await getTopicById(topicId);
  if (!topic) notFound();

  const posts = sortByHotScore(await listPostsByTopic(topic.topic_id, 200));
  // "Top writers in [Topic]" — the lighter-weight cousin of Medium's real
  // "Top Writer in [Topic]" badge (researched, see docs/04-backlog.md's
  // author-discovery entry): whoever writes here most, no ranking-cutoff
  // ceremony needed at this platform's current scale.
  const topAuthors = await getTopAuthorsByTopic(topic.topic_id);
  // "Curated in [Topic]" strip (docs/01-frontend-design-doc.md §15) —
  // Publication-approved posts tagged with this topic, shipped alongside
  // the rest of Phase 4 (Publications) 2026-08-07.
  const curatedPosts = await listCuratedPostsByTopic(topic.topic_id);

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: topic.name,
    description: topic.description ?? undefined,
  };

  // Was missing entirely — every other hub page type (ticker/sector/article)
  // already has a BreadcrumbList; this brings /topics/[topic] in line. See
  // docs/06-seo-research.md.
  const breadcrumbTrail = [
    { name: "Home", href: "/" },
    { name: "Topics", href: "/topics" },
    { name: topic.name, href: `/topics/${topic.topic_id}` },
  ];

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd(breadcrumbTrail)) }} />

      <div className="flex flex-col md:flex-row gap-12 lg:gap-16">
        {/* Main Column */}
        <div className="flex-1 min-w-0 max-w-2xl">
          <BreadcrumbNav items={breadcrumbTrail} />
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium opacity-50">{topic.category}</p>
              <h1 className="font-serif text-2xl font-bold">{topic.name}</h1>
              {topic.description && <p className="mt-2 max-w-prose opacity-70">{topic.description}</p>}
            </div>
            <div className="flex items-center gap-1.5 md:hidden">
              <TopicFollowButton topicId={topic.topic_id} />
              <TopicMuteButton topicId={topic.topic_id} />
            </div>
          </div>

          <div className="md:hidden space-y-8 mt-8">
            {topAuthors.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold opacity-60">Top writers in {topic.name}</h2>
                <div className="mt-3 flex flex-wrap gap-4">
                  {topAuthors.map(({ author, post_count }) => (
                    <div key={author.uid} className="flex flex-1 min-w-[200px] items-center gap-2 rounded-md border border-border px-3 py-2">
                      <Link href={`/author/${author.slug}`} className="flex flex-1 min-w-0 items-center gap-2 hover:opacity-80">
                        {author.photo_url ? (
                          <SizedImage src={author.photo_url} alt="" className="size-7 shrink-0 rounded-full" />
                        ) : (
                          <div className="size-7 shrink-0 rounded-full bg-muted" aria-hidden />
                        )}
                        <div className="min-w-0 flex-1 truncate">
                          <span className="block truncate text-sm font-medium">{author.display_name}</span>
                          <span className="block text-xs opacity-50">
                            {post_count} {post_count === 1 ? "post" : "posts"}
                          </span>
                        </div>
                      </Link>
                      <FollowButton authorUid={author.uid} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {curatedPosts.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold opacity-60">Curated in {topic.name}</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {curatedPosts.map((post) => (
                    <Link
                      key={post.slug}
                      href={`/${post.slug}`}
                      className="rounded-lg border border-border p-4 shadow-sm transition-shadow duration-200 hover:shadow-md"
                    >
                      {post.publication_name && (
                        <span className="block truncate text-xs font-medium opacity-60">{post.publication_name}</span>
                      )}
                      <h3 className="mt-1 font-serif font-semibold leading-snug">{post.title}</h3>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <h2 className="mt-10 text-lg font-semibold">Latest in {topic.name}</h2>
          {posts.length === 0 && (
            <Empty className="mt-6 border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Tags />
                </EmptyMedia>
                <EmptyTitle>No posts yet</EmptyTitle>
                <EmptyDescription>Check back soon — new {topic.name.toLowerCase()} coverage will show up here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          <div className="mt-4 divide-y divide-border">
            {posts.map((post) => (
              <PostCard key={post.slug} post={post} />
            ))}
          </div>
        </div>

        {/* Right Rail */}
        <div className="hidden md:block md:w-72 lg:w-80 shrink-0">
          <div className="sticky top-24 space-y-8">
            <div className="flex items-center gap-1.5">
              <TopicFollowButton topicId={topic.topic_id} />
              <TopicMuteButton topicId={topic.topic_id} />
            </div>

            {topAuthors.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold opacity-60">Top writers in {topic.name}</h2>
                <div className="mt-3 flex flex-col gap-3">
                  {topAuthors.map(({ author, post_count }) => (
                    <div key={author.uid} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                      <Link href={`/author/${author.slug}`} className="flex min-w-0 items-center gap-2 hover:opacity-80">
                        {author.photo_url ? (
                          <SizedImage src={author.photo_url} alt="" className="size-7 shrink-0 rounded-full" />
                        ) : (
                          <div className="size-7 shrink-0 rounded-full bg-muted" aria-hidden />
                        )}
                        <div className="min-w-0 truncate">
                          <span className="block truncate text-sm font-medium">{author.display_name}</span>
                          <span className="block text-xs opacity-50">
                            {post_count} {post_count === 1 ? "post" : "posts"}
                          </span>
                        </div>
                      </Link>
                      <FollowButton authorUid={author.uid} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {curatedPosts.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold opacity-60">Curated in {topic.name}</h2>
                <div className="mt-3 flex flex-col gap-3">
                  {curatedPosts.map((post) => (
                    <Link
                      key={post.slug}
                      href={`/${post.slug}`}
                      className="block rounded-lg border border-border p-4 shadow-sm transition-shadow duration-200 hover:shadow-md"
                    >
                      {post.publication_name && (
                        <span className="block truncate text-xs font-medium opacity-60">{post.publication_name}</span>
                      )}
                      <h3 className="mt-1 font-serif font-semibold leading-snug">{post.title}</h3>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
