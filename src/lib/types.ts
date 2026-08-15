// Mirrors marketing-engine's publishers/blog.py write shape (blog_posts/{slug})
// and the aggregator data shapes it embeds — keep in sync by hand, no shared
// type generation exists between these repos.

export type ContentType = "ticker" | "compare" | "sector" | "sector_compare";
export type ChartType = "price_history" | "comparison" | "risk_drawdown" | "equity_curve";

export interface ImageAsset {
  id: string;
  master_url: string;
  variants: Record<string, string>;
}

export type PostSource = "ai_pipeline" | "user_submitted";
export type PostStatus = "draft" | "published" | "unlisted" | "deleted";

export interface BlogPost {
  slug: string;
  job_id: string | null; // null for user_submitted posts — no marketing-engine job backs them
  title: string;
  subheadline: string;
  html_content: string;
  meta_description: string;
  content_type: ContentType;
  entities: string[];
  hashtags: string[];
  images: ImageAsset[];
  data: Record<string, unknown>; // TickerData | ComparisonData shape, see charts/chart-grid.tsx
  chart_requests: ChartType[];
  published_at: string;
  // Fields below are new (unified blog_posts schema, house + community
  // content) — optional because the 2 posts published before this schema
  // existed predate them; every read path must tolerate their absence
  // rather than assume they're always present (same defensive-parsing
  // lesson as bright-analyst-internal's normalizeJob()).
  date_modified?: string;
  source?: PostSource;
  status?: PostStatus;
  owner_uid?: string | null; // AUTHORIZATION field — who may edit/delete. null/absent for ai_pipeline.
  author_uid?: string; // DISPLAY/ATTRIBUTION field — resolves against blog_authors/{uid}
  // Denormalized at read-time by blog-data.ts resolveAuthors() for feed cards
  author_display_name?: string;
  author_photo_url?: string;
  author_slug?: string;
  view_count?: number;

  // Curated discovery taxonomy (docs/02-database-design-doc.md §11,
  // docs/01-frontend-design-doc.md §15) — DISTINCT from `entities`
  // (tickers/companies, auto-suggested) and `hashtags` (freeform, author-
  // invented). 1-3 topic_ids chosen from the fixed, admin-managed list in
  // src/lib/topics.ts, picked at publish time. Powers /topics/[topic] hub
  // pages and (eventually) /following's topic-based personalization.
  topics?: string[];

  // Publications (Phase 4, docs/02-database-design-doc.md §3) — ref to
  // publications/{pubId}, set ONLY by the approve step of
  // POST /api/publications/[pubId]/submissions/[slug]/decide, never
  // client-writable directly (blog_posts stays `allow write: if false`
  // end to end). null/absent = personal post, today's default model,
  // unchanged. A post's OWN publish state is independent of this — a post
  // is fully public the moment its own status is "published"; Publication
  // curation is a Boost-style upgrade on top of an already-public post
  // (docs/01-frontend-design-doc.md §15's "Boost" mapping), not a
  // publish gate. See Publication/PublicationSubmission below.
  publication_id?: string | null;
  // Denormalized alongside publication_id at approval time — NOT in the
  // original schema sketch, added so PostCard/the topic hub's "Curated in
  // [Topic]" strip can render a "Published in X" badge without an N+1 fetch
  // of the Publication doc per post, same reasoning as FeedEntry/
  // Notification's own preview fields.
  publication_name?: string | null;

  // Compliance — see docs/00-product-decisions.md #8 ("structured guardrails").
  // Optional because posts published before this schema existed predate it,
  // same defensive-parsing rule as source/status above. Required by the
  // POST/PATCH /api/posts route handlers before a post may transition to
  // status "published" (not enforced for drafts).
  disclosure?: {
    tickers_discussed: string[]; // mirrors `entities` at save time — authors aren't asked to enter tickers twice
    conflict_of_interest: string; // "" is a valid, explicit "no conflicts" answer; missing is not
  };
  disclaimer_ack_at?: string; // ISO timestamp, stamped server-side (never trusted from the client) the first time a post goes published
}

