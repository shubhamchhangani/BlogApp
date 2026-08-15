# Database design doc — Firestore schema & security architecture

Assumes `00-product-decisions.md`. This is the schema, security-rules, indexing, and
denormalization reference for every new collection the reading/writing platform needs.
Field names, security-rule style, and the write-mediation philosophy all extend the
live `blog_posts`/`blog_authors`/`rate_limits`/`view_dedup` collections documented in
`src/lib/types.ts` and `firestore.rules` (in `analyst-client-v20-standalone`) — read
those first if you haven't; this doc doesn't repeat their reasoning, only extends it.

## 0. Conventions (recap, binding on everything below)

- **Shared project.** All collections here live in the same `analystauth` Firestore
  database as the Angular SaaS's `customers/`, `portfolios/`, etc., and
  marketing-engine's `marketing_*` collections. Namespacing by collection-name prefix
  (`blog_*` today) is the only tenancy boundary — there is no per-app Firestore
  database split. New collections that are blog-specific don't strictly need a
  `blog_` prefix (Firestore collections are already logically separate namespaces),
  but should still be named unambiguously (`publications`, not `submissions` — the
  latter is a real word other future features might want).
- **snake_case fields** on every collection below, matching `blog_posts`/`blog_authors`.
- **`.create()` not `.set()`** wherever a document ID's uniqueness is the actual
  correctness guarantee (already the pattern for `blog_posts/{slug}` and
  `blog_authors` slug generation — see `slug.ts`).
- **Optional, additive fields** — every new field on an existing collection
  (`blog_posts`, `blog_authors`) must be optional in the TypeScript type and every read
  path must tolerate its absence, exactly like `date_modified`/`source`/`status` are
  handled today for the two pre-schema posts.
