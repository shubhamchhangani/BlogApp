import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info } from "lucide-react";

import { BookmarkButton } from "@/components/bookmark-button";
import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { ChartGrid } from "@/components/charts/chart-grid";
import { ClapButton } from "@/components/clap-button";
import { HighlightableBody } from "@/components/highlightable-body";
import { OwnerActions } from "@/components/owner-actions";
import { PostOverflowMenu } from "@/components/post-overflow-menu";
import { PublicationBadge } from "@/components/publication-badge";
import { ReadingProgressBar } from "@/components/reading-progress-bar";
import { RepostButton } from "@/components/repost-button";
import { ResponseThread } from "@/components/response-thread";
import { HighlightPanel } from "@/components/highlight-panel";
import { SourceBadge } from "@/components/source-badge";
import { ViewTracker } from "@/components/view-tracker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getAuthorByUid,
  getClapTotal,
  getPostBySlug,
  getTopHighlight,
  listAllSlugs,
  listTopics,
  listVisibleResponses,
  listHighlights,
} from "@/lib/blog-data";
import { HighlightProvider } from "@/lib/highlight-context";
import { authorPersonId, breadcrumbJsonLd, safeJsonLd } from "@/lib/json-ld";
import { linkTickers } from "@/lib/link-tickers";
import { readingTimeMinutes } from "@/lib/reading-time";
import { reserveImageAspectRatio } from "@/lib/reserve-image-aspect-ratio";
import { isSectorName, sectorSlug } from "@/lib/sectors";
import type { BlogAuthor } from "@/lib/types";

const SITE_URL = "https://brightanalyst.blog";

// Falls through to the subheadline, then the sitewide default, rather than
// ever emitting an empty <meta name="description"> — POST /api/posts and
// PATCH /api/posts/[slug] both derive meta_description from subheadline
// with no guard against a blank one. See docs/06-seo-research.md.
const DEFAULT_META_DESCRIPTION =
  "Ticker deep-dives, sector analysis, and market comparisons backed by real financial data — from the team behind Bright Analyst.";

// Was previously fully static (no time-based revalidation) — claps and
// responses now need to reach OTHER readers within a bounded window too,
// not just the poster's own client-side router.refresh(). Same window as
// the homepage.
export const revalidate = 60;

