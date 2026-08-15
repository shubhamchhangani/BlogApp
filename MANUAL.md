# bright-analyst-blog — User Manual

Quick-reference for day-to-day work on this repo. For architecture/design rationale see `README.md` and the `project_marketing_content_tool` memory.

## Design docs — read before building any Medium-style feature (claps, follows, publications, search, notifications, PWA, etc.)

`docs/00-product-decisions.md` through `docs/03-backend-architecture-design-doc.md` are
the locked reference for turning this from a publishing platform into the full
reading/writing platform (frontend IA + responsive/PWA/SEO/caching, Firestore schema +
security rules for every new collection, backend/Cloud Functions architecture). Start
with `00-product-decisions.md` — it records which product decisions are already made
(monetization, authorship model, search vendor, compliance posture, etc.) so you don't
re-litigate them. Everything else in `docs/` builds on those without repeating them.

**Before assuming something isn't built yet, check `docs/04-backlog.md` first** — it
tracks exactly what's shipped vs. designed-but-not-built vs. deliberately deferred (and
why), so it doesn't need re-discovering every session.

**`docs/05-shadcn-usage-research.md`** — researched (not guessed) catalog of every
shadcn/ui component vs. what's actually installed here, with specific findings on
raw-HTML-that-should-be-a-component (checkbox, select, separator, toggle, tooltip) and
priority gaps mapped to features we haven't built yet (Command for search/slash-menus,
Sheet for mobile nav). Research only — applying it is a separate, later pass.

## ⚠️ Manual steps required (do these next)

Everything below is code-complete and live-verified. These are the only things that need a human with the right permissions — I couldn't do any of them from this environment.

### 1. Deploy the Firestore composite indexes + updated security rules