// blog_posts/{slug}/responses/{responseId} — see docs/02-database-design-doc.md §5.
// One level of nesting only (parent_response_id must itself be null on the
// parent) — matches the "Hide replies" collapse UI in the reference product.
// "removed" (self-delete, by the response's own author) vs "hidden" (added
// 2026-08-08 — the POST OWNER's moderation action on someone ELSE's
// response) are deliberately distinct: "removed" is permanent from the UI's
// perspective; "hidden" is reversible (Medium's own "Hiding Responses"
// model — confirmed via their Help Center — not a permanent delete) and
// stays visible to the post owner (with an Unhide action) even though it's
// excluded from the public thread by the same query-level status filter.
export type ResponseStatus = "visible" | "removed" | "hidden";

export interface BlogResponse {
  response_id: string;
  author_uid: string;
  html_content: string; // built + sanitized server-side from plain text, see sanitize-html.ts's buildResponseHtml
  parent_response_id: string | null;
  highlight_id: string | null; // set if this response was created via "comment on a highlight" — see Highlight below
  created_at: string;
  status: ResponseStatus;
}

// blog_posts/{slug}/claps/{uid} — doc id IS the clapper's uid, one doc per
// (reader, post). Written directly by the client (rules-validated: bounded
// 1-50, monotonically increasing only) — see docs/02-database-design-doc.md
// §5 for why this is safe as a direct client write while responses aren't.
export interface Clap {
  count: number;
  updated_at: unknown; // Firestore server timestamp on write; a JS Date once read back
}

// blog_posts/{slug}/highlights/{highlightId} — docs/02-database-design-doc.md
// §6. Direct client write (same reasoning as claps — no free-text content
// for a route handler to sanitize; quote_text is a verbatim copy of
// already-published, already-sanitized article text, not new user input).
// Simplified from the original schema's private/public toggle for this
// pass: every highlight created via the UI is `visibility: "public"` —
// selecting text to discuss it publicly is the primary use case this
// feature ships for; a private "personal highlighting" mode is a real,
// separate feature left for later (the field stays in the type so adding
// it isn't a breaking change).
export interface Highlight {
  highlight_id: string;
  author_uid: string;
  quote_text: string;
  anchor: {
    exact: string;
    prefix: string;
    suffix: string;
  };
  created_at: unknown; // Firestore server timestamp on write; a JS Date once read back
  visibility: "private" | "public";
}

// blog_authors/{uid}/mutes/{targetId} — docs/02-database-design-doc.md §10.
// Direct client write, self-scoped, same shape as following/topic_follows.
// Applied as a pure READ-TIME filter — see /following/page.tsx. Explicitly
// NOT applied to /latest or /trending: both are ISR-cached and shared
// across every visitor (revalidate=60, no per-user render), so a signed-in
// reader's personal mutes can't be woven into that server render without
// breaking the caching model entirely — a real architectural constraint,
// not an oversight. Revisit only if those pages move to per-user SSR for
// other reasons.
export interface Mute {
  target_type: "author" | "publication" | "topic";
  created_at: unknown;
}

// blog_authors/{uid}/reposts/{postSlug} — NOT in the original schema doc at
// all (docs/02 has no repost schema; only the frontend route table
// mentions a "Reposts" tab on /author/[slug]). Designed for this pass:
// direct client write, self-scoped, publicly readable (so anyone visiting
// a profile can see what they've reposted, same visibility model as the
// follow graph). Deliberately NOT wired into /following's fan-out or
// read-time merge — that would mean "posts reposted by authors I follow"
// showing up in my feed, a real, reasonable feature, just a separate scope
// decision left for later rather than folded in here.
export interface Repost {
  reposted_at: unknown;
}

// reports/{reportId} — ROOT collection, docs/02-database-design-doc.md §10.
// Create-only from the client (firestore.rules), exactly the same pattern
// the live rules already use for contacts/mail — reporter_uid must match
// the caller's own token-verified uid, status must start "pending". No
// moderation dashboard UI built this pass (per decision #11 — Firestore
// Console is enough at this scale); read/update/delete stay `if false` for
// every client.
export type ReportTargetType = "post" | "response";
export type ReportStatus = "pending" | "actioned" | "dismissed";

