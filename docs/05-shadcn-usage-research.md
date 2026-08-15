# shadcn/ui usage research — how to use it properly, and where we aren't

Researched 2026-08-07 against shadcn's own current docs/changelog (not from memory —
this ecosystem moves fast enough that memory is unreliable here). Sources at the
bottom. **This is a research doc, not an implementation** — the next step (applying
this) is separate, deliberately not done in the same pass.

## 1. What shadcn/ui actually is (and isn't)

It is **not** an npm package you install and import components from. The CLI
(`npx shadcn@latest add <component>`) generates real source files directly into
`src/components/ui/`, which you then own outright — edit them like any other file in
the repo. This matters for how we should think about "using it correctly": there's no
version to be "behind" in the traditional sense, and no reason to avoid customizing a
generated component once it's in the tree. The mistake isn't editing them — it's
*not using the CLI to generate them in the first place*, hand-rolling the same UI
pattern (a select, a checkbox, a separator) as raw HTML instead.

## 2. This project's specific setup

`components.json`: style `"base-nova"`, RSC-enabled, Tailwind CSS variables, Lucide
icons, standard `@/components/ui` aliasing. The important fact: **this project is on
Base UI, not Radix** (confirmed in code comments throughout `src/components/ui/*`).

This turns out to be good news, not a niche/risky choice: as of **July 2026, Base UI
became shadcn's own default** for new projects — "Projects created on shadcn/create
now pick Base UI over Radix 2 to 1," per the official changelog. Radix isn't
deprecated and every component still ships for both, but we're on the path shadcn
itself is now steering new projects toward, not a legacy/unsupported one. No migration
concern either way.

**Adding a new component to this repo**: `npx shadcn@latest add <component>` — it
reads `components.json` automatically and generates Base-UI-flavored files matching
what's already here. Useful flags: `--dry-run` (preview without writing),
`--diff` (check whether an already-installed component has upstream changes worth
pulling in).

## 3. Full current component catalog

Grouped by what they're actually for, not shadcn's own site grouping:

| Category | Components |
|---|---|
| Overlays & popups | Dialog, Alert Dialog, Sheet, Drawer, Popover, Hover Card, Dropdown Menu, Context Menu, Tooltip, Command |
| Forms & input | Input, Textarea, Input Group, Input OTP, Checkbox, Radio Group, Switch, Select, Native Select, Combobox, Date Picker, Calendar, Label, Field |
| Buttons & toggles | Button, Button Group, Toggle, Toggle Group |
| Layout & structure | Card, Separator, Aspect Ratio, Resizable, Scroll Area, Accordion, Collapsible, Tabs, Sidebar |
| Navigation | Breadcrumb, Navigation Menu, Pagination, Menubar |
| Feedback & status | Toast, Alert, Progress, Skeleton, Spinner, Empty |
| Data display | Table, Data Table, Avatar, Badge, Chart, Carousel, Kbd, Typography |
| Newer/specialized | Message, Message Scroller, Bubble, Attachment, Marker, Questionnaire — these read as built for AI-chat-style UIs; lower confidence on direct fit here, noted but not prioritized below |

## 4. What's actually installed in this repo right now

**Updated 2026-08-07, post-implementation pass** — see §10 for what changed and why.

`src/components/ui/`: `alert`, `alert-dialog`, `avatar`, `badge`, `button`, `card`,
`checkbox`, `command`, `dialog`, `dropdown-menu`, `empty`, `input`, `input-group`,
`label`, `select`, `separator`, `sheet`, `skeleton`, `sonner` (third-party toast, not shadcn's
own Toast — see §6), `tabs`, `textarea`, `toggle`, `tooltip`.

That's now **22 of ~50 available components** (was 12 when this doc was first written).
The remaining gap is mostly Phase-3-shaped (Popover/Hover Card, Field,
Breadcrumb, Progress, Pagination/Data Table) — see §6, still accurate for what's
*not yet* applied.

## 5. Concrete findings: raw HTML that should already be a shadcn component

Found by reading the actual code, not guessing. **All rows below were applied
2026-08-07 — see §10.**

