# Product & architecture decisions — locked

This doc records the foundational decisions behind `01-frontend-design-doc.md`,
`02-database-design-doc.md`, and `03-backend-architecture-design-doc.md`. It exists so
nobody (human or AI) has to re-litigate these in a future session — if you're about to
propose an architecture that contradicts something here, either it's a mistake or this
doc is stale and needs a deliberate update, not a silent drift.

**Read order**: this doc first, then the frontend/database/backend docs, which all
assume the decisions below without re-explaining them.

## What this is

Bright Analyst is evolving `bright-analyst-blog` from a working publishing platform
(house AI content + open community posting, already live-verified per `MANUAL.md`)
into a purpose-built reading-and-writing platform for financial analysis — inspired by
Medium's mechanics (claps, highlights, responses, follows, publications, reading lists,
stats) but not a reskin of it. Every feature below is filtered through "does this serve
a reader or writer of ticker/sector/market analysis," not "does Medium have this."

## The 12 decisions

### 1. Product scope: standalone public product

`brightanalyst.blog` remains its own product, separate from the Angular SaaS
(`analyst-client-v20-standalone`). It shares **only** the Firebase Auth project
(`analystauth`) — same sign-in, no SSO deep-link into the SaaS shell, no per-client
white-labeling of the blog itself.

**Why:** Keeps the blog's audience (readers who may never become SaaS customers) and
release cadence decoupled from the SaaS's white-label/entitlement complexity.
**How to apply:** Never gate a blog feature on `customers/{uid}` SaaS plan data. The
blog's identity system (`blog_authors/{uid}`) is authoritative for everything
blog-side. If a future white-label version of this platform is built for SaaS client
firms, treat it as a new, explicitly multi-tenant effort — don't retrofit tenancy onto
this schema opportunistically.

### 2. Monetization: fully free, open — no paywall

No membership paywall, no metered access, no tie-in to SaaS subscription tiers, for the
foreseeable future. Content is a lead-gen/SEO/authority surface for the core SaaS, not
its own revenue line.

**Why:** Avoids building an entitlement system twice (the SaaS already has one) and
keeps the content fully crawlable/shareable, which is what the SEO strategy in the
frontend doc depends on.
**How to apply:** Nothing in the database or backend docs should assume a "can this
reader see this content" check beyond `status == published` / draft-ownership. If
monetization is revisited later, model it as a new, additive `visibility` tier (see
§13 of the database doc) rather than retrofitting auth checks throughout.

### 3. Authorship: two tiers — open posting + curated Publications

Any signed-in, email-verified account may still write and publish to their own profile
(unchanged from today). New: a **Publications** layer (`publications/{pubId}`) — a
named, branded collection of posts with one or more editors, an editorial submission
queue, and its own hub page — reserved for vetted professional analysts, similar to how
Medium's own publications (e.g. "Data Science Collective") work.

**Why:** Preserves the low-friction open posting that already works today, while giving
serious/professional research a more credible, curated presentation than "just another
user post."
**How to apply:** A post can exist with `publication_id: null` (personal post, today's
model, unchanged) or `publication_id` set (went through a Publication's submission
queue — see database doc §6). Publications are additive, not a replacement authorship
model.

### 4. Backend middle layer: hybrid — Next.js API routes + async Cloud Functions

Keep the existing pattern (Next.js Route Handlers under `src/app/api/`, Admin SDK,
server-mediated writes, `allow write: if false` in Firestore rules) for synchronous
request/response mutations. Add Cloud Functions (2nd gen, Node.js/TypeScript — same
language as the rest of this repo) for genuinely asynchronous fan-out work: follower
feed generation, notification fan-out, the author-bio-cache refresh, and the email
digest.

**Why:** The existing synchronous pattern is proven and simple; fan-out work (one write
→ N downstream writes) is a fundamentally different shape that doesn't belong in a
request/response handler, and trying to force it there either times out or drops work
on retry.
**How to apply:** See `03-backend-architecture-design-doc.md` for the specific trigger
list. Default to Next.js route handlers; only reach for a Cloud Function when a single
user action needs to fan out to other users' data.

### 5. Search: Algolia via the official Firestore extension

`firestore-algolia-search` (or equivalent) auto-syncs `blog_posts` → an Algolia index
on every write. No custom sync code.

