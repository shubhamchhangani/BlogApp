"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart2, BookMarked, CircleUser, Home, PenLine, Users, type LucideIcon } from "lucide-react";

import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

export type NavLink = { href: string; label: string; active: (pathname: string | null) => boolean; authOnly?: boolean };
export type RailLink = NavLink & { icon: LucideIcon };

// Medium's actual signed-in web app has exactly one persistent left rail
// (Home/Library/Profile/Stories/Stats/Following) — this is that rail.
// Exported (along with RAIL_SECONDARY below) so header-nav.tsx's mobile
// Sheet drawer renders from the same two arrays instead of keeping its own
// separate nav list, the same "never drift out of sync" reasoning that
// file's own header comment already documents for its old NAV_LINKS.
export const RAIL_PRIMARY: RailLink[] = [
  { href: "/latest", label: "Home", icon: Home, active: (p) => p === "/latest" },
  { href: "/library", label: "Library", icon: BookMarked, active: (p) => p === "/library", authOnly: true },
  { href: "/author/me", label: "Profile", icon: CircleUser, active: (p) => !!p?.startsWith("/author/me"), authOnly: true },
  { href: "/me/stories", label: "Stories", icon: PenLine, active: (p) => p === "/me" || !!p?.startsWith("/me/stories"), authOnly: true },
  { href: "/me/stats", label: "Stats", icon: BarChart2, active: (p) => p === "/me/stats", authOnly: true },
  { href: "/following", label: "Following", icon: Users, active: (p) => p === "/following", authOnly: true },
];

// This app's own extra top-level IA that Medium's rail has no slot for —
// same visual tier Medium itself uses for a secondary "topics you follow"
// text list under its icon rail, not an invented pattern.
export const RAIL_SECONDARY: NavLink[] = [
  { href: "/trending", label: "Trending", active: (p) => p === "/trending" },
  { href: "/topics", label: "Topics", active: (p) => !!p?.startsWith("/topics") },
  { href: "/authors", label: "Authors", active: (p) => p === "/authors" },
];

// Single source of truth for "does the left rail occupy space on this
// screen" — shared with main-content.tsx so its lg:pl-56 offset can never
// drift out of sync with whether LeftRail actually renders. Before this was
// extracted, main.tsx hardcoded lg:pl-56 unconditionally while LeftRail
// independently decided to render null on the signed-out landing page,
// leaving a 224px dead gap on the left of the hero with nothing in it.
//
// Deliberately pathname-only — NOT gated on `loading`/`user`. This app has
// no server session (Firebase Auth only resolves client-side), so any
// auth-dependent condition is unknown at SSR time and flips after mount —
// gating a LAYOUT-AFFECTING class (this hook drives lg:pl-56, which shifts
// where the entire page's content starts) on that flip is exactly the CLS
// bug this hook exists to prevent: the rail would render one way for the
// ~1 loading tick, then reflow the whole page once auth resolves. Since
// `/` redirects every signed-in visitor to `/latest` on mount anyway (see
// landing-redirect.tsx), "never show the rail on `/`" is both correct for
// the signed-out case and a total non-event for the signed-in case (they're
// gone before they could perceive it) — a pure function of the URL, known
// identically on the server and the client's very first render, so there
// is nothing to flip and nothing to shift.
export function useShowLeftRail(): boolean {
  const pathname = usePathname();
  return pathname !== "/";
}

export function LeftRail() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const show = useShowLeftRail();

  if (!show) return null;

  const primaryItems = RAIL_PRIMARY.filter((link) => !link.authOnly || (!loading && user));

  return (
    <nav
      className="hidden lg:fixed lg:top-[var(--header-height)] lg:bottom-0 lg:left-0 lg:z-20 lg:flex lg:w-56 lg:flex-col lg:gap-1 lg:overflow-y-auto lg:border-r lg:border-border lg:bg-background lg:px-3 lg:py-6"
      aria-label="Main navigation"
    >
      {primaryItems.map((link) => {
        const Icon = link.icon;
        const isActive = link.active(pathname);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm",
              isActive ? "bg-muted font-medium text-foreground" : "text-foreground/70 hover:bg-muted/50 hover:text-foreground",
            )}
          >
            <Icon className="size-4.5 shrink-0" />
            {link.label}
          </Link>
        );
      })}

      <div className="my-2 border-t border-border" />

      {RAIL_SECONDARY.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={cn(
            "rounded-md px-3 py-2 text-sm",
            link.active(pathname) ? "font-medium text-foreground" : "text-foreground/60 hover:text-foreground",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