- **Firestore rules live in `analyst-client-v20-standalone`**, not in
  `bright-analyst-blog`, and are deployed with `firebase deploy --only
  firestore:indexes,firestore:rules` from that repo (see that repo's `firestore.rules`
  header comment and this blog's `MANUAL.md`). This is a real cross-repo friction point
  worth flagging: **every new collection in this doc requires a rules-file change in
  the *other* repo before it works**, the same manual-deploy gap `blog_posts`/
  `blog_authors` are still waiting on as of this writing. Don't let a new collection's
  rules change get lost — the checklist in §12 exists specifically so this doesn't
  silently ship broken.

## 1. Collection map

```
blog_posts/{slug}                          — extended (see §2)
blog_authors/{uid}                         — extended (see §4)
  ├── followers/{followerUid}              — new (§7)
  ├── following/{followeeUid}              — new (§7)
  ├── feed/{postSlug}                      — new, fan-out (§7)
  ├── lists/{listId}                       — new (§8)
  │     └── items/{postSlug}               — new (§8)
  ├── reading_history/{postSlug}           — new (§8)
  ├── notifications/{notificationId}       — new (§9)
  ├── mutes/{targetId}                     — new (§10)
  └── topic_follows/{topicId}              — new (§11)

blog_posts/{slug}/responses/{responseId}   — new (§5)
blog_posts/{slug}/highlights/{highlightId} — new (§6)
blog_posts/{slug}/claps/{uid}              — new (§5)

publications/{pubId}                       — new (§3)
  └── submissions/{postSlug}               — new (§3)
  └── followers/{uid}                      — new (§7)

topics/{topicId}                           — new (§11)
reports/{reportId}                         — new (§10)
rate_limits/{uid}                          — extended, reused for new mutations (§12)
view_dedup/{hmac}                          — unchanged
```

Nothing here restructures `blog_posts`/`blog_authors` as root collections — they stay
exactly where they are. Everything new is either a subcollection hanging off a post/
author, or a small number of new root collections (`publications`, `topics`, `reports`)
that are genuinely global.

## 2. `blog_posts` — new fields

```ts
export interface BlogPost {
  // ... existing fields unchanged ...

  publication_id?: string | null;     // ref to publications/{pubId}; null = personal post (default, today's model) — shipped 2026-08-07, see §3
  publication_name?: string | null;   // NOT in original sketch — denormalized alongside publication_id at approval time, see §3
  visibility?: "public" | "unlisted"; // default "public" if absent; "unlisted" = viewable via direct link, excluded from feeds/search/sitemap
  topics?: string[];                  // ref to topics/{topicId} slugs — DISTINCT from `entities` (tickers/companies); e.g. ["dividend-investing", "retirement"]
  cover_image_url?: string;           // article header image, distinct from inline `images[]`
  read_time_minutes?: number;         // computed at publish time from html_content, see reading-time.ts (already exists — just not yet stored)

  // Denormalized engagement counters — maintained by Cloud Function triggers on the
  // corresponding subcollections (§5, §8), NEVER written directly by any client or
  // route handler. See §9 for why these specific counters are Cloud-Function-owned
  // rather than client-incremented like `view_count` is today.
  clap_count?: number;                // sum of blog_posts/{slug}/claps/*.count
  response_count?: number;            // count of blog_posts/{slug}/responses where status == "visible"
  bookmark_count?: number;            // count of authors who have this post in any list

  // Compliance — see 00-product-decisions.md §8. Required going forward for new
  // posts; optional in the type because posts published before this schema existed
  // (same defensive-parsing rule as `source`/`status` today) won't have it.
  disclosure?: {
    tickers_discussed: string[];      // may overlap with `entities` but is author-asserted, not auto-extracted
    conflict_of_interest: string;     // free text, "" is valid ("no conflicts to disclose"), but the field must be present
  };
  disclaimer_ack_at?: string;         // ISO timestamp — when the author checked the publish-time disclaimer box
}
```

**Enforcement**: the `disclosure` + `disclaimer_ack_at` requirement is enforced in the
`POST`/`PATCH /api/posts` route handlers (reject publish, not draft-save, if missing —
mirrors today's `verifyRequestForPublish` vs `verifyRequest` split for email
verification), not in Firestore rules. Rules stay `allow write: if false` for this
collection, unchanged — see `00-product-decisions.md`'s "server-mediated writes only"
convention.

## 3. Publications

**Shipped 2026-08-07.** Both collections match the sketch below exactly, plus one
addition: `blog_posts.publication_name` is denormalized onto the post at approval
time, alongside `publication_id` (see §2's own note). Three real deviations from this
section's prose, all documented in full in `04-backlog.md`'s Phase 4 write-up —
short version here:

- **Who can create one**: resolved to the simpler option this section left open —
  `@brightanalyst.com` accounts only, checked server-side in `POST /api/publications`
  (the exact same email-domain check `firestore.rules`' `isInternalTeam()` already
  uses elsewhere, reimplemented in the route handler since it's evaluated against the
  Admin-SDK-verified token there, not inside a rule). No self-serve request queue.
- **The submissions queue is client-rendered, not SSR** — this app has no server
  session (only client-side Firebase Auth + Bearer tokens), so a Server Component
  genuinely cannot know who's requesting it; a truly per-visitor-gated SSR page isn't
  buildable without adding a session layer. `allow read, write: if false` on
  `submissions` is unchanged from the recommendation below — the fix is an
  authenticated `GET /api/publications/[pubId]/submissions` route (re-checks
  `editor_uids` against the verified token) called from a client component, same
  pattern `/following` and `/library` already use for the identical reason.
- **Submission requires the post to already be `published`**, never a draft — see
  `01-frontend-design-doc.md` §15's "Boost" mapping (curation upgrades an
  already-public post, it doesn't gate going public). No new post status was added.

Not built this pass: publication-follow (schema claims support via
`Following.followee_type`, but `blogFollowMirror` has no branch for it —
`follower_count` stays unmaintained), editing a Publication's details or managing
additional editors after creation, and submission/decision notifications (the
`Notification` type union already has the two type values, nothing writes them yet).

```ts
export interface Publication {
  pub_id: string;                    // = doc id = slug (same `.create()`-uniqueness pattern as blog_posts)
  name: string;
  slug: string;
  description: string;
  logo_url: string | null;
  cover_url: string | null;
  owner_uid: string;                 // creator; can add/remove editors
  editor_uids: string[];             // includes owner_uid; anyone in this array can review submissions
  disclosure_policy: string | null;  // optional publication-level standing disclosure (e.g. "Bright Analyst Research holds no positions...")
  status: "active" | "archived";
  follower_count?: number;           // denormalized, Cloud-Function-maintained (mirrors blog_authors follower_count pattern, §7)
  created_at: string;
}

export interface PublicationSubmission {
  post_slug: string;                 // = doc id — a post can only be submitted to one Publication at a time
  submitted_by_uid: string;
  submitted_at: string;
  status: "pending" | "approved" | "rejected";
  reviewed_by_uid?: string;
  reviewed_at?: string;
  review_note?: string;              // shown to the submitting author, especially on rejection
}
```

**Workflow**: an author writes a post normally (`blog_posts`, `owner_uid` = them,
`publication_id: null`), then submits it to a Publication they don't necessarily edit —
this creates `publications/{pubId}/submissions/{slug}` with `status: "pending"`. An
editor of that Publication approves or rejects. On approval, the route handler
atomically sets `blog_posts/{slug}.publication_id = pubId` and the submission's
`status = "approved"` — both writes happen server-side in the same request, so a post
never shows a Publication byline without a corresponding approved submission record
(and vice versa: the submission record is the audit trail the "structured guardrails"
compliance decision asks for). Rejecting leaves the post as a normal personal post,
untouched, with `review_note` visible to the author.

**Who can create a Publication**: server-mediated, gated by an internal-team allowlist
or a manual "Publication requests" review — not open self-serve creation like personal
posting is. (Exact gating mechanism is a product call, not a schema one; the schema
supports either "admin manually creates the doc" or "any user can request, an internal
reviewer approves" without a shape change — `owner_uid` and `status` already carry
that.)

**Security rules**: both collections `allow write: if false`; all mutations
(create Publication, add/remove editor, submit, approve/reject) go through route
handlers under `src/app/api/publications/*`, following the exact
`verifyRequest`/ownership-check/`authErrorResponse` pattern `src/app/api/posts/*`
already establishes. Reads: `publications/{pubId}` is public (`allow read: if true`,
like `blog_authors`); `submissions` are readable only by the Publication's editors
(need a `get()` on the parent Publication doc inside the rule to check
`editor_uids`, or — simpler and cheaper — just don't expose submissions via direct
client reads at all, since the submission queue UI (`/publication/[slug]/submissions`)
is server-rendered (SSR) using the Admin SDK anyway. Recommended: `allow read, write:
if false` on `submissions`, full stop — nothing about that queue needs a direct client
read.

## 4. `blog_authors` — new fields

```ts
export interface BlogAuthor {
  // ... existing fields unchanged ...

  pronouns?: string;
  social_links?: { platform: string; url: string }[];
  about_html?: string;               // the richer "About" page content (sanitized like post HTML), distinct from the existing short `bio`

  // Denormalized, Cloud-Function-maintained (§7) — never client-written.
  follower_count?: number;
  following_count?: number;
}
```

**`onboarded_at` was removed from this sketch — shipped 2026-08-07 as its own
collection instead**, `onboarding_status/{uid}` (`{ completed_at: <server timestamp> }`,
self-scoped direct client write, owner-read-only). This collection is genuinely an
*author profile* (`POST /api/authors/me` 400s without a `display_name`; every
author-facing read path assumes any existing profile has a real name and slug) —
storing a reader-facing onboarding flag here would've meant every reader who ever sees
the picker becomes a listed "author" with no name, no posts, nothing, breaking
`/authors`. See `docs/04-backlog.md`'s `/onboarding` write-up for the full reasoning.

Still resolved live per post (never denormalized onto `blog_posts` as a full copy) —
see §13 for the one deliberate exception (a small display-only cache, not a
replacement).

**`followers_visibility?: "public" | "private"`** — added 2026-08-08, not in this
sketch originally. Absent means public (same convention `follower_count` already
uses), so existing profiles keep today's behavior. Controls ONLY the resolved
followers/following LIST (`GET /api/authors/[slug]/followers`/`.../following`) — the
`follower_count`/`following_count` numbers themselves stay public unconditionally, and
the raw `followers/`/`following/` mirror subcollections (§7) are unchanged, still
`allow read: if true` — that has to stay true for the count/mirror/fan-out machinery.
The actual privacy enforcement lives in those two Admin-SDK routes, not in Firestore
rules.

## 5. Responses (comments) & claps

```ts
// blog_posts/{slug}/responses/{responseId}
export interface Response {
  response_id: string;
  author_uid: string;
  html_content: string;              // sanitized server-side — a STRICTER allowlist than post bodies (no headings, no tables, no chart embeds; plain-text-ish formatting only, matching what the reference screenshots' response UI actually supports)
  parent_response_id: string | null; // one level of nesting only — a reply's parent must itself have parent_response_id == null (enforced in the route handler, not rules); matches the "Hide replies" collapse UI in the reference screenshots
  highlight_id: string | null;       // set if this response was created via "comment on a highlight" (fast-follow feature, §6)
  created_at: string;
  status: "visible" | "removed" | "hidden"; // "hidden" added 2026-08-08 — see note below
  clap_count?: number;               // responses can be clapped too, same mechanism as posts
}

// blog_posts/{slug}/claps/{uid}  — doc id IS the clapper's uid, one doc per (reader, post)
export interface Clap {
  count: number;                     // 1–50, monotonically increasing only
  updated_at: string;
}
```

**`"hidden"` vs `"removed"`** — added 2026-08-08, researched against Medium's actual
"Hiding Responses" model first (their own Help Center) rather than guessed. `"removed"`
is unchanged: the response's own author self-deleting, permanent from the UI's
perspective. `"hidden"` is new: the POST'S OWNER moderating someone ELSE's response —
reversible (an "Unhide" action exists), and the hidden response stays visible to the
owner (with a "Hidden — visible only to you" badge) even though it's excluded from the
public thread by the exact same `status == "visible"` query filter `"removed"` already
relied on. The commenter is never notified either way, matching Medium/Instagram both.

**Why claps don't need HMAC dedup** (unlike `view_count`): claps require
`email_verified` sign-in (same floor as publishing), so the document ID *is* the dedup
key — one authenticated uid can have exactly one clap doc per post, full stop. The
anonymous-visitor abuse problem `view-dedup.ts` solves doesn't apply here.

**Aggregate consistency** (`blog_posts/{slug}.clap_count`,
`blog_posts/{slug}.response_count`): the client writes **only** the per-user `claps/{uid}`
doc or the `responses/{responseId}` doc directly (see §9 for why these get direct
client writes); a Cloud Function trigger (`onWrite` on the `claps`/`responses`
subcollections) recomputes and writes the parent post's denormalized counter. This is
the standard Firestore "distributed counter via trigger" pattern, and it's the right
call here specifically *because* two different documents (the per-user clap and the
aggregate) must never be written by the same untrusted client request — if the client
wrote both, a malicious or buggy client could increment the aggregate without a
matching per-user doc (or vice versa), and the numbers would drift with no way to
detect it. The Cloud Function is the only writer of the aggregate, so it can never
drift from the true sum. See `03-backend-architecture-design-doc.md` §4 for the trigger
implementation.

At the scale this platform is actually operating at (solo team, per decision #11), a
naive "read all claps, sum, write" trigger is fine. If a single post ever gets
hundreds of claps per second (not a near-term concern), the standard fix is Firestore's
sharded-counter pattern (spread the count across N shard documents, sum at read time or
via a scheduled rollup) — noted here as the scaling trigger, not built now.

## 6. Highlights

**Shipped 2026-08-07**, alongside mutes/reports/reposts (§10) and the Who-to-Follow
widget, in one pass. One real deviation from the sketch below: the shipped `Highlight`
type has no automatic private→public promotion — every highlight created via the UI
is written straight to `visibility: "public"`. The "become visible once enough
distinct readers highlight overlapping text" mechanic described below was never
built; there's no private-highlighting surface at all yet, so there's nothing for a
highlight to stay private *from* — selecting text to discuss it publicly is the
entire feature as shipped. The `visibility` field itself stays on the type (adding a
real private mode later isn't a breaking change). "Top highlight" is real (see below,
still a read-time aggregation as originally speced, `getTopHighlight()` in
`blog-data.ts`) but groups by *exact matching* quote text, not overlapping ranges —
simpler, and correct for the actual UI, which only ever offers a fixed selection as
the highlight (no merging of near-duplicate selections). Also NOT built: rendering
existing highlights back as colored inline spans across the article body — would
require re-anchoring every highlight against the live DOM on every page load, a
meaningfully bigger feature than "select text once, write a doc, jump to the
composer," which is the slice that shipped.

```ts
// blog_posts/{slug}/highlights/{highlightId}
export interface Highlight {
  highlight_id: string;
  author_uid: string;
  quote_text: string;                // the selected text, for display without re-fetching/re-rendering the article
  anchor: {
    // A text-quote-selector (W3C Web Annotation model), not raw character offsets —
    // offsets break the moment an author edits the post above the highlighted
    // passage; matching on (prefix, exact, suffix) text survives most edits and
    // degrades gracefully (just don't render the highlight) instead of anchoring to
    // the wrong text.
    exact: string;
    prefix: string;
    suffix: string;
  };
  created_at: string;
  visibility: "private" | "public";  // Medium's model: highlights are private by default; become visible to others (and eligible for "top highlight" aggregation) once enough distinct readers highlight overlapping text
}
```

"Top highlight" (surfacing the most-highlighted passage on an article, per the
reference screenshots) is a read-time aggregation over this subcollection, not a
separate stored field — compute it lazily (e.g., on article render, group public
highlights by overlapping `exact` text, take the top group) rather than maintaining
another Cloud-Function-updated counter, since it's explicitly a backlog item (see
feature table) and doesn't need to be fast until it's actually being read.

## 7. Follows & the personalized feed (fan-out)

```ts
// blog_authors/{uid}/following/{followeeUid}  — who THIS user follows
export interface Following {
  followee_type: "author" | "publication";
  created_at: string;
}

// blog_authors/{uid}/followers/{followerUid}  — mirror, who follows THIS user
// publications/{pubId}/followers/{uid}         — same shape, for Publications
export interface Follower {
  created_at: string;
}

// blog_authors/{uid}/feed/{postSlug}  — precomputed personalized feed
export interface FeedEntry {
  post_slug: string;
  author_uid: string;
  publication_id: string | null;
  published_at: string;
  title: string;               // denormalized preview fields — this subcollection exists
  cover_image_url: string | null; // specifically so /following never needs to N+1-fetch full post docs
  added_at: string;            // when the fan-out worker wrote this entry (≈ publish time)
}
```

**Write path** (matches the reference architecture note in the original request about
fan-out via Cloud Functions):

1. Client writes **only** to their own `blog_authors/{myUid}/following/{followeeUid}`
   (self-scoped, rules-validated direct write — see §9).
2. A Cloud Function (`onCreate`/`onDelete` on `following`) mirrors the change into
   `blog_authors/{followeeUid}/followers/{myUid}` (or `publications/{pubId}/followers/`)
   and adjusts the denormalized `follower_count`/`following_count` on both sides. This
   is the same "client writes one side, a trigger maintains the mirror + aggregate"
   pattern as claps (§5) and for the same reason: the client must never be trusted to
   correctly write both sides of a bidirectional relationship.

   **Backfill, added after first live use (2026-08-07)**: this same trigger also
   queries the followee's most recent published posts (bounded, e.g. 20) and writes
   them straight into the new follower's `feed` — without this, following someone with
   an existing back-catalog left `/following` looking broken/empty, since step 3 below
   only ever fires on a *future* publish event, never retroactively. Discovered via
   live testing, not anticipated in the original design — worth calling out because
   it's the kind of gap that's obvious once you actually use the feature and easy to
   miss from the schema alone.
3. A separate Cloud Function (`onCreate` on `blog_posts` where the write transitions to
   `status == "published"`) reads the author's (or Publication's) `followers`
   subcollection and batch-writes a `FeedEntry` into each follower's `feed`
   subcollection. Batched in chunks of ≤500 (Firestore batch write limit); for an
   author/Publication with a very large follower count, chunk across multiple batched
   commits rather than one, and consider a Cloud Tasks queue instead of doing it all in
   one function invocation if fan-out latency ever becomes visible (not a concern at
   current follower counts — noted as the scaling trigger).

**Read path**: `/following` reads `blog_authors/{uid}/feed` ordered by `published_at`
desc, paginated — a single cheap query, no fan-in joins at read time. This is the whole
point of the fan-out: personalized-feed reads stay O(1) queries regardless of how many
authors/Publications the reader follows, at the cost of a bounded amount of extra
storage and write amplification at publish time (one extra write per follower, once,
at publish — not per read).

**Feed pruning**: `feed` entries older than, say, 90 days can be dropped (TTL policy or
a scheduled cleanup function) since `/following` is a recency-oriented feed, not an
archive — the canonical archive is always `blog_posts` itself via `/author/[slug]` or
`/publication/[slug]`.

## 8. Bookmarks, reading lists, reading history

**Shipped 2026-08-07** as a scoped-down single-implicit-list v1, **upgraded
2026-08-08** to the full design below (named lists, `is_private`, public sharing) —
see `04-backlog.md`'s write-up for the three rules/query gotchas found only by
direct testing along the way (a nested `match` under a `{path=**}`-prefixed parent
being silently unreachable; a collectionGroup query needing to be split into two
provable branches rather than one filtered on `list_id` alone; two new collection-group
composite indexes). `list_id`/`owner_uid` are BOTH denormalized onto every list AND
every item (not in the sketch below) specifically so the security rules — a top-level
`match /{path=**}/lists/{listId}` and a separate top-level
`match /{path=**}/lists/{listId}/items/{postSlug}`, neither nested inside
`blog_authors/{uid}` — never need to parse a path wildcard back into a uid or
cross-reference a sibling document. `is_private` is denormalized onto items too, kept
in sync by `updateList()` whenever a list's own privacy toggles. `/library/lists/[listId]`
shipped as `/library/[listId]` instead — one path segment simpler, same idea.
`reading_history` was NOT built — no separate feature request for it yet, and it's
additive/independent of everything above if it's ever needed.

```ts
// blog_authors/{uid}/lists/{listId}
export interface ReadingList {
  list_id: string;
  name: string;                      // "Reading list" auto-created as the default on first bookmark, matching Medium's own default-list behavior
  description: string | null;
  is_private: boolean;               // default true; a public list is viewable at /library/lists/[listId] by anyone with the link
  created_at: string;
}

// blog_authors/{uid}/lists/{listId}/items/{postSlug}
export interface ReadingListItem {
  added_at: string;
}

// blog_authors/{uid}/reading_history/{postSlug}
export interface ReadingHistoryEntry {
  last_read_at: string;
  read_count: number;
  max_scroll_pct?: number;           // cheap approximate "how far did they get" signal — NOT a substitute for real read-ratio analytics (that's GA4/PostHog, per decision #12); this exists only to power the reader's own "Reading history" list, not creator stats
}
```

`bookmark_count` on `blog_posts` (§2) is maintained the same trigger-based way as
`clap_count` — a Cloud Function on `items` creation/deletion across all of a post's
bookmarkers isn't directly queryable cheaply (it's scattered across many users' `lists`
subcollections, not one place), so this is the one counter where a **collection-group
query** at trigger time, or — simpler — an explicit
`blog_posts/{slug}/bookmarked_by/{uid}` mirror subcollection (written by the same
trigger that processes the `items` write) is worth adding purely so the count is
computable at all. Recommended: add `blog_posts/{slug}/bookmarked_by/{uid}` (created/
deleted by the Cloud Function, never directly by a client) as that mirror; `bookmark_count`
is then just that subcollection's size, same trigger pattern as everything else in this
section.

## 9. Notifications

**Shipped 2026-08-07** — in-app only (bell + dropdown in the header, live via
`onSnapshot`), no email digest (still needs an email provider picked, Resend vs
SendGrid undecided). `"clap" | "response" | "follow"` were the original three actually
written — `"mention"` has no @mention-parsing feature built anywhere in the app, and
`"publication_submission" | "publication_decision"` have no Publications feature at
all (Phase 4, not started); the type union stays exactly as sketched below rather than
narrowed, so wiring up those writers later isn't a breaking change. One real addition
not in the sketch below: each notification doc also carries `actor_display_name`,
`actor_photo_url`, `actor_slug`, and `post_title` — denormalized at write time by
whichever Cloud Function creates the doc, for the same reason `FeedEntry` (§7) carries
its own preview fields — so the bell can render "X clapped your post 'Y'" without an
N+1 client fetch per notification. `blogClapNotifier` and `blogResponseNotifier` are
new, standalone triggers; the follow notification is folded into the existing
`blogFollowMirror` trigger rather than a fourth function, since that's already the one
place a new follow is observed server-side. No dedicated `/notifications` page — the
header dropdown's latest 20 (live-queried, `orderBy("created_at", "desc").limit(20)`)
is the whole surface for this pass; the unread badge count is capped at what's visible
in those 20 ("20+" past that), not a separate `count()` aggregation query.

**`"new_post"`, added 2026-08-08**: fires when someone you follow publishes — folded
into the existing `blogFeedFanout` trigger (not a new function) rather than
`blogFollowMirror`, since that's the trigger that already detects the exact
draft→published transition and already reads the author's `followers/` subcollection
for feed fan-out; adding the notification write there reuses both instead of
re-fetching. Deployed and confirmed working live.

**Deletion, added 2026-08-08**: `allow delete: if isOwner(uid)` (was `if false`) — the
one client-writable mutation on this collection besides `read`/`read_at`. A real,
self-scoped "remove this from my list" action, not a Cloud-Function-mediated one (same
trust model as unfollowing). Deployed and confirmed working live via a direct
before/after empirical test (permission-denied against the old rules, success
immediately after deploy).

```ts
// blog_authors/{uid}/notifications/{notificationId}
export interface Notification {
  notification_id: string;
  type: "clap" | "response" | "follow" | "new_post" | "mention" | "publication_submission" | "publication_decision";
  actor_uid: string | null;          // who caused it (null for system notifications, if any ever exist)
  post_slug: string | null;
  publication_id: string | null;
  created_at: string;
  read: boolean;
  read_at: string | null;
}
```

**Written only by Cloud Functions** — a clap, a response, a new follower, a Publication
submission/decision are all events a trigger observes (on the underlying
claps/responses/following/submissions writes) and turns into a notification doc for the
relevant recipient. The client **never** creates a notification directly (there's no
legitimate client-side reason to). The client **may** update its own notification docs,
but only the `read`/`read_at` fields (same `hasOnly([...])` pattern as
`customers/{uid}`'s rule) — this is what "mark as read" and the live bell-badge count
actually write.

**Digest worker** (§ backend doc §4) reads unread notifications since the last digest
per user on a schedule — it doesn't consume/delete them, just reads and marks a
separate `last_digest_sent_at` timestamp on `blog_authors/{uid}`.

## 10. Mutes & reports (moderation)

**Shipped 2026-08-07**, alongside highlights (§6), reposts, and the Who-to-Follow
widget, in one pass — rules written and `--dry-run` verified, deploy still pending
(see `04-backlog.md`'s Infra/ops section). Two deviations from the sketch below:

- **Reposts weren't in this section (or anywhere in this doc) at all** — no schema
  existed for them. Shipped this pass as `blog_authors/{uid}/reposts/{postSlug}`
  (`{ reposted_at: Timestamp }`), same self-scoped-direct-client-write shape as
  `mutes`/`following`, publicly readable (so a profile visitor can see what's been
  reposted, same visibility model as the follow graph). Deliberately not wired into
  any follower's feed.
- **Mute UI only covers `target_type: "author"` so far** — the schema and the
  read-time filter in `/following` both already handle any `target_type`, but there's
  no entry point yet for muting a publication or a topic (no publications exist yet;
  topic-mute has no UI surface built).

```ts
// blog_authors/{uid}/mutes/{targetId}   — targetId = the muted author_uid | publication_id | topic slug
export interface Mute {
  target_type: "author" | "publication" | "topic";
  created_at: string;
}

// reports/{reportId}  — ROOT collection, not a subcollection (internal-team-only reads)
export interface Report {
  reporter_uid: string;
  target_type: "post" | "response";
  target_path: string;               // e.g. "blog_posts/abc-123" or "blog_posts/abc-123/responses/xyz"
  reason: string;                    // enum-ish free text from a fixed client-side reason list
  note: string | null;
  status: "pending" | "actioned" | "dismissed";
  created_at: string;
  reviewed_by_uid: string | null;
  reviewed_at: string | null;
}
```

**Mutes** are purely a read-time filter on the reporting user's own feeds (self-scoped,
direct client write — see §9). **Reports** follow the exact pattern the live
`firestore.rules` already uses for `contacts`/`mail` — public, self-authenticated
`create`-only, no read/update/delete from any client:

```
match /reports/{reportId} {
  allow create: if isSignedIn() &&
    request.resource.data.reporter_uid == request.auth.uid &&
    request.resource.data.status == 'pending';
  allow read, update, delete: if false;
}
```

An internal moderation view (`isInternalTeam()`-gated, mirroring the existing
`marketing_*` collections' rule) is the only way anyone reads/updates reports — either
a small SSR-rendered admin page using the Admin SDK, or direct Firestore Console access
at this scale (solo team, per decision #11 — don't build a moderation dashboard UI
before there's moderation volume to justify it).

**`blog_authors/{uid}/blocked/{blockedUid}`, added 2026-08-08** — researched against
Instagram/Twitter/Medium first, not guessed: this app previously had mute (hides
THEIR content from YOUR feed) but nothing that stops someone following you or
responding to your posts. Same self-scoped-direct-client-write shape as `mutes`, one
target kind only (an author uid), so no `target_type` field:

```ts
// blog_authors/{uid}/blocked/{blockedUid}
export interface Blocked {
  created_at: string;
}
```

Unlike mutes (a pure read-time filter, no other system reacts to it), a block has real
side effects enforced in three separate places: `functions/src/blogBlockCleanup.ts`
(new Cloud Function, removes any existing follow in either direction the moment a
block is created — reuses `blogFollowMirror`'s own cleanup rather than duplicating it),
`following/{followeeUid}`'s `allow create` rule (blocks a future follow via an
`!exists()` check against this collection), and `POST /api/posts/[slug]/responses`
(blocks the blocked user from responding, one Admin SDK read). Deliberately does NOT
hide the blocker's public posts/profile from the blocked user directly visiting them —
those are ISR-cached, no-server-session pages, the same architectural ceiling already
documented for why mutes can't apply to `/latest`/`/trending`.

`blog_authors/{followerUid}/following/{followeeUid}` also gained a genuinely new writer
this same day: `DELETE /api/authors/me/followers/[followerUid]` (Admin SDK) lets the
FOLLOWEE end a follow relationship the follower's own rules-based `allow delete:
if isOwner(uid)` never let them touch directly — "remove a follower," silent and
one-directional, distinct from block.

## 11. Topics

**Shipped 2026-08-07** — taxonomy seeded (`scripts/seed-topics.mjs` in bright-analyst-blog),
`topics`/`topic_follows` rules live, `blogTopicFollowCounter` deployed, `/topics` +
`/topics/[topic]` pages built. Two deviations from the original schema sketch below,
reflected in the actual shipped `Topic` type in `src/lib/types.ts`:

- **`post_count` isn't a stored field at all** (not even as a Cloud-Function-maintained
  counter) — it's computed on demand via a Firestore `count()` aggregation query
  (`getPostCountByTopic` in blog-data.ts), the same choice already made for
  `getClapTotal`'s `sum()` — cheaper than standing up a scheduled function for a number
  that's fine to compute at read time given how rarely a topic hub page is read
  relative to how large the topic count ever gets.
- **`category` was added** ("By strategy" | "By vehicle" | "By goal" | "By macro lens" |
  "Audience-specific", matching `01-frontend-design-doc.md` §15's proposed table) — not
  in the original sketch below, needed once `/topics` actually had to group 20 topics
  into a browsable index page rather than a flat list.

**Topic ↔ author mapping, added same day (not in the original schema at all)**: a
lighter-weight cousin of Medium's real "Top Writer in [Topic]" mechanic (researched:
Medium ranks the top ~50 writers per tag, recomputed periodically — no official
algorithm disclosure, but the shape is public). Two new `blog-data.ts` functions,
`getTopAuthorsByTopic()` and `getTopTopicsByAuthor()`, both computing frequency
in-memory from the existing `listPostsByTopic`/`listPostsByAuthor` queries — Firestore
has no server-side GROUP BY, so this can't be a single aggregation query the way
`post_count`/`getClapTotal` are. No new stored field, no new collection, no
ranking-cutoff/badge ceremony (no "Top 50," just "who writes here most") — appropriate
at this platform's current post volume; would need a maintained rollup if the archive
grows large enough that scanning all of a topic's or author's posts on every hub-page
render becomes a real cost (same scaling-trigger shape as every other "compute on
demand" choice in this doc).

```ts
// topics/{topicId}  — small, curated taxonomy (tens, not thousands, of docs)
export interface Topic {
  topic_id: string;                  // = slug = doc id
  name: string;                      // "Dividend Investing"
  description: string | null;
  category: string;                  // added when shipped — see note above
  follower_count?: number;           // denormalized, Cloud-Function-maintained (blogTopicFollowCounter)
}

// blog_authors/{uid}/topic_follows/{topicId}
export interface TopicFollow {
  created_at: string;
}
```

Topics are curated (admin-managed, `allow write: if false` for clients — seeded via a
one-off script the same way `platform_portfolios` is populated today) rather than
freeform user-created tags, deliberately: an open tag namespace fragments (`"dividends"`
vs `"dividend-investing"` vs `"Dividend Stocks"`) in a way that hurts both the
`/topics/[topic]` SEO hub pages and the `/onboarding` topic-picker UX. `hashtags`
(already on `BlogPost`, freeform) stays freeform for authors; `topics` is the curated,
structured layer used for navigation/personalization.

This split is not arbitrary — it mirrors Medium's own real tags-vs-topics system and
its Boost/General/Network distribution tiers (researched, not guessed). See
`01-frontend-design-doc.md` §15 for the sourced research, the proposed initial
financial topic taxonomy, and how the existing Publications review queue (§3/§6 above)
already serves as this platform's Boost-equivalent curation mechanism with no new
schema required.

## 12. Composite indexes needed

Beyond the 3 already in `firestore.indexes.json`:

| Collection (group) | Fields | Powers |
|---|---|---|
| `notifications` (per-user subcollection) | `read` asc, `created_at` desc | Bell dropdown: unread first / full list |
| `submissions` (per-publication subcollection) | `status` asc, `submitted_at` desc | Editorial review queue |
| `responses` (**collection group**) | `author_uid` asc, `created_at` desc | A user's Activity tab: "responses I've written," across all posts |
| `highlights` (**collection group**) | `author_uid` asc, `created_at` desc | Library → Highlights tab |
| `reports` (root) | `status` asc, `created_at` desc | Moderation queue |
| `blog_posts` | `topics` array-contains, `published_at` desc | `/topics/[topic]` hub pages — same shape as the existing `entities` array-contains index |
| `blog_posts` | `publication_id` asc, `published_at` desc | `/publication/[slug]` hub pages |

`feed`, `lists/items`, `reading_history` subcollections are queried single-field
(order by one timestamp, no additional filter) — Firestore's automatic single-field
indexes cover these, no composite entry needed.

**Process reminder** (this bit reflects a real bug already hit once, per `blog-data.ts`'s
comments): Firestore composite index matching is exact-prefix. A query with no status/
read/etc. filter needs an index with no such field either — don't add a "just in case"
extra field to an index definition; match the query shape exactly, and add the new
composite index *before* shipping the query that needs it (missing-index failures
degrade to empty results via the existing `safeQuery()` wrapper, not a 500 — but
"gracefully empty" is still broken from a user's perspective).

## 13. The author-denormalization exception

Today, `blog_authors` is deliberately never denormalized onto `blog_posts` — every
render resolves the author live (see `blog-data.ts`'s comment: "so an edit reflects
everywhere immediately"). That's the right call for a single-post read
(`/[slug]`), but it becomes an N+1 problem on any list of posts — a 20-post feed page
means 20 extra `blog_authors` reads (deduplicated by unique `author_uid`, which helps
somewhat, but doesn't eliminate it).

**Recommendation**: add a small, explicitly-a-cache set of fields directly on
`blog_posts` — `author_display_name_cache`, `author_photo_url_cache` — written once at
post-creation time and refreshed by a Cloud Function (`onUpdate` trigger on
`blog_authors/{uid}`) that batch-updates every post that `uid` owns whenever their
profile changes. This is different from the old "just denormalize and accept
staleness" approach: the cache is kept fresh within seconds of a profile edit (async
fan-out, same pattern as everywhere else in this doc), not stale until the next manual
resync. Feed/card rendering uses the cache fields (fast, no N+1); the single-article
page can still resolve live from `blog_authors` for the byline (matches today's
behavior exactly, and a single extra read on a page that's ISR-cached for minutes at a
time is free). This directly uses the "hybrid: Next.js + async workers" backend
decision (#4) rather than contradicting the existing "never denormalize" comment — it
resolves the real tension between that comment's goal (freshness) and feed
performance, instead of picking one and silently regressing the other.

## 14. Migration & rollout

- Every new field in §2/§4 is optional and additive — no backfill required for
  existing `blog_posts`/`blog_authors` docs to keep working; they simply read as
  `undefined` until an author touches them (same pattern already established for
  `date_modified`/`source`/`status`).
- New collections ship with their Firestore rules in the **same PR/commit** as the
  route handler or Cloud Function that writes them — never deploy a collection's rules
  ahead of (or behind) the code that depends on them, given the cross-repo deploy gap
  noted in §0.
- Sequence new collections roughly in the v1/fast-follow order from
  `00-product-decisions.md`'s feature table — e.g., ship `claps` + its Cloud Function
  before `highlights`, since highlights are explicitly fast-follow and claps are v1.
- Before deploying any new composite index, test the exact query shape against the
  Firebase Emulator Suite first — this repo's `firestore.rules` header comment already
  establishes that habit; extend it to index changes too, since a wrong composite index
  (middle-field mismatch, per the real bug already hit on `listPostsByEntity`) silently
  serves empty results rather than erroring loudly.
