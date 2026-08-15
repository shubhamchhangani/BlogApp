// Derives the actual public-facing Algolia search key from
// ALGOLIA_SEARCH_KEY_PARENT, with `status:published` baked in as a filter
// the browser can never override. Necessary because the Firestore→Algolia
// sync extension has no way to exclude drafts from being indexed (confirmed
// live 2026-08-07 — it syncs the whole `blog_posts` collection), so this
// secured key is the actual enforcement point keeping drafts out of public
// search results.
//
// Deterministic: same parent key + same restrictions always produces the
// same secured key (it's a signed HMAC, not a stored/random value) — no
// network call, safe to re-run any time, and re-running after rotating
// ALGOLIA_SEARCH_KEY_PARENT is the correct way to pick up a new parent.
//
// Usage: node scripts/generate-secured-search-key.mjs
// Prints the derived key — paste it into .env.local as
// NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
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

const { NEXT_PUBLIC_ALGOLIA_APP_ID, ALGOLIA_SEARCH_KEY_PARENT } = process.env;
if (!NEXT_PUBLIC_ALGOLIA_APP_ID || !ALGOLIA_SEARCH_KEY_PARENT) {
  console.error("NEXT_PUBLIC_ALGOLIA_APP_ID and/or ALGOLIA_SEARCH_KEY_PARENT not set — aborting.");
  process.exit(1);
}

const client = algoliasearch(NEXT_PUBLIC_ALGOLIA_APP_ID, ALGOLIA_SEARCH_KEY_PARENT);
const secured = client.generateSecuredApiKey({
  parentApiKey: ALGOLIA_SEARCH_KEY_PARENT,
  restrictions: { filters: "status:published" },
});

console.log(secured);
