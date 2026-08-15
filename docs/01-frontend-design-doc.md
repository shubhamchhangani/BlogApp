# Frontend design doc — reading & writing platform

Assumes `00-product-decisions.md`. Covers information architecture, responsive/mobile-first
layout, the component and CSS system, the editor, PWA behavior, SEO, caching, search UX,
theming, the signed-out landing page, the topic system, and a visual-polish catalog (§13–16).
Stack facts below are read from the live repo, not aspirational.

## 0. Current stack (unchanged, extended not replaced)

- **Next.js 16, App Router, TypeScript, React 19** — SSR + ISR, deployed to Firebase App
  Hosting (Cloud Run under the hood).
- **Tailwind v4** (`@theme inline` token bridge in `globals.css`) + `@tailwindcss/typography`
  for the article-body `prose` styles.
- **shadcn/ui on Base UI** (not Radix) — `components.json` style `base-nova`. Base UI uses
  `render={<Component/>}` for polymorphism, not `asChild`; `<Button>` needs
  `nativeButton={false}` when rendering as a non-`<button>` element (e.g. a `<Link>`) — a
  real gotcha already documented in `MANUAL.md`, repeated here because every new interactive
  component (clap button, follow button, bookmark toggle) will hit it.
- **Fonts**: Geist Sans (body), Geist Mono (code), Source Serif 4 (headings/pull-quotes only).
- **Palette**: warm gold/cream editorial theme (`--primary: #8a6323`, `--surface: #f7f5f0`),
  light + `prefers-color-scheme: dark` variants already defined, `positive`/`negative` tokens
  for financial deltas. Deliberately distinct from the Angular SaaS's dark theme — see
  `00-product-decisions.md` §"Existing conventions."
- **Editor**: Tiptap (`@tiptap/react`, `@tiptap/starter-kit`), currently `h2`/`h3` headings
  only, output HTML sanitized server-side against an explicit allowlist that mirrors the
  editor's own configured node types.
- **Charts**: Chart.js + `chartjs-plugin-annotation`, four components already built
  (`price-history-chart`, `comparison-chart`, `drawdown-chart`, `equity-curve-chart`).

New work in this doc **extends** this stack. Do not introduce a second component
library, a second CSS methodology, or a second editor.

## 1. Design principles

1. **Editorial credibility over social-feed noise.** This is closer to a research
   journal with community energy than a general-interest blog. Claps and follows exist,
   but the reading experience (typography, whitespace, chart embeds) is the product —
   engagement chrome should never crowd the article body, especially on mobile.
2. **Numbers are first-class content, not attachments.** A price chart or a valuation
   table embedded in an article is not "media," it's part of the argument — it must
   render with the same priority/perf budget as the surrounding text, not lazy-load in
   late enough to cause layout shift while someone's reading.
3. **Mobile is not a shrunk desktop.** Given the PWA decision (§9), the mobile reading
   surface is a first-class target: offline-cached articles, a bottom-anchored primary
   action, thumb-reachable controls.
