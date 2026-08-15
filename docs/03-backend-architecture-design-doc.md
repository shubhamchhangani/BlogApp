# Backend architecture design doc

Assumes `00-product-decisions.md` and `02-database-design-doc.md`. Covers the
request/response API layer, the new async worker layer, auth/authorization, rate
limiting, the compliance workflow, observability, deployment, and cost/scale posture.

## 1. Shape of the system

```
Browser (Next.js client components, Firebase Auth SDK)
   │  Firebase ID token on every mutation
   ▼
Next.js Route Handlers  (src/app/api/**, Admin SDK, THIS repo)
   │  synchronous request/response: create/edit/delete post, submit to
   │  publication, approve/reject submission, create response
   ▼
Firestore  (analystauth project — shared with the Angular SaaS + marketing-engine)
   │  document writes trigger...
   ▼
Cloud Functions (2nd gen, Node.js/TypeScript — functions/ in
   │              analyst-client-v20-standalone, the OTHER repo — see §2's
   │              correction note)
   │  async fan-out: aggregate counters, follow/feed fan-out, notifications,
   │  author-bio-cache refresh, email digest (scheduled)
   ▼
Firestore (writes back)  +  external: Algolia (search sync, via extension),
                             Resend/SendGrid (digest email)
```

Two write paths into Firestore, same as today: **synchronous** (a user action that
needs an immediate, correct response — "did my post publish, yes/no") goes through a
Route Handler. **Asynchronous** (a side effect of someone else's action that the
original requester doesn't need to wait for — "notify my followers," "recompute a
counter") goes through a Cloud Function trigger. This is decision #4
(`00-product-decisions.md`) made concrete.

**Language**: both layers stay TypeScript. Cloud Functions in Node.js/TS, not Python,
even though `statsengine`/`report-engine` are Python — because the Cloud Functions here
share Firestore document *shapes* with the Next.js app (they read/write the same
`blog_posts`/`blog_authors`/etc. documents `types.ts` already defines), and because
they live in the *same repo* as that app. Splitting language would mean either
duplicating every type in Python or accepting drift; staying TypeScript means
`functions/` can literally import from `src/lib/types.ts` (or a small shared
`src/lib/firestore-types.ts` the Next.js app and Functions both use) with zero
translation layer. This is a different situation from marketing-engine (a genuinely
separate Python service with its own reasons to exist) — don't use that precedent to
justify a Python worker service here.

## 2. Repo topology

**Correction (2026-08-07, after actually building the first two triggers)**: this
section originally assumed a brand-new `functions/` directory inside
`bright-analyst-blog` itself. That was wrong — `analyst-client-v20-standalone/functions/`
already exists as this shared Firebase project's one real Cloud Functions codebase
(the Angular SaaS's `createCustomerProfile`/`syncSubscriptionSnapshot`/
`backfillGuardTrigger`, all Firestore-triggered or callable, 2nd-gen, TypeScript). Since
Cloud Functions deploy per-*project*, not per-app, and this blog shares the
`analystauth` Firebase project with that Angular app, the established convention is
**one functions/ codebase for the whole shared project**, not one per app — matching
how `firestore.rules`/`firestore.indexes.json` already work (also one shared file in
that repo, per §0 of the database doc). New blog-related triggers (`blogFollowMirror`,
`blogFeedFanout`, shipped so far) live there, prefixed `blog` to disambiguate from the
Angular app's own functions in the same `index.ts`. Below is the topology as it
actually is, not the original (wrong) proposal:

```
analyst-client-v20-standalone/
└── functions/                Cloud Functions, Firebase CLI-deployed, ONE shared
    ├── src/                  codebase for the whole analystauth project
    │   ├── index.ts           exports every function, Angular SaaS's AND blog's
    │   ├── firebase.ts        shared initializeApp() guard, imported by every trigger
    │   ├── createCustomerProfile.ts    (Angular SaaS — pre-existing)
    │   ├── syncSubscriptionSnapshot.ts (Angular SaaS — pre-existing)
    │   ├── backfillGuardTrigger.ts     (Angular SaaS — pre-existing)
    │   ├── blogFollowMirror.ts         (blog — follow mirror + counters)
    │   ├── blogFeedFanout.ts           (blog — personalized feed fan-out)
    │   └── ... more blog* triggers as they ship (clap-aggregate,
    │           response-aggregate, notifications, etc. — not yet built)
    ├── package.json           separate deploy unit from either app's own Next.js/
    │                          Angular build (Cloud Functions has its own Node
    │                          runtime/dependency graph)
    └── tsconfig.json

bright-analyst-blog/
└── src/                       existing Next.js app, unchanged structure
    ├── app/api/                route handlers — extended, see §3
    └── lib/
        ├── types.ts            shared Firestore doc shapes — extended per database doc
        └── ...
```

**Type sharing**: unlike the original proposal (which assumed `functions/` could
import straight from `../src/lib/types.ts` via a relative path, true only if both lived
in the same repo), `functions/` now lives in a *different* repo from
`bright-analyst-blog/src/lib/types.ts`. At today's scale (a couple of small,
narrowly-scoped triggers) the Cloud Functions files just re-declare the handful of
fields they actually touch inline (see `blogFeedFanout.ts`'s bracket-accessed fields)
rather than importing the full `BlogPost`/`BlogAuthor` types — avoiding a cross-repo
type-sharing mechanism (npm workspace, published package, or git submodule) that isn't
justified yet. Revisit if the number of blog-specific triggers grows enough that
duplicated field shapes become a real drift risk, not preemptively (decision #11).

## 3. Route handlers — new endpoints

All follow the existing pattern exactly: `verifyRequest`/`verifyRequestForPublish` →
input validation → `checkAndConsumeCreateRateLimit`-style rate limiting where relevant
→ Admin SDK write → `authErrorResponse(err, "METHOD /path")` in the catch block. New
endpoints:

| Endpoint | Method | Purpose | Auth floor |
|---|---|---|---|
| `/api/posts/[slug]` | `PATCH` | Extended to accept `disclosure`, `disclaimer_ack_at`, `topics`, `visibility` | Owner (existing pattern) |
| `/api/posts/[slug]/responses` | `POST` | Create a response (top-level or one-level reply) | `verifyRequestForPublish` (email-verified floor, same as posting) |
| `/api/posts/[slug]/responses/[id]` | `DELETE` | Soft-delete own response (`status: "removed"`) | Owner of the response, or a Publication editor if the post belongs to their Publication |
| `/api/publications` | `POST` | Create a Publication | Internal-allowlist or manually-approved (see database doc §3) |
| `/api/publications/[pubId]` | `PATCH` | Edit name/description/logo/editors | Any current editor |
| `/api/publications/[pubId]/submissions` | `POST` | Submit a post the caller owns | Post owner |
| `/api/publications/[pubId]/submissions/[slug]` | `PATCH` | Approve/reject (sets both the submission and the post's `publication_id` atomically) | A Publication editor |
| `/api/authors/me` | `PATCH` | Extended to accept `pronouns`, `social_links`, `about_html` | Existing owner pattern |

**Not** new route handlers (these are direct, rules-validated client writes per
database doc §9 — no server round-trip needed): claps, follows, bookmarks/lists,
reading history, mutes, notification read-state, reports. Keeping this list short and
explicit matters — it's the actual answer to "which writes need a server in the
middle," and it should stay a deliberate, reviewed list, not something that silently
grows every time someone finds a Route Handler easier to reason about than a security
rule.

## 4. Async workers — trigger catalog

Each entry: trigger, what it does, why it can't just be inline in the route handler
that caused it.

**`clap-aggregate`** — `onWrite` on `blog_posts/{slug}/claps/{uid}`. Recomputes
`clap_count` on the parent post. *Why async*: the aggregate must be the single source
of truth derived from the claps subcollection, never client-asserted (database doc
§5) — this can't be "inline" because the write that creates it is a direct client
write with no server in the loop at all.

**`response-aggregate`** — `onWrite` on `blog_posts/{slug}/responses/{id}`. Recomputes
`response_count` (visible responses only). *Why async, given responses ARE
server-mediated*: could technically be inline in the `POST .../responses` handler, but
keeping it as a trigger means moderation actions (an internal reviewer flipping
`status` to `"removed"` some other way) also correctly update the count without every
mutation path needing to remember to. One writer of the aggregate, always.

**`bookmark-mirror`** — `onWrite` on `blog_authors/{uid}/lists/{listId}/items/{slug}`.
Maintains `blog_posts/{slug}/bookmarked_by/{uid}` and `bookmark_count` (database doc
§8).

**`follow-mirror`** — `onWrite` on `blog_authors/{uid}/following/{followeeUid}`.
Mirrors into the followee's `followers` subcollection, adjusts `follower_count`/
`following_count` on both `blog_authors` docs (or `publications` if `followee_type ==
"publication"`).

**`feed-fanout`** — `onUpdate` on `blog_posts/{slug}` where `status` transitions to
`"published"` (i.e. the diff shows a draft→published transition, or `onCreate` if
created already-published). Reads the author's (and Publication's, if set)
`followers` subcollection, batch-writes a `FeedEntry` into each follower's `feed`
subcollection, chunked to Firestore's 500-writes-per-batch limit. Pseudocode:

```ts
export const feedFanout = onDocumentUpdated("blog_posts/{slug}", async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!after || before?.status === "published" || after.status !== "published") return;

  const followerUids = await collectFollowerUids(after.author_uid, after.publication_id);
  const entry: FeedEntry = {
    post_slug: after.slug, author_uid: after.author_uid, publication_id: after.publication_id ?? null,
    published_at: after.published_at, title: after.title,
    cover_image_url: after.cover_image_url ?? null, added_at: new Date().toISOString(),
  };
  await batchedWrite(followerUids, (uid) =>
    db.doc(`blog_authors/${uid}/feed/${after.slug}`).set(entry));
});
```

**`notifications`** — several small triggers, one per source event
(`onCreate` on `claps/{uid}` → notify the post's `owner_uid`; `onCreate` on
`responses/{id}` → notify the post owner and, if `parent_response_id` is set, the
parent response's author; `onCreate` on `following/{followeeUid}` → notify the
followee; `onUpdate` on `submissions/{slug}` status change → notify the submitting
author). Each just writes one `Notification` doc — deliberately not consolidated into
one giant trigger, so each stays simple and independently testable.

**`author-bio-cache`** — `onUpdate` on `blog_authors/{uid}` where display-relevant
fields (`display_name`, `photo_url`) changed. Batch-updates
`author_display_name_cache`/`author_photo_url_cache` on every post that author owns
(database doc §13). Query `blog_posts.where("author_uid", "==", uid)`, batch-write in
chunks of 500 like `feed-fanout`.

**`email-digest`** (scheduled, e.g. daily via Cloud Scheduler) — for each user with
unread notifications since their `last_digest_sent_at`, render and send a digest email
via Resend (or SendGrid), then update `last_digest_sent_at`. Runs as a single scheduled
function iterating users in pages (not one function invocation per user) to stay within
Cloud Functions' execution time limits at this scale; if the user base grows large
enough that a single scheduled run doesn't fit in the time limit, split into a
fan-out-to-Cloud-Tasks pattern (noted as the scaling trigger, not built now).

**`topic-recompute`** (scheduled, e.g. hourly) — recomputes `post_count` per topic.
Deliberately not event-triggered (a post's `topics` array changing doesn't need to
update a topic's displayed count within milliseconds).

## 5. Sanitization allowlist changes

`sanitize-html.ts`'s `ALLOWED_TAGS` needs to grow alongside the editor's new node types
(frontend doc §5):

```ts
// Post bodies — add table + (optional) syntax-highlighted code block support
const ALLOWED_TAGS = [
  "p", "h2", "h3", "ul", "ol", "li", "strong", "em", "s", "code", "pre", "blockquote",
  "br", "hr", "a",
  "table", "thead", "tbody", "tr", "th", "td",   // NEW — tables
];
const ALLOWED_ATTR = ["href", "class"];           // class NEW — needed for code-block language tagging (e.g. `language-python`) if using code-block-lowlight

// Responses — a STRICTER allowlist, no headings/tables (database doc §5)
const RESPONSE_ALLOWED_TAGS = ["p", "strong", "em", "s", "code", "br", "a"];
```

Chart embeds never enter this allowlist at all — they're stored as structured JSON
(`data`/`chart_requests` fields, already on `BlogPost`) and rendered from that data, so
there's no HTML string for them to sneak through as (frontend doc §5's "safer, no
injection surface" point).

## 6. Auth & authorization

Extends `server-auth.ts`, same shape as the existing `verifyRequest`/
`verifyRequestForPublish`:

```ts
/** For Publication-editor-gated routes (approve/reject submissions, edit Publication
 * settings). Mirrors isInternalTeam()'s pattern in firestore.rules, but checks
 * membership in a specific Publication's editor_uids array rather than an email
 * domain — this can't be expressed as a rules-only check anyway since it needs a
 * cross-document read (the Publication doc) that the mutation itself is also
 * touching, which is exactly the kind of thing route-handler logic (not rules) is
 * for. */
export async function verifyRequestAsEditor(request: Request, pubId: string): Promise<DecodedIdToken> {
  const decoded = await verifyRequest(request);
  const pub = await db.collection("publications").doc(pubId).get();
  if (!pub.exists || !(pub.data()!.editor_uids as string[]).includes(decoded.uid)) {
    throw new AuthError(403, "Not an editor of this publication");
  }
  return decoded;
}
```

Internal-team-only surfaces (moderation review, if/when it graduates beyond "check the
Firestore Console") reuse `isInternalTeam()`'s email-domain check, ported to TypeScript
the same way `require_internal_user()` from marketing-engine's Python already informed
`server-auth.ts`'s existing design.

## 7. Rate limiting

Reuse `checkAndConsumeCreateRateLimit`'s fixed-window Firestore counter pattern,
generalized slightly to take a bucket key instead of being post-creation-specific:

```ts
export async function checkAndConsumeRateLimit(bucket: string, uid: string, opts: { windowMs: number; max: number }): Promise<{ allowed: boolean; retryAfterMs?: number }>
```

New buckets: `responses:{uid}` (prevent comment-spam flooding — e.g. 20/hour, higher
than the 10/hour post-creation limit since responses are lower-stakes but still
abusable), `submissions:{uid}` (prevent spamming a Publication's queue). **Not** rate
limited server-side: claps (bounded to 50/post/user by the Firestore rule itself, not a
time-window concern), follows/bookmarks/mutes (self-scoped, naturally bounded by "how
many things exist to follow/bookmark," not a spam vector), reports (the create-only
rules pattern in database doc §10 already caps this to one doc per report — a
determined abuser mass-filing reports is a real but different problem, worth a rate
limit *if* it becomes one, not preemptively).

## 8. Compliance/moderation workflow (structured guardrails, decision #8)

Two enforcement points, both server-side, neither automated content scanning
(explicitly out of scope — that's the "heavy compliance" tier, not chosen):

1. **Publish-time gate** in `POST`/`PATCH /api/posts`: reject the transition to
   `status: "published"` unless `disclosure.tickers_discussed` and
   `disclosure.conflict_of_interest` are present (empty string is a valid, explicit "no
   conflicts" answer — `undefined`/missing is not) and `disclaimer_ack_at` is set. Same
   pattern as today's `email_verified` gate — a hard 400, not a soft warning.
2. **Publication review gate**: a post can only carry a `publication_id` after an
   editor's `PATCH .../submissions/[slug]` approval (database doc §3) — enforced by the
   route handler doing both writes atomically, not by trusting the client to only call
   this after approval.

No content is scanned for specific buy/sell/price-target language, and there's no
formal retraction/audit-log workflow beyond the existing soft-delete (`status:
"deleted"`) — if that changes, it's an explicit, separate decision to revisit
`00-product-decisions.md` §8, not something to creep in incrementally.

## 9. Observability

Extends the existing pattern rather than adding a new logging stack:

- **Route handlers**: unchanged — `authErrorResponse(err, context)` centralizes
  logging, 4xx `AuthError`s are expected control flow and stay silent, 5xx+unexpected
  errors log via `console.error`, which Cloud Run (App Hosting's runtime) ships to
  Google Cloud Logging automatically.
- **Cloud Functions**: same discipline — structured `console.error`/`console.warn` with
  a consistent prefix per function (`[feed-fanout]`, `[clap-aggregate]`, matching
  `view-dedup.ts`'s existing `[view-dedup]` convention), which Cloud Functions also
  ships to Cloud Logging automatically with no extra config.
- **Alerting**: Cloud Monitoring alert policies on Cloud Functions error rate and
  execution-time-near-timeout, at minimum for `feed-fanout` and `email-digest` (the two
  workers with the widest blast radius if they silently fail — a broken feed fan-out
  means followers quietly stop seeing new posts, with no user-visible error to report
  it). Not building a custom dashboard beyond what Cloud Monitoring gives for free.
- **Firestore usage**: the Firebase Console's own usage tab is sufficient at this
  scale (decision #11) for watching read/write volume and cost — no separate
  cost-monitoring tooling.

## 10. Secrets & environment variables

New additions to the `.env.local.example` table (`MANUAL.md`'s existing format):

| Var | Notes |
|---|---|
| `ALGOLIA_APP_ID` / `ALGOLIA_ADMIN_API_KEY` | Used by the Firestore Algolia extension's own config (set during `firebase ext:install`), not read directly by app code in most cases — the extension manages the sync Cloud Function itself. |
| `ALGOLIA_SEARCH_ONLY_API_KEY` | Public, safe to expose client-side (`NEXT_PUBLIC_...`) — used by the `/search` page's InstantSearch client. Never use the admin key client-side. |
| `RESEND_API_KEY` (or `SENDGRID_API_KEY`) | Server-only, used by the `email-digest` scheduled function. |

Same production-vs-local-dev split as `VIEW_DEDUP_HMAC_SECRET` already establishes:
real secrets in `.env.local` for local dev, set via Firebase App Hosting's own env
config in production, never committed.

## 11. Deployment

- **Next.js app**: unchanged — Firebase App Hosting, GitHub-push-triggered, still
  blocked on the Blaze plan + GitHub repo connection per `MANUAL.md`'s open items.
- **Cloud Functions** (`functions/` — in `analyst-client-v20-standalone`, see §2's
  correction): `firebase deploy --only functions` run from THAT repo, a separate deploy
  step from both App Hosting and from this repo's own `firebase deploy` for
  rules/indexes. Needs the Blaze plan too (Cloud Functions 2nd gen requires it, same
  prerequisite already blocking App Hosting).
- **Firestore rules/indexes**: continue deploying from `analyst-client-v20-standalone`
  per the existing convention (database doc §0 flags this as a real cross-repo
  friction point, not resolved here — revisit only if it causes an actual missed
  deploy, not preemptively).
- **Algolia extension**: installed via `firebase ext:install
  algolia/firestore-algolia-search` (or manually configured equivalent), configured
  against the `blog_posts` collection — this is itself a Cloud Function under the hood,
  but Firebase-managed, not something to hand-write or maintain in `functions/`.

## 12. Testing strategy (solo-team-appropriate, decision #11)

- **Firestore rules**: test new rules against the Firebase Emulator Suite before
  deploying — the existing `firestore.rules` header comment already establishes this
  habit; every new collection's rules in database doc §2–§11 should get at least a
  quick emulator pass (a malicious client trying to write a `clap.count` of 51, or
  write to someone else's `following` subcollection, should be rejected) before they
  ship.
- **Route handlers**: a small set of integration tests against the emulator (or the
  existing live-token-minting approach `MANUAL.md` mentions was already used for
  security testing) for the handlers with real authorization logic — publication
  submission approve/reject, response create/delete, the disclosure publish-gate.
  Simple CRUD extensions (adding a field to an existing PATCH) don't need new test
  investment beyond what's already there.
- **Cloud Functions**: unit-test the pure logic (e.g. "given this list of follower
  uids, does batching chunk correctly at 500") without needing a live Firestore
  connection where possible; the `firebase-functions-test` package's offline mode
  covers most of this.
- **No dedicated e2e suite** — not proportionate to a solo build; manual verification
  against the live app (as `MANUAL.md` already documents doing for the current feature
  set) remains the primary check.

## 13. Cost & scale envelope

Rough tiers, revisit if any of these thresholds is approached:

| Component | Free/cheap up to (approx.) | What changes past it |
|---|---|---|
| Firestore reads/writes | Firebase's free tier (50K reads, 20K writes/day) covers early traffic comfortably given ISR caching keeps most reads off Firestore entirely | Move to Blaze pay-as-you-go pricing (already required for App Hosting/Functions regardless) — cost scales with actual usage, no cliff |
| Algolia | Free tier: 10K records, 10K searches/month | Paid tier (usage-based) — watch this specifically once `/search` gets real traffic, it's the one dependency with the lowest free ceiling |
| Cloud Functions invocations | 2M invocations/month free (2nd gen) | Fan-out functions (feed, notifications) are the ones that scale with engagement, not raw traffic — watch these first |
| Resend/SendGrid | Free tier: a few thousand emails/month | Digest emails scale with active-user-count × digest-frequency, easy to estimate in advance |
| Firebase App Hosting (Cloud Run) | Pay-as-you-go from the start (Blaze required) | Scales with SSR render volume; ISR caching (frontend doc §10) is the main lever to keep this low |

None of these require a pre-emptive architecture change — the design throughout this
doc (denormalized counters over live aggregation queries, ISR over SSR-everywhere,
Algolia's managed extension over a hand-rolled sync service) already biases toward the
cheap/simple side by default, consistent with decision #11.

## 14. Scaling triggers — when to revisit the solo-team simplifications

A checklist for "this assumption was fine at launch, reconsider it now":

- **Sharded counters** (database doc §5) — once a single post plausibly gets
  hundreds of claps/sec (viral spike), not before.
- **Cloud Tasks-based fan-out** (§4, `feed-fanout`/`email-digest`) — once a single
  author/Publication's follower count is large enough that one function invocation's
  batch-write loop risks the execution time limit.
- **Firestore rules/indexes moving into this repo** (§11) — if the cross-repo deploy
  step causes an actual missed/late deploy more than once; not worth the migration
  effort preemptively.
- **A real moderation dashboard** (§8, database doc §10) — once `reports` volume
  exceeds what's comfortable to triage via the Firestore Console directly.
- **Splitting Cloud Functions into more than one deploy unit** (§2) — if `functions/`
  grows large enough that a single deploy touching one trigger meaningfully risks
  redeploying/cold-starting unrelated ones (2nd-gen functions deploy independently by
  default, so this is a low-likelihood trigger, noted for completeness).
- **Adding a second person to the team** (decision #11 itself) — re-read every
  "solo-appropriate" call in this doc at that point; several (no shared-package
  tooling, no PR-review process, no dedicated moderation UI) are explicitly sized for
  one person and should be revisited together, not one at a time.
