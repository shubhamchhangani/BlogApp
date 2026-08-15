import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";
import { SizedImage } from "@/components/sized-image";
import { Badge } from "@/components/ui/badge";
import { getAuthorBySlug, getTopTopicsByAuthor, listActivityByAuthor, listAuthorSlugs, listPostsByAuthor, listRepostsByAuthor } from "@/lib/blog-data";
import { UserList } from "./user-lists";
import { authorPersonId, safeJsonLd } from "@/lib/json-ld";
import { cn } from "@/lib/utils";

const SITE_URL = "https://brightanalyst.blog";

export const revalidate = 60;

export async function generateStaticParams() {
  const slugs = await listAuthorSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthorBySlug(slug);
  if (!author) return {};
  return {
    title: author.display_name,
    description: author.bio || `Posts by ${author.display_name} on the Bright Analyst Blog.`,
    alternates: { canonical: `/author/${author.slug}` },
  };
}

const TABS = [
  { id: "home", label: "Home" },
  { id: "activity", label: "Activity" },
  { id: "reposts", label: "Reposts" },
  { id: "about", label: "About" },
  { id: "followers", label: "Followers" },
  { id: "following", label: "Following" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default async function AuthorPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const [{ slug }, resolvedSearch] = await Promise.all([params, searchParams]);
  const author = await getAuthorBySlug(slug);
  if (!author) notFound();

  const activeTab: TabId = (resolvedSearch.tab as TabId) ?? "home";
  const validTab: TabId = TABS.some((t) => t.id === activeTab) ? activeTab : "home";

  // Only fetch what the active tab actually needs.
  const [posts, activity, reposts, topTopics] = await Promise.all([
    validTab === "home" ? listPostsByAuthor(author.uid) : Promise.resolve([]),
    validTab === "activity" ? listActivityByAuthor(author.uid) : Promise.resolve([]),
    validTab === "reposts" ? listRepostsByAuthor(author.uid) : Promise.resolve([]),
    validTab === "about" ? getTopTopicsByAuthor(author.uid) : Promise.resolve([]),
  ]);

  // @id shared with the Person object [slug]/page.tsx embeds in every one of
  // this author's articles — the standard Google/schema.org technique for
  // resolving "the same person" across independently-crawled pages. url/
  // image/sameAs are new E-E-A-T signals (docs/06-seo-research.md); sameAs
  // specifically is what search/AI systems use to disambiguate this person
  // from an unrelated same-named writer elsewhere.
  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": authorPersonId(author.slug),
    name: author.display_name,
    url: `${SITE_URL}/author/${author.slug}`,
    jobTitle: author.title || undefined,
    description: author.bio || undefined,
    image: author.photo_url || undefined,
    sameAs: author.social_links?.length ? author.social_links.map((link) => link.url) : undefined,
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(personJsonLd) }} />

      <div className="flex flex-col md:flex-row gap-12 lg:gap-16">
        {/* Main Column */}
        <div className="flex-1 min-w-0 max-w-2xl">
          {/* ── Profile header (Mobile) ── */}
          <div className="flex items-start justify-between gap-4 md:hidden">
            <div className="flex items-center gap-4">
              {author.photo_url && <SizedImage src={author.photo_url} alt="" className="size-16 rounded-full" />}
              <div>
                <h1 className="text-2xl font-bold">{author.display_name}</h1>
                {author.title && <p className="opacity-70">{author.title}</p>}
                <div className="mt-0.5 flex gap-3 text-sm opacity-60">
                  {typeof author.follower_count === "number" && (
                    <Link href={`/author/${slug}?tab=followers`} className="hover:underline hover:opacity-100">
                      {author.follower_count} {author.follower_count === 1 ? "follower" : "followers"}
                    </Link>
                  )}
                  {typeof author.following_count === "number" && author.following_count > 0 && (
                    <Link href={`/author/${slug}?tab=following`} className="hover:underline hover:opacity-100">
                      {author.following_count} following
                    </Link>
                  )}
                </div>
              </div>
            </div>
            <FollowButton authorUid={author.uid} />
          </div>

          {/* ── Tab bar ── */}
          <nav className="mt-8 md:mt-0 flex gap-1 border-b border-border overflow-x-auto whitespace-nowrap scrollbar-hide" aria-label="Author profile sections">
            {TABS.map((tab) => (
              <Link
                key={tab.id}
                href={tab.id === "home" ? `/author/${slug}` : `/author/${slug}?tab=${tab.id}`}
                className={cn(
                  "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                  validTab === tab.id
                    ? "border-primary text-foreground"
                    : "border-transparent opacity-60 hover:opacity-100 hover:border-border",
                )}
                aria-current={validTab === tab.id ? "page" : undefined}
              >
                {tab.label}
              </Link>
            ))}
          </nav>

          {/* ── Home tab: posts ── */}
          {validTab === "home" && (
            <div className="mt-6">
              {posts.length === 0 ? (
                <p className="py-8 text-center opacity-70">No posts yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {posts.map((post) => (
                    <PostCard key={post.slug} post={post} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Activity tab: posts + reposts merged chronologically ── */}
          {validTab === "activity" && (
            <div className="mt-6">
              {activity.length === 0 ? (
                <p className="py-8 text-center opacity-70">No activity yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {activity.map((item) => (
                    <div key={`${item.type}-${item.post.slug}`}>
                      <p className="pt-6 text-xs font-medium opacity-50">{item.type === "published" ? "Published" : "Reposted"}</p>
                      <PostCard post={item.post} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Reposts tab ── */}
          {validTab === "reposts" && (
            <div className="mt-6">
              {reposts.length === 0 ? (
                <p className="py-8 text-center opacity-70">No reposts yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {reposts.map((post) => (
                    <PostCard key={post.slug} post={post} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── About tab: bio + topics ── */}
          {validTab === "about" && (
            <div className="mt-6 max-w-prose space-y-6">
              {author.bio ? (
                <p className="opacity-80 leading-relaxed">{author.bio}</p>
              ) : (
                <p className="opacity-50">No bio yet.</p>
              )}

              {topTopics.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-medium">Writes about</p>
                  <div className="flex flex-wrap gap-1.5">
                    {topTopics.map(({ topic }) => (
                      <Link key={topic.topic_id} href={`/topics/${topic.topic_id}`}>
                        <Badge variant="outline" className="font-normal hover:bg-muted">
                          {topic.name}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-6 text-sm opacity-60 md:hidden">
                {typeof author.follower_count === "number" && (
                  <span>
                    <span className="font-semibold text-foreground opacity-100">{author.follower_count}</span>{" "}
                    {author.follower_count === 1 ? "follower" : "followers"}
                  </span>
                )}
                {typeof author.following_count === "number" && (
                  <span>
                    <span className="font-semibold text-foreground opacity-100">{author.following_count}</span> following
                  </span>
                )}
              </div>
            </div>
          )}
          {/* ── Followers / Following tabs ── */}
          {validTab === "followers" && (
            <div className="mt-6">
              <UserList authorSlug={slug} profileOwnerUid={author.uid} type="followers" />
            </div>
          )}
          {validTab === "following" && (
            <div className="mt-6">
              <UserList authorSlug={slug} profileOwnerUid={author.uid} type="following" />
            </div>
          )}
        </div>

        {/* Right Rail (Desktop) */}
        <div className="hidden md:block md:w-72 lg:w-80 shrink-0">
          <div className="sticky top-24 space-y-6">
            {author.photo_url && <SizedImage src={author.photo_url} alt="" className="size-20 rounded-full" />}
            <div>
              <h1 className="text-xl font-bold">{author.display_name}</h1>
              {author.title && <p className="opacity-70 mt-1">{author.title}</p>}
              <div className="mt-2 flex gap-4 text-sm opacity-60">
                {typeof author.follower_count === "number" && (
                  <Link href={`/author/${slug}?tab=followers`} className="hover:underline hover:opacity-100">
                    {author.follower_count} {author.follower_count === 1 ? "follower" : "followers"}
                  </Link>
                )}
                {typeof author.following_count === "number" && author.following_count > 0 && (
                  <Link href={`/author/${slug}?tab=following`} className="hover:underline hover:opacity-100">
                    {author.following_count} following
                  </Link>
                )}
              </div>
            </div>
            
            <FollowButton authorUid={author.uid} />

            {author.bio && (
              <p className="text-sm opacity-80 leading-relaxed pt-2">{author.bio}</p>
            )}

            {topTopics.length > 0 && (
              <div className="pt-2">
                <p className="mb-2 text-sm font-medium">Writes about</p>
                <div className="flex flex-wrap gap-1.5">
                  {topTopics.map(({ topic }) => (
                    <Link key={topic.topic_id} href={`/topics/${topic.topic_id}`}>
                      <Badge variant="outline" className="font-normal hover:bg-muted">
                        {topic.name}
                      </Badge>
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
