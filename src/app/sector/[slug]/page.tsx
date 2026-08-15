import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { PostCard } from "@/components/post-card";
import { listDistinctEntities, listPostsByEntity } from "@/lib/blog-data";
import { buildEntitySummary } from "@/lib/entity-summary";
import { breadcrumbJsonLd, safeJsonLd } from "@/lib/json-ld";
import { isSectorName, sectorNameFromSlug, sectorSlug } from "@/lib/sectors";

export const revalidate = 60;

export async function generateStaticParams() {
  const entities = await listDistinctEntities();
  return entities
    .filter(isSectorName)
    .map((name) => sectorSlug(name))
    .filter((slug): slug is string => !!slug)
    .map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const name = sectorNameFromSlug(slug);
  if (!name) return {};
  return {
    title: `${name} sector coverage`,
    description: `Every Bright Analyst Blog post covering the ${name} sector.`,
    alternates: { canonical: `/sector/${slug}` },
  };
}

export default async function SectorHubPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const name = sectorNameFromSlug(slug);
  if (!name) notFound();

  // Bumped from the 50 default — same reasoning as ticker/[symbol]/page.tsx.
  const posts = await listPostsByEntity(name, 200);
  const summary = buildEntitySummary(name, posts, "sector");

  const breadcrumbTrail = [
    { name: "Home", href: "/" },
    { name, href: `/sector/${slug}` },
  ];

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd(breadcrumbTrail)) }} />
      <BreadcrumbNav items={breadcrumbTrail} />

      <p className="text-sm opacity-50 uppercase tracking-wide">Sector coverage</p>
      <h1 className="text-2xl font-bold mt-1">{name}</h1>
      {/* First real on-page prose these hub pages have ever had — see
          docs/06-seo-research.md. */}
      {summary && <p className="mt-3 max-w-prose opacity-80">{summary}</p>}

      {posts.length === 0 && <p className="mt-8 opacity-70">No posts about this sector yet.</p>}

      <div className="mt-8 divide-y divide-border">
        {posts.map((post) => (
          <PostCard key={post.slug} post={post} />
        ))}
      </div>
    </div>
  );
}
