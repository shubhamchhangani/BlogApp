import type { MetadataRoute } from "next";

import { listAuthorSlugs, listDistinctEntities, listPosts } from "@/lib/blog-data";
import { isSectorName, sectorSlug } from "@/lib/sectors";

const SITE_URL = "https://brightanalyst.blog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, entities, authorSlugs] = await Promise.all([listPosts(1000), listDistinctEntities(), listAuthorSlugs()]);

  const tickerUrls = entities.filter((e) => !isSectorName(e)).map((symbol) => `${SITE_URL}/ticker/${symbol}`);
  const sectorUrls = entities
    .filter(isSectorName)
    .map((name) => sectorSlug(name))
    .filter((slug): slug is string => !!slug)
    .map((slug) => `${SITE_URL}/sector/${slug}`);
  const authorUrls = authorSlugs.map((slug) => `${SITE_URL}/author/${slug}`);

  return [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    // New since / became the signed-out landing page (docs/01 §14) — the
    // actual feed content now lives here and needs its own sitemap entry.
    { url: `${SITE_URL}/latest`, changeFrequency: "daily", priority: 0.95 },
    { url: `${SITE_URL}/trending`, changeFrequency: "hourly", priority: 0.9 },
    ...posts.map((post) => ({
      url: `${SITE_URL}/${post.slug}`,
      // Google uses lastmod (not priority/changefreq) to drive recrawl — this
      // must reflect a real edit time, not build/ISR-revalidate time.
      lastModified: post.date_modified ?? post.published_at,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...tickerUrls.map((url) => ({ url, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...sectorUrls.map((url) => ({ url, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...authorUrls.map((url) => ({ url, changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
}
