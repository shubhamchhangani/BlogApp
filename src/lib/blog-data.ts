import "server-only";

import { AggregateField, FieldPath } from "firebase-admin/firestore";

import { db } from "@/lib/firebase-admin";
import type { BlogAuthor, BlogPost, BlogResponse, Highlight, Publication, PublicationSubmission, Topic } from "@/lib/types";

// Posts published before the source/status/owner_uid schema existed (the 2
// original AI-pipeline posts) have no `status` field at all — treated as
// publicly visible (equivalent to "published") until the one-off backfill
// script sets it explicitly, rather than accidentally disappearing them.
function isPubliclyVisible(post: BlogPost): boolean {
  return post.status === "published" || post.status === undefined;
}

// Composite indexes these queries need (see firestore.indexes.json) have to
// be created once via the Firebase Console/CLI before they can succeed —
// Firestore returns FAILED_PRECONDITION (gRPC code 9) with a direct
// "create it here" console link until an exact-matching index exists, and
// index builds are eventually-consistent even once created/deployed.
// Firestore index matching is EXACT-PREFIX, not "any index covering these
// fields" — a query with no `status` filter (this file deliberately never
// filters status at the Firestore level, see isPubliclyVisible() above)
// needs an index with no `status` field in it either, or the deploy
// silently doesn't serve it (a real bug hit once already: the first
// deployed index for listPostsByEntity had `status` as a middle field,
// which didn't match this query's actual 2-field shape at all).
// Degrading to an empty result (rather than letting the whole page/build
// crash on one missing/mismatched index) means the rest of the site still
// works while it propagates — ticker/sector hub pages just come up empty
// until then, not 500.
async function safeQuery<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 9) {
      console.warn("[blog-data] Firestore composite index not ready yet — see firestore.indexes.json. Falling back to empty result.");
      return fallback;
    }
    throw err;
  }
}

async function resolveAuthorsForPosts(posts: BlogPost[]): Promise<BlogPost[]> {
  if (posts.length === 0) return posts;
  const uids = [...new Set(posts.map((p) => p.author_uid).filter((uid): uid is string => !!uid))];
  if (uids.length === 0) return posts;

  const authors = new Map<string, BlogAuthor>();

  // Chunk into 30 to stay safe under Firestore's `in` limit of 30
  for (let i = 0; i < uids.length; i += 30) {
    const chunk = uids.slice(i, i + 30);
    const snap = await db.collection("blog_authors").where(FieldPath.documentId(), "in", chunk).get();
    for (const doc of snap.docs) {
      authors.set(doc.id, doc.data() as BlogAuthor);
    }
  }

  return posts.map((post) => {
    if (post.author_uid) {
      const author = authors.get(post.author_uid);
      if (author) {
        return {
          ...post,
          author_display_name: author.display_name,
          author_photo_url: author.photo_url,
          author_slug: author.slug,
        };
      }
    }
    return post;
  });
}