**Why:** Firestore has no native full-text search or relevance ranking; Algolia's
Firestore extension is a managed, zero-maintenance sync path that fits the existing
"Admin-SDK-writes-trigger-everything" model without adding a service to operate.
**How to apply:** See `01-frontend-design-doc.md` §8 (search UX) and
`02-database-design-doc.md` §11 (search sync) for the exact fields synced and the index
schema. Algolia is the system of record for *search relevance*, never for *content* —
Firestore stays the source of truth.

### 6. Notifications: in-app (real-time) + email digest

The bell icon updates live via a Firestore `onSnapshot` listener on
`blog_authors/{uid}/notifications`. A separate scheduled Cloud Function sends a
daily/weekly digest email (claps, responses, new followers) via an async worker. No
transactional "someone just responded" emails, no push notifications, in v1.

**Why:** Digest emails are what actually drives return visits (per Medium's own
engineering history — see `reference_medium_system_design` memory); transactional
emails and push are meaningfully more infrastructure for questionable v1 payoff.
**How to apply:** Build the notifications subcollection and digest worker per
`03-backend-architecture-design-doc.md` §4. Leave a clean seam to add transactional
email or PWA push later — don't block on it, don't build it now.

### 7. Engagement: full Medium parity

Claps (1–50 per reader per post), inline highlight-to-comment, threaded responses,
reposts, mute/report, reading lists/bookmarks — all in scope, matching every
interaction shown in the reference screenshots.

**Why:** Explicit choice over a leaner MVP — the richness of the interaction model is
part of what makes reading/writing feel alive, and finance readers annotating a
specific number or claim (highlight-to-comment) is genuinely more useful here than on a
generic blog.
**How to apply:** All of these are modeled in `02-database-design-doc.md` §5–8. "Full
parity" describes the **data model and interaction surface**, not necessarily what
ships in the very first release — see the v1-vs-backlog table below for sequencing.

### 8. Compliance: structured guardrails

Every post requires an explicit disclaimer acknowledgement at publish time. Posts
carry a required `disclosure` object (tickers discussed, conflict-of-interest
statement). Publications have an editorial review queue posts must pass through before
going live under that Publication's name. No automated buy/sell-language scanning, no
full audit log/retraction workflow (that's the "heavy compliance" tier, explicitly not
chosen).