export interface Report {
  reporter_uid: string;
  target_type: ReportTargetType;
  target_path: string; // e.g. "blog_posts/abc-123" or "blog_posts/abc-123/responses/xyz"
  reason: string;
  note: string | null;
  status: ReportStatus;
  created_at: unknown;
  reviewed_by_uid: string | null;
  reviewed_at: string | null;
}

// blog_authors/{uid} — the single source of truth for byline/bio display,
// house or community, shared between marketing-engine's AI-pipeline publish
// flow and this app's own /api/authors/me route. Never denormalized onto
// individual posts — always resolved live so a bio edit reflects everywhere.
export interface BlogAuthor {
  uid: string;
  display_name: string;
  title: string;
  bio: string;
  photo_url: string;
  slug: string; // generated from display_name at profile-creation time, immutable after

  // Denormalized, Cloud-Function-maintained (blogFollowMirror, see
  // docs/02-database-design-doc.md §7) — never client-written. Optional
  // because every profile that predates the follow feature is missing them
  // (same defensive-parsing rule as every other field added after launch).
  follower_count?: number;
  following_count?: number;

  // Added 2026-08-08 — who can see the RESOLVED followers/following list
  // (GET /api/authors/[slug]/followers|following), not the follower_count
  // number itself (that stays public regardless, unchanged). Optional,
  // absent-means-"public": every profile predating this feature has no
  // opinion either way, and defaulting new profiles to public too avoids a
  // surprising "why is everyone suddenly private" behavior change.
  followers_visibility?: "public" | "private";

  // E-E-A-T credential/trust signals — surfaced as `sameAs` on the Person
  // JSON-LD (author/[slug]/page.tsx), the standard Google/schema.org author-
  // disambiguation signal. Sketched (never shipped) in
  // docs/02-database-design-doc.md §4; optional for the same
  // predates-the-feature reason as follower_count above.
  social_links?: { platform: string; url: string }[];
}

// blog_authors/{uid}/following/{followeeUid} — DIRECT client write (this
// user follows someone), see docs/02-database-design-doc.md §7. Publications
// aren't built yet (Phase 4) — followee_type is forward-compatible with the
// schema but the app only ever writes "author" today.
export interface Following {
  followee_type: "author" | "publication";
  created_at: unknown; // Firestore server timestamp on write; a JS Date once read back — same reasoning as Clap.updated_at
}

// blog_authors/{uid}/followers/{followerUid} — mirror of Following above,
// Cloud-Function-written only (blogFollowMirror).
export interface Follower {
  created_at: string;
}

// blog_authors/{uid}/feed/{postSlug} — precomputed personalized feed,
// Cloud-Function-written only (blogFeedFanout) — denormalized preview
// fields so /following never needs to N+1-fetch full post docs.
export interface FeedEntry {
  post_slug: string;
  author_uid: string;
  publication_id: string | null;
  published_at: string;
  title: string;
  cover_image_url: string | null;
  added_at: string;
}

// topics/{topicId} — small, curated taxonomy (docs/02-database-design-doc.md
// §11), admin-managed (`allow write: if false` for clients — seeded via a
// one-off script, see scripts/seed-topics or the admin console). topic_id ==
// slug == doc id, matching the blog_posts/blog_authors convention.
export interface Topic {
  topic_id: string;
  name: string;
  description: string | null;
  category: string; // "By strategy" | "By vehicle" | etc. — grouping for the /topics index page, not a separate collection (only ~18 topics total, doesn't need to be normalized out)
  // Denormalized, Cloud-Function-maintained (blogTopicFollowCounter) — never
  // client-written. post_count is intentionally NOT maintained by a trigger
  // (docs/02 §11: "low value in keeping this second-to-second fresh") —
  // computed on demand via a count() aggregation query instead, see
  // src/lib/blog-data.ts.
  follower_count?: number;
}

