# Backlog — deferred & not-yet-built features

We're building fast and shipping incrementally, which means plenty of things are
already *designed* (in `00`–`03`) or *mentioned in passing* without being built yet.
This doc is the single place to check "did we actually build X" before assuming
something's done — and the place to add a line whenever we consciously decide "not
now" on something, so it doesn't quietly disappear.

**How to use this**: before starting new work, skim the relevant section — a lot of
what looks like new scope is actually already speced in `00`–`03` and just needs
building, not designing. When you defer something mid-task, add it here with *why*,
not just *what*. Move an item to "Shipped" (or delete it) the moment it's actually
built — this doc rots fast if it isn't kept honest.

_Last updated: 2026-08-08 (remove-follower, block, a consolidated dashboard (`/me`
expanded to Stories/Stats/Followers/Following/Blocked, a "View profile"/"Dashboard"
link added to the account menu — the literal fix for "no direct page to see
followers"), a Medium-style sticky desktop action rail on the article page, and a
status-aware post-editor action bar (fixing "Unlist still shows once already
unlisted" and adding a real confirm-gated "Unpublish") all added this day, see
write-up below; notification deletion, post-owner comment moderation
(Medium-style reversible hide), a followers/following privacy setting, and
reconciling a duplicate /settings-vs-/me/settings page also added this day, see
write-up below — this pass also independently gained the followers/following LIST
feature and Public/Unlisted/Draft post visibility + a Manage-my-stories page, built
via a separate AI coding tool (Google Antigravity) working the same plan concurrently,
audited and confirmed complete rather than rebuilt; editor polish pass — dark-mode
popup contrast, paste-to-embed, a generic "any secure link" preview card, and
Medium-style collision-proof slug suffixes — also added this day, see write-up below;
BookmarkButton "which list?" picker, reposts-by-followed-authors feeding into
`/following`, table hover-grid size picker, and secure third-party embeds also added
this day; View Transitions and the full named-lists Bookmarks upgrade also added this
day; 2026-08-07 added publication-follow + its /following feed merge, Publication
edit/editor-management, publication notifications, /settings, /me/stats, /author
Home/Reposts/Activity/About tabs, PWA, a11y pass, share/overflow bottom sheet)._

## Editor (Phase 2)

| Item | Status | Notes |
|---|---|---|
| Slash-command menu, tables, code blocks, ticker mentions | ✅ Shipped | |
| Image upload (slash menu / drag-drop / paste) | ✅ Shipped | `POST /api/uploads/image`, Firebase Storage |
| Image captions | ✅ Shipped | Custom `figure`/`figcaption` node |
| Formatting bubble menu (selection toolbar) | ✅ Shipped | |
| Table bubble menu (grow/shrink after insert) | ✅ Shipped | Chose this over a size-picker-at-insert-time — see `post-editor.tsx` |
| "+" floating insert button on empty lines | ✅ Shipped | |
| Drag handles (block reordering) | ✅ Shipped | `@tiptap/extension-drag-handle-react`, MIT/free |
| **Chart embeds** (reuse the 4 existing Chart.js components) | ❌ Blocked | Needs a live ticker-data source — `bright-analyst-blog` only ever reads data the AI pipeline already computed, never fetches fresh data for an arbitrary ticker itself. Needs either (a) this app calling out to statsengine/the aggregator, or (b) another data path. Real architecture decision, not a quick add. Explicitly still out of scope as of 2026-08-08's embeds pass — see below. |
| Table hover-grid size picker at insert time | ✅ Shipped (2026-08-08) | Additive, not a replacement for the existing grow-after-insert bubble-menu controls. `slash-command-list.tsx`'s `TableGridPicker` — a 6×6 hoverable grid swapped in when the "Table" slash item is selected, keyboard-driven (arrow keys resize, Enter confirms) via the same forwarded-`onKeyDown` mechanism the rest of that popup uses, since focus must stay in the Tiptap editor. |
| Third-party embeds (TradingView, YouTube, X posts) | ✅ Shipped (2026-08-08), with the sanitization surface explicitly closed | See write-up below — `00-product-decisions.md` #10's "opens a bigger sanitization surface" concern is the reason this was built store-by-reference instead of storing raw embed markup. |
| Generic "any secure link" preview card (Open Graph fallback) | ✅ Shipped (2026-08-08) | Medium's own Embedly-style fallback for providers with no rich embed — see write-up below. |
| Paste-to-embed (no dialog needed for a bare link on its own line) | ✅ Shipped (2026-08-08) | Covers all 4 providers (the 3 rich ones + the generic fallback). See write-up below. |

## Engagement (Phase 1 — fast-follow items, per `00-product-decisions.md`'s feature table)

All four rows below shipped together in one pass (2026-08-07) — see the dedicated
write-up further down for the reasoning behind each deviation from the original
schema. Firestore rules deployed and live-verified the same day (a transient
"Missing or insufficient permissions" seen right after deploy was an unhandled
promise rejection racing the fresh ID token/rules propagation — fixed by adding
`.catch()` to the three affected reads in `repost-button.tsx`, `post-overflow-menu.tsx`,
`follow-button.tsx`, not a rules problem).

| Item | Status | Notes |
|---|---|---|
| Claps, responses/threading, disclosure fields | ✅ Shipped | |
| Inline highlight-to-comment | ✅ Shipped (2026-08-07) | Selection-to-highlight only — no inline colored-span rendering of existing highlights across the body (a meaningfully bigger re-anchoring problem, scoped out). One aggregate "highlighted by N readers" pull-quote instead. See write-up below. |
| Reposts (share to followers) | ✅ Shipped (2026-08-07), feeding `/following` ✅ Shipped (2026-08-08) | `RepostButton` + `/author/[slug]` "Reposts" section. Schema didn't exist in `02` at all — designed fresh this pass, see `types.ts`. Originally NOT wired into any follower's feed; a read-time merge into `/following` (same pattern as topic/Publication follows) added 2026-08-08 — see write-up below. |
| Mute author/publication/topic | ✅ Shipped (2026-08-07), all three entry points, all three with real effect | `PostOverflowMenu` (author), `TopicMuteButton` on `/topics/[topic]`, `PublicationMuteButton` on `/publication/[slug]`. All three are applied as a real read-time filter in `/following` — publication mute's filter landed alongside the publication-follow feed merge below (same day, once there was actually a feed for it to filter). |
| Report post/response (moderation queue) | ✅ Shipped (2026-08-07) | `ReportDialog`, entry points on posts (overflow menu) and responses. No moderation dashboard UI — Firestore Console is enough at this scale (per `00-product-decisions.md` #11); `read`/`update`/`delete` are `if false` for every client. |

## Editor picker polish + repost feed + secure third-party embeds (shipped 2026-08-08)

Four items built together in one pass, explicitly requested that way ("apart from
email feature and the chart embed feature work on everything else in embeds add all
the security also" — the last "Left to build" table row, minus email digest and chart
embeds, both still correctly out of scope, see their table rows above).

**BookmarkButton "which list?" picker.** `bookmark-button.tsx` rewritten from a
single-list quick-save into a full dropdown: every one of the reader's lists as a
`DropdownMenuCheckboxItem` (checked = already saved there), toggle any one directly,
plus a "New list…" input at the bottom that creates a list and saves to it in one
step — no more leaving the article to organize into a non-default list. A real Base UI
bug caught live via Playwright, not assumed: `DropdownMenuLabel` (wraps `Menu.GroupLabel`)
needs a `Menu.Group` ancestor for its own context — omitting it crashed the *entire*
popup on open (`MenuGroupContext is missing`), fixed by wrapping the label + checkbox
items in `DropdownMenuGroup`.

**Reposts feeding into `/following`.** Same read-time-merge pattern already used for
topic-follows and Publication-follows: `/following` now also queries each of the
reader's 20 most-recently-followed authors' `reposts` subcollections (3 most recent
each, publicly readable — no field-dependent rule provability question the way
lists/publications needed), resolves the reposted posts, and merges them in as a
fourth feed source. "Mute wins" — a muted author's repost of someone else's post stays
hidden, same as a muted author's own post. Verified live: absent before following,
appears after following, disappears after muting the reposting author.

**Table hover-grid size picker.** See the Editor table row above — additive to the
existing grow-after-insert bubble-menu controls, not a replacement.

**Third-party embeds (YouTube, X/Twitter, TradingView).** The one item in this pass
that was previously explicitly scoped OUT (`00-product-decisions.md` #10: "opens a
bigger sanitization surface for uncertain value") — built with that exact concern as
the design constraint, not worked around. The core decision: **never store a raw
`<iframe>`/`<script>` in post HTML at all.** `src/lib/parse-embed-url.ts` parses
whatever an author pastes (a YouTube/X URL, or a TradingView `EXCHANGE:SYMBOL`/symbol
URL) into a minimal `{ provider, embedId }` pair; a new `Embed` Tiptap node
(`embed-node.ts`, modeled on the existing `image-with-caption.ts` custom-node pattern)
serializes to nothing more than `<div data-embed data-embed-provider="…"
data-embed-id="…">` — never the actual embed markup. The REAL, trusted iframe/widget
is only ever constructed client-side, from a fixed per-provider template with that one
validated id substituted in (`src/lib/embed-render.ts`'s `hydrateEmbed()`), reused by
both the editor's live node view (`embed-node-view.tsx`, WYSIWYG — an author sees the
real embed while writing, not a placeholder) and the published article page
(`highlightable-body.tsx`'s new hydration `useEffect`, the first `querySelectorAll`-
based DOM rehydration pass in that file). URL entry is a real `Dialog`
(`embed-url-dialog.tsx`), not a text-input variant of the slash-command popup — that
popup is deliberately kept unfocusable so Tiptap keeps keyboard focus (see
`slash-command-list.tsx`), which a URL field genuinely needs to break out of; same
"close the popup, open a real UI surface" shape `requestImage` already used for image
upload.

Security is layered, not just client-side: `sanitize-html.ts`'s DOMPurify pass gained
a `div` to its tag allowlist *only* for this placeholder, gated by a new
`uponSanitizeElement` hook (not a second regex post-process like the existing
`stripUntrustedImages` — a real parsed-DOM check instead, robust against nesting/
self-closing edge cases a regex would miss) that: strips any `div` lacking
`data-embed` outright (so this doesn't reopen a generic arbitrary-HTML/styling escape
hatch), strips any embed div whose provider/id fails the exact same `isValidEmbedId()`
regex the client uses (closes off a request crafted directly against `POST`/`PATCH
/api/posts`, bypassing the editor UI and its validation entirely), and discards any
attacker-supplied children inside a surviving div (it's purely a data carrier — the
real embed is built entirely from its two data attributes). Verified live end-to-end
via Playwright: inserted a YouTube video and a live TradingView AAPL chart through the
real editor UI, confirmed both WYSIWYG in the editor, published, confirmed both
hydrate correctly on the real article page from official domains
(`youtube-nocookie.com`, `platform.twitter.com`, `s3.tradingview.com` — never a
raw/attacker-controlled src), and confirmed an invalid URL is rejected client-side
with an inline error before it ever reaches the API. Separately, a direct
`POST /api/posts` request (bypassing the editor UI) carrying a bare styling `div`, an
embed div with a bogus provider/id, a "valid" embed div with injected `<img
onerror=...>` children, and a raw `<script>` tag — all five were correctly stripped
down to just the one legitimate embed div, confirming the server-side backstop holds
independent of anything the client validated.

## Editor polish: dark-mode contrast, paste-to-embed, generic link previews, collision-proof slugs (shipped 2026-08-08)

User feedback after the embeds pass above, screenshots against the real Medium editor:
the `/` slash-menu and "Embed a link" dialog read as low-contrast/muddy in dark mode;
pasting a link only worked through the dialog and only recognized the 3 hardcoded
providers (Medium accepts any secure link, falling back to a generic OG-scraped
"bookmark card" for providers without a rich embed); and post URLs were keyed purely
off the title, unlike Medium's `{slug}-{hash}` scheme. Researched Medium's actual
engineering before building anything (per the ask) — see the plan at
`/Users/shubhamchhangani/.claude/plans/parsed-puzzling-treasure.md` for the full
research writeup. Headline finding worth keeping: our editor (Tiptap/ProseMirror) is
the same class of infrastructure Medium's own custom document model replaced raw
`contentEditable` with — the gap was polish and provider breadth, not the editing
engine, so this pass didn't touch the engine itself.

**Dark-mode popup contrast.** Root cause: dark theme's `--surface`/`--card`/`--popover`
(all aliased to one token) sat only one small step above `--background`, and the
slash-command popup + embed dialog each used a weaker edge treatment than
`DropdownMenuContent` (which already looked fine). Fixed by bumping dark-theme
`--surface` from `#1a1611` to `#221d16` (light/reading themes untouched — no complaint
there) and applying `DropdownMenuContent`'s already-proven `shadow-lg ring-1
ring-foreground/10` treatment to `DialogContent` and the slash-command `Command`
root/`TableGridPicker`.

**Paste-to-embed.** `post-editor.tsx`'s `handlePaste` (same handler that already
intercepts image-file pastes) now also intercepts a bare `https?://` URL pasted onto an
otherwise-empty paragraph (`selection.$from.parent.textContent.trim() === ""`) —
matching Medium/Notion's own rule that a link on its own line becomes a card, while a
link pasted mid-sentence stays a normal link (Tiptap's bundled `Link` extension,
confirmed already active via `StarterKit`, already handles that case correctly and is
deliberately left alone). Runs the pasted URL through the existing `parseEmbedUrl()`
first — YouTube/X/TradingView embed immediately, synchronously, no server round-trip.

**Generic "any secure link" preview card.** For everything else, falls through to a new
`POST /api/link-preview` route and a 4th `Embed` node provider, `"link"` — extends the
existing node's `addAttributes()` with optional `url`/`title`/`description`/`image`/
`siteName` (only populated for this provider) rather than a parallel node type, so the
placeholder-div/render/sanitize pipeline stays one system. Metadata is fetched **once**,
at paste time, and baked permanently into the post's HTML (same "fetch once, store
forever" model the id-based embeds already use) — no re-fetch on every article view, no
caching layer needed, no live dependency on the linked site staying up.

This is the one genuinely new security-sensitive surface in this pass: nothing in this
codebase (or the 3 sibling repos) had ever fetched an attacker-influenceable URL
server-side before — no existing SSRF-safe-fetch pattern to adapt, confirmed by search
first. `src/lib/fetch-link-preview.ts` builds it from scratch: scheme allowlist
(`http`/`https` only), DNS resolution with every resolved address checked against
private/loopback/link-local/reserved ranges (blocks RFC1918, `127.0.0.0/8`, and
`169.254.0.0/16` specifically closes off cloud metadata endpoints), manual redirect
handling that re-runs the *same* full validation on every hop rather than trusting the
original URL and following blindly (a known SSRF bypass), a 5s timeout, a streamed
~300KB-capped read (plenty for `<head>` metadata), and `content-type: text/html*`
enforcement. Extracts `og:*`/`<title>`/`<meta name="description">` via targeted regex —
never a full DOM parse or script execution. `sanitize-html.ts`'s existing
`uponSanitizeElement` hook gained a `"link"` branch re-validating `url`/`image` are
absolute http(s) (never `javascript:`/`data:`) independent of whatever the client
claims, plus length caps — same "never trust the client" posture already applied to the
other 3 providers. `embed-render.ts`'s `hydrateEmbed()` builds the actual bookmark card
via `.textContent`/`.src` only, never `innerHTML`, so scraped title/description text
can never be reinterpreted as markup even if it contains markup-looking characters.

**Documented, not silently decided, scope calls:** preview images are hotlinked
directly from the source site rather than proxied/re-uploaded to our own storage (same
trust model already used for YouTube/TradingView/Twitter's own official iframe
domains) — proxying would avoid a stale-image risk and a minor referrer-leak to the
linked site, but is real added complexity (storage writes, lifecycle cleanup) not
justified for a v1, left as a future enhancement. The DNS-resolution-then-`fetch()`
validation has an accepted, documented TOCTOU gap against a sufficiently active
DNS-rebinding attacker (the hostname is re-resolved independently when `fetch()`
actually connects) — full protection would mean pinning the validated IP into the
actual connection (a custom `dns.lookup`/dispatcher override), judged a bigger lift
than this editor convenience warrants today.

Verified live: SSRF test hitting `169.254.169.254`, `localhost`, `127.0.0.1`,
`10.0.0.1`, `192.168.1.1`, `::1`, and `0.0.0.0` all correctly blocked (graceful
hostname-only fallback card, no real fetch happened); `javascript:`/`file:`/`data:`
schemes correctly rejected with 400 before any fetch; a real public URL
(`github.com/vercel/next.js`) correctly returned real scraped title/description/image/
site name end-to-end. Sanitizer bypass test (same shape as the earlier embed security
test, direct `POST /api/posts` bypassing the editor and the link-preview route
entirely): a `javascript:`-image link embed, a `javascript:`-url link embed, and an
oversized title/description were all correctly stripped/capped, while a fully valid
link embed survived. Live editor test confirmed all three paste behaviors: a bare
YouTube link auto-embeds with no dialog; a bare GitHub link produces a real preview
card with scraped title/image; the same YouTube link pasted mid-sentence stays a
normal link, unaffected. (The card's `<img>` failed to visually load in the test
sandbox specifically — confirmed via `naturalWidth`/`page.goto` on the same CDN domain
timing out even directly — a sandbox network restriction on that one CDN, not a code
defect; the element itself has the correct `src`/dimensions and a real browser's
unrestricted network loads it normally, same as YouTube's iframe did in the same test.)

**Collision-proof, Medium-style slug suffix.** `generateUniquePostSlug()`
(`src/lib/slug.ts`) now always appends a random 12-hex-char suffix
(`crypto.randomBytes(6).toString("hex")` — matches the exact length of Medium's own
`…-7130506fe37e` URLs) to every new post, unconditionally, rather than only on an
actual title collision. Scoped to `blog_posts` only (author/publication slugs are a
separate, lower-stakes concern not raised here). The app already prevented silent
collisions before this change (an atomic Firestore `.create()` + bounded retry at the
call site, `POST /api/posts` — unchanged) and already never alters a slug after
creation (title edits only touch the `title` field) — so this wasn't a live
data-integrity bug fix, it's purely a uniformity/predictability upgrade matching
industry practice, and a side effect is that the old check-then-retry pre-filter loop
is now redundant (48 bits of entropy makes a real collision astronomically unlikely)
and was simplified away for this function specifically. **Existing published posts are
NOT migrated** — no redirect logic, no backfill; only posts created after this shipped
get the new suffixed shape, which avoids breaking any already-shared/indexed link.
Verified live: two posts created with the identical title got clean, differently-
suffixed slugs (`identical-title-slug-test-7f5ffedaa578` /
`…-2f787d30a069`); a pre-existing post's slug was confirmed unchanged.

**Follow-up fixes, same day.** Two real bugs found via user testing after the above
shipped, both fixed and verified live: (1) the `/embed` dialog only ever called
`parseEmbedUrl()` — it never fell back to the generic link-preview flow paste-to-embed
already had, so any non-YouTube/X/TradingView URL typed into the dialog was still
rejected. Fixed by giving `embed-url-dialog.tsx` the same two-tier resolution paste
already used, adding a shared `EmbedInsertion` type (`embed-node.ts`) so both insertion
paths produce the exact same node-attrs shape. (2) `src/components/ui/command.tsx`'s
`CommandItem` used Tailwind's bare `data-selected:` variant (attribute-PRESENCE match)
instead of `data-[selected=true]:` (exact-value match) — cmdk sets `data-selected="false"`
on every unselected row, not absent, so EVERY row in the `/` slash-menu got the
"selected" background equally, reading as one uniform muddy block regardless of actual
keyboard/hover position. Root-caused via computed-style inspection, not assumed. Also
added, same pass: a left accent bar + `bg-primary/10` (not just `bg-muted`) on the
truly-selected row for unmistakable keyboard/hover feedback, `cursor-pointer` on both
the command-item and the table-grid-picker cells (previously `cursor-default`, reading
as non-interactive), and a distinct solid-filled treatment for the grid picker's exact
keyboard-focused corner cell vs. the lighter tint on the rest of the selected region.

**New-post notification, same day.** A real, confirmed gap, not a bug: publishing a
post never notified your followers at all — only claps/responses/follows ever wrote a
notification; `/following`'s feed fan-out and the notification bell were two entirely
separate systems. Fixed by extending `blogFeedFanout` (in
`analyst-client-v20-standalone/functions/src/blogFeedFanout.ts`) — the SAME trigger
that already detects the draft→published transition and reads the author's followers/
subcollection for feed fan-out — to also batch-write a `new_post` notification to each
follower, piggybacking on that existing query/transition-detection rather than a
standalone function (same reasoning `blogFollowMirror`'s own follow-notification already
uses). Added `"new_post"` to `NotificationType` (`src/lib/types.ts`) and a matching
`describe()` case in `notification-bell.tsx` (`href()` needed no change — it already
falls through correctly for any type with a `post_slug`). `tsc`/build clean in both
repos. **Deployed and confirmed working live** (user-verified: published a post from
one account, its follower received the notification) shortly after this was written.

## Notification deletion, comment moderation, followers privacy, and a settings-page reconciliation (shipped 2026-08-08)

Requested together, researched against Medium/Twitter-X/Instagram first (per the ask)
— see write-ups below for what each reference platform actually does. Also the pass
where a separate AI coding tool (Google Antigravity) was used concurrently on the SAME
plan — see the "concurrent tooling" note near the end of this section for how that was
reconciled rather than silently duplicated or overwritten.

**Notification deletion.** `firestore.rules`: `blog_authors/{uid}/notifications/{id}`
split `allow create, delete: if false` into `create: if false` (unchanged — still only
Cloud-Function-written) / `delete: if isOwner(uid)` (new) — a direct, self-scoped
client delete, same trust model as unfollowing/unmuting, not a Cloud Function action.
`deleteNotification()` (`notifications.ts`) is a plain `deleteDoc` — no local state
management needed at the call site, since `subscribeToNotifications`'s live
`onSnapshot` listener picks up the deletion for free. UI: a small "×" dismiss button
per row in `notification-bell.tsx`, deliberately a SIBLING of the row's own `Link`/
`SheetClose` rather than nested inside it (nesting an interactive button inside an
`<a>` is invalid HTML, and its click would bubble into the Link's navigate/Sheet's
close regardless of `stopPropagation`) — fades in on hover on desktop, always visible
on the mobile sheet (no hover state on touch). **Deployed and verified live**: a real
`permission-denied` was reproduced against the OLD deployed rules first (empirical
proof the change wasn't live yet, not assumed), then reproduced again as a genuine
`deleted: true` success immediately after `firebase deploy --only firestore:rules`.

**Post-owner comment moderation.** Researched Medium's actual model first (their own
Help Center, "Hiding Responses"): authors **hide** — not permanently delete — other
people's responses on their own story, reversible, the commenter never notified.
Instagram matches (delete/hide/restrict, no notify). Built exactly that, not a
permanent delete: `ResponseStatus` gained `"hidden"` (distinct from the pre-existing
`"removed"`, which stays exactly what it was — the response author's own permanent
self-delete). The existing DELETE route
(`api/posts/[slug]/responses/[responseId]/route.ts`) now branches on WHO's calling it
— the response's own author still gets `"removed"`; the POST's owner (checked via
`post.owner_uid`, not `author_uid` — the actual authorization field, matching how
every other post-mutation route already authorizes) hiding someone ELSE's response
gets `"hidden"` instead. New `POST .../unhide` (post-owner-only, `"hidden"` →
`"visible"`) and `GET .../responses/hidden` (post-owner-only — the hidden responses
excluded from the public `listVisibleResponses()` query-level filter, fetched
separately since this app has no server session and SSR can never know who's
viewing). `ResponseThread`/`ResponseItem` gained a `postOwnerUid` prop (threaded from
`[slug]/page.tsx` — neither component previously had any notion of who owned the
post), a "Hidden — visible only to you" badge, and Hide/Unhide actions layered onto
the existing Reply/Remove/Report row. **Known, pre-existing edge case, not newly
introduced**: a hidden (or already-removed) parent response's still-visible replies
stay visible but orphaned — identical to how `"removed"` already behaved before this
feature, not a new gap.

**Followers/following privacy setting.** `BlogAuthor` gained
`followers_visibility?: "public" | "private"` (optional, absent-means-public — same
convention `follower_count` already uses, so existing profiles default to today's
behavior rather than a surprising "everyone's suddenly private"). `POST
/api/authors/me` accepts it via the same explicit-whitelist pattern as
`title`/`bio`/`photo_url`. New UI in `/settings`'s Privacy tab — this file had no
`Switch` primitive and no actually-wired-up toggle anywhere yet (the Notifications
tab's toggle-looking rows turned out to be static, non-interactive markup) — so this
matches `AppearanceTab`'s existing selectable-card pattern instead of introducing a
new primitive. **The setting only controls the RESOLVED list** (names/avatars via
`GET /api/authors/[slug]/followers`/`.../following` — see below), never the
`follower_count`/`following_count` numbers, which stay public regardless, unchanged.

**Followers/following LIST + post visibility/Manage-stories — built via a second AI
tool, audited rather than rebuilt.** While the above was in progress, the user
separately used Google Antigravity to work the same plan's other two parts
concurrently: a real followers/following list (`GET /api/authors/[slug]/followers`/
`.../following`, respecting the exact `followers_visibility` field above; new
Followers/Following tabs on `/author/[slug]`; clickable follower/following counts;
resolves BOTH authors and Publications for "following," matching what a reader
actually follows), and Public/Unlisted/Draft post visibility (Medium's real 3-tier
model, researched the same way — `PostStatus` gained `"unlisted"`; an unlisted post's
direct URL works but it's excluded from every existing "published only" query for
free, since those already filter on the literal string `"published"`; `post-form.tsx`
gained Publish/Unlist actions; the PATCH route gained real transition validation,
including blocking edits to an already-deleted post, a gap that existed before this
pass) plus a `/me/stories` Drafts/Published/Unlisted management page. Verified by
direct code audit (not assumed from the user's description) — confirmed complete
against the plan, with two minor, optional gaps noted (no per-row Publish/Unlist
toggle on `/me/stories` itself, only from the editor; no explicit "Unpublish" button
distinct from "Unlist") — left as-is rather than built on top of someone else's
concurrent work without being asked.

**Settings-page reconciliation.** The concurrent-tooling work above also produced a
genuine duplicate: `/me/settings` (Antigravity's) and `/settings` (this session's)
both edited the identical `display_name`/`title`/`bio` fields via the identical
`saveMyAuthorProfile()` call — two divergent UIs for the same data, with the new
followers-visibility toggle only reachable from `/settings`. Reconciled by keeping
`/settings` as the one canonical page (more complete) and turning `/me/settings` into
a plain redirect to `/settings?tab=publishing` — which required teaching `/settings`
to read an initial tab from the URL (`useSearchParams()`, wrapped in the `<Suspense>`
boundary the App Router requires for that hook) since it previously only had internal
`useState` tab switching with no deep-linking. `/me/layout.tsx`'s "Profile settings"
nav link now points straight at `/settings?tab=publishing` rather than round-tripping
through the redirect. Verified live, signed in: landing on `/settings?tab=publishing`
correctly renders the Publishing tab as active, not the default Account tab.

## Remove-follower, block, a consolidated dashboard, and the Medium-style article action rail (shipped 2026-08-08)

Combined bug report + feature request, explicitly scoped down first (4 clarifying
questions this session) before building — see the plan at
`/Users/shubhamchhangani/.claude/plans/parsed-puzzling-treasure.md` for the full
reasoning, including why the full "redesign every page to match Medium" and "build a
Firebase-Emulator + rules-unit-testing + 10,000-follower load-test suite" asks were
explicitly deferred rather than attempted in this same pass (both real, both
disproportionate to this app's current stage bundled into a feature pass — the user
agreed to a scoped subset of each instead).

**Real bug, found and fixed: post-form's action bar wasn't status-aware.** An
already-unlisted post still showed "Unlist" (a confusing no-op), and there was still no
real "Unpublish" action at all — the ORIGINAL gap this session's own earlier plan
flagged ("Save draft" rendering unconditionally, silently pulling a live post back to
draft with no warning) had NOT actually been closed by the concurrent AI tool's
Publish/Unlist buttons; it just added a new button without fixing the old one's
unconditional rendering. Fixed properly: `post-form.tsx` now takes a `currentStatus`
prop and renders only the actions that make sense from wherever the post actually is —
"Save draft" only pre-first-publish; "Unlist" hidden once already unlisted; a new
confirm-gated ("Unpublish this post?" via the existing `useConfirm()` hook — this is
the one action here that actively removes something already public from view)
"Unpublish" action once the post has ever gone public. `post-editor-page.tsx` passes
the post's real status through; `alreadyPublished` (the disclaimer-skip flag) now
correctly treats "unlisted" the same as "published" (previously only "published"
counted, which could have wrongly re-demanded the disclaimer on an unlisted→published
transition).

**Remove-follower** (Instagram/Twitter's own term, researched first): silent, no
notification, one-directional — the removed follower isn't told, can still view public
content, can follow again immediately. `firestore.rules`' `following/{followeeUid}`
`allow delete: if isOwner(uid)` only lets the FOLLOWER delete their own doc, confirmed
by reading it — the followee has no client-side path, so this is server-mediated: new
`DELETE /api/authors/me/followers/[followerUid]`, Admin SDK, deletes the follower's own
doc on their behalf. `blogFollowMirror`'s trigger is actor-blind (plain
`onDocumentWritten`, confirmed by reading it) — it fires identically for this as for a
self-unfollow, so the mirror/counters clean up for free, no Cloud Function changes
needed for this half.

**Block** — the real mechanism (that this app never had) between mute (hides THEIR
content from YOUR feed, already existed) and nothing: new
`blog_authors/{uid}/blocked/{blockedUid}` collection (`src/lib/blocks.ts`, mirrors
`mutes.ts`'s exact shape), three real, honestly-scoped effects:
- **Removes any existing follow, both directions** — new Cloud Function
  `blogBlockCleanup` (`onDocumentWritten` on `blocked/{blockedUid}` create), deletes
  both parties' own `following/` docs via Admin SDK, reusing `blogFollowMirror`'s
  existing cleanup rather than duplicating it.
- **Blocks a future follow** — `following/{followeeUid}`'s `allow create` rule gained
  one clause: `!exists(...blocked/$(uid))`.
- **Blocks responding to your posts** — `POST /api/posts/[slug]/responses` already
  loads the post (has `owner_uid` for free); one added Admin SDK read of
  `blog_authors/{owner_uid}/blocked/{commenter_uid}`, 403 if it exists.
- **Explicitly NOT enforced, documented rather than silently gapped**: a blocked user
  can still view the blocker's public posts/profile directly — those are ISR-cached
  (`revalidate=60`), no-server-session public pages, the exact same architectural
  constraint already documented for why mutes don't apply to `/latest`/`/trending`. Real
  per-visitor blocking would need a session layer this app doesn't have.

UI: `user-lists.tsx` (the Followers/Following renderer) had zero "am I looking at my
own list" concept before this — added (`profileOwnerUid` prop, compared against
`useAuth()`'s uid). Each row gets a kebab menu: "Remove follower" only on your own
followers list, "Block" always available (confirm-gated, since it's consequential).
Verified live end-to-end, not just unit-by-unit: created two followers of a test
author, removed one (confirmed their follow doc gone, mirror cleaned up, and — the
real distinguishing test vs. block — they could immediately re-follow), blocked the
other (confirmed `blogBlockCleanup` removed their existing follow, confirmed their
re-follow attempt correctly hit `permission-denied` from the new rules clause,
confirmed their attempt to respond to the test author's post correctly got a 403).

**Consolidated dashboard.** The literal cause of "no direct page to see followers":
confirmed by reading it, the account menu never linked to the signed-in user's own
public profile at all — only content-management surfaces (Manage stories, Stats,
Settings). `/me` becomes the real dashboard: left-rail nav expanded from 2 items to
Stories/Stats/Followers/Following/Blocked (new `/me/followers`, `/me/following`,
`/me/blocked` pages — the first two are thin wrappers reusing `user-lists.tsx`'s
`UserList` pointed at your own profile, so Remove/Block work identically there) plus a
trailing link out to `/settings` — kept as its own separate page rather than folded in
too, since account PREFERENCES and your own CONTENT/relationships are genuinely
different concerns, and Medium itself keeps them as two destinations from one avatar
menu rather than one mega-page. New `/author/me` — can't be a plain server `redirect()`
the way `/me/settings`'s is (that one doesn't need to know who's asking; this one does,
and this app has no server session to resolve identity from on a page request) — so it
resolves the signed-in uid's slug CLIENT-side, then replaces the URL. Account menu
gained "Dashboard" (renamed from "Manage stories & profile") and "View profile" (new).
Verified live: account menu shows exactly these 6 items; `/author/me` correctly
resolves to the signed-in test user's own profile; all three new `/me/*` pages return
200 and are reachable from the expanded nav.

**Medium-style sticky desktop action rail** — the one piece of "copy Medium's
layout/UX" attempted this pass (the much bigger "redesign every page" ask was
explicitly deferred to a later, separate, page-by-page pass, per the user's own
scoping choice). Clap and Bookmark move into a `lg:`-and-up-only sticky left-margin
rail (`lg:sticky lg:top-24 lg:self-start` inside a `lg:grid lg:grid-cols-[3rem_42rem]`
on the `<article>` itself — CSS Grid + sticky, not absolute positioning, is what makes
a margin-positioned sticky sidebar work correctly) that tracks scroll alongside the
~672px content column, matching Medium's own well-known reading-page pattern. Below
`lg:`, nothing changes — the existing inline row stays exactly as it was, since there's
no margin space for a rail at that width. Repost/the "..." overflow menu/owner actions
stay in that inline row regardless of breakpoint (meta/management actions, not part of
Medium's own left-rail pattern). Clap/Bookmark are hidden from the inline row
specifically at `lg:` (`lg:hidden` wrapper spans) rather than duplicated — two live
instances of the same stateful button would risk drifting out of sync with each other.

**Also fixed along the way**: the dev server hit a transient
`useAuth must be used within AuthProvider` 500 on `/` and `/latest` specifically mid-way
through this pass — root-caused as stale Turbopack incremental-compile state (the
dev server had been running continuously across this entire long session without a
restart, through an enormous volume of file edits) rather than a real code bug,
confirmed by a clean restart immediately resolving it on every route with no code
changes.

## Phase 3 — Identity & discovery

Everything here is fully speced in `02-database-design-doc.md` §7/§9 and
`03-backend-architecture-design-doc.md` §4.

| Item | Status | Notes |
|---|---|---|
| `functions/` Cloud Functions codebase | ✅ Shipped (2026-08-07) | Lives in `analyst-client-v20-standalone/functions/`, NOT a new directory in this repo — see `03-backend-architecture-design-doc.md` §2's correction. One shared codebase for the whole `analystauth` project (Angular SaaS's existing functions + this blog's new `blog*`-prefixed ones). |
| Follow authors (publications not built yet, schema is forward-compatible) | ✅ Shipped (2026-08-07) | `FollowButton` (direct client write to `blog_authors/{uid}/following/{followeeUid}`) on `/author/[slug]`; `blogFollowMirror` Cloud Function maintains the `followers/` mirror + `follower_count`/`following_count`. |
| Personalized `/following` feed (fan-out via Cloud Function on publish) | ✅ Shipped (2026-08-07) | `blogFeedFanout` Cloud Function batch-writes into every follower's `feed/` subcollection on the draft→published transition; `/following` page reads it as a single ordered query. |
| Bookmarks / reading lists, `/library` page | ✅ Shipped (2026-08-08), full named-lists design | Upgraded from 2026-08-07's single-implicit-list v1 to the original `02` §8 design in full — multiple named lists, `is_private` toggle, public sharing at `/library/[listId]`. See write-up below. |
| Notifications (in-app real-time only) | ✅ Shipped (2026-08-07), no email digest | Bell + dropdown in the header, live via `onSnapshot`. Email digest NOT built — still needs an email provider picked (Resend/SendGrid, undecided) — see write-up below. |
| `/onboarding` first-login topic picker | ✅ Shipped (2026-08-07) | See dedicated section below — one real schema deviation from the original design (`onboarded_at` isn't a `blog_authors` field after all). |

## Topics — discovery system (shipped 2026-08-07)

| Item | Status | Notes |
|---|---|---|
| Curated taxonomy (20 topics, `01` §15's proposed list) | ✅ Shipped | Seeded via `scripts/seed-topics.mjs` (re-runnable/idempotent — edit `src/lib/topics.ts` AND that script by hand, they're intentionally not the same import since plain Node can't load `.ts` without a build step). |
| Topic tagging at publish time (1-3 per post, chip picker) | ✅ Shipped | `TopicPicker` in `post-form.tsx`, validated server-side against the curated list in `POST`/`PATCH /api/posts` — an unknown `topic_id` is silently dropped, never stored as an ad hoc category. |
| Topic follow/unfollow | ✅ Shipped, counter ✅ live (2026-08-07) | `TopicFollowButton` works. `blogTopicFollowCounter` was written and exported but never actually deployed — deployed 2026-08-07 (`firebase deploy --only functions:blogTopicFollowCounter`), then `scripts/backfill-topic-follower-counts.mjs` corrected every topic's `follower_count` from the true `topic_follows` collection-group count (anything followed before the deploy had never been counted). Verified live end-to-end after deploy: a fresh topic-follow write incremented the count, deleting it decremented back down. |
| `/topics` index + `/topics/[topic]` hub pages | ✅ Shipped | Hub page ranks by `hot_score` (reuses `/trending`'s existing ranking). |
| "Curated in [Topic]" badge + featured strip | ✅ Shipped (2026-08-07) | Built alongside Phase 4 — see below. A "Curated in [Topic]" strip on `/topics/[topic]`, above "Latest in [Topic]", plus a `PublicationBadge` ("Published in X") on the article page and `PostCard` wherever a curated post shows up. |
| Topic-follows feeding into `/following` | ✅ Shipped (2026-08-07) | Full write-up below — a read-time merge, not a second fan-out pipe. |
| `/onboarding` topic picker | ✅ Shipped (2026-08-07) | Full write-up below. |

## `/onboarding` — first-login topic picker (shipped 2026-08-07, hardened same day)

Shipped once, then the user explicitly asked to close the gaps flagged at ship time
rather than carry them forward silently. Two of three were worth fixing properly; one
was correctly left as designed.

**1. Cross-device onboarding tracking — fixed.** Originally `localStorage` (resets per
device). Reconsidered rather than routing through `blog_authors` (the schema doc's
original placement for `onboarded_at`) — that collection is genuinely an *author
profile* (`POST /api/authors/me` 400s without a `display_name`; `/authors`/
`/author/[slug]` both assume any existing profile has a real name and slug), so storing
it there would've meant every reader who ever sees the picker becomes a listed "author"
with no name, no posts, nothing — a real `/authors` bug, not a minor wart. Instead: a
new, dedicated `onboarding_status/{uid}` collection (`src/lib/onboarding.ts`), same
self-scoped-direct-client-write shape as `following`/`topic_follows`. Correctly
cross-device now, and touches nothing about the author-profile schema.

**2. Universal post-sign-in redirect — fixed.** `OnboardingGate` (mounted app-wide in
`layout.tsx`) is the general case; `LandingRedirect` (unchanged, still `/`-only) stays
scoped to exactly the page it was already handling, so the two never race to redirect
the same page load. `OnboardingGate` checks once per confirmed-onboarded session
(caches the "yes," never caches a "no" — someone who dodges `/onboarding` without
finishing gets re-nudged on their next navigation, not let off with one skip).

**3. Topic-follows feeding `/following` — fixed, deliberately NOT via fan-out.** A topic
can have far more followers than any one author, so reusing `blogFeedFanout`'s
write-time fan-out pattern per-topic-follower doesn't reuse that cost model safely —
noted at ship time as needing "its own design pass," not a quick add. The design that
shipped: a **read-time merge**. `/following` now fetches two sources in parallel — the
existing precomputed author-follow `feed` (unchanged), and a live query for the
reader's own followed topics via a new `GET /api/topics/feed` route (`blog-data.ts`'s
`listPostsByTopics`, Admin SDK) — then merges and re-sorts client-side, deduplicating
by slug. Deliberately server-mediated rather than a direct client Firestore query:
Firestore security rules require a `list` query to be *structurally* provable compliant
(not filtered after the fact), so a client-side `array-contains-any` + `status ==
"published"` query would have needed a brand-new composite index deploy;
`array-contains-any` uses the identical index shape as `array-contains`, so routing
through the Admin SDK (which bypasses rules and filters `status` in-memory, the same
pattern every other `blog-data.ts` query already uses) reuses the composite index
already deployed for `/topics/[topic]` — zero new index needed. Capped to a reader's 10
most-recently-followed topics, Firestore's own hard limit on `array-contains-any`.
Verified live end-to-end (seed a topic-tagged post → follow that topic as a different
test identity → confirmed it appears on `/following`), and a real bug caught in the
process: `OnboardingGate`'s Firestore read had no `.catch()`, surfacing as an unhandled
promise rejection — fixed to fail silently and just retry next page load, matching its
own "best-effort nudge, not a hard gate" design intent.

`onboarding`'s "Continue to your feed" now correctly routes to `/following` (not
`/latest`) — a real, meaningful reflection of what was just picked, now that it
actually shows up there.

## Engagement fast-follows — highlight/mute/report/repost/Who-to-Follow (shipped 2026-08-07)

Built together in one pass, explicitly requested that way. Order of notes matches
the table above.

**Highlight-to-comment.** Selecting text in the article body shows a floating
"Highlight & discuss" button; clicking it writes a `blog_posts/{slug}/highlights/{id}`
doc (direct client write, same reasoning as claps — `quote_text` is a verbatim copy of
already-published, already-sanitized text, nothing new for a route handler to
sanitize) and jumps straight to a pre-loaded response composer via `highlight_id`. The
anchor is a plain text-quote-selector (`exact`/`prefix`/`suffix`, computed from
`Range` offsets against the container's `textContent`) — good enough to locate a quote
inside the same rendered HTML, not designed to survive the article being re-edited.
Two things explicitly NOT built this pass: re-rendering *existing* highlights back as
colored inline spans across the body (would need re-anchoring every highlight against
the live DOM on every load — a real, separate feature), and the private/public
visibility toggle from the original schema (every highlight created via this UI is
`visibility: "public"`; the field stays on the type so adding a private mode later
isn't a breaking change). The one place existing highlights *do* surface back to
readers: `getTopHighlight()` groups recent highlights by exact quote text and shows
the most-repeated one as a pull-quote ("Highlighted by N readers") — Medium/Kindle's
own aggregate-highlight framing, not a novel idea.

**Mute.** `src/lib/mutes.ts` — thin direct-Firestore-write helpers, no component of
its own (checked/toggled from the post overflow menu today, `/following`'s filter
reads it). Read-time filter only, by design: `/following` fetches `mutes` alongside
the author-feed and topic-follows, filters muted topics out *before* querying (so a
muted topic never fans a post in to begin with) and muted authors out of the final
merged result. NOT applied to `/latest`/`/trending` — both are `revalidate=60` ISR,
shared across every visitor, so weaving a signed-in reader's personal mutes into that
render isn't possible without breaking the caching model. Real architectural
constraint, not an oversight — revisit only if those pages ever move to per-user SSR
for other reasons.

**Report.** `ReportDialog` — externally controlled (`open`/`onOpenChange` props, no
internal trigger), deliberately: every call site opens it from inside a
`DropdownMenu` item, and nesting a `DialogTrigger` inside a `DropdownMenuItem` risks a
close/open race between the two overlays. Root-level `reports/{reportId}` collection,
create-only from the client — confirmed this doesn't collide with the pre-existing
`customers/{uid}/reports/{reportId}` (the Angular SaaS's own financial-reports
feature), since that one is nested under `customers/{uid}`, not root-level.

**Reposts.** No original schema at all — designed fresh this pass (`Repost` in
`types.ts`). Same self-scoped-direct-client-write shape as follows/claps. Shows up on
the reposter's own `/author/[slug]` profile (a simple new section, not the full
Home/Reposts/Activity/About tab structure from the original design — that's a bigger,
separate scope decision on tab state/routing, left for later). Originally NOT wired
into any follower's feed ("posts reposted by authors I follow" was flagged as a real,
reasonable feature — just a separate one); **shipped 2026-08-08**, see write-up below.

**Who to Follow.** Adapted to this app's actual layout rather than the reference
product's right-rail — see the table row above.

## Notifications, bookmarks/library, topic mute, topic-counter fix (shipped 2026-08-07)

Built together in one pass, explicitly requested that way — the next logical slice
after the highlight/mute/report/repost pass above.

**`blogTopicFollowCounter` deploy + backfill.** Covered in the Topics table row above
and the Topic follow/unfollow row above — the short version: it was written weeks
earlier but never actually deployed, found by checking `firebase functions:list`
directly rather than trusting this doc's own (wrong) claim that it was live. Deployed,
then backfilled from the true `topic_follows` collection-group count so pre-existing
follows aren't silently miscounted forever. Verified live: a fresh follow/unfollow now
correctly increments/decrements `topics/{id}.follower_count`.

**Topic mute.** `TopicMuteButton`, next to `TopicFollowButton` on `/topics/[topic]`.
Nothing new on the data side — `mutes.ts` and `/following`'s read-time filter already
supported `target_type: "topic"` since the previous pass, this just adds the missing
entry point. Publication mute stays unbuilt: there's no Publications feature (Phase 4)
for a mute entry point to attach to yet.

**Notifications.** Bell + unread badge in the header, dropdown of the latest 20 (live
via `onSnapshot` — the one other deliberate live listener in this app besides
`ClapButton`'s documented exception). Three Cloud Function triggers write
`blog_authors/{uid}/notifications/{id}` docs: `blogClapNotifier` and
`blogResponseNotifier` (both new), and a notification write folded into the existing
`blogFollowMirror` trigger (already the one place a new follow is observed
server-side, so no reason for a fourth standalone function). Each denormalizes the
acting reader's `display_name`/`photo_url`/`slug` and the post's `title` onto the
notification doc at write time — NOT in the original schema sketch
(`02-database-design-doc.md` §9), added so the bell can render "X clapped your post
'Y'" without an N+1 client fetch per notification, the exact same reasoning that doc
already gives for `FeedEntry`'s own preview fields. Client may only ever update the
`read`/`read_at` fields on its own notifications (`diff().affectedKeys().hasOnly([...])`,
same pattern as `customers/{uid}`'s rule) — creation is Cloud-Function-only, same
"a client could otherwise fake its own notifications" reasoning as `follower_count`.
Scoped down from the full design: only `clap`/`response`/`follow` types are ever
written (`mention` has no @mention-parsing feature; `publication_*` have no
Publications feature at all — the type union stays forward-compatible, just unused).
No email digest — still needs an email provider picked (Resend vs SendGrid,
undecided). No dedicated `/notifications` page — the dropdown's latest 20 is the whole
surface for this pass; unread badge is capped at what's visible in those 20 (shows
"20+" past that), not a separate `count()` aggregation query — a deliberately
approximate v1 number. Verified live end-to-end: directly wrote a clap/response/follow
doc via the Admin SDK (same thing the real client write paths do), confirmed all three
Cloud Functions fired with correctly denormalized fields, confirmed the bell showed
the right unread count and dropdown text, confirmed mark-all-read on dropdown close.

**Bookmarks / `/library`.** Shipped 2026-08-07 as a scoped-down single-implicit-list
v1; upgraded 2026-08-08 to the full `02-database-design-doc.md` §8 design — multiple
named lists per reader (`blog_authors/{uid}/lists/{listId}` + `.../items/{postSlug}`,
matching the original sketch's shape exactly), an `is_private` toggle, and public
sharing at `/library/[listId]` (adapted from the doc's literal `/library/lists/[listId]`
— one path segment simpler, same idea). `/library` is now the index of all of a
reader's lists; `BookmarkButton` still one-click-saves to an auto-created default
"Reading list" exactly as the v1 did (found by name, not a fixed id — see below for
why) when the reader has no lists yet; organizing into or populating OTHER lists
happens from a list's own page, via a paste-a-link-or-slug input, OR — added
2026-08-08 — directly from `BookmarkButton`'s own dropdown, which now shows every one
of the reader's lists as a checkbox ("which list?" picker) plus a quick "New list…"
row that creates a list and saves to it in one step. See write-up below.

Three real design decisions, each forced by something only discovered through direct
testing, not assumed from reading the rules docs:

- **The public-list rule is a TOP-LEVEL collection-group match**
  (`match /{path=**}/lists/{listId}`), not nested inside `match /blog_authors/{uid}`
  the way every other subcollection in this file is — a public list must be
  resolvable by `listId` ALONE (the doc's own spec: "viewable by anyone with the
  link," and a stranger doesn't know the owner's uid up front), which needs a
  `collectionGroup("lists")` query, which needs a rule that doesn't assume a
  known parent path. `owner_uid` is denormalized onto the list doc itself
  specifically so this rule can check ownership without parsing the captured
  `{path=**}` wildcard back into a uid.
- **Items are their own SEPARATE top-level collection-group match, not nested inside
  the lists match either** — found by direct testing, not assumed: a plain
  `match /items/{postSlug}` nested inside the `{path=**}/lists/{listId}` block was
  silently unreachable for every request, confirmed by temporarily setting it to a
  wide-open `allow read, write: if true` and watching it still reject everything.
  Nesting a plain match under a `{path=**}`-prefixed parent doesn't compose the way
  nesting under an exact-segment parent (`match /blog_authors/{uid}`) does elsewhere
  in this file. Fixed by flattening to `match /{path=**}/lists/{listId}/items/{postSlug}`
  as its own independent top-level statement.
- **`getListById` runs TWO separate queries, not one filtered on `list_id` alone** —
  also found by direct testing: Firestore rejects a collectionGroup query outright
  (not just "returns fewer results") when it can't structurally prove a
  field-dependent rule from the query's own filters, and this held true for
  every caller, including a list's own owner querying their own public list.
  A bare `where("list_id","==",id)` can't be proven against
  `is_private == false || owner_uid == me` since neither disjunct is pinned by that
  filter. Fixed by trying the public branch first (`list_id` + `is_private==false`,
  works for anyone), then — only if that's empty and the caller is signed in — the
  "it's my own list" branch (`list_id` + `owner_uid==me`). Needs two collection-group
  composite indexes (`list_id`+`is_private`, `list_id`+`owner_uid`) — deployed and
  confirmed `READY` via `gcloud firestore indexes composite list` (the Firebase CLI's
  own `firestore:indexes` output doesn't surface build state, `gcloud`'s does).
  Items denormalize `owner_uid`/`is_private` from their parent list for the identical
  reason (`updateList()` cascades an `is_private` change onto every existing item so
  this doesn't drift) — same "denormalize rather than cross-reference" preference
  this codebase already has everywhere else, chosen over a `get()`-based cross-document
  rule check after that approach hit the same "nested match under `{path=**}`"
  unreachability bug independently.

No `bookmark_count` stored anywhere — the original design's mirror-subcollection-
plus-trigger approach was skipped in favor of just not having a public count yet,
since nothing in this UI needs one (consistent with how `getClapTotal`/
`getPostCountByTopic` already prefer read-time aggregation over trigger-maintained
counters in this codebase).

Verified live end-to-end via the Firestore client SDK directly from Node (not
Playwright — a deliberate choice for this pass, see the PR — but real client-SDK
calls against the real deployed rules/indexes, not Admin SDK, so the security rules
were actually exercised): owner creates a private and a public list; owner adds an
item to the public list; a stranger's write attempt with someone else's `owner_uid`
is correctly rejected; a stranger correctly resolves the public list by id alone and
reads its item; a stranger correctly gets `null` for the private list by id, both
when querying anonymously and when querying as themselves (a valid but non-owning
uid); the owner correctly resolves their own private list by id. All test fixtures
(Firestore docs + two synthetic Auth accounts) cleaned up afterward.

## Phase 4 — Publications (shipped 2026-08-07)

| Item | Status | Notes |
|---|---|---|
| Publications + editorial submission/review queue | ✅ Shipped | `publications/{pubId}` + `publications/{pubId}/submissions/{postSlug}`, server-mediated only (`allow write: if false`), matching `02` §3's exact workflow — submit → editor approves/rejects → approval atomically sets `blog_posts.publication_id`. |
| Who can create a Publication | ✅ Shipped, gated | `@brightanalyst.com` accounts only (the simpler of the two options `02` §3 left open — see write-up below), enforced server-side in `POST /api/publications`. |
| `/publication/[slug]` hub page | ✅ Shipped | Branded header, posts list. Follow button added alongside the mute button — `PublicationFollowButton` writes `blog_authors/{uid}/following/{pubId}` with `followee_type: "publication"` (direct client write, same model as author-follow). |
| `/publication/[slug]/submissions` review queue | ✅ Shipped, NOT SSR | Client-rendered + an authenticated `GET` route, not the doc's literal "SSR via Admin SDK" recommendation — see write-up for why (this app has no server session). |
| `/publications` directory | ✅ Shipped | Not in the original route table at all — added so a reader/author has any way to discover which Publications exist, since the reference design only specs the hub + queue pages. |
| "Curated in [Topic]" badge + strip | ✅ Shipped | See the Topics table above. |

Built in one pass, same as every other multi-feature slice this session. Full write-up
below.

**Gating: who can create a Publication.** `02-database-design-doc.md` §3 explicitly
left this as a product call, not a schema one ("admin manually creates the doc" vs.
"any user can request, an internal reviewer approves"). Shipped the simpler of the
two: `POST /api/publications` requires the verified token's email to match
`@brightanalyst.com` — the exact same check `firestore.rules`' `isInternalTeam()`
already uses for the `marketing_*` collections, reimplemented in the route handler
(not shared code, since this evaluates the Admin-SDK-verified decoded token in a
Next.js route, not a Firestore rule). A self-serve "Publication requests" queue is a
real, separate feature if this product ever needs outside-vetted-analyst Publications,
not built this pass. The client-side check on `/publication/new` is a UX convenience
only (an early, friendly message instead of a confusing 403 after filling out the
form) — the route handler is the real boundary, same convenience-vs-boundary split as
`OwnerActions`' ownership check.

**The submissions queue isn't actually SSR.** `02` §3 recommended `allow read, write:
if false` on `submissions` with the queue page "server-rendered (SSR) using the Admin
SDK" — correct that direct client reads should be blocked, wrong about how the page
itself can be gated. This app has no server session or cookie, only client-side
Firebase Auth plus Bearer-token API calls (same limitation `owner-actions.tsx` already
documents) — a Server Component has no way to know who's making the request, so a
truly per-visitor-gated SSR page isn't actually buildable here without adding a
session layer, which is out of scope. Fixed the same way `/following` and `/library`
already had to: `/publication/[slug]/submissions` is a client component that fetches
from a new authenticated `GET /api/publications/[pubId]/submissions` route on mount
(re-checks `editor_uids` server-side against the verified token — the real boundary),
gated on `useAuth()` for the loading/sign-in/not-an-editor states. The Firestore rule
itself is still exactly what the doc recommended — `if false` for every client, full
stop.

**Submission = Boost, not a publish gate.** An author can only submit an already-
`published` post, never a draft. `01-frontend-design-doc.md` §15 maps the whole
Publications review queue onto Medium's "Boost" distribution tier — making an
*already-public* post more credible/visible — not onto gating whether it goes public
at all. The schema has no "pending Publication review, not yet public" post status,
and this pass doesn't add one; a post is fully live under its own byline the moment
its own `status` is `"published"`, and Publication curation is an upgrade layered on
top, enforced in `POST /api/publications/[pubId]/submissions`.

**`publication_name` denormalized onto `blog_posts`** — not in the original schema
sketch, added at approval time (`POST .../decide`) alongside `publication_id` so
`PostCard`/the "Curated in [Topic]" strip/the article page can render a "Published in
X" badge without an N+1 fetch of the Publication doc per post, same reasoning as
`FeedEntry`/`Notification`'s own preview fields elsewhere in this app.

**Deliberately NOT built this pass:**
- **Publication-follow.** ~~`Following.followee_type` already claims `"author" |
  "publication"` support, but `blogFollowMirror` only ever mirrors into
  `blog_authors/{uid}/followers`.~~ **Shipped (2026-08-07):** `PublicationFollowButton`
  writes the existing `blog_authors/{uid}/following/{pubId}` doc with
  `followee_type: "publication"`; `blogFollowMirror` now branches on `followee_type`
  and mirrors into `publications/{pubId}/followers/{uid}` + bumps
  `publications/{pubId}.follower_count`. Firestore rule
  `publications/{pubId}/followers/{followerUid}` added (publicly readable,
  Cloud-Function-written only). Deployed alongside the rules update same day.
  **Feed merge added same day (separately):** the follow relationship existed but
  `/following` never actually read it — extended the same read-time-merge pattern
  already used for topic-follows: a new `listPostsByPublications()` (single `publication_id`
  `in` filter, sorted in-memory, no new composite index needed — unlike
  `listPostsByTopics` there's no existing composite to reuse here either, so skipping
  `orderBy` at the Firestore level avoids needing a new one at all) behind a public
  `GET /api/publications/feed` route (same shape as `/api/topics/feed`), merged into
  `/following`'s existing three-source `Promise.all` as a fourth source. Muted
  Publications are filtered out of the `publicationIds` list before the feed query
  even runs, same "filter before fetching" approach as muted topics — this is also
  what makes `PublicationMuteButton` actually do something now. Verified live:
  followed a test Publication → its curated post appeared in `/following` → muted the
  Publication → post disappeared → confirmed absent before ever following it too.
- ~~**Editing a Publication's own details** (logo, description, disclosure policy) or
  **managing additional editors** after creation — `owner_uid`/`editor_uids` are set
  once at creation (`editor_uids: [owner_uid]`) with no route to change either
  afterward.~~ **Shipped (2026-08-07):** `PATCH /api/publications/[pubId]` (owner-only —
  editors can review submissions but shouldn't be able to unilaterally rebrand or
  archive the Publication itself, a deliberate split from the create/review split
  `owner_uid`/`editor_uids` already had) edits name/description/logo_url/cover_url/
  disclosure_policy/status. Editor management is two owner-only routes: `POST
  .../editors` adds by EMAIL (resolved to a uid via `getAuth().getUserByEmail()` —
  an owner realistically knows a colleague's email, not their Firebase uid) and
  `DELETE .../editors/[uid]` removes one (blocked from removing `owner_uid` itself,
  which would otherwise break every other route's `editor_uids.includes(uid)` check).
  `/publication/[slug]/edit` is the owner-only UI for both, reached via a new
  `PublicationOwnerLink` on the hub page (same client-side ownership-gate pattern as
  `OwnerActions`/`PublicationEditorLink` — this app has no server session, so the real
  boundary is always the route handler, never the page). **Caught and fixed before
  shipping:** adding a `status: "archived"` toggle meant an owner who archives their
  own Publication would otherwise 404 themselves out of the only page with the Edit
  link back to un-archiving it (the hub page hard-`notFound()`ed on non-`"active"`
  status) — fixed by rendering archived Publications too (with an inline notice),
  4XX-ing only on a genuinely nonexistent `pubId`. Verified live: non-owner blocked
  from `/edit`; owner renamed the Publication (confirmed in Firestore); owner added a
  colleague by email (confirmed independently — the colleague could immediately reach
  the submissions queue as an editor) then removed them (confirmed back to
  owner-only); archived Publication's hub page returns 200, not 404.
- ~~**Notifications for submission/decision events** — `Notification`'s type union
  already includes `"publication_submission"`/`"publication_decision"` (added when
  Notifications shipped), but neither the submit nor the decide route writes one yet.~~
  **Shipped:** both routes already write these (submit route notifies all
  `publication.editor_uids`, decide route notifies `submission.submitted_by_uid`);
  `NotificationBell`'s `describe()`/`href()` already handle both types too. This line
  was stale.
- A double-approval race IS guarded: the approve step re-checks
  `blog_posts/{slug}.publication_id` is still unclaimed immediately before writing
  (the same post could theoretically be submitted to two different Publications'
  queues at once, since they're different doc paths with no shared uniqueness
  constraint) — but there's no proactive block on submitting to two queues
  simultaneously in the first place, just a correct loser-detection at approval time.

Verified live end-to-end: internal-team account creates a Publication → non-
internal-team account correctly blocked from `/publication/new` → author submits two
published posts → non-editor correctly blocked from the submissions queue → editor
approves one (post gained `publication_id`/`publication_name`, shows the badge on its
article page and `PostCard`, appears on `/publication/[slug]` and the topic's "Curated
in [Topic]" strip) and rejects the other with a review note (post untouched, note
stored, correctly absent from both the hub page and the curated strip while still
showing normally in "Latest in [Topic]"). All test fixtures (Firestore docs + the two
synthetic Auth accounts) cleaned up afterward.

## Search — shipped 2026-08-07 (same day the Algolia account was created)

| Item | Status | Notes |
|---|---|---|
| Algolia account + `blog_posts` index | ✅ Shipped | App ID/Search-Only key in `.env.local`/`.env.local.example` (genuinely public, safe to commit — see `MANUAL.md`); `ALGOLIA_ADMIN_API_KEY` is the one real secret, server-only. |
| `/search` page — InstantSearch, faceted (tickers/topics/authors/content type) | ✅ Shipped | Built on `react-instantsearch`'s hooks (`useSearchBox`/`useHits`/`useRefinementList`), not its pre-styled widgets — matches this app's pattern of owning its own markup rather than adopting a library's default look. `routing` enabled so a search is shareable/bookmarkable via the URL. |
| Header search entry point | ✅ Shipped | v1 = a plain icon link to `/search`. The richer vision in `01` §8 (inline-expanding on desktop, full-screen overlay on mobile, live typeahead in the header itself) is a separate, not-yet-built polish pass — this unblocks search being *usable* today without waiting on that. |
| Backfill of existing published posts | ✅ Shipped | `scripts/backfill-algolia.mjs` — re-runnable, also owns the index's facet/searchable-attribute settings (so it's the one source of truth for both data and config). Deliberately excludes drafts/deleted posts — those must never be publicly searchable. |
| Firestore→Algolia sync extension (keeps the index current going forward) | ✅ Installed & deployed (2026-08-07) | `algolia/firestore-algolia-search`, watching `blog_posts`. **Confirmed live: this extension has no way to exclude documents from being indexed** — its wizard has no transform-function/filter step, and its initial full-sync indexed drafts alongside published posts (caught directly: 2 drafts showed up in the index). Real-index drafts are the accepted tradeoff of using the pre-built extension over a hand-rolled trigger — the actual protection against them ever being *readable* is the secured search key below, which the extension has no bearing on either way. |
| Secured search key (`status:published` filter, unoverridable client-side) | ✅ Shipped (2026-08-07) | `scripts/generate-secured-search-key.mjs`, derived from `ALGOLIA_SEARCH_KEY_PARENT` (server-only). This — not the extension, not app-side query logic — is the actual thing keeping drafts out of public search results: even a client that extracts the public key from the browser and queries Algolia directly can't retrieve a draft, since Algolia enforces the filter server-side on the signed key itself. Verified live: searching a draft's exact title returns zero results; searching a published post's title works normally. |

## PWA (shipped 2026-08-07)

- `public/manifest.json` (installable, standalone display) + `public/sw.js` (cache-first
  for static assets, network-first with `offline.html` fallback for HTML navigations,
  network-ONLY for `/api/*` — never caches authenticated responses) + `icon-192.png`/
  `icon-512.png`. Registered inline in `layout.tsx`. `01` §7's core ask; no background
  sync / push notifications built.

## Author & topic discovery (gap found 2026-08-07 — now largely shipped)

Originally: the *only* way to reach an author's page was reading one of their articles
and clicking the byline — no directory, no cross-linking from topics, nothing. Found
while testing the follow feature; closed the same day, researched against Medium's
actual mechanics first (not guessed) — see sources at the bottom of this doc's Topics
section.

| Item | Status | Notes |
|---|---|---|
| `/authors` directory (list all, most-followed first, Follow button) | ✅ Shipped (2026-08-07) | `listAuthors()` in blog-data.ts, full collection scan — fine at "tens of authors" scale. Mirrors Medium's own "Who to follow" framing. |
| Topic → author mapping ("Top writers in [Topic]" on hub pages) | ✅ Shipped (2026-08-07) | `getTopAuthorsByTopic()` — computed in-memory from `listPostsByTopic` (Firestore has no server-side GROUP BY), not a maintained rollup. Lighter-weight cousin of Medium's real "Top Writer in [Topic]" badge (researched: Medium ranks the top ~50 writers per tag, recomputed periodically) — no ranking-cutoff/badge ceremony built here, just "who writes here most," appropriate at this platform's current scale. |
| Author → topic mapping ("Writes about" badges on `/author/[slug]`) | ✅ Shipped (2026-08-07) | `getTopTopicsByAuthor()` — same in-memory aggregation, reverse direction. |
| `/search` (§8) | ✅ Shipped (2026-08-07, same day as this table) | Algolia-powered, includes "author" as a facet — complementary to the directory above, not a replacement (typo-tolerant full-text search vs. a browsable list are different jobs). See the "Search" section below for the full picture, including the one still-pending piece (the sync extension). |
| "Who to Follow" right-rail widget | ✅ Shipped (2026-08-07) | `WhoToFollow` on `/latest`. No real right-rail layout exists in this app (`/latest` is a single centered column, not a two-column shell) — adapted as a compact grid placed after the page intro rather than forcing a bigger layout rework just for this widget. Reuses `listAuthors()`'s existing most-followed-first sort; no topic-matching personalization yet (every reader sees the same top N). |

## Other pages speced but not built

- `/settings` ✅ Shipped (2026-08-07): Account / Publishing / Appearance / Notifications / Privacy tabs. Theme picker
  promoted from header-only into Appearance tab. Notifications tab shows informational toggles + email digest "coming
  soon" placeholder. Privacy tab explains mutes and links to privacy@brightanalyst.com for data requests.
- `/me/stats` ✅ Shipped (2026-08-07): Per-post view/clap/response counters from Firestore (`sum("count")` on claps
  subcollection, `count()` on responses subcollection). Aggregate totals row. Links out to Firebase Console for raw
  data. GA4/PostHog still not wired in.
- `/author/[slug]` Home/Reposts/Activity/About tab structure ✅ Shipped (2026-08-07): Home / Reposts / About tabs
  driven by `?tab=` searchParam — SSR-friendly, no client tab state. About tab shows bio, "Writes about" badges,
  follower/following counts. Activity tab ✅ Shipped (2026-08-07): NOT a real event-log
  collection (would need new Cloud-Function-written infra recording every clap/
  response/publish/repost — real scope for a profile tab, not attempted) — instead,
  `listActivityByAuthor()` merges the two chronological signals this page already
  fetches elsewhere (published posts by `published_at`, reposts by their own
  `reposted_at`, which `listRepostsByAuthor` never preserved since it only returns the
  reposted `BlogPost` itself) into one timeline, each item labeled "Published" or
  "Reposted".

## Visual polish (`01-frontend-design-doc.md` §16) not yet built

- Skeleton loading states for feed loading ✅ Present on `/following`, `/library`, `/me`, `/me/stats`. (Chart-embed loading skeletons not built as chart embeds in editor are blocked).
- Broader empty-state illustration system — only the landing-page hero illustration
  exists; the existing `Empty` component with icons covers most gaps now (following, library, responses, stats)
- View Transitions API for feed→article page transitions ✅ Shipped (2026-08-08).
  `react@19.2.8`/`next@16.3.0` — already the latest STABLE releases of both,
  confirmed via `npm view next dist-tags`/`npm view react dist-tags` before doing
  anything else — don't export the React/Next-integrated `unstable_ViewTransition`/
  `experimental.viewTransition` API at all; those only exist on the `canary`/
  `experimental` npm dist-tags. Pinning a live app to a canary/experimental release
  channel for one polish feature wasn't a reasonable tradeoff, so this uses
  `next-view-transitions` instead (~13KB, `next >=14`/`react ^19` peer deps, so it
  fits the existing stable dependency versions) — a thin wrapper around the
  standards-based `document.startViewTransition()` browser API (a no-op, not an
  error, on browsers that don't support it) that correctly handles the async
  DOM-update timing a hand-rolled version would likely get wrong. `<ViewTransitions>`
  wraps `<html>` in the root layout; `PostCard`'s article link (specifically the
  feed→article navigation the backlog line asked for, not a blanket swap) uses its
  `Link` in place of `next/link`'s — every other link in that file stays on plain
  `next/link`.
- Full-screen notification takeover on mobile (`01` §12) ✅ Shipped (2026-08-07):
  `notification-bell.tsx` renders a `Sheet` (`side="bottom"`, forced full-viewport)
  below `sm`, alongside the existing desktop `DropdownMenu` — see `05` §6.
- Bottom sheets for share/overflow menus (`01` §12) ✅ Shipped (2026-08-07):
  `post-overflow-menu.tsx` (the article page's "..." menu, which already existed for
  mute/report — the "no share/overflow menu exists at all" framing here was stale)
  now also has a Share action (`navigator.share` where available, clipboard-copy
  fallback otherwise) and the same desktop-`DropdownMenu`/mobile-`Sheet` split as
  `notification-bell.tsx`/`header-nav.tsx`.

## Infra / ops not yet done

- Firestore rules/indexes exist for all shipped collections including `publications/{pubId}/followers`
  (2026-08-07). Every new collection in `02` still needs its own rules + index addition when actually built.
- Formal accessibility audit (WCAG AA) ✅ Run 2026-08-07: targeted manual pass (skip-to-main-content
  link, avatar button `aria-label`, main nav landmark, icon-only button labels) followed by an actual
  Lighthouse accessibility run (`npx lighthouse ... --only-categories=accessibility`) against `/latest`,
  `/` (home), `/authors`, `/library`, `/search`, `/settings` — all score a perfect 1.0. Two real bugs
  the audit caught and both fixed same day:
  - `target-size` (score 0 on all four main pages): the header logo's `shrink-0` class kept it from
    shrinking on narrow viewports, forcing it to overlap the mobile hamburger/search icons at 412px.
    Fixed in `header-nav.tsx` (`shrink-0` → `truncate`, `min-w-0` on the parent). Re-verified: 1.0 on
    re-run.
  - `image-alt` (article pages): the Tiptap image editor (`image-node-view.tsx`) had no UI control to
    set `alt` at all — the schema already supported it (`image-with-caption.ts`), nothing ever
    surfaced it to the author. Fixed by adding an alt-text `<input>` to `ImageNodeView`, shown only
    while the image is selected (same `updateAttributes()` pattern the existing caption field uses).
    This only affects images inserted/edited going forward — pre-existing published posts' images
    keep whatever `alt` (usually none) they were saved with until an author reopens and re-selects
    the image in the editor; a test article predating this fix still scores 0.94 for that reason,
    which is expected, not a bug.
- PWA ✅ Shipped (2026-08-07): `/manifest.json` (name, icons, standalone display, warm-gold theme_color),
  `/sw.js` (cache-first static, network-first navigation, network-only API), `/offline.html` fallback,
  SW registration inline script in layout, manifest + apple-web-app + icons metadata. `icon-192.png`,
  `icon-512.png`, `apple-touch-icon.png` all generated and placed in `/public/`.
- The known cross-repo friction point: Firestore rules/indexes deploy from
  `analyst-client-v20-standalone`, not from this repo — noted in `02-database-design-doc.md`
  §0, not resolved, not urgent
