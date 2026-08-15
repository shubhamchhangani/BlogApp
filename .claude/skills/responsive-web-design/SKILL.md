---
name: responsive-web-design
description: Responsive layout rules for this codebase — prefer one unified, Tailwind-responsive-prefixed tree over duplicating markup per breakpoint; centering/alignment patterns that survive unequal-width siblings; how to actually verify a responsive change instead of guessing from a screenshot.
---

# Responsive design rules for this codebase

## Rule 1: one tree, not two

**Default to a single element tree with Tailwind responsive prefixes
(`sm:`/`lg:`/etc.) reflowing it, not two separate trees toggled by
`hidden`/`lg:flex`.** Two parallel trees for "the mobile version" and "the
desktop version" of the same UI region seem simpler to reason about in
isolation, but in practice cost more than they save:

- Every future edit has to be made twice, in sync, or the two silently
  drift.
- When something looks wrong, "which of the two trees is actually
  rendering right now" becomes its own debugging question, on top of the
  actual layout question.
- It roughly doubles the DOM for that region for zero user-visible
  benefit — the browser still parses/paints both, only one is `display`-visible.

## Case study: this app's own header (2026-08-11)

The header needed: a hamburger menu visible only below `lg:`, a centered
wordmark on mobile that becomes left-aligned on desktop, and an icon
cluster pinned to the right at every width. First attempt used two full
trees — a `grid grid-cols-[auto_1fr_auto] ... lg:hidden` tree for mobile
and a separate `hidden lg:flex lg:justify-between` tree for desktop, with
the icon cluster JSX duplicated into both. It worked in isolation, but
across several follow-up edits the two trees fell out of sync visually,
and diagnosing a reported bug required first figuring out *which tree the
user was even looking at* before addressing the actual layout question.

**The rebuild — one tree, three rules, done:**

```tsx
<div className="flex items-center gap-3">
  {/* display:none removes this from the flex row entirely at lg: — nothing
      needs to "fill its spot," there is no spot once it's display:none. */}
  <div className="lg:hidden">
    <HamburgerMenu />
  </div>

  {/* flex-1 at every breakpoint: always absorbs the space between the
      hamburger slot and the icon cluster, which is what pushes the icons
      to the far right regardless of whether the hamburger is present.
      Only the TEXT ALIGNMENT changes by breakpoint — centered on mobile
      (an approximation: "centered in the space between two unequal-width
      edges," not literal viewport-center, since the icon cluster is wider
      than the hamburger — the standard, accepted mobile-app-bar
      compromise), left-aligned once the hamburger goes away on desktop. */}
  <Link className="min-w-0 flex-1 truncate text-center text-lg font-bold lg:text-left">
    Wordmark
  </Link>

  <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
    <IconCluster />
  </div>
</div>
```

Generalize this: **a `flex-1` sibling between two variable-width edges is
the standard pattern for "centered-ish content between asymmetric
controls"** — reach for it before reaching for `grid-cols-[auto_1fr_auto]`
plus a second, parallel tree for the case where one edge disappears.

## Rule 2: verify against the actual server-rendered HTML, not a screenshot alone

A screenshot showing broken layout has at least three possible causes with
completely different fixes:

1. The source/server output is actually wrong. Fix: read and fix the code.
2. The source is right but the **browser tab is stale** — running JS from
   before the last dev-server restart, connected via a persistent HMR
   WebSocket that's now reconciling against fresh server HTML with old
   client logic. Fix: hard reload or a genuinely new tab, not a code
   change.
3. **A browser extension modified the DOM** before React hydrated (video
   downloaders/speed-controllers, ad-blockers that tag media elements,
   etc.) — React's own hydration-mismatch message explicitly lists this as
   a cause. Fix: nothing in the app; test in a private/incognito window
   (most extensions disabled by default) to confirm.

**Don't guess between these — check.** `curl` the route and grep the
response for the exact className/structure in question; compare against
what the current source file actually says (`grep` the same string in
`src/`). If they match, the server is correct and the bug (if the
screenshot still looks wrong) is client-side (#2 or #3), not something to
chase in the codebase. This was the deciding evidence in the header
rebuild above: a hydration-mismatch report literally diffed the *old*
grid-based className against the *new* flex-based one seconds after the
rewrite — proof positive of a stale tab, not a proof-by-screenshot guess.

## Rule 3: mobile-first, mirroring this codebase's existing convention

Write the unprefixed (mobile) Tailwind classes first, then layer
`sm:`/`lg:` overrides on top — not the reverse. Already the established
pattern elsewhere in this app (see `header-nav.tsx`'s own history, and
`docs/01-frontend-design-doc.md` §3's explicit build-order note for every
new component).
