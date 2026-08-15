"use client";

import { algoliasearch } from "algoliasearch";

// Public, client-side search client. NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY is
// a SECURED key (see scripts/generate-secured-search-key.mjs), not the raw
// Search-Only key — the Firestore sync extension has no way to exclude
// drafts from being indexed, so this secured key (status:published baked
// in, unoverridable by the browser) is what actually keeps drafts out of
// public search results. Never use ALGOLIA_ADMIN_API_KEY or
// ALGOLIA_SEARCH_KEY_PARENT here — both stay server-only (the Firestore
// sync extension's config, scripts/backfill-algolia.mjs, and
// scripts/generate-secured-search-key.mjs).
export const algoliaClient = algoliasearch(
  process.env.NEXT_PUBLIC_ALGOLIA_APP_ID!,
  process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY!,
);

export const ALGOLIA_INDEX_NAME = process.env.NEXT_PUBLIC_ALGOLIA_INDEX_NAME!;
