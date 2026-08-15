---
name: shadcn-base-ui-conventions
description: This project's shadcn/ui setup runs on Base UI, not Radix — the two have different composition APIs and different prop names for the same concepts. Read before writing or editing any component in src/components/ui/ or composing one with render={<X/>}, to avoid the specific silent-failure gotchas already found and fixed in this codebase.
---

# shadcn/ui on Base UI (not Radix) — this codebase's actual setup

`components.json` style is `base-nova` — this project's shadcn/ui components
are generated against **Base UI** (`@base-ui/react`), not Radix UI. Most
shadcn/ui examples, docs, and AI training data default to Radix — its prop
names and composition API are *similar but not identical* to Base UI's, and
the differences fail silently (no TypeScript error, no runtime crash, no
console warning in some cases) rather than loudly. Every gotcha below was a
real, live bug in this app before it was found and fixed.

## shadcn/ui's own model, for context

Per shadcn/ui's current docs: it is explicitly "not a component library, it
is how you build your component library" — you own the generated source in
`src/components/ui/`, there's no black-box package to update. shadcn/ui
itself supports multiple underlying primitive libraries (Radix, Base UI)
behind a broadly similar API — this project picked Base UI. When adding a
*new* shadcn component via the CLI, or hand-writing one to match the
existing style, keep composing it the Base-UI way described below, not the
Radix way you'd find in most shadcn examples online.

## Gotcha 1: `render={<X/>}`, not `asChild`

Radix's polymorphism convention is `<Component asChild><Link/></Component>`.
Base UI's is `<Component render={<Link/>} />`. This project's
`src/components/ui/*` files are already written the Base UI way — match
that pattern in any new composition, don't reach for `asChild` (it doesn't
exist on these primitives; passing it is a silent no-op prop, not an error).

## Gotcha 2: `nativeButton={false}` when a button-semantic component renders as a non-`<button>`

Any Base UI primitive that "acts as a button" (`Button`, `SheetClose`,
`DialogClose`, `AlertDialogAction`, etc.) defaults `nativeButton` to `true`,
asserting the underlying DOM element actually is a `<button>`. Composed via
`render={<Link/>}` (an anchor, not a button) without `nativeButton={false}`,
Base UI logs a **console warning only** — not a thrown error, doesn't break
click behavior, doesn't trigger Playwright's `pageerror` event — which is
exactly why it's easy to ship and only notice later from a live console.

```tsx
// Needs nativeButton={false} — Link renders an <a>, not a <button>.
<Button variant="ghost" size="icon" nativeButton={false} render={<Link href="/search" />}>
  <Search />
</Button>
```

Documented in `MANUAL.md`'s own gotchas list. Check every new
`render={<Link/>}` (or any other non-button element) composition on a
button-semantic primitive for this — `SheetClose`/`DialogClose` need it just
as much as `Button` does; this was missed on `SheetClose` specifically in
this app until a live console check caught it.

## Gotcha 3: `onClick`, not `onSelect`, on menu items

Radix's `DropdownMenuItem`/`Menu.Item` fires `onSelect`. Base UI's
`Menu.Item` **has no `onSelect` prop at all** (confirmed by grepping
`@base-ui/react/menu`'s source for the string — zero matches). Passing
`onSelect` doesn't error — it's silently spread onto the underlying `<div>`
as an unrecognized DOM attribute, so the handler simply never fires. Live
symptom this caused in this app: a theme-picker dropdown where clicking any
option did nothing, no console error, no visual feedback at all — first
diagnosed by noticing the checkmark literally never moved. Use `onClick` on
`DropdownMenuItem` in this codebase, always.

## Gotcha 4: composition props must be spread through, not dropped

A wrapper component around a Base UI trigger/primitive (e.g. a custom
`BellTrigger` used as a `DropdownMenuTrigger`'s `render` target) must spread
`{...props}` onto the actual rendered element. `DropdownMenuTrigger`/
`SheetTrigger`'s `render` composition injects `onClick`/`ref`/
`aria-expanded`/`aria-haspopup` onto whatever element it's given — a wrapper
that only destructures the props it explicitly knows about (dropping the
rest) renders visually correctly but silently doesn't open on click, since
the injected `onClick` never reached a real DOM node. Confirmed as a repeat
bug pattern across at least two different trigger wrapper components in
this app before this rule was written down.

## Before writing a new `src/components/ui/*` primitive or composition

1. Check how an *existing* file in `src/components/ui/` composes the same
   primitive family (`dialog.tsx`, `dropdown-menu.tsx`, `sheet.tsx`,
   `tooltip.tsx`) — match its exact prop-spreading and `data-slot`
   conventions rather than inventing a new shape.
1. If composing a button-semantic primitive with a non-`<button>` `render`
   target, add `nativeButton={false}` in the same edit, not as an
   afterthought.
1. If writing an interactive handler on a menu item, use `onClick`. If it
   silently does nothing when clicked, check for a stray `onSelect` first.
1. If a new wrapper component receives `{...props}` from a Trigger's
   `render`, spread them onto the actual DOM-rendering element — don't
   destructure-and-drop.
1. Grep `@base-ui/react`'s actual source under `node_modules` for the
   prop/behavior in question before assuming it matches Radix — this
   codebase's own history shows that assumption is where every gotcha above
   came from.
