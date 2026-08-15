// One-off (re-runnable) correction for topics/{id}.follower_count —
// blogTopicFollowCounter (the Cloud Function meant to maintain it via a
// topic_follows trigger) was written but never actually deployed until
// 2026-08-07, so any topic_follows created before that date were never
// counted. This script recomputes the true count directly from the
// topic_follows collection group and overwrites (not increments)
// follower_count on every topic — safe to re-run any time as a sanity
// correction, not just once.
//
// Usage: node scripts/backfill-topic-follower-counts.mjs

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

const serviceAccount = JSON.parse(readFileSync(resolve(repoRoot, credentialsPath), "utf8"));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const counts = new Map();
const followsSnap = await db.collectionGroup("topic_follows").get();
for (const doc of followsSnap.docs) {
  const topicId = doc.id;
  counts.set(topicId, (counts.get(topicId) ?? 0) + 1);
}

const topicsSnap = await db.collection("topics").get();
let updated = 0;
for (const topicDoc of topicsSnap.docs) {
  const count = counts.get(topicDoc.id) ?? 0;
  await topicDoc.ref.set({ follower_count: count }, { merge: true });
  console.log(`${topicDoc.id}: follower_count = ${count}`);
  updated += 1;
}

console.log(`\nDone — corrected follower_count on ${updated} topics.`);