export async function generateStaticParams() {
  const slugs = await listAllSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post || post.status === "draft") return {};

  const heroImage = post.images[0]?.variants.blog_hero ?? post.images[0]?.master_url;

  const description = post.meta_description || post.subheadline || DEFAULT_META_DESCRIPTION;

  return {
    title: post.title,
    description,
    alternates: { canonical: `/${post.slug}` },
    openGraph: {
      title: post.title,
      description,
      type: "article",
      publishedTime: post.published_at,
      modifiedTime: post.date_modified ?? post.published_at,
      images: heroImage ? [{ url: heroImage, width: 1200, height: 630 }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description,
      images: heroImage ? [heroImage] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) notFound();
  // Drafts don't exist at this public URL at all — a true 404, not a
  // removed-notice (that's reserved for status === "deleted", where a real
  // published permalink existed and shouldn't just vanish into a bare 404).
  if (post.status === "draft") notFound();

  if (post.status === "deleted") {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">This post was removed</h1>
        <p className="mt-2 opacity-70">The author took this post down. Its link stays reserved rather than pointing nowhere.</p>
        {/* /latest, not / — this reader was reading content and should land
            back on the feed, not the signed-out marketing page (see
            docs/01-frontend-design-doc.md §14's / vs /latest split). */}
        <Button className="mt-6" nativeButton={false} render={<Link href="/latest">Back to the blog</Link>} />
      </div>
    );
  }

  const heroImage = post.images[0]?.variants.blog_hero ?? post.images[0]?.master_url;
  const author: BlogAuthor | null = post.author_uid ? await getAuthorByUid(post.author_uid) : null;
  const canonicalUrl = `${SITE_URL}/${post.slug}`;
  const description = post.meta_description || post.subheadline || DEFAULT_META_DESCRIPTION;
  const [clapTotal, responses, topHighlight, highlights, allTopics] = await Promise.all([
    getClapTotal(post.slug),
    listVisibleResponses(post.slug),
    getTopHighlight(post.slug),
    listHighlights(post.slug),
    post.topics && post.topics.length > 0 ? listTopics() : Promise.resolve([]),
  ]);
  // topics collection is tiny (~18 docs total, see types.ts's Topic comment)
  // — fetching all and filtering in memory beats N getDoc calls for a
  // post's 1-3 topic ids.
  const postTopics = allTopics.filter((topic) => post.topics?.includes(topic.topic_id));

  // Auto-link ticker mentions in body text only for ticker/compare content —
  // sector-name matching in prose is too fuzzy to do reliably (see
  // link-tickers.ts docstring), so sector hub discovery relies on the
  // breadcrumb + entity pills instead, not inline text matching.
  const rawBodyHtml =
    post.content_type === "ticker" || post.content_type === "compare" ? linkTickers(post.html_content, post.entities) : post.html_content;
  const bodyHtml = reserveImageAspectRatio(rawBodyHtml);

  const firstEntity = post.entities[0];
  const entityIsSector = firstEntity ? isSectorName(firstEntity) : false;
  const entityHref = firstEntity ? (entityIsSector ? (sectorSlug(firstEntity) ? `/sector/${sectorSlug(firstEntity)}` : null) : `/ticker/${firstEntity}`) : null;

  // Relative-path trail — one source of truth for both the visible
  // <BreadcrumbNav> below and the BreadcrumbList JSON-LD (breadcrumbJsonLd()
  // derives the absolute URLs from these same hrefs, see json-ld.ts).
  const breadcrumbTrail: { name: string; href: string }[] = [{ name: "Home", href: "/" }];
  if (firstEntity && entityHref) {
    breadcrumbTrail.push({ name: firstEntity, href: entityHref });
  }
  breadcrumbTrail.push({ name: post.title, href: `/${post.slug}` });

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description,
    datePublished: post.published_at,
    dateModified: post.date_modified ?? post.published_at,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
    image: heroImage,
    author: author
      ? {
          "@type": "Person",
          // Shared with author/[slug]/page.tsx's own Person node — the same
          // person resolves as the same entity across both independently-
          // crawled pages. See docs/06-seo-research.md.
          "@id": authorPersonId(author.slug),
          name: author.display_name,
          url: `${SITE_URL}/author/${author.slug}`,
          jobTitle: author.title || undefined,
          image: author.photo_url || undefined,
          sameAs: author.social_links?.length ? author.social_links.map((link) => link.url) : undefined,
        }
      : { "@type": "Organization", name: "Bright Analyst" },
    publisher: { "@type": "Organization", name: "Bright Analyst" },
  };

  return (
    // Reverted 2026-08-07 — the width complaint was specifically about the
    // writer tool's editor text area (post-editor.tsx's editor-prose fix),
    // not this page. Reading width stays exactly as originally designed:
    // 65ch via .prose, unchanged.
    <article className="mx-auto max-w-2xl px-6 py-12 lg:grid lg:max-w-186 lg:grid-cols-[3rem_42rem] lg:items-start lg:gap-x-6 lg:px-0">
      {/* Desktop-only sticky left action rail — Medium's own well-established
          pattern (researched first, per the ask), added 2026-08-08. Below
          `lg:` there's no margin space for it, so it's hidden entirely and
          the inline row further down (unchanged there) is the only copy —
          Clap/Bookmark are hidden from THAT row at `lg:` instead, so there's
          never two live instances of the same button (avoids two independent
          components' state drifting from each other). lg:self-start (not the
          grid's default stretch-to-row-height) is what lets lg:sticky
          actually track scroll instead of being pinned to the article's full
          height. */}
      <div className="hidden lg:sticky lg:top-24 lg:flex lg:h-fit lg:flex-col lg:items-center lg:gap-3 lg:self-start">
        <ClapButton slug={post.slug} initialTotal={clapTotal} />
        <BookmarkButton slug={post.slug} />
      </div>

      <div>
      <ReadingProgressBar />
      {post.status === "unlisted" && (
        <Alert className="mb-6 bg-muted/50 text-muted-foreground border-border">
          <Info className="size-4" />
          <AlertTitle>Unlisted</AlertTitle>
          <AlertDescription>
            This post is unlisted. Only people with the link can see it. It will not appear in feeds or your profile.
          </AlertDescription>
        </Alert>
      )}
      <ViewTracker slug={post.slug} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd(breadcrumbTrail)) }} />
      <BreadcrumbNav items={breadcrumbTrail} />

      <div className="flex items-center justify-between gap-3">
        <SourceBadge source={post.source} />
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {/* Hidden at lg: and up — the sticky left rail (above) is the only
              live instance there, avoiding two independent ClapButton/
              BookmarkButton components (each with their own local state)
              drifting out of sync with each other. */}
          <span className="lg:hidden">
            <ClapButton slug={post.slug} initialTotal={clapTotal} />
          </span>
          <RepostButton slug={post.slug} />
          <span className="lg:hidden">
            <BookmarkButton slug={post.slug} />
          </span>
          <PostOverflowMenu slug={post.slug} authorUid={post.author_uid ?? null} title={post.title} />
          {post.source === "user_submitted" && (
            <OwnerActions
              slug={post.slug}
              ownerUid={post.owner_uid}
              isPublished={post.status === "published" || post.status === "unlisted"}
              isCurated={!!post.publication_id}
            />
          )}
        </div>
      </div>

      <h1 className="mt-3 font-serif text-3xl font-bold leading-tight text-balance">{post.title}</h1>
      <p className="mt-2 font-serif text-lg italic opacity-70">{post.subheadline}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs opacity-50">
        {author ? (
          <Link href={`/author/${author.slug}`} className="hover:opacity-100">
            By {author.display_name}
            {author.title ? ` · ${author.title}` : ""}
          </Link>
        ) : (
          <span>Bright Analyst Research</span>
        )}
        <span aria-hidden>·</span>
        <span>{new Date(post.published_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
        <span aria-hidden>·</span>
        <span>{readingTimeMinutes(post.html_content)} min read</span>
      </div>

      {post.publication_id && post.publication_name && (
        <div className="mt-2">
          <PublicationBadge publicationId={post.publication_id} publicationName={post.publication_name} />
        </div>
      )}

      {heroImage && (
        <Image
          src={heroImage}
          alt={post.title}
          width={1200}
          height={630}
          sizes="(min-width: 1024px) 672px, 100vw"
          className="mt-6 aspect-1200/630 w-full rounded-lg object-cover"
          priority
        />
      )}

      {/* HighlightProvider bridges the selection UI up here with the
          pre-loaded response composer down in ResponseThread, past the
          chart/hashtags/disclosure blocks in between — see
          highlight-context.tsx. */}
      <HighlightProvider>
        <HighlightPanel slug={post.slug} responses={responses} highlights={highlights} postOwnerUid={post.owner_uid ?? null} />
        <HighlightableBody slug={post.slug} html={bodyHtml} highlights={highlights} className="prose prose-neutral dark:prose-invert mt-8" />

        {topHighlight && (
          <blockquote className="mt-8 border-l-2 border-primary pl-4 font-serif text-lg italic opacity-80">
            &ldquo;{topHighlight.quote_text}&rdquo;
            <footer className="mt-1 font-sans text-xs not-italic opacity-60">
              Highlighted by {topHighlight.count} readers
            </footer>
          </blockquote>
        )}

        {post.chart_requests.length > 0 && (
          <div className="mt-10">
            <ChartGrid contentType={post.content_type} data={post.data} chartRequests={post.chart_requests} />
          </div>
        )}

        {postTopics.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-2">
            {postTopics.map((topic) => (
              <Link key={topic.topic_id} href={`/topics/${topic.topic_id}`}>
                <Badge variant="outline" className="font-normal hover:bg-muted">
                  {topic.name}
                </Badge>
              </Link>
            ))}
          </div>
        )}

        {post.hashtags.length > 0 && (
          <div className="mt-8 flex flex-wrap gap-2 text-sm">
            {post.hashtags.map((tag) => (
              <span key={tag} className="opacity-70">
                #{tag}
              </span>
            ))}
          </div>
        )}

        {post.disclosure && (post.disclosure.tickers_discussed.length > 0 || post.disclosure.conflict_of_interest) && (
          <Alert className="mt-8">
            <Info />
            <AlertTitle>Disclosure</AlertTitle>
            <AlertDescription>
              {post.disclosure.tickers_discussed.length > 0 && <p>Tickers discussed: {post.disclosure.tickers_discussed.join(", ")}</p>}
              {post.disclosure.conflict_of_interest && <p>Conflicts of interest: {post.disclosure.conflict_of_interest}</p>}
            </AlertDescription>
          </Alert>
        )}

        <ResponseThread slug={post.slug} responses={responses} postOwnerUid={post.owner_uid ?? null} />
      </HighlightProvider>
      </div>
    </article>
  );
}
