import type { Metadata } from "next";

import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { PostCard } from "@/components/post-card";
import { listDistinctEntities, listPostsByEntity } from "@/lib/blog-data";
import { buildEntitySummary } from "@/lib/entity-summary";
import { breadcrumbJsonLd, safeJsonLd } from "@/lib/json-ld";
import { isSectorName } from "@/lib/sectors";

export const revalidate = 60;

export async function generateStaticParams() {
  const entities = await listDistinctEntities();
  return entities.filter((e) => !isSectorName(e)).map((symbol) => ({ symbol }));
}

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }): Promise<Metadata> {
  const { symbol } = await params;
  return {
    title: `${symbol} coverage`,
    description: `Every Bright Analyst Blog post covering ${symbol}, house research and community insight together.`,
    alternates: { canonical: `/ticker/${symbol}` },
  };
}

export default async function TickerHubPage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  const ticker = symbol.toUpperCase();
  // Bumped from the 50 default (same volume topics/[topic]/page.tsx already
  // uses) — buildEntitySummary()'s post count would otherwise silently
  // undercount any ticker with more coverage than that.
  const posts = await listPostsByEntity(ticker, 200);
  const summary = buildEntitySummary(ticker, posts, "ticker");

  const breadcrumbTrail = [
    { name: "Home", href: "/" },
    { name: ticker, href: `/ticker/${symbol}` },
  ];

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd(breadcrumbTrail)) }} />
      <BreadcrumbNav items={breadcrumbTrail} />

      <p className="text-sm opacity-50 uppercase tracking-wide">Ticker coverage</p>
      <h1 className="text-2xl font-bold mt-1">{ticker}</h1>
      {/* First real on-page prose these hub pages have ever had — previously
          just a heading + post list, thin-content on exactly the surface
          meant to rank for "{ticker} analysis"-type queries. See
          docs/06-seo-research.md. */}
      {summary && <p className="mt-3 max-w-prose opacity-80">{summary}</p>}

      {posts.length === 0 && <p className="mt-8 opacity-70">No posts about {ticker} yet.</p>}

      <div className="mt-8 divide-y divide-border">
        {posts.map((post) => (
          <PostCard key={post.slug} post={post} />
        ))}
      </div>
    </div>
  );
}
