import { NextResponse } from "next/server";

import { listDistinctEntities, listPosts, listTopics } from "@/lib/blog-data";
import { isSectorName, sectorSlug } from "@/lib/sectors";

const SITE_URL = "https://brightanalyst.blog";

// /llms.txt — an emerging (not yet confirmed-impactful by any search/AI
// engine, but cheap and increasingly adopted) convention: a plain-markdown
// site overview for LLM-based agents/crawlers, the same idea as robots.txt
// but aimed at being read rather than parsed as directives. See
// docs/06-seo-research.md. Deliberately a curated overview (recent posts +
// hub links), not an exhaustive dump — sitemap.ts already covers full,
// exhaustive URL discovery for conventional crawlers.
export const revalidate = 3600;

export async function GET() {
  const [recentPosts, entities, topics] = await Promise.all([listPosts(30), listDistinctEntities(), listTopics()]);

  const tickers = entities.filter((e) => !isSectorName(e)).sort();
  const sectors = entities
    .filter(isSectorName)
    .map((name) => ({ name, slug: sectorSlug(name) }))
    .filter((s): s is { name: string; slug: string } => !!s.slug)
    .sort((a, b) => a.name.localeCompare(b.name));

  const lines = [
    "# Bright Analyst Blog",
    "",
    "> Ticker deep-dives, sector analysis, and market comparisons backed by real financial data, from the team behind Bright Analyst.",
    "",
    "Independent financial research and analysis: stock/ETF ticker coverage, sector breakdowns, and head-to-head comparisons, written by in-house analysts and community contributors. Content on this site is for informational purposes only and does not constitute investment advice.",
    "",
    "## Key sections",
    "",
    `- [Latest](${SITE_URL}/latest): newest published research, most recent first`,
    `- [Trending](${SITE_URL}/trending): currently most-engaged-with research`,
    `- [Topics](${SITE_URL}/topics): curated coverage by strategy/vehicle/theme`,
    "",
    "## Recent articles",
    "",
    ...recentPosts.map((post) => `- [${post.title}](${SITE_URL}/${post.slug}): ${post.meta_description}`),
    "",
    "## Ticker coverage",
    "",
    ...tickers.map((symbol) => `- [${symbol}](${SITE_URL}/ticker/${symbol})`),
    "",
    "## Sector coverage",
    "",
    ...sectors.map(({ name, slug }) => `- [${name}](${SITE_URL}/sector/${slug})`),
    "",
    "## Topics",
    "",
    ...topics.map((topic) => `- [${topic.name}](${SITE_URL}/topics/${topic.topic_id})${topic.description ? `: ${topic.description}` : ""}`),
    "",
  ];

  return new NextResponse(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