export async function listPosts(limit = 50): Promise<BlogPost[]> {
  // Not a `.where("status","==","published")` Firestore filter — that would
  // silently exclude the pre-schema docs (no `status` field to match at
  // all) until the backfill runs. Filtering in-memory after the read keeps
  // both old and new docs visible with one rule (isPubliclyVisible).
  const snapshot = await db.collection("blog_posts").orderBy("published_at", "desc").limit(limit * 2).get();
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

export async function getPostBySlug(slug: string): Promise<BlogPost | null> {
  const doc = await db.collection("blog_posts").doc(slug).get();
  return doc.exists ? (doc.data() as BlogPost) : null;
}

export async function listAllSlugs(): Promise<string[]> {
  const snapshot = await db.collection("blog_posts").select("status").get();
  return snapshot.docs.filter((doc) => isPubliclyVisible(doc.data() as BlogPost)).map((doc) => doc.id);
}

// Ticker/sector hub pages — requires the `entities` (array-contains) +
// `published_at` (desc) composite index in firestore.indexes.json. `entity`
// must already be normalized (uppercase tickers, exact sector name) — see
// marketing-engine's normalize_entities() for the write-side counterpart.
export async function listPostsByEntity(entity: string, limit = 50): Promise<BlogPost[]> {
  const snapshot = await safeQuery(
    () => db.collection("blog_posts").where("entities", "array-contains", entity).orderBy("published_at", "desc").limit(limit * 2).get(),
    null,
  );
  if (!snapshot) return [];
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

export async function listPostsByAuthor(authorUid: string, limit = 50): Promise<BlogPost[]> {
  const snapshot = await safeQuery(
    () => db.collection("blog_posts").where("author_uid", "==", authorUid).orderBy("published_at", "desc").limit(limit * 2).get(),
    null,
  );
  if (!snapshot) return [];
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

// /topics/[topic] hub pages — requires the `topics` (array-contains) +
// `published_at` (desc) composite index in firestore.indexes.json.
export async function listPostsByTopic(topicId: string, limit = 50): Promise<BlogPost[]> {
  const snapshot = await safeQuery(
    () => db.collection("blog_posts").where("topics", "array-contains", topicId).orderBy("published_at", "desc").limit(limit * 2).get(),
    null,
  );
  if (!snapshot) return [];
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

// Powers /following's topic-follows merge (docs/04-backlog.md — read-time
// merge, deliberately not a second Cloud-Function fan-out pipe: a topic can
// have far more followers than any one author, so per-topic-follower fan-
// out doesn't reuse the author-follow architecture's cost model safely).
// `array-contains-any` uses the SAME index shape as `array-contains` for
// this field (Firestore treats both identically for indexing purposes), so
// this reuses the already-deployed (topics, published_at) composite index
// — no new index needed. Capped to 10 topic IDs: Firestore's own hard
// limit on `array-contains-any`, not a value judgment about how many topics
// are "enough" — callers should pass at most the caller's 10
// most-recently-followed topics.
export async function listPostsByTopics(topicIds: string[], limit = 50): Promise<BlogPost[]> {
  if (topicIds.length === 0) return [];
  const snapshot = await safeQuery(
    () =>
      db
        .collection("blog_posts")
        .where("topics", "array-contains-any", topicIds.slice(0, 10))
        .orderBy("published_at", "desc")
        .limit(limit * 2)
        .get(),
    null,
  );
  if (!snapshot) return [];
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

// Distinct entities across all publicly-visible posts, for hub pages'
// generateStaticParams(). Scans the full (small-scale) collection rather
// than a dedicated rollup doc — fine at current volume; would need a
// maintained index doc if the archive grows large enough for this to be
// a real cost.
export async function listDistinctEntities(): Promise<string[]> {
  const snapshot = await db.collection("blog_posts").select("entities", "status").get();
  const set = new Set<string>();
  for (const doc of snapshot.docs) {
    const post = doc.data() as Pick<BlogPost, "entities" | "status">;
    if (!isPubliclyVisible(post as BlogPost)) continue;
    for (const entity of post.entities ?? []) set.add(entity);
  }
  return [...set];
}

// blog_authors — public byline/bio, resolved live per post (never
// denormalized) so an edit reflects everywhere immediately. See types.ts.
export async function getAuthorByUid(uid: string): Promise<BlogAuthor | null> {
  const doc = await db.collection("blog_authors").doc(uid).get();
  return doc.exists ? (doc.data() as BlogAuthor) : null;
}

export async function getAuthorBySlug(slug: string): Promise<BlogAuthor | null> {
  const snapshot = await db.collection("blog_authors").where("slug", "==", slug).limit(1).get();
  return snapshot.empty ? null : (snapshot.docs[0].data() as BlogAuthor);
}

export async function listAuthorSlugs(): Promise<string[]> {
  const snapshot = await db.collection("blog_authors").select("slug").get();
  return snapshot.docs.map((doc) => (doc.data() as { slug: string }).slug).filter(Boolean);
}

// /authors directory (docs/04-backlog.md's "author discovery" gap) — most-
// followed first, the same "Who to follow" framing Medium itself uses
// (researched, not guessed — see that backlog entry's sources). Full scan,
// no pagination: fine at "tens of authors" scale, same reasoning as
// listDistinctEntities above.
export async function listAuthors(): Promise<BlogAuthor[]> {
  const snapshot = await db.collection("blog_authors").get();
  return snapshot.docs
    .map((doc) => doc.data() as BlogAuthor)
    .sort((a, b) => (b.follower_count ?? 0) - (a.follower_count ?? 0));
}

// /author/[slug]'s Reposts section — resolves the reposted slugs to full
// posts (small N per author at this scale, same "N individual reads is
// fine here" reasoning as getTopAuthorsByTopic's author resolution).
// Filters isPubliclyVisible defensively — a post can be un-published or
// soft-deleted after being reposted, and a repost record shouldn't make a
// draft/removed post visible on someone's profile.
export async function listRepostsByAuthor(uid: string, limit = 50): Promise<BlogPost[]> {
  const snapshot = await db.collection(`blog_authors/${uid}/reposts`).orderBy("reposted_at", "desc").limit(limit).get();
  const rawPosts = await Promise.all(snapshot.docs.map((doc) => getPostBySlug(doc.id)));
  const posts = rawPosts.filter((post): post is BlogPost => post !== null && isPubliclyVisible(post));
  return resolveAuthorsForPosts(posts);
}

// "Activity" tab (docs/04-backlog.md's author-page write-up) — deliberately
// NOT a real event-log collection (would need a new Cloud-Function-written
// collection recording every clap/response/publish/repost, meaningful new
// infra for a "nice to have" profile tab). Instead: merge the two chronological
// signals this author profile ALREADY fetches — their own published posts and
// their reposts — into one timeline. Each item keeps its own timestamp (a
// post's `published_at`, a repost's `reposted_at`, which listRepostsByAuthor
// above doesn't preserve since it only returns the reposted BlogPost itself)
// so the merge sorts correctly across both kinds.
export interface ActivityItem {
  type: "published" | "reposted";
  at: string;
  post: BlogPost;
}

export async function listActivityByAuthor(uid: string, limit = 50): Promise<ActivityItem[]> {
  const [posts, repostsSnapshot] = await Promise.all([
    listPostsByAuthor(uid, limit),
    db.collection(`blog_authors/${uid}/reposts`).orderBy("reposted_at", "desc").limit(limit).get(),
  ]);

  const repostedPosts = await Promise.all(
    repostsSnapshot.docs.map(async (doc): Promise<ActivityItem | null> => {
      const post = await getPostBySlug(doc.id);
      const repostedAt = doc.data().reposted_at?.toDate?.()?.toISOString?.() ?? null;
      return post && isPubliclyVisible(post) && repostedAt ? { type: "reposted", at: repostedAt, post } : null;
    }),
  );

  const items: ActivityItem[] = [
    ...posts.map((post): ActivityItem => ({ type: "published", at: post.published_at, post })),
    ...repostedPosts.filter((item): item is ActivityItem => item !== null),
  ];
  return items.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, limit);
}

// ── Responses & claps — see docs/02-database-design-doc.md §5 ──

// Visible responses for one post, oldest first — the article page builds
// the top-level/reply tree client-side (see ResponseThread) rather than
// this doing a second query per parent, so one composite index (status +
// created_at) covers it. Needs the status+created_at composite index on the
// `responses` collection group (see firestore.indexes.json in
// analyst-client-v20-standalone) — degrades to empty via safeQuery() until
// that's deployed, same pattern as every other query in this file.
export async function listVisibleResponses(slug: string): Promise<BlogResponse[]> {
  const snapshot = await safeQuery(
    () =>
      db.collection("blog_posts").doc(slug).collection("responses").where("status", "==", "visible").orderBy("created_at", "asc").get(),
    null,
  );
  if (!snapshot) return [];
  return snapshot.docs.map((doc) => doc.data() as BlogResponse);
}

// Sum of every clapper's `count` field — the total is intentionally NOT a
// denormalized field on blog_posts (that would need a Cloud Function to stay
// correct, see docs/02-database-design-doc.md §5's "aggregate consistency"
// note); a native Firestore sum() aggregation query is cheap enough at
// single-post-page read volume and needs no extra infrastructure.
export async function getClapTotal(slug: string): Promise<number> {
  const snapshot = await db
    .collection("blog_posts")
    .doc(slug)
    .collection("claps")
    .aggregate({ total: AggregateField.sum("count") })
    .get();
  return snapshot.data().total ?? 0;
}

// blog_posts/{slug}/highlights — the one place existing highlights surface
// back to readers this pass (see HighlightableBody's docstring for why
// there's no inline colored-span rendering across the body). Groups recent
// highlights by their exact quote text and returns the most-repeated one —
// the "N readers highlighted this" pull-quote, à la Medium/Kindle. Requires
// count >= 2 so a single reader's own highlight never gets surfaced back at
// them as a "top" highlight.
export async function getTopHighlight(slug: string): Promise<{ quote_text: string; count: number } | null> {
  const snapshot = await safeQuery(
    () => db.collection("blog_posts").doc(slug).collection("highlights").orderBy("created_at", "desc").limit(200).get(),
    null,
  );
  if (!snapshot || snapshot.empty) return null;

  const counts = new Map<string, number>();
  for (const doc of snapshot.docs) {
    const quote = (doc.data().quote_text as string | undefined)?.trim();
    if (quote) counts.set(quote, (counts.get(quote) ?? 0) + 1);
  }

  let top: { quote_text: string; count: number } | null = null;
  for (const [quote_text, count] of counts) {
    if (count >= 2 && (!top || count > top.count)) top = { quote_text, count };
  }
  return top;
}

export async function listHighlights(slug: string): Promise<Highlight[]> {
  const snapshot = await safeQuery(
    () => db.collection("blog_posts").doc(slug).collection("highlights").where("visibility", "==", "public").orderBy("created_at", "desc").get(),
    null,
  );
  if (!snapshot) return [];
  return snapshot.docs.map((doc) => doc.data() as Highlight);
}

// ── Topics — see docs/02-database-design-doc.md §11 ──

export async function listTopics(): Promise<Topic[]> {
  const snapshot = await db.collection("topics").get();
  return snapshot.docs.map((doc) => doc.data() as Topic);
}

export async function getTopicById(topicId: string): Promise<Topic | null> {
  const doc = await db.collection("topics").doc(topicId).get();
  return doc.exists ? (doc.data() as Topic) : null;
}

// post_count is deliberately NOT a denormalized field maintained by a
// trigger (docs/02 §11: "low value in keeping this second-to-second fresh")
// — a native Firestore count() aggregation query is cheap enough at this
// scale and needs no extra Cloud Function, same reasoning as getClapTotal
// above choosing sum() over a maintained counter.
export async function getPostCountByTopic(topicId: string): Promise<number> {
  const snapshot = await safeQuery(
    () => db.collection("blog_posts").where("topics", "array-contains", topicId).count().get(),
    null,
  );
  return snapshot?.data().count ?? 0;
}

// Topic ↔ author mapping (researched against Medium's real "Top Writer in
// [Topic]" mechanic — a per-topic ranking by how much/how well an author
// writes there, top ~50, recomputed periodically per Medium's own
// documented behavior). Computed in-memory from each side's existing
// listPostsBy* query rather than a maintained rollup doc — same "cheap
// enough at this scale, no extra infra" call already made for post_count
// and follower counts elsewhere in this file. GROUP BY isn't a Firestore
// server-side capability, so aggregating per-author/per-topic frequency
// necessarily happens in JS after the fetch, not in the query itself.

export interface TopicWithCount {
  topic: Topic;
  post_count: number; // this author's post count in this topic specifically, not the topic's global post_count
}

// "Writes about" badges on /author/[slug] — this author's most-tagged
// topics, most frequent first.
export async function getTopTopicsByAuthor(authorUid: string, limit = 3): Promise<TopicWithCount[]> {
  const posts = await listPostsByAuthor(authorUid, 200);
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const topicId of post.topics ?? []) counts.set(topicId, (counts.get(topicId) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (ranked.length === 0) return [];

  const allTopics = await listTopics();
  const topicById = new Map(allTopics.map((t) => [t.topic_id, t]));
  return ranked
    .map(([topicId, count]) => {
      const topic = topicById.get(topicId);
      return topic ? { topic, post_count: count } : null;
    })
    .filter((t): t is TopicWithCount => t !== null);
}

export interface AuthorWithTopicCount {
  author: BlogAuthor;
  post_count: number; // this author's post count in THIS topic specifically
}

// "Top writers in [Topic]" on /topics/[topic] — the topic hub page's
// equivalent of Medium's Top Writer badge, without the badge/ranking-cutoff
// ceremony (no "Top 50" concept needed at this platform's current scale —
// just "who writes here most").
export async function getTopAuthorsByTopic(topicId: string, limit = 5): Promise<AuthorWithTopicCount[]> {
  const posts = await listPostsByTopic(topicId, 200);
  const counts = new Map<string, number>();
  for (const post of posts) {
    if (!post.author_uid) continue; // house (ai_pipeline) posts have no author_uid
    counts.set(post.author_uid, (counts.get(post.author_uid) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (ranked.length === 0) return [];

  const authors = await Promise.all(ranked.map(([uid]) => getAuthorByUid(uid)));
  return ranked
    .map(([, count], i) => {
      const author = authors[i];
      return author ? { author, post_count: count } : null;
    })
    .filter((a): a is AuthorWithTopicCount => a !== null);
}

// ── Publications (Phase 4) — docs/02-database-design-doc.md §3 ──

export async function listPublications(): Promise<Publication[]> {
  const snapshot = await safeQuery(() => db.collection("publications").where("status", "==", "active").get(), null);
  if (!snapshot) return [];
  return snapshot.docs.map((doc) => doc.data() as Publication);
}

// pub_id IS the doc id IS the slug (same shape as blog_posts) — this is
// really just getPublicationById by another name, kept as its own function
// for symmetry with getAuthorBySlug/getPostBySlug's naming.
export async function getPublicationBySlug(slug: string): Promise<Publication | null> {
  const snap = await db.collection("publications").doc(slug).get();
  return snap.exists ? (snap.data() as Publication) : null;
}

export async function listPublicationSlugs(): Promise<string[]> {
  const snapshot = await db.collection("publications").where("status", "==", "active").get();
  return snapshot.docs.map((doc) => doc.id);
}

// Single equality filter only (no orderBy at the Firestore level) —
// deliberately avoids a new (publication_id, published_at) composite index
// deploy, same "sort in-memory instead" call this codebase already makes
// elsewhere (see listPostsByTopics' own comment on reusing an existing
// index rather than requesting a new one).
export async function listPostsByPublication(pubId: string, limit = 50): Promise<BlogPost[]> {
  const snapshot = await safeQuery(() => db.collection("blog_posts").where("publication_id", "==", pubId).get(), null);
  if (!snapshot) return [];
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .sort((a, b) => +new Date(b.published_at) - +new Date(a.published_at))
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

// Powers /following's publication-follow merge, same shape and reasoning as
// listPostsByTopics: a single `in` equality filter (Firestore's own 10-value
// cap), NO orderBy at the Firestore level (sorted in-memory instead) so this
// needs no new composite index — `publication_id` isn't part of any existing
// composite either, so unlike listPostsByTopics there's no existing index to
// reuse, but skipping orderBy avoids needing a new one at all.
export async function listPostsByPublications(pubIds: string[], limit = 50): Promise<BlogPost[]> {
  if (pubIds.length === 0) return [];
  const snapshot = await safeQuery(() => db.collection("blog_posts").where("publication_id", "in", pubIds.slice(0, 10)).get(), null);
  if (!snapshot) return [];
  const posts = snapshot.docs
    .map((doc) => doc.data() as BlogPost)
    .filter(isPubliclyVisible)
    .sort((a, b) => +new Date(b.published_at) - +new Date(a.published_at))
    .slice(0, limit);
  return resolveAuthorsForPosts(posts);
}

// SSR-only (the review queue page, /publication/[slug]/submissions) — the
// submissions subcollection is `allow read, write: if false` for every
// client, matching this doc's own recommendation that nothing about the
// queue needs a direct client read.
export async function listSubmissionsByPublication(pubId: string): Promise<PublicationSubmission[]> {
  const snapshot = await db.collection("publications").doc(pubId).collection("submissions").orderBy("submitted_at", "desc").get();
  return snapshot.docs.map((doc) => doc.data() as PublicationSubmission);
}

// "Curated in [Topic]" strip (docs/01-frontend-design-doc.md §15) — posts
// tagged with this topic AND approved into a Publication. Reuses
// listPostsByTopic's existing query + index rather than a new
// (topics, publication_id) composite — filters the already-fetched 200 in
// memory, same "avoid a new index for a small, infrequently-read strip"
// call as getTopAuthorsByTopic right above.
export async function listCuratedPostsByTopic(topicId: string, limit = 6): Promise<BlogPost[]> {
  const posts = await listPostsByTopic(topicId, 200);
  return posts.filter((post) => !!post.publication_id).slice(0, limit);
}