// blog_authors/{uid}/topic_follows/{topicId} — DIRECT client write, same
// self-scoped pattern as Following (§7). No mirror subcollection on the
// topic side (unlike author follows) — nothing today needs "list of who
// follows this topic," only the aggregate count.
export interface TopicFollow {
  created_at: unknown; // Firestore server timestamp on write; a JS Date once read back — same reasoning as Clap.updated_at
}

// publications/{pubId} — docs/02-database-design-doc.md §3, Phase 4, shipped
// 2026-08-07. `pub_id` IS the doc id IS the slug, same `.create()`-uniqueness
// pattern as blog_posts (see generateUniquePublicationSlug in slug.ts).
// `allow write: if false` end to end — every mutation (create, submit,
// approve/reject) goes through a route handler under
// src/app/api/publications/*, same server-mediated-writes-only convention as
// blog_posts itself. Who may CREATE one is gated server-side to
// @brightanalyst.com accounts (isInternalTeam()'s exact email-domain check,
// reimplemented in the route handler rather than shared with
// firestore.rules — see that route's own comment) — the doc's own "admin
// allowlist vs. self-serve request queue" question, resolved to the simpler
// of the two for v1; a self-serve request flow is a real, separate feature
// if this product ever needs outside-vetted-analyst Publications.
export interface Publication {
  pub_id: string;
  name: string;
  slug: string;
  description: string;
  logo_url: string | null;
  cover_url: string | null;
  // Surfaced as `sameAs` on the Organization JSON-LD (publication/[slug]/
  // page.tsx) — same E-E-A-T reasoning as BlogAuthor.social_links above.
  website_url?: string | null;
  owner_uid: string;
  editor_uids: string[]; // includes owner_uid; anyone in this array may review submissions
  disclosure_policy: string | null;
  status: "active" | "archived";
  follower_count?: number; // NOT maintained yet — publication-follow is deliberately out of scope this pass, see backlog
  created_at: string;
}

// publications/{pubId}/submissions/{postSlug} — doc id IS the post's slug (a
// post can have at most one submission per Publication; nothing stops
// submitting the SAME post to two DIFFERENT Publications' queues
// simultaneously, since those are different doc paths — the approve route
// guards against a double-approval race by re-checking the post is still
// unclaimed at approval time, see its own comment, rather than a
// collection-group uniqueness check across every Publication). `allow read,
// write: if false` — nothing about the queue needs a direct client read,
// the queue page is SSR via the Admin SDK, exactly matching this doc's own
// recommendation.
export interface PublicationSubmission {
  post_slug: string;
  submitted_by_uid: string;
  submitted_at: string;
  status: "pending" | "approved" | "rejected";
  reviewed_by_uid: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  // Denormalized at submit time — same reasoning as FeedEntry/Notification's
  // own preview fields, so the SSR queue page never N+1-fetches the post
  // doc just to show a title in the list.
  post_title: string | null;
}

// blog_authors/{uid}/notifications/{notificationId} — docs/02-database-design-doc.md
// §9. Written ONLY by Cloud Functions (blogClapNotifier/blogResponseNotifier/
// blogFollowMirror's new notification write) — the client never creates one
// directly, same reasoning as follower_count: a client could otherwise fake
// its own notifications. The client MAY update its own docs, but only the
// `read`/`read_at` fields (firestore.rules enforces this with the same
// `diff().affectedKeys().hasOnly([...])` pattern as `customers/{uid}`).
//
// Scoped down from the full type union this pass: "clap"/"response"/"follow"/
// "new_post" are the ones with a real writer. "new_post" (added 2026-08-08)
// piggybacks on the existing blogFeedFanout Cloud Function trigger in
// analyst-client-v20-standalone/functions — same draft→published transition
// that already fans the post out to followers' /following feed, now also
// writing one of these per follower. "mention" has no @mention-parsing
// feature built; "publication_submission"/"publication_decision" have no
// writer wired up yet EITHER, even now that Publications exist (Phase 4,
// shipped 2026-08-07) — the submission/decide route handlers don't notify
// anyone yet, a real, cheap follow-up left for later rather than folded in
// here — the union stays forward-compatible with the original schema rather
// than narrowed, so adding those writers later isn't a breaking change to
// this type.
export type NotificationType = "clap" | "response" | "follow" | "new_post" | "mention" | "publication_submission" | "publication_decision";