4. **One visual system, extended, never forked.** Every new surface (Publications, the
   editor's embed menu, notifications) reuses the existing token set and Base UI
   component primitives.
5. **Craft is a first-class requirement, not polish tacked on at the end.** Medium's own
   production quality (typography rhythm, micro-interactions, illustration, the
   restraint of its signed-out landing page) is the explicit visual bar — see §13–16.
   That doesn't mean copying it: the goal is a distinct, finance-native identity that
   reads as equally considered, using the warm gold/serif system already established
   here rather than Medium's own palette.

## 2. Information architecture — full route table

Routes marked **(new)** don't exist yet; unmarked routes are live today.

| Route | Purpose | Rendering | Auth |
|---|---|---|---|
| `/` | **Changing meaning** — signed-out marketing landing page (see §14), not the feed. Today's unconditional Latest-feed-at-`/` behavior moves to `/latest`. | ISR, `revalidate=60` (public shell) + client auth check that redirects signed-in visitors to `/latest` | Public |
| `/latest` **(renamed from `/`)** | Latest feed — exactly today's `/` behavior, unchanged, just moved | ISR, `revalidate=60` | Public |
| `/trending` | Hot-score ranked feed | ISR, `revalidate=60` | Public |
| `/following` **(new)** | Personalized feed from followed authors/publications/topics (fan-out read, see database doc §7) | SSR (per-user) | Signed-in |
| `/search` **(new)** | Algolia-powered search results + facets (ticker/sector/topic/author) | Client-rendered (InstantSearch) | Public |
| `/[slug]` | Article detail | ISR/SSG + on-demand revalidate on edit | Public (drafts: owner-only) |
| `/ticker/[symbol]` | Ticker hub — every post mentioning that entity | ISR | Public |
| `/sector/[slug]` | Sector hub | ISR | Public |
| `/author/[slug]` | Public author profile: Home / Reposts / Activity / About tabs (mirrors the reference screenshots' profile structure) | ISR | Public |
| `/publication/[slug]` **(new)** | Publication hub — branded header, editor list, its posts | ISR | Public |
| `/publication/[slug]/submissions` **(new)** | Editorial review queue (pending/approved/rejected) | SSR | Publication editors only |
| `/topics/[topic]` **(new)** | Topic hub (e.g. `/topics/dividend-investing`) — "Curated in [Topic]" strip + latest, see §15 | ISR | Public |
| `/write` | New post | Client (editor) | Signed-in |
| `/write/[slug]` | Edit own post | Client (editor) | Owner only |
| `/me` | Dashboard: Drafts / Published / Scheduled / Unlisted tabs + basic stats | SSR | Signed-in |
| `/me/stats` **(new)** | Per-post + aggregate counters (views/claps/responses); links out to GA4/PostHog for deeper analytics | SSR | Signed-in |
| `/library` **(new)** | Reading Lists / Saved (bookmarks) / Highlights / Reading History / Responses — tabbed, mirrors the reference screenshots' Library structure | SSR | Signed-in |
| `/library/lists/[listId]` **(new)** | A single named reading list, shareable if public | SSR/ISR (public lists), SSR (private) | Owner (private) / Public (if list is public) |
| `/notifications` **(new)** | Full notification history (bell icon is the live-updating summary, this is the full list) | Client (real-time listener) | Signed-in |
| `/settings` **(new)** | Account / Publishing / Privacy / Notifications / Security tabs | SSR | Signed-in |
| `/onboarding` **(new)** | First-login topic picker (drives `/following` and recommendations from day one) | Client | Signed-in, first login only |
| `/api/*` | Route handlers (existing + new, see backend doc) | N/A | Varies |
| `/sitemap.xml`, `/robots.txt` | Existing | Static/ISR | Public |
| `/manifest.json` **(new)** | PWA manifest | Static | Public |

Notably **not** building: a `/for-you` vs `/following` split like Medium's two-tab home
(For You / Featured) — with a single-writer-pool platform at this scale, `/` (chronological
latest) and `/trending` (hot-score) already cover "what's new" and "what's good"; a
personalization-driven "For You" ranking is a `🔜` backlog item once there's enough
engagement signal to make it better than chronological, not before.

## 3. Responsive system — mobile-first, three breakpoints

Tailwind v4 defaults (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`) stay as-is; the
layout **grid** collapses to three effective states:

| State | Width | Layout |
|---|---|---|
| **Mobile** (default, no prefix) | < 768px | Single column. Header collapses to: logo + hamburger (nav drawer) + avatar/sign-in. Sidebar content (Staff Picks, Who to Follow, topic chips) moves *below* the feed, not hidden — reference screenshots show Medium doing this correctly (the right rail becomes a stacked section after the feed on mobile, not a lost feature). Primary action (Write, or a post's clap button) is bottom-anchored within thumb reach. |
| **Tablet** (`md:`, 768–1024px) | Two column: content (~65%) + a narrower right rail. Nav becomes a visible horizontal row, no hamburger. |
| **Desktop** (`lg:` and up) | Three column on pages that need it (home feed: nav-adjacent content + right rail); article detail stays a **constrained single reading column** (`max-w-3xl`, unchanged from today) even on ultra-wide screens — matching the reference screenshots' article pages, which never let body text stretch edge-to-edge regardless of viewport. |

**Mobile-first build order for every new component**: write the unprefixed (mobile)
Tailwind classes first, then layer `md:`/`lg:` overrides — not the reverse. This matches
`header-nav.tsx`'s existing pattern (`hidden sm:flex` for the desktop-only nav row).

### Article reading surface specifics (all breakpoints)

- Body copy: Geist Sans via `prose` (typography plugin), `max-w-3xl`, unchanged.
- Chart embeds: full-bleed within the reading column (never wider than body text) on
  mobile; may use a `not-prose` wrapper for horizontal-scroll tables (financial
  comparison tables are often wider than 3-4 columns — the container scrolls, the page
  never does, matching the Artifact/embed rule of never letting the page itself scroll
  horizontally).
- The clap button, bookmark, and share actions: a sticky bottom bar on mobile (thumb
  zone), a left-margin sticky rail on desktop — this is a deliberate divergence *from*
  Medium (which keeps its clap/bookmark/share row inline at the top and bottom of the
  article body on all breakpoints) because a persistent action bar is more mobile-native
  than Medium's approach and costs nothing on desktop where the left margin is otherwise
  empty.

## 4. Component architecture

Extends the existing `src/components/ui/*` (shadcn-on-Base-UI) set. New components,
grouped by feature:

**Engagement**
- `ClapButton` — handles the multi-clap gesture (repeated click/tap up to the 50 cap),
  optimistic local increment, debounced batched write (see database doc §5 — this is
  the one place a rapid-fire UI genuinely needs client-side debouncing before it ever
  hits Firestore).
- `BookmarkToggle`, `FollowButton` — simple optimistic toggle, direct rules-validated
  Firestore write (no route handler round-trip — see database doc §9 for which
  mutations qualify for this).
- `ResponseThread`, `ResponseComposer` — flat + one-level-nested threaded comments
  ("Hide replies" collapse, matching the reference screenshots).
- `HighlightPopover` — text-selection-triggered popover (Highlight / Comment / Share
  actions), fast-follow per the feature table in `00-product-decisions.md`.

**Editorial**
- `PublicationBadge`, `PublicationCard`, `SubmissionQueueTable` — Publications and their
  review workflow.
- `DisclosureFields` — the required tickers-discussed + conflict-of-interest form
  section in the editor, and its read-only rendered form on the published article.
- `DisclaimerAcknowledgement` — the publish-time checkbox gate.

**Editor** (see §5)
- `EditorToolbar`, `SlashMenu`, `ChartEmbedBlock`, `TableBlock`, `CodeBlock`,
  `TickerMentionNode`.

**Navigation & chrome**
- `NotificationBell` (live badge count via `onSnapshot`), `NotificationList`.
- `SearchBar` / `SearchResultsPanel` (Algolia InstantSearch React).
- `MobileNavDrawer` (hamburger target on mobile).
- `WhoToFollowCard`, `TopicChipRow` — right-rail content, reflowed below the feed on
  mobile per §3.

All new interactive components: use Base UI's `render={<X/>}` polymorphism, remember
`nativeButton={false}` where relevant, and pull colors exclusively from the CSS custom
properties in `globals.css` — no new hex literals in component files.

## 5. Editor architecture

Extend the existing Tiptap `StarterKit` configuration (`post-editor.tsx`) with:

- `@tiptap/extension-table` (+ `table-row`/`table-cell`/`table-header`) — data tables.
- `@tiptap/extension-code-block-lowlight` (syntax highlighting for quant/algo snippets)
  — replaces the plain `codeBlock` StarterKit already includes once code blocks need
  language-aware highlighting; keep the plain one if that's overkill for v1.
- A **custom `ChartEmbed` node** (Tiptap custom node, not a generic iframe/HTML embed) —
  serializes as a data attribute referencing one of the four existing chart types +
  ticker/comparison config, rendered client-side by the same `chart-grid.tsx` component
  the house-content pipeline already uses. This is the single biggest editor investment
  and the platform's real differentiator — get this right before anything else in §5.
- A **custom `TickerMention` node** — typing `$AAPL` or picking from an autocomplete
  inserts a linked, styled ticker chip (reuses `link-tickers.ts`'s existing
  auto-linking logic, but as an explicit editor node instead of post-hoc HTML
  string-matching, giving the community-post path parity with what house content
  already gets).
- A **slash command menu** (`/`) as the primary way to insert a chart, table, code
  block, or image — mobile-friendly (no toolbar hunting), matches the reference
  screenshots' `+` insert-menu pattern next to the title field.

**Sanitization**: every new node type's HTML output must be added to
`sanitize-html.ts`'s `ALLOWED_TAGS`/`ALLOWED_ATTR` allowlist *before* the editor ships
it — the doc comment there ("what the editor can produce and what the server will
actually keep are the same set") is the invariant to preserve. Chart embeds are the one
exception: they don't round-trip as sanitized HTML at all — store them as structured
JSON in the post's `data`/`chart_requests` fields (already-existing `BlogPost` fields,
today only populated by the house pipeline) and render them from that structured data,
never from HTML string matching. This is safer (no HTML injection surface for a chart
embed) and is exactly how house content already works.

**Autosave**: debounce (matches the existing local-draft debounce pattern used
elsewhere in the org, see `project_landing_page`/graph-builder memory) → `PATCH
/api/posts/[slug]` with `status: "draft"`, not a new endpoint.

## 6. Data-fetching & state architecture

- **Default to React Server Components** for anything that's the same for every viewer
  (article body, ticker hub listings) — unchanged from today's pattern (`blog-data.ts`
  called directly from Server Components).
- **Client-side Firebase SDK** stays scoped to: Auth (already the case,
  `auth-context.tsx`), and the small set of real-time listeners that need live updates
  (notification bell badge, live clap count on the article the reader is currently
  viewing). Do **not** spread `onSnapshot` listeners across the whole app — each one is
  a standing connection; use them only where "must update without a refresh" is a real
  requirement, per the notification/engagement decisions in `00-product-decisions.md`.
- **RTK Query for client-side, post-hydration, signed-in-user-only data** (added
  2026-08-08, `src/lib/api/blog-api.ts`) — a deliberate, scoped exception to this
  section's original "no new data/state library" stance, added specifically to fix a
  confirmed real bug: `getMyAuthorProfile()`/`getMyPosts()` were each independently
  re-fetched by several client components with no shared cache (4 and 2 call sites
  respectively), plus an N+1 `getDoc` loop in `publication/[slug]/edit`'s editor list.
  RTK Query ships inside `@reduxjs/toolkit` — no separate TanStack Query/SWR/Apollo
  dependency was added, and the ban on those specifically remains in force. **Hard,
  non-negotiable boundary: RTK/RTK Query is never the source of truth for anything
  rendered via Server Components + ISR.** Every SEO-relevant route (`/[slug]`,
  `/latest`, `/trending`, `/topics/*`, `/ticker/*`, `/sector/*`, `/author/[slug]`,
  `/publication/*`) keeps fetching exactly as before — server-side, in RSC,
  ISR-cached — untouched by this change. The Redux `Provider` (`src/lib/store-provider.tsx`)
  is mounted in `src/app/layout.tsx` as a `"use client"` wrapper around already
  server-rendered `{children}`, which Next's children-as-slot pattern makes safe (see
  that file's own comment). `src/lib/api-client.ts`'s typed-fetch pattern remains in
  place, unchanged, for everything not migrated (post/response/publication CRUD,
  uploads) — this is additive, not a replacement.
- **Optimistic UI** for clap/bookmark/follow (instant visual feedback, reconciled
  against the server write) — these are exactly the interactions where latency would
  otherwise feel bad, and they're low-stakes enough (see database doc §9) to write
  directly from the client.

## 7. PWA architecture

- `manifest.json` (new) — name, icons (reuse brand mark), `theme_color`/`background_color`
  matching the light-mode `--surface`/`--primary` tokens, `display: standalone`.
- Service worker (Workbox via `next-pwa`, or a hand-rolled minimal SW — pick whichever
  has less ongoing maintenance burden for a solo builder; `next-pwa` is the pragmatic
  default) with two caching strategies:
  - **Cache-first** for explicitly bookmarked/saved articles — this is the actual "read
    offline" feature, driven by the reader tapping Save, not a blanket cache-everything
    policy.
  - **Stale-while-revalidate** for the shell (nav, fonts, static assets) so repeat
    visits feel instant even on slow mobile connections.
- **Not** caching the live feed (`/`, `/trending`) aggressively offline — those are
  meant to be fresh; showing a stale ranked feed offline would be actively misleading
  for financial content.
- No push notifications in v1 (decision #6) — but registering the service worker now
  means adding Web Push later is a config/permission-prompt addition, not new
  infrastructure.

## 8. Search UX

**`/search` itself shipped 2026-08-07** (`docs/04-backlog.md` has the full picture,
including the one still-pending piece — the Firestore→Algolia sync extension isn't
installed yet, so the index only reflects the last manual `scripts/backfill-algolia.mjs`
run, not live edits). What's built vs. what's still this section's original vision:

- ✅ Algolia InstantSearch powers `/search` — built on `react-instantsearch`'s HOOKS
  (`useSearchBox`/`useHits`/`useRefinementList`), not its pre-styled widgets, so results
  render with this app's own components (Badge, Input) instead of Algolia's default
  look.
- ✅ Facets: ticker/entity, topic, author, content type. **Not** sector or Publication —
  sector isn't a separate indexed field (content_type already distinguishes
  ticker/compare/sector/sector_compare posts), and Publications don't exist yet (Phase
  4).
- 🔜 **Not yet built**: the header `SearchBar` itself is a plain icon link to `/search`,
  not the inline-expand-on-desktop/full-screen-overlay-on-mobile typeahead described
  below — that's real, deliberately-deferred polish work, not an oversight. Also not
  built: search-as-you-type suggestions with inline highlighted snippets (Algolia
  supports this natively via its highlighting feature — the current `/search` page
  requires pressing into the page rather than getting live suggestions from the header
  itself).

Original vision, still accurate for what's left:

- Instant, typo-tolerant typeahead in the header `SearchBar` (desktop: inline expand;
  mobile: full-screen search overlay, matching the reference screenshots' mobile search
  pattern).
- Search-as-you-type suggestions show article title + author + a highlighted snippet
  (Algolia's own highlighting feature) — no custom snippet-generation code needed.

## 9. SEO strategy

**Updated 2026-08-15 — see `06-seo-research.md` for the full research (AI Mode/AI
Overviews findings, E-E-A-T/YMYL guidance, Core Web Vitals) and the complete gap→fix
table.** Extends the existing, already-solid foundation (`sitemap.ts`, `robots.ts`,
`json-ld.ts`, per-article `Article` schema, ticker/sector hub pages built specifically
for SEO surface area) rather than replacing it. Current state:

- **JSON-LD**: `Person` on author `/author/[slug]` pages — shipped, and now carries
  `url`/`image`/`sameAs` (from a new `BlogAuthor.social_links` field) plus a stable
  `@id` shared with the same Person node embedded in every one of that author's
  articles, so the same person resolves as the same entity across independently-
  crawled pages. `Organization` on `/publication/[slug]` — shipped, same `@id`/`sameAs`
  treatment via a new `Publication.website_url` field. `DiscussionForumPosting`/
  `Comment` schema for articles with responses is still genuinely future work, not
  built.
- **Topic hub pages** (`/topics/[topic]`) — shipped, not thin (real description +
  "Top writers"/"Curated" sections), now also has `BreadcrumbList` JSON-LD matching
  ticker/sector/article pages.
- **Ticker/sector hub pages** (`/ticker/[symbol]`, `/sector/[slug]`) were thin-content
  (heading + bare post list) until 06's pass — now render a factual, auto-generated
  summary sentence derived from already-fetched post data (no new data dependency).
- **Canonical URLs**: unchanged from the original decision — a Publication-curated
  post's canonical, indexed URL stays flat `/[slug]`, with the Publication referenced
  via schema + in-page byline rather than a nested URL shape. (See database doc §3 —
  `publication_id` is a reference field, not a URL segment.)
- **Breadcrumb structured data**: shipped on ticker/sector/topic/article pages, both
  as JSON-LD and (new) a visible `<BreadcrumbNav>` reusing the same trail data — not
  yet on publication/author hub pages.
- Sitemap generation (`sitemap.ts`) — unchanged generation strategy; still doesn't
  include Publications, which remains open.
- **Core Web Vitals / images**: `next/image` (previously unused app-wide) now covers
  the article hero (the page's LCP element, with real `alt` text instead of `alt=""`)
  and every fixed avatar/logo; article-body images get a lighter CLS-only fix
  (persisted dimensions + a render-time `aspect-ratio`), not full `next/image` — see
  `06-seo-research.md` §4 for why.
- **`/llms.txt`** — new, a markdown site overview for AI agents/crawlers alongside the
  existing `sitemap.ts`/`robots.ts`.

## 10. Caching & performance strategy

| Surface | Strategy | Notes |
|---|---|---|
| `/`, `/trending` | ISR, `revalidate=60` (unchanged) | Already correct — balances freshness against Cloud Run render cost. |
| `/[slug]` article | ISR/SSG, on-demand `revalidatePath` triggered from the `PATCH`/`DELETE` route handlers on edit/delete | Today likely relies on the default revalidate window; an explicit on-demand revalidate call means an author's edit shows up immediately instead of waiting up to a minute — worth adding now that editing is a first-class, frequent action (Publications editors will edit others' drafts). |
| `/ticker/[symbol]`, `/sector/[slug]`, `/topics/[topic]` | ISR, longer window (e.g. 5 min) | Lower write frequency per hub than the home feed. |
| `/author/[slug]`, `/publication/[slug]` | ISR, longer window | Same reasoning. |
| View counter (`/api/posts/[slug]/view`) | **Never** cached — already deliberately outside ISR for exactly the reason documented in `MANUAL.md` (a cached route only fires once per revalidate window, not once per visitor). Same rule applies to any new write-triggering endpoint (clap writes, response posts). | |
| Static assets, fonts | CDN-cached via Firebase App Hosting's Cloud Run + Cloud CDN edge | No app-level config needed beyond correct cache headers, which Next.js sets by default for `_next/static`. |
| Algolia search results | Client-side, Algolia's own CDN-backed infra | Not a Next.js caching concern. |
| PWA-cached articles | Explicit, reader-triggered cache-first (§7) | Not implicit/automatic. |

**Core Web Vitals targets** (informal, revisit once there's real traffic to measure):
LCP < 2.5s on the article page even with a chart embed above the fold (charts must not
block text render — render text immediately, hydrate/paint the chart canvas
progressively), CLS near-zero (chart embeds and images must reserve their aspect-ratio
box before content loads, standard `next/image`/explicit-dimensions discipline).

## 11. Accessibility

Target **WCAG 2.1 AA**, not a formal audit commitment given the solo-team constraint,
but a real bar for new components:

- Base UI's primitives (dialogs, dropdowns, tabs) already handle focus trapping/ARIA —
  use them rather than hand-rolling any new modal/menu.
- The editor's slash-menu and chart-embed picker must be fully keyboard-operable (this
  is where custom Tiptap nodes most commonly regress accessibility — test with
  keyboard-only navigation specifically when building §5).
- Clap button: since it's a repeated-tap gesture, ensure it's also operable via a single
  keyboard activation incrementing by one per press (not requiring rapid-fire physical
  taps as the only path to a multi-clap).
- Color: `positive`/`negative` tokens (already defined for financial deltas) must never
  be the *only* signal — pair with a `+`/`-` glyph or icon, not color alone.

## 12. Mobile-specific interaction patterns

Matching the reference screenshots' mobile-web behavior where it's genuinely good UX
for this content type:

- **Full-screen takeover** for search and the notification list on mobile (not a
  dropdown squeezed into a small viewport).
- **Bottom sheet** (not a centered modal) for the share menu and the "..." overflow
  menu (mute/report/hide) — thumb-reachable, matches native mobile conventions better
  than a desktop-style dropdown at the top of a tall screen.
- **Sticky bottom action bar** on the article page (clap / bookmark / share), as noted
  in §3 — the one deliberate divergence from Medium's own (desktop-first-feeling)
  inline action row.
- **Collapsed right rail reflows below the feed**, never hidden entirely (§3) — Staff
  Picks/Who to Follow/topics are real discovery surface, not chrome to cut on mobile.

## 13. Theming system — White, Black, Reading, System Default

Deliberately going beyond Medium's own light/dark binary — Medium doesn't have a
dedicated reading theme; this draws instead from long-form reading apps (Kindle,
Instapaper, Pocket) that do, because eye strain across long financial reads in
different lighting is a real, common complaint that a pure light/dark toggle doesn't
solve. Four themes, one token system (extends `globals.css`'s existing custom
properties — no parallel styling system):

| Theme | Background | Surface | Foreground | Primary | When |
|---|---|---|---|---|---|
| **White** | `#ffffff` | `#f7f5f0` | `#2a231b` | `#8a6323` | Today's existing light-mode tokens, unchanged — bright, clean, daytime-desktop default. |
| **Black** | `#0e0c0a` | `#1a1611` | `#f0ede4` | `#c99a4a` (brightened for contrast) | Deepens today's existing dark-mode tokens (`#171310`) toward true black for a crisper, more "OLED-friendly" night-reading feel, while staying warm-toned rather than a generic clinical gray — the site's identity shouldn't disappear just because it's dark. |
| **Reading** | `#f4ecd8` | `#ece2c8` | `#3b2f1f` | `#8a6323` (unchanged — already warm gold, fits natively) | New. A warm sepia/parchment palette purpose-built for extended article reading, plus a slightly larger default body size and increased line-height on the article prose styles specifically. Explicit opt-in only — never auto-selected. |
| **System Default** | resolves to White or Black | — | — | — | Follows OS `prefers-color-scheme`. Never resolves to Reading, which is a deliberate stylistic choice, not a light/dark preference. |

**Implementation**: wire up `next-themes` (already a dependency, not yet used in
`layout.tsx`) with a custom `themes={["white", "black", "reading", "system"]}` list
instead of its light/dark default, driving a `data-theme` attribute on `<html>`.
Replace the current `@media (prefers-color-scheme: dark)` block in `globals.css` with
explicit `:root[data-theme="black"]` / `:root[data-theme="reading"]` selectors (the
`system` value still resolves via the media query under the hood for White/Black only,
same as today). Persist via `next-themes`' own `localStorage` default — no
`blog_authors` field or account sync needed for v1 (matches the solo-team bias); syncing
theme preference to the account is a clean, additive fast-follow if requested later.

**UI**: a sun/moon/book icon button in the header (next to search/notifications),
opening a Base UI `DropdownMenu` (same primitive already used for the account menu in
`header-nav.tsx`) with all four options and a checked-state indicator on the active
one. Also surfaced as a persistent control in `/settings` under a new "Appearance" tab.
Theme changes animate via a CSS `transition` on the color custom properties themselves
(a few hundred ms) rather than an instant, jarring swap — skip the transition entirely
under `prefers-reduced-motion` (§11).

## 14. Landing page — signed-out marketing experience

Today, `/` shows the Latest feed unconditionally, regardless of auth state. Medium's
own `/` is conditional: signed-out visitors get a marketing page ("Human stories &
ideas," a hero illustration, "Start reading" CTA); signed-in visitors get their
personalized feed. Adopting that split here — genuinely new IA, not present today:

- **`/` becomes the signed-out landing page.** Today's Latest-feed logic moves to a new
  `/latest` route (see the updated route table in §2). Signed-in visitors hitting `/`
  are redirected client-side to `/latest` (a `useAuth()`-gated check on mount, same
  pattern `header-nav.tsx` already uses for its own signed-in/signed-out branching —
  accept the brief pre-hydration flash of the marketing page for a signed-in visitor as
  a reasonable tradeoff for keeping `/` itself simple, cacheable, and fully public for
  SEO, rather than making the root route auth-aware server-side).
- **Structure** (translating the reference screenshots' actual layout, not copying
  Medium's content):
  - Header: **updated 2026-08-07** — wordmark + Sign in when signed out on `/`
    (`minimalNav` in `header-nav.tsx`; the earlier "Our approach"/"Publications"/
    "Get started" idea was dropped as unneeded chrome — this app has no such
    pages), full Latest/Trending nav once signed in or on any other route. On `/`
    specifically the header starts **transparent, overlaid on the video hero**
    (sanity.io reference behavior) and flips to the theme's normal solid
    background + border the moment the reader scrolls even a little (a fixed
    ~24px `window.scrollY` threshold, not an IntersectionObserver tied to the
    hero's height — with the hero at a full 100svh, waiting for it to scroll
    fully out of view before going solid read as broken, not deliberate). The
    header is `position: fixed` on `/` (so it can overlay the hero with nothing
    reserving its space) and `position: sticky` on every other route (pinned
    while scrolling, always solid — there's no hero behind them to show
    through). `transform-gpu` is applied to work around a known iOS Safari
    fixed/sticky-element touch hit-testing bug.
  - Hero: a large Source Serif headline (2–4 words — candidates: "Sharper analysis,
    together." / "Where markets meet insight." / "Research worth reading."), one-line
    sans-serif subtext describing the platform, a primary "Start reading" CTA, and a
    secondary "Write your first analysis" link for visitors who came to publish, not
    read.
  - Hero visual: **updated 2026-08-07** — a full-bleed, muted, looping background
    video (AI-generated via Gemini/Veo, an abstract cinematic motif — molten-gold-ink
    or vintage-instrument styles, not literal stock-market footage, chosen specifically
    because AI video reliably botches legible text/numbers/UI) fills the entire hero
    section, which is sized to a full `min-h-svh` (100% of the small viewport height,
    not the earlier 80–85svh, which left a visible gap before the fold on both mobile
    and desktop). The header floats transparently on top of it rather than pushing it
    down. Headline/CTA text sits over a radial-vignette dark overlay (`.hero-overlay`
    in `globals.css` — a vignette rather than a flat gradient because the looping video
    swings between bright and dark frames, and a vignette holds contrast steady across
    the whole loop) plus its own text-shadow (`.hero-text-shadow`) for legibility
    against either extreme. The "together." accent word uses a fixed hero-only gold
    (`.hero-accent`, `#f6c453`) rather than the theme's `--primary`, since it must read
    consistently against the video regardless of the active site theme. One 16:9
    landscape master, `object-cover`-cropped consistently across mobile/tablet/desktop —
    no separate portrait export. The original CSS-only sparkline/candlestick
    illustration (`landing-hero-illustration.tsx`) didn't get thrown away — it's now the
    always-present base layer behind the video, so the hero still looks intentional
    before a video file exists, and it's the permanent fallback under
    `prefers-reduced-motion` (the video is hidden outright via a pure-CSS media query,
    `.hero-video` in `globals.css` — no JS check, no hydration risk). Hero text is
    deliberately forced to light/white colors regardless of the active site theme
    (White/Black/Reading) since it always sits over a dark video + overlay — an
    intentional, common break from the normal theme system scoped to just this section.
  - Below the fold: a real content preview, not just marketing copy — a horizontal
    "Trending this week" strip using the existing `PostCard` component against live
    `/trending` data. Doubles as both a beautiful, credible signal ("real people are
    already writing real analysis here") and genuine crawlable SEO content on the
    homepage, which pure marketing copy wouldn't provide.
  - Footer: unchanged — the existing disclaimer footer.

## 15. Topics — curation & discovery system (researched against Medium's actual mechanics)

Sourced from Medium's own current Help Center documentation and writer-community
reporting (not guessed) — see Sources at the end of this doc. Two findings shape the
design below:

1. **Tags (author-chosen, ≤5 per story) have functionally absorbed what used to be a
   separate, curator-defined Topics taxonomy** — Medium's tag pages now serve the role
   topic pages used to. Topics/tags a reader follows personalize their feed; tags are
   not something an ordinary user can invent a new top-level category for.
2. **Every story is assigned one of three distribution tiers**, reviewed by a mix of
   algorithm and human curators (per Medium's own "Distribution Guidelines" and Editor
   Partner Program documentation): **Network Distribution** (floor — visible only to
   the author's own followers), **General Distribution** (default — algorithmically
   matched to readers based on interests/followed topics, once a story clears a basic
   quality bar), and **Boost** (top tier — actively promoted, human-curator-reviewed).
   Medium states 75% of a reader's feed is there because a human recommended it, not
   pure ranking.

**This maps cleanly onto decisions already made, not a redesign**:

- The two-tier taxonomy already specified in `02-database-design-doc.md` §11 — curated,
  admin-managed **Topics** (small, bounded list) for navigation/personalization, plus
  freeform author-chosen **hashtags** (already on `BlogPost`, cap at 5 to match
  Medium's own limit) for granular search — is exactly Medium's real tags-vs-topics
  split. No schema change needed; this section is the justification and the concrete
  taxonomy that was previously left abstract.
- **Boost has a direct, already-designed equivalent: the Publications editorial review
  queue** (`00-product-decisions.md` #3, database doc §3 and §6, Phase 4 of the build
  order). An editor approving a submission into a curated Publication *is* Bright
  Analyst's Boost mechanism — no new curation infrastructure needs designing. What's
  new here is making that visible in the UI: an approved post earns a **"Curated in
  [Topic]"** badge and a featured slot at the top of the relevant `/topics/[topic]`
  page (and, later, the email digest's picks section).
- **General Distribution's "basic quality bar" is already the disclosure gate** — a
  post with complete `disclosure` fields (required to publish at all, per compliance
  decision #8) is exactly the kind of baseline-quality signal Medium's own General
  Distribution tier gates on. No new quality-scoring system needed; the compliance
  requirement already does this job.
- **Network Distribution is today's existing default behavior**, unchanged — every
  published post already shows on the author's profile and the relevant ticker/sector
  hub pages.

**Topic hub page layout** (`/topics/[topic]`): a "Curated in [Topic]" strip at the top
(Publication-approved posts for this topic, small, visually distinct card treatment —
the badge + slightly elevated card shadow), then "Latest in [Topic]" below, ranked by
the existing `hot_score` (same ranking already used by `/trending`, scoped to posts
tagged with this topic). A follow button for the topic feeds into `/following` (database
doc §7/§11).

**Proposed initial financial topic taxonomy** (curated, admin-managed, additive — not
meant to be exhaustive on day one):

| By strategy | By vehicle | By goal | By macro lens | Audience-specific |
|---|---|---|---|---|
| Value Investing | ETF Analysis | Retirement Planning | Macro & Rates | CFA Exam Prep |
| Growth Investing | Individual Stocks | Tax Strategy | Earnings Analysis | Advisory Practice |
| Dividend Investing | Fixed Income & Bonds | Portfolio Construction | Sector Deep Dives | |
| Options Strategies | Crypto & Digital Assets | Risk Management | IPO & New Listings | |
| Technical Analysis | | | | |
| Passive / Index Investing | | | | |

"Advisory Practice" (content aimed at the RIAs/advisors who are the core Bright
Analyst SaaS audience, not just retail readers) is a topic Medium has no equivalent
category for — a genuine point of differentiation worth keeping distinct rather than
folding into a generic category.

**Topic assignment**: at publish time, an author picks 1–3 Topics from this fixed list
(a chip picker in the editor, alongside the existing ticker-tag input, not a free-text
field — matches Medium's real model of curator-controlled categories, not user-invented
ones). Only the internal team can add a new Topic to the taxonomy (database doc §11,
unchanged) — this keeps `/topics/[topic]` hub pages and the `/onboarding` topic-picker
coherent as the platform grows, rather than fragmenting into near-duplicate tags.

## 16. Visual polish catalog

Concrete, buildable pieces of "beautiful," not just a general aspiration:

- **Micro-interactions**: a small scale/bounce animation on the clap button per click
  (Medium's own clap has exactly this, and it's a genuinely well-loved detail); a thin
  colored reading-progress bar at the top of the article page tracking scroll position
  (a small but real signal of craft on long-form content, and free given
  `read_time_minutes` is already computed); card hover states on `PostCard` — a subtle
  shadow lift + border tint toward `--primary`, not just an underline; smooth
  feed-to-article page transitions via the View Transitions API (native browser
  support, no animation library dependency, degrades to an instant swap gracefully
  where unsupported).
- **Illustration system**: a small, reusable set of abstract chart-motif SVGs
  (sparkline, candlestick cluster, donut/pie fragment) in the primary gold + accent
  tones — used in the landing page hero (§14), empty states (an empty `/library` or "no
  responses yet" gets a small illustration alongside the existing terse copy, not
  instead of it), and the 404/removed-post pages. One consistent visual language
  instead of ad hoc icons per surface.
- **Typography rhythm**: pull-quote styling for `<blockquote>` in article bodies — large
  Source Serif text with a colored left border in `--primary`, a classic editorial
  treatment that directly reinforces design principle #1 (credibility). An optional
  per-post drop-cap on the opening paragraph (pure CSS `::first-letter`, author-toggled,
  cheap to build, high perceived-craft payoff).
- **Empty and loading states**: skeleton placeholders (matching card/text shapes, using
  `--surface`) for feed and chart-embed loading, never a blank flash; every empty state
  pairs the existing terse copy with a small illustration from the system above rather
  than bare text alone.

---

### Sources (§15 research)

- [Medium's Distribution Guidelines: How curators review stories for Boost, General, and Network Distribution](https://help.medium.com/hc/en-us/articles/360006362473-Medium-s-Distribution-Guidelines-How-curators-review-stories-for-Boost-General-and-Network-Distribution) — Medium Help Center
- [Editor Partner Program eligibility and enrollment](https://help.medium.com/hc/en-us/articles/40661552727319-Editor-Partner-Program-eligibility-and-enrollment) — Medium Help Center
- [Tags Become Topics: The New Topics System on Medium](https://medium.com/feedium/tags-become-topics-the-new-topics-system-on-medium-88559551eb79)
- [How to Tell the Difference between Tags and Topics on Medium](https://medium.com/@brianrowe_70270/how-to-tell-the-difference-between-tags-and-topics-on-medium-313564b16171)
- [What are the Current Medium Topics Eligible for Curation?](https://medium.com/blogging-guide/what-are-the-current-medium-topics-eligible-for-curation-a7b4be8e2b94)
