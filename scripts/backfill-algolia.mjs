// One-off (re-runnable) backfill: pushes every currently-PUBLISHED post into
// the Algolia `blog_posts` index — docs/01-frontend-design-doc.md §8. Only
// covers EXISTING posts as of when it's run; going forward, keeping the
// index in sync with new publishes/edits is the Firestore→Algolia sync
// extension's job (`firebase ext:install algolia/firestore-algolia-search`,
// see MANUAL.md), not this script. Safe to re-run: Algolia's saveObjects
// upserts by objectID (= post slug), so re-running just overwrites each
// record with fresh data rather than duplicating anything.
//
// Deliberately does NOT index drafts or deleted posts — those must never be
// searchable by anyone but their owner, and the owner already has direct
// URL access via /write/[slug]. The extension's own config needs the same
// filter (a transform function), or newly-published posts would sync fine
// but so would drafts, silently leaking them into public search results.
//
// Usage: node scripts/backfill-algolia.mjs
// (reads GOOGLE_APPLICATION_CREDENTIALS + ALGOLIA_ADMIN_API_KEY +
// NEXT_PUBLIC_ALGOLIA_APP_ID/_INDEX_NAME from .env.local)

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { algoliasearch } from "algoliasearch";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");

const envPath = resolve(repoRoot, ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

const { GOOGLE_APPLICATION_CREDENTIALS, ALGOLIA_ADMIN_API_KEY, NEXT_PUBLIC_ALGOLIA_APP_ID, NEXT_PUBLIC_ALGOLIA_INDEX_NAME } = process.env;
for (const [name, value] of Object.entries({ GOOGLE_APPLICATION_CREDENTIALS, ALGOLIA_ADMIN_API_KEY, NEXT_PUBLIC_ALGOLIA_APP_ID, NEXT_PUBLIC_ALGOLIA_INDEX_NAME })) {
  if (!value) {
    console.error(`${name} not set (checked .env.local and the shell environment) — aborting.`);
    process.exit(1);
  }
}

const serviceAccount = JSON.parse(readFileSync(resolve(repoRoot, GOOGLE_APPLICATION_CREDENTIALS), "utf8"));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const client = algoliasearch(NEXT_PUBLIC_ALGOLIA_APP_ID, ALGOLIA_ADMIN_API_KEY);

const postsSnap = await db.collection("blog_posts").where("status", "==", "published").get();
console.log(`Found ${postsSnap.size} published posts.`);

// Resolve author display names once per unique uid, not once per post — a
// small in-memory cache over N authors is cheaper than an extra Firestore
// read per post, same reasoning listPosts()/isPubliclyVisible() elsewhere
// give for avoiding N+1s at this scale.
const authorCache = new Map();
async function authorName(uid) {
  if (!uid) return null;
  if (!authorCache.has(uid)) {
    const doc = await db.collection("blog_authors").doc(uid).get();
    authorCache.set(uid, doc.exists ? (doc.data().display_name ?? null) : null);
  }
  return authorCache.get(uid);
}

const objects = [];
for (const doc of postsSnap.docs) {
  const post = doc.data();
  objects.push({
    objectID: doc.id,
    slug: doc.id,
    title: post.title,
    subheadline: post.subheadline ?? "",
    meta_description: post.meta_description ?? "",
    entities: post.entities ?? [],
    topics: post.topics ?? [],
    content_type: post.content_type ?? null,
    author_uid: post.author_uid ?? null,
    author_display_name: await authorName(post.author_uid),
    published_at: post.published_at,
    published_at_timestamp: post.published_at ? new Date(post.published_at).getTime() : 0,
    // Always "published" here (the Firestore query above only ever fetches
    // status=="published" docs) — but must still be a REAL field on the
    // record, not just something used to filter which docs get fetched.
    // Missing this field entirely was a real bug: every filter/secured-key
    // restriction referencing status silently matched zero records instead
    // of enforcing anything, since there was nothing to match against.
    status: "published",
  });
}

// Algolia requires facets declared explicitly before a query can filter on
// them — searchableAttributes controls what free-text search matches
// against (title weighted highest), attributesForFaceting is the actual
// facet list (entities/topics/author/content_type per
// docs/01-frontend-design-doc.md §8's "ticker/sector/topic/author" list —
// "sector" isn't a separate field, content_type already distinguishes
// ticker/compare/sector/sector_compare posts). Idempotent to re-run
// alongside the object backfill — cheap, and keeps this script the one
// source of truth for both the data AND the index configuration it needs.
await client.setSettings({
  indexName: NEXT_PUBLIC_ALGOLIA_INDEX_NAME,
  indexSettings: {
    searchableAttributes: ["title", "subheadline", "meta_description", "author_display_name", "entities", "topics"],
    // author_display_name, not author_uid — a RefinementList facet shows
    // facet VALUES directly as the filter labels, and raw Firebase uids
    // aren't a label anyone should see. Small accepted simplification: two
    // authors sharing an identical display name would collapse into one
    // facet value — fine at this platform's scale, not fine at Medium's.
    // "status" is filterOnly (`filterOnly(...)`), not a real facet — it
    // must NEVER show up as a browsable RefinementList filter (a reader
    // manually excluding "draft" would imply drafts are sometimes visible,
    // which they must never be), but Algolia requires an attribute to be
    // declared under attributesForFaceting before ANY filter referencing it
    // works at all — including the secured API key's baked-in
    // `status:published` restriction (see MANUAL.md's Algolia section).
    // Without this line, that restriction silently matched zero records
    // instead of enforcing anything — caught live, not theoretical.
    attributesForFaceting: ["entities", "topics", "author_display_name", "content_type", "filterOnly(status)"],
    customRanking: ["desc(published_at_timestamp)"],
  },
});

if (objects.length === 0) {
  console.log("Nothing to index (settings updated regardless).");
  process.exit(0);
}

await client.saveObjects({ indexName: NEXT_PUBLIC_ALGOLIA_INDEX_NAME, objects });
console.log(`Indexed ${objects.length} posts into "${NEXT_PUBLIC_ALGOLIA_INDEX_NAME}".`);