| File | What it did before | Now |
|---|---|---|
| `disclosure-fields.tsx` | `<input type="checkbox" className="accent-primary">` | ✅ **Checkbox** (`checked`/`onCheckedChange`, Base UI). |
| `code-block-bubble-menu.tsx` | `<select>` for language picking | ✅ **Select**, with `SelectValue`'s function-as-children form to map the stored language value to its display label. |
| `formatting-bubble-menu.tsx`, `table-bubble-menu.tsx` | Hand-rolled `<span className="h-5 w-px bg-border" />` divider lines | ✅ **Separator** (`orientation="vertical"`). |
| `formatting-bubble-menu.tsx`'s `Btn` component | A custom pressed/unpressed button (Bold/Italic/etc., manual `active &&` className branching) | ✅ **Toggle** (`pressed`/`onPressedChange`), composed with Tooltip — see §10's note on the `render`-prop composition pattern this required. |
| `table-bubble-menu.tsx`'s `Btn` (no pressed state) | Hand-rolled `<button>` | ✅ **Button** (`variant="ghost" size="icon-sm"`), composed with Tooltip. |
| Every icon-only button (`ClapButton`, `ThemePicker`, all bubble-menu button sets) | Native `title="…"` attribute for a tooltip | ✅ **Tooltip** everywhere — `TooltipProvider` now wraps the app in `layout.tsx` (required for all Tooltips to function; the CLI prints this reminder after `add tooltip` and it's easy to miss). |

## 6. Priority gaps — mapped to Medium-like features we haven't built yet

Ordered by leverage (highest-impact-for-effort first), not alphabetically:

1. ✅ **Command** — applied 2026-08-07: `slash-command-list.tsx` and
   `ticker-mention-list.tsx` now build on shadcn's `Command`/`CommandItem`/etc.
   instead of hand-rolled arrow-key navigation. **`/search` is still not built** —
   when it is, it should use Command directly (this refactor proved the controlled-
   `value` pattern needed to keep DOM focus in Tiptap's editor works; `/search` won't
   have that constraint, so it can use Command's normal built-in keyboard capture
   without the extra indirection).
2. ✅ **Sheet** — applied 2026-08-07, both surfaces done: `header-nav.tsx` renders a
   `Sheet`-based hamburger drawer (`side="left"`) below `sm`, sharing a single
   `NAV_LINKS` array with the desktop `<nav>` so the two can't drift apart —
   previously the desktop nav was just `hidden` on mobile with nothing replacing it,
   so `/topics`, `/authors`, `/following`, `/library` were unreachable from the
   header on small screens. `notification-bell.tsx` now does the same split for
   the mobile notifications panel (`01` §12): a `DropdownMenu` (`hidden sm:...`)
   for desktop, a `Sheet` (`sm:hidden`) for mobile, forced to a full-screen
   takeover (`side="bottom"` + `inset-0 h-dvh w-full`) per `01` §12's explicit
   call for full-screen rather than a squeezed dropdown — both share the same
   read/unread state and list markup.
3. ✅ **Skeleton** — applied 2026-08-07 to `/me`'s posts-loading state (three
   placeholder rows instead of a bare "Loading…" string).