**Why:** This is investment-adjacent content at open-publishing scale — a bare footer
disclaimer (today's state) doesn't hold up once strangers, not just the internal team,
are publishing under the Bright Analyst brand.
**How to apply:** `disclosure` is a required field on `blog_posts` going forward (see
database doc §3). The Publications submission queue enforces the review step; personal
(non-Publication) posts do not require review, only the disclosure fields. Don't
over-build — this is deliberately not a compliance/legal product.

### 9. Mobile: installable PWA

Manifest + service worker, add-to-home-screen, offline caching of saved/read articles.
No push notifications in v1 (see §6), but the service worker groundwork makes adding
push later a config change, not a rebuild.

**Why:** Real value for finance readers checking research away from a desktop; matches
the "mobile-first" emphasis in the design brief without committing to a native app.
**How to apply:** See `01-frontend-design-doc.md` §7. Native app (React Native/Flutter)
is explicitly out of scope for now; the API layer should stay reusable by one later
without being designed around it today (avoid tightly coupling data-fetching to React
Server Components in ways a future native client couldn't call).

### 10. Media & embeds: charts + images + tables + code blocks (no third-party embeds yet)

The editor supports the existing Chart.js components (price history, drawdown,
comparison, equity curve — already built) as first-class embeddable blocks, standard
image upload, data tables, and code blocks. TradingView widgets, YouTube, X/Twitter
embeds, and PDF attachments are explicitly deferred.

**Why:** Charts-as-embeds is a real differentiator no generic Medium clone has, and
tables/code cover the two most common finance-writing needs (holdings comparisons,
quant/algo snippets) without opening up the sanitization surface of arbitrary
third-party iframes.
**How to apply:** See `01-frontend-design-doc.md` §5 (editor architecture) and the
updated `sanitize-html.ts` allowlist in the backend doc §5. Third-party embeds are a
backlog item, not a "never."

### 11. Team: solo for now, built to scale later

One person (with Claude Code doing most implementation) builds this. Every doc biases
toward the simplest architecture that actually works — fewer services, defer anything
not needed for launch — but explicitly calls out where the design would need to change
if the team grows (see each doc's "scaling triggers" notes).

**Why:** Matches how `bright-analyst-blog` itself was already built and is genuinely
the right call for the constraint that actually exists.
**How to apply:** When two approaches are otherwise comparable, prefer the one with
fewer moving pieces to operate solo (e.g., Firestore-native counters over a dedicated
analytics service; the Algolia extension over a hand-rolled sync function). Don't
pre-build multi-person workflow tooling (e.g., no need for a heavyweight PR-review
process or a dedicated moderation team UI beyond a simple queue).

### 12. Creator analytics: basic Firestore counters + GA4/PostHog for depth

Firestore holds simple denormalized counters (`view_count`, `clap_count`,
`response_count`, `bookmark_count`) per post — cheap, already half-built (`view_count`
exists today). Deeper analytics (read-through rate, referrer sources, repeat-reader
tracking) come from GA4 or PostHog, not custom Firestore instrumentation.

**Why:** Read-ratio/referrer/fan tracking is a real analytics product problem that
existing tools solve well; building it in Firestore would mean owning a second
analytics pipeline for marginal benefit.
**How to apply:** See `03-backend-architecture-design-doc.md` §7. The `/me` dashboard
shows Firestore-backed counts; anything beyond that links out to (or embeds a
lightweight view from) GA4/PostHog rather than being built as new Firestore
aggregation.

## Feature inventory: v1 vs. backlog

Full Medium parity (decision #7) describes the *ceiling*, not the first release. This
is the suggested sequencing — revise it as a living checklist, not the other docs.

| Feature | v1 | Fast-follow | Backlog |
|---|---|---|---|
| Open posting (current) | ✅ | | |
| Publications + submission queue | ✅ | | |
| Claps (multi-clap 1–50) | ✅ | | |
| Threaded responses (flat + 1 level nested) | ✅ | | |
| Follow authors/publications | ✅ | | |
| Personalized "Following" feed (fan-out) | ✅ | | |
| Bookmarks / reading lists | ✅ | | |
| Notifications (in-app, real-time) | ✅ | | |
| Email digest | ✅ | | |
| Algolia search | ✅ | | |
| PWA install + offline reading | ✅ | | |
| Disclosure fields + Publication review queue | ✅ | | |
| Charts/images/tables/code in editor | ✅ | | |
| Inline highlight-to-comment | | ✅ | |
| Reposts (share to your followers) | | ✅ | |
| Mute author/publication/topic | | ✅ | |
| Report post/response (moderation queue) | | ✅ | |
| Topic taxonomy + topic-follow | | ✅ | |
| "Top highlight" aggregation | | | 🔜 |
| Transactional (immediate) emails | | | 🔜 |
| Push notifications | | | 🔜 |
| Third-party embeds (TradingView/YouTube/X) | | | 🔜 |
| Metered/membership paywall | | | 🔜 (only if §2 is revisited) |
| Native mobile app | | | 🔜 |
| White-label per-client instance | | | 🔜 (only if §1 is revisited) |

## Existing conventions these decisions build on

Grounded in the live codebase (`MANUAL.md`, `src/lib/*`) — the other docs assume these
without re-explaining them:

- **Server-mediated writes only.** `blog_posts`/`blog_authors` (and every new
  collection that holds free-text/HTML or an authorization decision) are
  `allow write: if false` in Firestore rules; the actual write happens via Admin SDK in
  a Next.js route handler that independently re-verifies the caller's ID token,
  ownership, and input. New collections follow the same rule unless they're simple,
  self-scoped, bounded actions (see database doc §9 for exactly which ones get direct
  rules-validated client writes instead).
- **`.create()`, never `.set()`, wherever uniqueness matters** — see `slug.ts`'s
  pre-filter + atomic-collision-retry pattern.
- **Abuse-resistant counters use HMAC dedup keys, never bare hashes** — see
  `view-dedup.ts`. Any new anonymous engagement signal follows this; authenticated
  per-user actions (claps, follows) don't need it since the uid itself is the dedup key.
- **Fields are optional and defensively parsed**, never assumed present — every schema
  change is additive, matching `types.ts`'s existing comments about pre-schema
  documents.
- **snake_case field names** on Firestore documents that are (or extend) the
  `blog_posts`/`blog_authors` family, matching the existing convention (`owner_uid`,
  `published_at`, `expires_at`). Purely internal TS-only state docs (like
  `rate_limits`) may use camelCase, matching today's split.
- **The warm gold/cream editorial palette in `globals.css`** (`--primary: #8a6323`,
  serif headings via Source Serif 4, sans body via Geist) is the visual identity —
  deliberately distinct from the Angular SaaS's dark "fiscal.ai-style" theme (see
  `project_landing_page` memory). New components extend this palette; they don't
  introduce a new one.
