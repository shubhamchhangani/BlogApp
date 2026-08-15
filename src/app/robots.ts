import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    // Deliberately permissive to every crawler by default, AI included
    // (GPTBot/OAI-SearchBot/ChatGPT-User, ClaudeBot, PerplexityBot,
    // Google-Extended, Applebot-Extended, etc.) — not an oversight, and not
    // reconsidered per-bot here. Google's AI Mode/AI Overviews are grounded
    // in the same index regular Googlebot already builds (no separate
    // opt-in exists for that), and the maximum-visibility goal this site is
    // built around (docs/06-seo-research.md) extends the same logic to
    // every other AI answer engine's citation-time crawler: being excluded
    // from an AI answer isn't a safer default than being included in one.
    // Google-Extended specifically also gates Gemini TRAINING-data use
    // (unrelated to search/citation visibility either way) — leaving it
    // allowed here is a values call, not a technical one; revisit only if
    // that tradeoff is explicitly reconsidered. Worth checking the hosting/
    // CDN layer separately too, if this ever sits behind one that applies
    // its own AI-bot blocklist beneath this file.
    // /api, /write, /me are real app routes, not content — excluded from
    // crawling since indexing them has no SEO value and could expose
    // draft-adjacent UI in search results.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/write", "/me"] },
    sitemap: "https://brightanalyst.blog/sitemap.xml",
  };
}