4. ✅ **Empty** — applied 2026-08-07 to `/latest`, `/trending`, `/me` ("You haven't
   written anything yet"), and `response-thread.tsx` ("No responses yet") — the last
   one deliberately using a compact, border-0 variant since it sits inline under a
   comment composer rather than as a full-page state.
5. **Popover / Hover Card** — still not applied (nothing to attach it to yet — needs
   follows/Phase 3's "Who to Follow" author preview cards).
6. **Field** — still not applied (needs real client-side field validation to be worth
   the migration from the current hand-rolled `<div><Label/>...<Input/></div>` shape).
7. ✅ **Alert** — applied 2026-08-07 to the article page's disclosure/compliance box
   (`[slug]/page.tsx`).
8. **Breadcrumb** — still not applied.
9. **Progress** — still not applied (image upload has no progress feedback yet).
10. **Pagination / Data Table** — still not needed.

## 7. What NOT to change

- **`sonner` stays** for toasts, not a switch to shadcn's own Toast component — sonner
  is already deeply integrated (every mutation in this codebase calls `toast.success`/
  `toast.error` from it) and shadcn's Toast doesn't offer anything sonner doesn't
  already provide here. Swapping would be pure churn.
- **The editor's own popups** (`suggestion-popup.ts`, `createSuggestionRender`) should
  **not** move to shadcn's Popover/Command — they're correctly built on Tiptap's own
  `props.mount()` positioning API, which is specifically designed to anchor to
  ProseMirror cursor coordinates (something a generic Popover trigger can't do). The
  *popup content/list rendering* inside them could reasonably borrow Command's
  keyboard-nav logic patterns, but the positioning mechanism itself is correctly
  editor-specific.
- **`PostCard`** stays a bespoke component, not shadcn's Card — it has specific needs
  (the `group`/`group-hover` cross-element hover coordination between the image and
  title, the entity-pills-must-not-nest-inside-the-title-link constraint documented in
  its own comments) that don't map cleanly onto Card's generic structure.

## 8. Suggested adoption order (for the follow-up implementation pass)

**Steps 1, 2, and 4 below were completed 2026-08-07 — see §10.** Steps 3 and 5 remain
future work, unchanged from the original proposal:

1. ~~Checkbox, Select, Separator, Toggle, Tooltip — the "already have raw HTML doing
   this job today" fixes (§5).~~ ✅ Done.
2. ~~Command — before `/search` gets built, so search is built ON Command from day one
   rather than retrofitted.~~ ✅ Done (retrofitted onto the two existing editor popups;
   `/search` itself still isn't built — see §6 item 1's note).
3. Sheet — before the mobile nav drawer / notifications panel get built (Phase 3-ish).
   **Not done.**
4. ~~Skeleton, Empty, Alert — visual-polish backlog items, any time.~~ ✅ Done.
5. Field, Popover/Hover Card, Breadcrumb, Progress — opportunistic, alongside whatever
   feature naturally needs them (Field when form validation gets real, Hover Card when
   follows ship, etc.) rather than a dedicated pass. **Not done.**

## 9. How professional products actually use shadcn/ui

Researched 2026-08-07 (web search — shadcn/ui's own docs, plus general coverage of
production usage patterns). shadcn/ui's whole premise — code lives in your repo, not
node_modules — means "using it properly" is as much about *repo conventions* as it is
about which components exist. The recurring points across sources:

- **Composition over inheritance, always.** New product-level components are built by
  composing existing shadcn primitives (`Card` + `CardHeader` + `CardContent`, or here,
  `Tooltip` + `Toggle`, `Tooltip` + `Button`) rather than writing a new component from
  raw HTML that happens to look similar. This is the same principle behind this pass's
  bubble-menu `Btn` rewrites (§5) — the fix wasn't a new custom button, it was
  `TooltipTrigger`'s `render` prop pointing at a `Toggle`/`Button`.
- **A three-layer directory convention** shows up repeatedly in production
  writeups: `components/ui/` (the CLI-generated primitives, edited only for genuine
  bugs/upstream diffs — matches this repo today), `components/primitives/` or similar
  (lightly-composed, still-generic pieces — e.g. this repo's `Btn` helpers inside
  `formatting-bubble-menu.tsx`/`table-bubble-menu.tsx` are arguably primitives, just
  not yet extracted to their own file), and `components/blocks/` or feature
  directories for fully product-specific compositions (`PostCard`, `DisclosureFields`,
  `ClapButton` — all correctly left bespoke per §7). **This repo already follows the
  shape of this convention informally** (`src/components/ui/` vs. everything else in
  `src/components/`); it just hasn't been named/documented as a deliberate three-tier
  system. Not worth a forced reorganization for its own sake, but worth keeping in mind
  as the `components/` directory grows — e.g. if `Btn`-style helpers get reused a third
  time, that's the signal to extract them into an actual primitives file rather than
  copy-pasting a fourth time.
- **Don't modify `components/ui/*` for product logic.** Bug fixes / genuine upstream
  diffs are fine to hand-edit there (this is expected — see §1); product-specific
  behavior branches out into a wrapper component instead. This pass didn't touch any
  `components/ui/*` file's internals for product reasons — every change was additive
  composition in the consuming file, consistent with this.
- **Documentation is treated as mandatory, not optional**, specifically *because* the
  code lives in-repo rather than being an opaque dependency — a future engineer (or a
  future session of this same work) can't just "go read the library's docs," since the
  installed copy IS the docs. This doc (`05-shadcn-usage-research.md`) plus the inline
  comments added during this pass (e.g. `formatting-bubble-menu.tsx`'s note on the
  `render`-prop Tooltip+Toggle composition) are this project's version of that practice
  — worth continuing for every non-obvious composition, not just this pass's.
- **Midday** (an open-source, production financial-ops SaaS) is the most-cited concrete
  example of shadcn/ui used at this scale professionally — their public starter kit
  (`Midday AI V1`) pairs shadcn/ui with a Next.js/Turborepo monorepo, and is referenced
  specifically as "battle-tested rather than theoretical" because it's distilled from
  their actual shipped product rather than a demo. Relevant validation for this repo:
  Midday is also a data-heavy, form-and-table-dense B2B-ish product (financial
  operations, not consumer social) — closer to this blog's actual shape (disclosure
  forms, ticker data, compliance fields) than most shadcn showcase sites, which skew
  toward marketing pages / dashboards.

## 10. Status of this implementation pass (2026-08-07)

Everything in §5 and the marked items in §6/§8 above were applied in this pass,
following directly from this doc's own findings. Notable decisions made during
application, worth recording since they weren't obvious from the research alone:

- **`TooltipTrigger` + another trigger, composed via Base UI's `render` prop.**
  Several places needed a Tooltip wrapping an element that was *already* a trigger for
  something else — `ThemePicker`'s button is also a `DropdownMenuTrigger`; the bubble-
  menu buttons are also `Toggle`s. Since both `TooltipTrigger` and `Toggle`/
  `DropdownMenuTrigger` render a real `<button>` by default, naively nesting them would
  produce invalid nested `<button>` HTML. The fix, confirmed against Base UI's actual
  type definitions before writing any code: pass the inner trigger as the `render` prop
  of the outer one (`<TooltipTrigger render={<DropdownMenuTrigger render={<Button/>} />} />`)
  — Base UI's whole `render`-prop design exists specifically so multiple primitives can
  merge their behavior onto one shared DOM element instead of nesting real elements.
  Verified live (Playwright): the theme picker's tooltip, dropdown, and theme-switching
  all work correctly through this three-level composition, with zero console errors.
- **`Select`'s `SelectValue` needed its function-as-children form.** The stored value
  for a code block's language is a plain string (`"javascript"`), not shadcn's
  `{value, label}` object shape that `SelectValue` auto-labels from — so
  `<SelectValue>{(value) => LANGUAGES.find(...)?.label ?? value}</SelectValue>` was
  used instead of passing an `items` prop, to keep the existing `LANGUAGES` array
  as the single source of truth rather than reshaping it.
- **The Command refactor (from the previous pass) was verified, not assumed safe.**
  It touched previously-working editor popup infrastructure without having been
  checked at all — `npm run lint`, `npx tsc --noEmit`, and a live dev-server check
  were run on it *before* building anything further on top, per this repo's standing
  "verify against the running app, don't just trust lint" convention.
- **What's still open**: Sheet (mobile nav/notifications), Field (needs real
  validation first), Popover/Hover Card (needs Phase 3 follows), Breadcrumb, Progress,
  Pagination/Data Table — all captured with reasons in §6/§8 above, not silently
  dropped.

---

### Sources

- [Components — shadcn/ui](https://ui.shadcn.com/docs/components)
- [July 2026 — Base UI as the Default — shadcn/ui](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default)
- [March 2026 — shadcn/cli v4 — shadcn/ui](https://ui.shadcn.com/docs/changelog/2026-03-cli-v4)
- [January 2026 — Base UI Documentation — shadcn/ui](https://ui.shadcn.com/docs/changelog/2026-01-base-ui)
- [components.json — shadcn/ui](https://ui.shadcn.com/docs/components-json)
- [The Anatomy of shadcn/ui Components — Vercel Academy](https://vercel.com/academy/shadcn-ui/extending-shadcn-ui-with-custom-components)
- [shadcn/ui Composition Patterns: Best Practices for Combining Components — BetterLink Blog](https://eastondev.com/blog/en/posts/dev/20260401-shadcn-composition-patterns-en/)
- [Midday AI V1 — Free Next.js Template](https://www.shadcn.io/template/midday-ai-v1)
