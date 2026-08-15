"use client";

import { BookOpen, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// White/Black/Reading/System Default — docs/01-frontend-design-doc.md §13.
// "light"/"dark" are next-themes' own built-in names (see layout.tsx); only
// the UI labels here are White/Black — internally nothing renames them,
// since next-themes' system-preference resolution specifically targets
// those two strings.
const OPTIONS = [
  { value: "light", label: "White", icon: Sun },
  { value: "dark", label: "Black", icon: Moon },
  { value: "reading", label: "Reading", icon: BookOpen },
  { value: "system", label: "System Default", icon: null },
] as const;

// CONFIRMED LIVE 2026-08-07 (real hydration-mismatch error, not theoretical):
// next-themes' `useTheme()` returns `theme: undefined` during SSR, but on the
// CLIENT's very first render it already has the real localStorage-resolved
// value — its internal useState initializer runs synchronously and reads
// localStorage immediately, before hydration even finishes, let alone before
// any effect. So server paints "Sun" (the undefined-fallback) while the
// client's *first* paint already knows to paint "Moon" — a guaranteed
// mismatch whenever the resolved theme isn't the fallback. `useSyncExternalStore`
// is the React-sanctioned fix for exactly this "value differs between server
// and client's first render" case: `getServerSnapshot` forces both the SSR
// pass AND the client's first hydration pass to agree (`false`), then React
// itself schedules the follow-up re-render where the real client value takes
// over — no manual setState-in-effect involved (which is what an earlier,
// wrong version of this file did, and what got reverted here).
function useHasMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function ThemePicker() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const hasMounted = useHasMounted();
  const current = OPTIONS.find((o) => o.value === theme);
  // When theme === "system", `current.icon` is null (there's no separate
  // System Default icon) — show the icon for whichever theme actually
  // resolved to (light/dark). Before mount, always Sun — matching the
  // server's own unavoidable guess — regardless of what's actually stored.
  const Icon = hasMounted ? (current?.icon ?? OPTIONS.find((o) => o.value === resolvedTheme)?.icon ?? Sun) : Sun;

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          // No nativeButton override needed here — Button has no `render` prop
          // of its own, so it renders as a real <button>, and each wrapping
          // trigger (DropdownMenuTrigger, then TooltipTrigger) merges its own
          // behavior onto that same real element via Base UI's `render` prop
          // composition (see MANUAL.md's nativeButton gotcha, which only
          // applies when the composed target ISN'T a real <button>).
          render={
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label="Change theme">
                  <Icon className="size-4.5" />
                </Button>
              }
            />
          }
        />
        <TooltipContent>Change theme</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        {OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            // onClick, not onSelect — Base UI's Menu.Item has no onSelect
            // prop at all (confirmed via source: zero matches for
            // "onSelect" anywhere in @base-ui/react/menu). That's a Radix
            // convention; this codebase deliberately uses Base UI. Passing
            // onSelect silently did nothing — it was just spread onto the
            // underlying <div> as an unrecognized prop, so clicking never
            // actually called setTheme. Confirmed live: the checkmark never
            // moved off System Default no matter what was clicked.
            onClick={() => setTheme(option.value)}
            className={cn("flex items-center gap-2", hasMounted && theme === option.value && "font-medium")}
          >
            {option.icon ? <option.icon className="size-4 opacity-70" /> : <span className="size-4" aria-hidden />}
            {option.label}
            {hasMounted && theme === option.value && <span className="ml-auto text-xs opacity-60">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