Still not deployed as of this round (re-confirmed with a live query — same permission wall as before: `firebase` CLI auth expired, needs an interactive browser I don't have; `gcloud firestore indexes composite create` gives `PERMISSION_DENIED`, the service account only has data read/write, not index-management IAM). One of the 3 index definitions in `firestore.indexes.json` was itself buggy earlier in this project and has since been corrected (it had `status` as an unnecessary middle field that could never match the actual query shape) — the file is correct now, it just still needs to actually deploy.

**Grew this round**: the Phase 1 engagement build (claps + responses, see `docs/00-product-decisions.md`'s feature table) added a 4th composite index (`responses`: `status` + `created_at`) and new `claps`/`responses` rule blocks nested under `blog_posts/{slug}` in `firestore.rules`. Live-verified locally that both degrade safely in the meantime — `listVisibleResponses()` logs `[blog-data] Firestore composite index not ready yet` and falls back to an empty list (same `safeQuery()` pattern as every other query here) rather than erroring the page, and `getClapTotal()` (an Admin SDK sum() aggregation, not rules-gated) correctly returns 0. The one thing that does NOT degrade gracefully: a signed-in reader clicking the clap button hits `FirebaseError: Missing or insufficient permissions` (confirmed live in this round) because `claps` is a **direct client write**, unlike everything else — it has no server-mediated fallback, so it's fully broken (not degraded) until this same deploy runs.

**What you need to do**, from `/Users/shubhamchhangani/Work/analyst-client-v20-standalone`:
```bash
firebase login --reauth
firebase deploy --only firestore:indexes,firestore:rules
```
Hub pages (`/ticker/[symbol]`, `/sector/[slug]`, `/author/[slug]`) will keep gracefully returning empty results (not erroring) until this runs — same for the new `view_dedup`/`rate_limits` rules below. Index builds take a few minutes after deploying.

### 2. Set a Firestore TTL policy on `view_dedup.expires_at`

New this round: view-counter dedup records (`view_dedup/{hmac}`) need automatic expiry so the collection doesn't grow forever — that's what the `expires_at` field on each doc is for, but Firestore TTL policies have to be turned on per-collection separately from the code, and I hit the same `PERMISSION_DENIED` wall trying to set this myself:
```bash
gcloud firestore fields ttls update expires_at --collection-group=view_dedup --enable-ttl --project=analystauth
```
Until this runs, dedup records just accumulate rather than auto-expiring — the dedup logic itself still works correctly either way, this only affects storage cleanup.

### 3. Set `VIEW_DEDUP_HMAC_SECRET` in production

New env var this round, used to HMAC the view-counter dedup key so it's not reversible back to a visitor's real IP even with Firestore read access (see `src/lib/view-dedup.ts`). A real value is already set in `.env.local` for local dev — production (Firebase App Hosting) needs its **own** secret set via its env config, not the same one, and not committed anywhere. Generate one with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Sign in as Varun and complete his author profile

Visit the blog, sign in with Varun's Bright Analyst account, then go to `/me` and save his profile (name/title/bio are already known — Varun Vajpayee, CFA, Founder, Bright Analyst, New Jersey — just needs to actually be entered once through the real form). Once that exists, copy his Firebase `uid` into `marketing-engine/.env` as `BLOG_DEFAULT_AUTHOR_UID=<his uid>` and restart marketing-engine. Until then, house (AI-generated) posts show a generic "Bright Analyst Research" byline instead of his real one — harmless, just not final.

### Not urgent, no action needed yet

- **Logo file** for image watermarking — drop it at `marketing-engine/app/shared/assets/logo.png` whenever you have one; nothing else changes.
- **"Bright Analyst Score" scorecard** — deliberately not built, needs a real methodology decided together first.
- **Two posts titled "test-title" / "another-test-title"** exist in `blog_posts` — these don't match any test pattern I created, so I left them alone rather than guessing whether they're your own manual testing or something to keep. Delete them yourself if they were just testing.

---

## What this is

The public blog at brightanalyst.blog — now a real multi-author publishing platform, not just a read-only mirror of AI-generated content. Two content sources write to the same `blog_posts` Firestore collection:
- **House content**: generated in `bright-analyst-internal`, published by `marketing-engine`'s `publishers/blog.py` (Admin SDK, server-mediated).
- **Community content**: any signed-in Bright Analyst account (same `analystauth` Firebase project — no separate signup) writes/edits/deletes their own posts directly through this app's own `/api/posts/*` route handlers.

## Stack

Next.js (App Router, SSR + ISR) + TypeScript + Tailwind v4 + `@tailwindcss/typography` + Chart.js (+ `chartjs-plugin-annotation` for drawdown shading) + `firebase-admin` (server-side Firestore) + client-side `firebase` (Auth) + shadcn/ui on **Base UI** (not Radix) + Tiptap (post editor) + `isomorphic-dompurify` (server-side HTML sanitization for user-submitted content).

## Setup

```bash
npm install
cp /Users/shubhamchhangani/Work/marketing-engine/secrets/firebase-service-account.json secrets/   # or from report-engine's secrets/ dir
cp .env.local.example .env.local          # already points at the shared analystauth Firebase project
npm run dev -- --port 3002
```

## Commands

```bash
npm run dev -- --port 3002   # local dev, SSR + hot reload
npm run build                 # verify SSG + ISR routes compile correctly — this WILL hit live Firestore
npm run lint                  # eslint
npm run start                 # serve the production build locally
```

## Environment variables

| Var | Notes |
|---|---|
| `GOOGLE_APPLICATION_CREDENTIALS` | **Local dev only** — path to the Firebase service-account JSON (Admin SDK, server-side reads/writes). Not needed in production; App Hosting's Cloud Run service account provides Application Default Credentials automatically. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` / `_AUTH_DOMAIN` / `_PROJECT_ID` / `_STORAGE_BUCKET` / `_MESSAGING_SENDER_ID` / `_APP_ID` | Public web-client Firebase config (Auth, client-side) — byte-identical to `bright-analyst-internal`'s and the main Angular app's, same `analystauth` project. Not secrets (restricted via Firebase Auth authorized domains + Firestore rules), safe to commit to `.env.local.example`. |
| `VIEW_DEDUP_HMAC_SECRET` | **Real secret.** Keys the view-counter dedup HMAC (`src/lib/view-dedup.ts`) — local dev value only, production sets its own via App Hosting env config. |
| `NEXT_PUBLIC_ALGOLIA_APP_ID` / `NEXT_PUBLIC_ALGOLIA_INDEX_NAME` | `/search` (`01-frontend-design-doc.md` §8). Genuinely public, safe to commit real values. |
| `NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY` | **Not the raw Search-Only key** — a SECURED key derived from it (`scripts/generate-secured-search-key.mjs`), with `status:published` baked in as an unoverridable filter. The Firestore→Algolia sync extension has no way to exclude drafts from being indexed (confirmed live 2026-08-07), so this secured key is the actual thing keeping drafts out of public search results, not just a nice-to-have. Safe to expose client-side — that's the whole point of a secured key. |
| `ALGOLIA_SEARCH_KEY_PARENT` | **Real secret**, despite being "just" a Search-Only key — the raw key `NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY` is derived from. Must never reach the browser: anyone holding this directly could bypass the secured key's filter entirely by using the parent instead. Only used by `scripts/generate-secured-search-key.mjs`. |
| `ALGOLIA_ADMIN_API_KEY` | **Real secret** — a scoped key (`addObject`/`deleteObject`/`listIndexes`/`deleteIndex`/`editSettings`/`settings`), not the account's true Admin key. Used server-side only, by the Firestore→Algolia sync extension's own Secret Manager config and `scripts/backfill-algolia.mjs`. Never sent to the browser, never committed. |

## Routes

```
/                    Homepage — Latest, revalidate = 60s
/trending            Hot-score ranked view (see "Ranking" below)
/[slug]              Article detail — house or community, real dynamic route
/ticker/[symbol]     Ticker hub page — every post mentioning that entity
/sector/[slug]       Sector hub page
/author/[slug]       Public author bio + their posts
/write               New post (auth-gated)
/write/[slug]        Edit an existing post you own (auth-gated)
/me                  Your author profile + your posts (drafts included)
/api/posts           POST — create
/api/posts/[slug]    GET/PATCH/DELETE — read/edit/soft-delete (ownership-checked)
/api/posts/[slug]/view   POST — view counter, deliberately outside ISR caching
/api/authors/me      GET/POST — your public author profile
/sitemap.xml
/robots.txt
```

## Data flow

**House content**: `marketing-engine`'s `publishers/blog.py` writes to `blog_posts/{slug}` via Admin SDK. **Community content**: the browser calls this app's own `/api/posts/*` route handlers with a Firebase ID token; those handlers verify the token server-side, check ownership, sanitize HTML, and write via Admin SDK — the browser never touches Firestore directly for writes, for either content source. Reads (`src/lib/blog-data.ts`) are always plain server-side Firestore queries.

`blog_posts` fields worth knowing: `source` (`"ai_pipeline" | "user_submitted"`), `status` (`"draft" | "published" | "deleted"` — deletion is soft, permalinks never break), `owner_uid` (who may mutate — null for house content), `author_uid` (whose byline shows — resolved live against `blog_authors/{uid}`, never denormalized), `date_modified` (separate from `published_at`, which never changes after first publish).

## Ranking

`/trending` sorts by `hot_score = log10(view_count+1) / (age_hours+2)^1.5`, computed at read time over a bounded recent window — not a stored/scheduled value. The view-counter **write** (`/api/posts/[slug]/view`) is a deliberately separate, uncached route hit by a client-side `<ViewTracker>` on page mount — if it lived inside the ISR-cached page render instead, it would only fire once per 60-second revalidate window, not once per real visitor.

## Gotchas — read before touching this repo

- **Base UI's `<Button>` needs `nativeButton={false}` whenever it renders as something other than a real `<button>`** (e.g. `render={<Link .../>}`) — otherwise it logs a console error about losing native button semantics. Base UI also uses `render={<Component/>}` for polymorphism, not Radix's `asChild`.
- **All writes are server-mediated — never add a client-side Firestore write for `blog_posts`/`blog_authors`.** Authorization (ownership, source checks, rate limiting, HTML sanitization) lives in the route handlers under `src/app/api/`, not in Firestore rules (which just block all direct writes). If you add a new mutation, it needs its own route handler following the same pattern as `src/app/api/posts/[slug]/route.ts`.
- **`to_html()` on the marketing-engine side no longer emits `<h1>`/subheadline** — this page renders both itself. Don't reintroduce them in the article body or they'll duplicate again (this was a real bug, fixed 2026-08-06).
- **Price-history charts must use split-adjusted data.** If you add a new chart component that reads raw price series, sort by date explicitly and prefer `adj_close`-derived values.
- **Never `git init` / commit / push in this repo.** No remote exists yet.
- **Firestore doc creation where uniqueness matters must use `.create()`, never `.set()`.** `.set()` silently overwrites; `.create()` throws `ALREADY_EXISTS` (code `6`) if the doc exists, which is the actual atomicity guarantee — see `app/api/posts/route.ts`'s slug-collision retry loop for the pattern (a cheap pre-filter to pick a likely-free candidate, then `.create()` as the real correctness check, retried a bounded number of times on collision).
- **Route handlers log unexpected errors centrally, not per-call-site.** `authErrorResponse(err, "METHOD /path")` in `src/lib/server-auth.ts` logs anything that isn't an expected 4xx `AuthError` (missing token, not owned, not found, bad input, rate-limited) — those are normal control flow, not bugs, and stay silent. Pass a `context` string identifying the route so logs are traceable; don't add your own `console.error` at the catch site, it'll double-log.
- **Any new engagement signal that feeds ranking needs the same abuse-resistance treatment as `view_count`.** See `src/lib/view-dedup.ts` — bot User-Agent filtering plus an HMAC(secret, ip+identifier+day) dedup key (never a bare hash — a plain hash of an IPv4 address is trivially reversible). If you add e.g. a "like" feature, don't just increment a counter on request.

## Deploying (not yet done)

Deploys via **Firebase App Hosting** — not the static Hosting target `bright-analyst-internal` uses, since this app needs real SSR/ISR. Requires:

1. The **Blaze** (pay-as-you-go) plan on the `analystauth` Firebase project.
2. A GitHub repo connected via `firebase apphosting:backends:create` — App Hosting deploys are GitHub-push-triggered. Blocked on the Bitbucket/GitHub repo the manager sets up.
3. The Firestore indexes/rules deploy from the top of this file — needs to happen regardless of where the app itself is hosted, since it's a Firestore-project-level change, not an app-level one.

Once a backend exists, connect the `brightanalyst.blog` custom domain via the Firebase Console.

## Status

Fully built and live-verified as of 2026-08-06: the multi-author publishing platform (auth, profiles, post CRUD, ranking) and all the SEO/design work (ticker/sector hub pages, ticker auto-linking, JSON-LD, chart signature system, typography) are done and tested — including real security testing (auth/ownership/XSS/rate-limit checks) via a minted Firebase token against the live API. A follow-up round (same day) reviewed this codebase against Medium.com's own documented engineering history and closed 5 more findings: a real slug-collision race condition (now uses `.create()` + bounded retry, verified live), server-side error logging (centralized, verified live), view-counter abuse resistance (bot filtering + HMAC-based IP+day dedup, verified live), a PATCH input-validation gap, and a half-finished CSS design-token migration. Not yet deployed anywhere — blocked on the Blaze plan + GitHub connection, and separately on the Firestore indexes/rules/TTL-policy deploys at the top of this file.
