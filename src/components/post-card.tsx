import Image from "next/image";
import Link from "next/link";
import { Link as TransitionLink } from "next-view-transitions";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PublicationBadge } from "@/components/publication-badge";
import { SourceBadge } from "@/components/source-badge";
import { readingTimeMinutes } from "@/lib/reading-time";
import { isSectorName, sectorSlug } from "@/lib/sectors";
import type { BlogPost } from "@/lib/types";

function EntityPill({ entity, contentType }: { entity: string; contentType: BlogPost["content_type"] }) {
  const isSector = contentType === "sector" || contentType === "sector_compare" || isSectorName(entity);
  const href = isSector ? (sectorSlug(entity) ? `/sector/${sectorSlug(entity)}` : null) : `/ticker/${entity}`;
  if (!href) return null;
  return (
    <Link href={href} className="rounded-full border border-border px-2 py-0.5 text-xs opacity-70 hover:opacity-100">
      {entity}
    </Link>
  );
}

// Deliberately NOT one big <Link> wrapping the whole card — the entity pills
// below need to be their own independently-clickable links to /ticker or
// /sector, and nesting an <a> inside another <a> is invalid HTML (and, in a
// Server Component, can't carry the onClick/stopPropagation workaround
// nested links would otherwise need — that's a Client Component boundary
// violation). Title + image are the card's own link instead.
export function PostCard({ post }: { post: BlogPost }) {
  const hero = post.images[0]?.variants.blog_hero ?? post.images[0]?.master_url;
  return (
    <div className="py-6 first:pt-0 group">
      {/* Hover state, docs/01 §16 — a subtle shift toward --primary on the
          title + a gentle shadow lift on the hero image, not just an
          underline. `group`/`group-hover` on the wrapping div rather than
          the Link itself, since the entity pills below need their own
          independent hover state and shouldn't inherit this one. */}
      {/* next-view-transitions' Link, not next/link, specifically for this
          feed→article navigation (docs/01-frontend-design-doc.md §16's "View
          Transitions API for feed→article page transitions") — see
          layout.tsx's <ViewTransitions> wrapper for why this library over
          React/Next's own still-experimental-only integration. Every other
          Link in this file (EntityPill, PublicationBadge) stays on plain
          next/link — this is scoped to exactly the one navigation the
          backlog line asked for, not a blanket swap. */}
      {/* Byline row outside the main Link to avoid nested <a> tags */}
      <div className="mb-3 flex items-center gap-2 text-sm">
        {post.author_display_name && post.author_slug ? (
          <>
            <Link href={`/author/${post.author_slug}`}>
              <Avatar className="size-6">
                <AvatarImage src={post.author_photo_url ?? undefined} alt={post.author_display_name} />
                <AvatarFallback>{post.author_display_name[0]?.toUpperCase() ?? "?"}</AvatarFallback>
              </Avatar>
            </Link>
            <Link href={`/author/${post.author_slug}`} className="font-medium hover:underline">
              {post.author_display_name}
            </Link>
          </>
        ) : (
          <span className="font-medium">Bright Analyst</span>
        )}
        <SourceBadge source={post.source} />
      </div>

      <TransitionLink href={`/${post.slug}`} className="block">
        {hero && (
          <Image
            src={hero}
            alt=""
            width={1200}
            height={630}
            sizes="(min-width: 1024px) 640px, 100vw"
            className="mb-3 aspect-1200/630 w-full rounded-lg object-cover shadow-sm transition-shadow duration-200 group-hover:shadow-lg"
          />
        )}
        <h2 className="font-serif text-xl font-semibold transition-colors duration-200 group-hover:text-primary">{post.title}</h2>
        <p className="mt-1 line-clamp-2 opacity-70">{post.meta_description}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs opacity-50">
          <span>{new Date(post.published_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
          <span aria-hidden>·</span>
          <span>{readingTimeMinutes(post.html_content)} min read</span>
        </div>
      </TransitionLink>
      {/* PublicationBadge renders its own <Link> — same reasoning as
          EntityPill above, kept outside the card's main Link so neither
          nests inside an <a>. */}
      {post.publication_id && post.publication_name && (
        <div className="mt-2">
          <PublicationBadge publicationId={post.publication_id} publicationName={post.publication_name} />
        </div>
      )}
      {post.entities.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {post.entities.map((entity) => (
            <EntityPill key={entity} entity={entity} contentType={post.content_type} />
          ))}
        </div>
      )}
    </div>
  );
}
