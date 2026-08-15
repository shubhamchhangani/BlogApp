import type { BlogPost } from "@/lib/types";

/** Synthesizes one factual on-page summary sentence for a ticker/sector hub
 * page purely from already-fetched post data — no new Firestore reads, no
 * fabricated content, always accurate. Fixes what was previously a
 * genuinely empty page (just a heading + a bare post list) for a surface
 * specifically meant to rank for "{SYMBOL} analysis"-type search queries —
 * see docs/06-seo-research.md. There's no per-ticker/per-sector description
 * data source in this app to draw richer copy from (and pulling live
 * company data from the sibling related_tickers/etf/report-engine services
 * would cross this blog's standalone-architecture decision), so this stays
 * deliberately derived rather than authored. */
export function buildEntitySummary(entity: string, posts: BlogPost[], kind: "ticker" | "sector"): string | null {
  if (posts.length === 0) return null;

  // listPostsByEntity() already orders by published_at desc — posts[0] is
  // already the most recent, no re-sort needed.
  const mostRecent = posts[0];
  const topicCount = new Set(posts.flatMap((post) => post.topics ?? [])).size;
  const hasComparison = posts.some((post) => post.content_type === "compare" || post.content_type === "sector_compare");
  const subject = kind === "ticker" ? entity : `the ${entity} sector`;

  const compareNote = hasComparison ? ", including head-to-head comparisons" : "";
  const topicNote = topicCount > 1 ? `, spanning ${topicCount} topics` : "";
  const dateStr = new Date(mostRecent.published_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const pieceWord = posts.length === 1 ? "piece" : "pieces";

  return `Bright Analyst has published ${posts.length} ${pieceWord} of research on ${subject}${compareNote}${topicNote}. The most recent was published ${dateStr}.`;
}
