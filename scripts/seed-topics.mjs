// One-off (but re-runnable/idempotent) seed script for the curated topic
// taxonomy — docs/02-database-design-doc.md §11. Topics are admin-managed
// (`allow write: if false` in firestore.rules), so this script — not the
// app itself — is the only way new topics ever get added. Safe to re-run:
// uses set({merge:true}) keyed by topic_id, so re-running after adding a
// new entry only touches the new one(s); it never clobbers an existing
// topic's Cloud-Function-maintained follower_count.
//
// The topic list below is intentionally duplicated from src/lib/topics.ts
// rather than imported from it — plain Node has no TypeScript loader
// configured for standalone scripts, and adding a build step just for this
// rarely-run script isn't worth it. KEEP THESE TWO LISTS IN SYNC BY HAND
// whenever the taxonomy changes (src/lib/topics.ts is still the one the
// app itself reads at runtime; this copy only matters when re-seeding).
//
// Usage: node scripts/seed-topics.mjs
// (reads GOOGLE_APPLICATION_CREDENTIALS from .env.local, same as the app's
// own local-dev Admin SDK usage — see MANUAL.md's env var table.)

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");

const envPath = resolve(repoRoot, ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credentialsPath) {
  console.error("GOOGLE_APPLICATION_CREDENTIALS not set (checked .env.local and the shell environment) — aborting.");
  process.exit(1);
}

const TOPICS = [
  { topic_id: "value-investing", name: "Value Investing", category: "By strategy" },
  { topic_id: "growth-investing", name: "Growth Investing", category: "By strategy" },
  { topic_id: "dividend-investing", name: "Dividend Investing", category: "By strategy" },
  { topic_id: "options-strategies", name: "Options Strategies", category: "By strategy" },
  { topic_id: "technical-analysis", name: "Technical Analysis", category: "By strategy" },
  { topic_id: "passive-index-investing", name: "Passive / Index Investing", category: "By strategy" },
  { topic_id: "etf-analysis", name: "ETF Analysis", category: "By vehicle" },
  { topic_id: "individual-stocks", name: "Individual Stocks", category: "By vehicle" },
  { topic_id: "fixed-income-bonds", name: "Fixed Income & Bonds", category: "By vehicle" },
  { topic_id: "crypto-digital-assets", name: "Crypto & Digital Assets", category: "By vehicle" },
  { topic_id: "retirement-planning", name: "Retirement Planning", category: "By goal" },
  { topic_id: "tax-strategy", name: "Tax Strategy", category: "By goal" },
  { topic_id: "portfolio-construction", name: "Portfolio Construction", category: "By goal" },
  { topic_id: "risk-management", name: "Risk Management", category: "By goal" },
  { topic_id: "macro-rates", name: "Macro & Rates", category: "By macro lens" },
  { topic_id: "earnings-analysis", name: "Earnings Analysis", category: "By macro lens" },
  { topic_id: "sector-deep-dives", name: "Sector Deep Dives", category: "By macro lens" },
  { topic_id: "ipo-new-listings", name: "IPO & New Listings", category: "By macro lens" },
  { topic_id: "cfa-exam-prep", name: "CFA Exam Prep", category: "Audience-specific" },
  { topic_id: "advisory-practice", name: "Advisory Practice", category: "Audience-specific" },
];

const serviceAccount = JSON.parse(readFileSync(resolve(repoRoot, credentialsPath), "utf8"));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const batch = db.batch();
for (const topic of TOPICS) {
  batch.set(
    db.collection("topics").doc(topic.topic_id),
    { topic_id: topic.topic_id, name: topic.name, category: topic.category, description: null },
    { merge: true },
  );
}
await batch.commit();
console.log(`Seeded ${TOPICS.length} topics.`);
