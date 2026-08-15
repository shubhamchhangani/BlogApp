// The curated, admin-managed topic taxonomy — docs/01-frontend-design-doc.md
// §15's "Proposed initial financial topic taxonomy" (Medium's real
// tags-vs-topics split, researched not guessed: see that section's sources).
// This is the single source of truth both the seed script and the editor's
// topic chip-picker read from — additive, not meant to be exhaustive on day
// one; only the internal team adds a new entry (never user-editable), which
// keeps /topics/[topic] hub pages and the /onboarding topic-picker coherent
// as the platform grows instead of fragmenting into near-duplicate tags.

export interface TopicDefinition {
  topic_id: string;
  name: string;
  category: string;
}

export const TOPIC_CATEGORIES = ["By strategy", "By vehicle", "By goal", "By macro lens", "Audience-specific"] as const;

export const TOPICS: TopicDefinition[] = [
  // By strategy
  { topic_id: "value-investing", name: "Value Investing", category: "By strategy" },
  { topic_id: "growth-investing", name: "Growth Investing", category: "By strategy" },
  { topic_id: "dividend-investing", name: "Dividend Investing", category: "By strategy" },
  { topic_id: "options-strategies", name: "Options Strategies", category: "By strategy" },
  { topic_id: "technical-analysis", name: "Technical Analysis", category: "By strategy" },
  { topic_id: "passive-index-investing", name: "Passive / Index Investing", category: "By strategy" },
  // By vehicle
  { topic_id: "etf-analysis", name: "ETF Analysis", category: "By vehicle" },
  { topic_id: "individual-stocks", name: "Individual Stocks", category: "By vehicle" },
  { topic_id: "fixed-income-bonds", name: "Fixed Income & Bonds", category: "By vehicle" },
  { topic_id: "crypto-digital-assets", name: "Crypto & Digital Assets", category: "By vehicle" },
  // By goal
  { topic_id: "retirement-planning", name: "Retirement Planning", category: "By goal" },
  { topic_id: "tax-strategy", name: "Tax Strategy", category: "By goal" },
  { topic_id: "portfolio-construction", name: "Portfolio Construction", category: "By goal" },
  { topic_id: "risk-management", name: "Risk Management", category: "By goal" },
  // By macro lens
  { topic_id: "macro-rates", name: "Macro & Rates", category: "By macro lens" },
  { topic_id: "earnings-analysis", name: "Earnings Analysis", category: "By macro lens" },
  { topic_id: "sector-deep-dives", name: "Sector Deep Dives", category: "By macro lens" },
  { topic_id: "ipo-new-listings", name: "IPO & New Listings", category: "By macro lens" },
  // Audience-specific — no Medium equivalent; aimed at the RIAs/advisors who
  // are the core Bright Analyst SaaS audience, not just retail readers.
  { topic_id: "cfa-exam-prep", name: "CFA Exam Prep", category: "Audience-specific" },
  { topic_id: "advisory-practice", name: "Advisory Practice", category: "Audience-specific" },
];

export const MAX_TOPICS_PER_POST = 3;

export function topicById(topicId: string): TopicDefinition | undefined {
  return TOPICS.find((t) => t.topic_id === topicId);
}
