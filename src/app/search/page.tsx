"use client";

import Link from "next/link";
import { InstantSearch, useHits, useRefinementList, useSearchBox, useStats } from "react-instantsearch";
import { Search as SearchIcon, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { algoliaClient, ALGOLIA_INDEX_NAME } from "@/lib/algolia-client";

interface PostHit {
  objectID: string;
  slug: string;
  title: string;
  subheadline: string;
  entities: string[];
  topics: string[];
  author_display_name: string | null;
  published_at: string;
}

// Built on react-instantsearch's HOOKS (useSearchBox/useHits/
// useRefinementList), not its pre-styled widget components — this app owns
// every other list/card's markup directly (PostCard, response threads,
// etc.) rather than adopting a library's default look, and search results
// should read like the rest of the site, not like an Algolia demo.
function SearchInput() {
  const { query, refine } = useSearchBox();
  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 opacity-50" />
      <Input
        value={query}
        onChange={(e) => refine(e.target.value)}
        placeholder="Search articles, tickers, topics, authors…"
        className="pl-9"
        autoFocus
      />
      {query && (
        <button
          type="button"
          onClick={() => refine("")}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-100"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

function FacetGroup({ attribute, label }: { attribute: string; label: string }) {
  const { items, refine } = useRefinementList({ attribute, limit: 8 });
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-medium opacity-50">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <button key={item.label} type="button" onClick={() => refine(item.value)}>
            <Badge variant={item.isRefined ? "default" : "outline"} className="cursor-pointer font-normal">
              {item.label} <span className="ml-1 opacity-60">{item.count}</span>
            </Badge>
          </button>
        ))}
      </div>
    </div>
  );
}

function ResultHit({ hit }: { hit: PostHit }) {
  return (
    <Link href={`/${hit.slug}`} className="block py-4 first:pt-0 group">
      <h2 className="font-serif text-lg font-semibold transition-colors duration-200 group-hover:text-primary">{hit.title}</h2>
      {hit.subheadline && <p className="mt-1 line-clamp-2 text-sm opacity-70">{hit.subheadline}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs opacity-50">
        {hit.author_display_name && <span>{hit.author_display_name}</span>}
        {hit.entities.slice(0, 3).map((entity) => (
          <span key={entity}>${entity}</span>
        ))}
      </div>
    </Link>
  );
}

function SearchResults() {
  const { items } = useHits<PostHit>();
  const { nbHits } = useStats();
  const { query } = useSearchBox();

  if (!query) {
    return <p className="mt-10 text-center text-sm opacity-60">Start typing to search.</p>;
  }

  if (nbHits === 0) {
    return (
      <Empty className="mt-10 border-0">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchIcon />
          </EmptyMedia>
          <EmptyTitle>No results for &quot;{query}&quot;</EmptyTitle>
          <EmptyDescription>Try a different ticker, topic, or author name.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="mt-6 divide-y divide-border">
      {items.map((hit) => (
        <ResultHit key={hit.objectID} hit={hit} />
      ))}
    </div>
  );
}

export default function SearchPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      {/* routing: true keeps the query/facet state in the URL (?q=..., etc.)
          so a search is shareable/bookmarkable and survives a page reload —
          InstantSearch's own built-in mechanism, no hand-rolled useSearchParams
          syncing needed. */}
      <InstantSearch searchClient={algoliaClient} indexName={ALGOLIA_INDEX_NAME} routing future={{ preserveSharedStateOnUnmount: true }}>
        <div className="flex flex-col md:flex-row gap-12 lg:gap-16">
          {/* Main search column */}
          <div className="flex-1 min-w-0 max-w-2xl">
            <h1 className="font-serif text-2xl font-bold">Search</h1>
            <div className="mt-4">
              <SearchInput />
            </div>
            
            {/* Mobile Facets */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 md:hidden">
              <FacetGroup attribute="entities" label="Tickers" />
              <FacetGroup attribute="topics" label="Topics" />
              <FacetGroup attribute="author_display_name" label="Authors" />
              <FacetGroup attribute="content_type" label="Type" />
            </div>

            <div className="mt-2">
              <SearchResults />
            </div>
          </div>

          {/* Desktop Facets */}
          <div className="hidden md:block md:w-72 lg:w-80 shrink-0">
            <div className="sticky top-24 space-y-6">
              <FacetGroup attribute="entities" label="Tickers" />
              <FacetGroup attribute="topics" label="Topics" />
              <FacetGroup attribute="author_display_name" label="Authors" />
              <FacetGroup attribute="content_type" label="Type" />
            </div>
          </div>
        </div>
      </InstantSearch>
    </div>
  );
}
