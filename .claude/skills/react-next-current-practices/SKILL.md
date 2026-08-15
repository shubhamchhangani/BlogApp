---
name: react-next-current-practices
description: Current React 19 / Next.js 16 App Router rules for avoiding hydration mismatches and client-state layout shift (CLS) in this codebase — read before writing any conditional rendering, className, or layout that depends on useAuth()'s loading/user, usePathname(), or any other value that isn't known identically on the server and the client's first render.
---

# React 19 / Next.js 16 — hydration & CLS rules for this codebase

This app has **no server session** (Firebase Auth only resolves client-side —
see `src/lib/auth-context.tsx`'s own comment). That single fact is the root
cause of nearly every hydration/flash bug this codebase has hit. Read this
before writing anything that branches on `useAuth()`'s `user`/`loading`,
`usePathname()`, or `window`/`localStorage`.

## The rule

**A value that isn't known identically on the server and the client's very
first render must never drive a layout-affecting className (width, padding,
margin, position, display, grid/flex structure).** If it does, the page
renders one layout during the ~1-tick window before the value resolves, then
reflows once it does — a visible, jarring content jump (Cumulative Layout
Shift), not just a cosmetic nitpick.

`user`/`loading` from `useAuth()` are the single most common source of this
in this app: both start as `null`/`true` on every render — server-side,
and on the client's first render before Firebase's `onAuthStateChanged`
listener has fired — regardless of what the *actual* signed-in state is.
Any `className` or JSX-structure decision gated on them will look wrong for
that window, then jump once auth resolves.

## Real case study from this codebase (2026-08-11)

`src/app/layout.tsx`'s `<main>` needs `lg:pl-56` exactly when `LeftRail`
renders its 224px-wide sidebar, and no padding when it doesn't (the
signed-out landing page). The bug: `LeftRail` decided whether to render
based on `pathname === "/" && !loading && !user`. During the loading tick,
that condition was always `false` (full rail visible, `<main>` padded)
regardless of the real route — then flipped once auth resolved. On `/`
specifically, this meant: rail padding visible for a moment → hero content
visibly shifts 224px → rail disappears. The reported symptom was "the video
looks cut off on the left" — a real, visible CLS event, not a subjective
nitpick.

**The fix was not** to make the padding and the rail's own render decision
merely *consistent* with each other (that just moves the bug — both would
still flip together, still causing the shift, just without them
disagreeing mid-flight). **The fix was to stop depending on `loading`/`user`
at all**, replacing it with a pure function of `pathname` — a value known
identically on the server and the client's first render, so there is
nothing to resolve and nothing to flip:

```tsx
// Before — flashes: true during the ~1-tick loading window regardless of
// the real route, then flips once auth resolves.
const show = !(pathname === "/" && !loading && !user);

// After — a pure function of the URL. Same answer on the server and the
// client's first paint. Nothing to flip, nothing to shift.
const show = pathname !== "/";
```

This was safe here specifically because `/` redirects every signed-in
visitor to `/latest` on mount anyway (`landing-redirect.tsx`) — so "always
hide the rail on `/`, don't wait to find out if they're signed in" has zero
real cost: a signed-in visitor is gone before they could perceive it. The
general technique — **ask whether the decision can be re-expressed in terms
of a value that's synchronously known (URL, route params, static config)
instead of the async value you reached for first** — is the thing to look
for every time, not just in this one spot.

## Checklist before shipping a new conditional render/className

1. Does this className/JSX-structure decision depend on `user`, `loading`,
   `window`, `localStorage`, or anything else only resolved client-side
   post-mount?
2. If yes — can it be re-expressed as a function of something known
   synchronously (pathname, route params, a prop passed down from a Server
   Component)? Prefer that. This is almost always possible for "which
   *section/page* is this" decisions; it is usually **not** possible for
   "is *this specific person* signed in" decisions — that's a real,
   unavoidable async wait in a no-server-session app, see below.
3. If the value is genuinely unavailable until the client resolves it
   (e.g., "is *this* person signed in", not "which route is this"):
   - Prefer swapping **content that doesn't reflow siblings** (e.g., an
     icon-sized button becoming a different icon-sized button) over
     anything that changes a container's width/padding/position.
   - If a bigger swap is unavoidable, reserve the space with a same-size
     skeleton during the loading window rather than rendering nothing,
     so the *layout* doesn't move even though the *content* does.
   - Do not use the `useState`+`useEffect` "two-pass render" pattern from
     React's own hydration-mismatch guidance (below) to sidestep this —
     React's own docs warn it makes hydration slower and can feel jarring
     on slow connections; it silences the *warning*, not the *flash*.

## Hydration mismatch causes/fixes (react.dev, current)

| Cause | Fix |
|---|---|
| Extra whitespace differences in root HTML | Remove stray whitespace; ensure server/client markup is byte-identical. |
| `typeof window !== 'undefined'` branches in render | Don't branch render output on environment checks. If truly unavoidable, two-pass render via `useState`+`useEffect` (accept the noted tradeoff above). |
| Browser-only APIs called during render (`window.matchMedia`, etc.) | Move out of render; call in an Effect instead. |
| Different data server vs. client | Ensure both environments receive the same props/data — pass server-fetched data down explicitly rather than re-deriving it client-side. |
| Genuinely unavoidable single-element differences (e.g. a live timestamp) | `suppressHydrationWarning` on *just* that element — React won't patch the mismatch, only silence the console warning. Already used deliberately in `layout.tsx` for `next-themes`' own documented case. |

Full page: https://react.dev/link/hydration-mismatch

## Server vs. Client Components (Next.js App Router, current)

- Server Components (default) for: data fetching close to the source,
  secrets/API keys, reducing client JS, faster FCP. This is every `page.tsx`
  in `src/app/` that isn't `"use client"` — keep it that way; see
  `docs/01-frontend-design-doc.md` §6's RTK Query boundary for why.
- Client Components (`"use client"`) only where you need state, event
  handlers, lifecycle (`useEffect`), or browser-only APIs.
- `"use client"` marks a **boundary**, not a single component — everything
  that component imports/directly renders joins the client bundle. Keep
  the directive on the smallest leaf component that actually needs it
  (e.g. a search box inside an otherwise-static layout), not on a whole
  page, to avoid unnecessarily growing the client bundle.
- **Server Components passed as `children` into a Client Component stay
  server-rendered** — this is the exact mechanism that makes
  `StoreProvider`/`AuthProvider`/`ConfirmProvider` wrapping `{children}` in
  `layout.tsx` safe: the Server Component pages inside them are already
  fully rendered by the time the Client Component provider receives them;
  wrapping doesn't re-render or client-ify them. See `store-provider.tsx`'s
  own comment for the applied case.
- Context providers must be Client Components (React context isn't
  supported in Server Components) — but render them as deep in the tree as
  possible, wrapping only `{children}`, not `<html>`/`<body>`, so Next.js
  can still statically optimize everything above them.

Full page: https://nextjs.org/docs/app/getting-started/server-and-client-components

## When in doubt

Re-fetch the two pages above rather than relying on memory — Next.js in
particular revises its App Router guidance frequently across versions.
