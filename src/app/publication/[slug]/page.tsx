import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PostCard } from "@/components/post-card";
import { SizedImage } from "@/components/sized-image";
import { PublicationEditorLink } from "@/components/publication-editor-link";
import { PublicationOwnerLink } from "@/components/publication-owner-link";
import { PublicationFollowButton } from "@/components/publication-follow-button";
import { PublicationMuteButton } from "@/components/publication-mute-button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { getPublicationBySlug, listPostsByPublication, listPublicationSlugs } from "@/lib/blog-data";
import { publicationOrgId, safeJsonLd } from "@/lib/json-ld";
import { Newspaper } from "lucide-react";

const SITE_URL = "https://brightanalyst.blog";

export const revalidate = 60;

export async function generateStaticParams() {
  const slugs = await listPublicationSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const publication = await getPublicationBySlug(slug);
  if (!publication) return {};
  return {
    title: publication.name,
    description: publication.description || `${publication.name} on the Bright Analyst Blog.`,
    alternates: { canonical: `/publication/${publication.slug}` },
  };
}

// Publication hub — docs/01-frontend-design-doc.md's route table, Phase 4.
// Follow button now present — publication-follow is live (blogFollowMirror
// has a publication branch that mirrors into publications/{pubId}/followers
// and maintains publications/{pubId}.follower_count, same pattern as
// author-follow). PublicationFollowButton writes blog_authors/{uid}/following/{pubId}
// with followee_type: "publication", same direct-client-write model as FollowButton.
export default async function PublicationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const publication = await getPublicationBySlug(slug);
  if (!publication) notFound();
  // Archived Publications still render (not a 404) — this server component
  // has no session, so it can't except "unless you're the owner" the way a
  // client component can (see PublicationOwnerLink). A hard 404 here would
  // have made an archived Publication's own owner unable to reach the one
  // page with the Edit link back to un-archiving it. Shown to everyone as an
  // inline notice instead; only the owner sees Edit either way.

  const posts = await listPostsByPublication(publication.pub_id);

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": publicationOrgId(publication.slug),
    name: publication.name,
    url: `${SITE_URL}/publication/${publication.slug}`,
    description: publication.description || undefined,
    logo: publication.logo_url || undefined,
    sameAs: publication.website_url ? [publication.website_url] : undefined,
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(orgJsonLd) }} />

      {publication.status === "archived" && (
        <div className="mb-6 rounded-md border border-border bg-muted/30 px-4 py-2 text-sm opacity-70">This Publication is archived.</div>
      )}

      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          {publication.logo_url && <SizedImage src={publication.logo_url} alt="" className="size-16 rounded-lg" />}
          <div>
            <h1 className="text-2xl font-bold">{publication.name}</h1>
            {typeof publication.follower_count === "number" && publication.follower_count > 0 && (
              <p className="mt-0.5 text-sm opacity-60">
                {publication.follower_count} {publication.follower_count === 1 ? "follower" : "followers"}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <PublicationFollowButton pubId={publication.pub_id} />
          <PublicationMuteButton pubId={publication.pub_id} />
          <PublicationEditorLink pubSlug={publication.slug} editorUids={publication.editor_uids} />
          <PublicationOwnerLink pubSlug={publication.slug} ownerUid={publication.owner_uid} />
        </div>
      </div>

      {publication.description && <p className="mt-4 max-w-prose opacity-80">{publication.description}</p>}
      {publication.disclosure_policy && <p className="mt-3 max-w-prose text-xs opacity-50">{publication.disclosure_policy}</p>}

      <h2 className="mt-10 text-lg font-semibold">Posts</h2>
      {posts.length === 0 && (
        <Empty className="mt-6 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Newspaper />
            </EmptyMedia>
            <EmptyTitle>No posts yet</EmptyTitle>
            <EmptyDescription>Nothing has been curated into this Publication yet.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <div className="mt-4 divide-y divide-border">
        {posts.map((post) => (
          <PostCard key={post.slug} post={post} />
        ))}
      </div>
    </div>
  );
}