export interface Notification {
  notification_id: string;
  type: NotificationType;
  actor_uid: string | null;
  post_slug: string | null;
  publication_id: string | null;
  created_at: unknown; // Firestore server timestamp on write; a JS Date once read back
  read: boolean;
  read_at: string | null;

  // Denormalized at write time by the Cloud Function that creates this doc
  // (blogClapNotifier/blogResponseNotifier/blogFollowMirror) — NOT in the
  // original schema sketch, added so the notification bell can render
  // "X clapped your post 'Y'" without an N+1 client fetch per notification,
  // same reasoning docs/02-database-design-doc.md §7 already gives for
  // FeedEntry's own preview fields.
  actor_display_name: string | null;
  actor_photo_url: string | null;
  actor_slug: string | null; // so a "follow" notification can link to /author/[slug] without a uid->slug lookup
  post_title: string | null;
}

// blog_authors/{uid}/lists/{listId} — docs/02-database-design-doc.md §8, the
// full named-lists design. Shipped 2026-08-08, replacing the single-implicit-
// list v1 that shipped 2026-08-07 (that version's flat `bookmarks/{postSlug}`
// collection is gone — nothing reads or writes it anymore, this is a clean
// cutover, not a migration, since no real reader data existed against it
// yet). `list_id` doubles as the Firestore-auto-generated doc id AND a
// stored field — the field copy is what lets a public list be resolved by
// id ALONE via a `collectionGroup("lists")` query (docs/02 §8: "a public
// list is viewable at /library/lists/[listId] by anyone with the link" —
// the viewer doesn't know the owner's uid up front, so the lookup can't be a
// direct path get()). `owner_uid` is denormalized for the identical reason:
// firestore.rules' collection-group match needs an ownership check without
// parsing `{path=**}` back into a uid.
export interface ReadingList {
  list_id: string;
  owner_uid: string;
  name: string;
  description: string | null;
  is_private: boolean; // default true — the reader's default "Reading list" and every new list start private; a list is public only once explicitly toggled
  created_at: unknown; // Firestore server timestamp on write; a JS Date once read back
}

// blog_authors/{uid}/lists/{listId}/items/{postSlug} — owner_uid/is_private
// are denormalized from the parent list (kept in sync by updateList()
// whenever is_private changes, see reading-lists.ts) rather than each
// item's rules doing a cross-document get() on the parent list — simpler
// and more reliably correct than a get()-based check, same "denormalize
// rather than cross-reference" preference this codebase already has
// everywhere else (FeedEntry, Notification, etc.).
export interface ReadingListItem {
  added_at: unknown;
  owner_uid: string;
  is_private: boolean;
}

// ── Chart-relevant subset of the aggregator data (app/aggregator/models.py,
// risk.py) — only what chart-grid.tsx actually reads. ──

export interface PriceHistoryPoint {
  date: string;
  close: number | null;
  volume: number | null;
}

export interface PriceSummary {
  sparkline: number[];
}

export interface EquityCurvePoint {
  date: string;
  portfolio_value: number;
  benchmark_value: number | null;
  portfolio_return_pct: number;
  benchmark_return_pct: number | null;
}

export interface DrawdownPeriod {
  start_date: string;
  bottom_date: string;
  end_date: string | null;
  drawdown_pct: number;
  length_days: number;
  recovery_days: number | null;
}

export interface RiskProfile {
  benchmark_ticker: string;
  top_drawdowns: DrawdownPeriod[];
  equity_curve: EquityCurvePoint[];
}

export interface CompanyProfile {
  ticker: string;
}

export interface TickerData {
  profile: CompanyProfile;
  price: PriceSummary;
  price_history: PriceHistoryPoint[];
  risk: RiskProfile | null;
}

export interface MetricComparison {
  metric: string;
  values: Record<string, number | null>;
  leader: string | null;
}

export interface ComparisonData {
  tickers: TickerData[];
  metrics: MetricComparison[];
}
