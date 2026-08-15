"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, PenLine, Search } from "lucide-react";

import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { useGetMyAuthorProfileQuery } from "@/lib/api/blog-api";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "@/components/notification-bell";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ThemePicker } from "@/components/theme-picker";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// The desktop navigation row has been removed in favor of the global LeftRail.
// We import the rail's items here solely to render the mobile Sheet drawer,
// ensuring the two responsive modes never drift out of sync.
import { RAIL_PRIMARY, RAIL_SECONDARY } from "@/components/left-rail";

function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function HeaderNav() {
  const { user, loading, signOut } = useAuth();
  const openAuthModal = useAuthModal();
  const pathname = usePathname();
  // blog_authors/{uid}.photo_url, not Firebase Auth's user.photoURL — the
  // main SaaS app writes photos to Firestore customers/{uid}.photoUrl and
  // deliberately never touches Auth's photoURL (see user-profile.ts), so
  // user.photoURL is always empty for anyone who set a photo that way. This
  // is the same query PublishingTab/PrivacyTab already use in settings —
  // RTK Query dedupes the cache entry, so this doesn't add a second fetch.
  const { data: authorProfile } = useGetMyAuthorProfileQuery(undefined, { skip: !user });
  const avatarPhotoUrl = authorProfile?.profile?.photo_url;

  // Sanity.io-style header, landing page only (docs/01-frontend-design-doc.md
  // §14): transparent and overlaid on the video hero at the very top of the
  // page, then pinned with the theme's normal solid background as soon as the
  // reader scrolls at all — a small fixed-pixel threshold, not a full-hero
  // IntersectionObserver, since with the hero now filling 100svh (see
  // page.tsx) waiting for it to fully scroll away would mean an entire
  // screen of scrolling before the header goes solid, which reads as broken
  // rather than deliberate. Every other route gets the same sticky-pinned
  // header, just always solid — there's no hero behind them to show through.
  const isLandingHero = pathname === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!isLandingHero) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isLandingHero]);

  // The landing page (docs/01-frontend-design-doc.md §14) wants Medium's own
  // restraint — a bare wordmark + Sign in, not the full Latest/Trending nav
  // row a returning reader needs. Deliberately pathname-only, NOT gated on
  // `!loading && !user` (that was the original version, and it flashed:
  // during the ~1-tick window before Firebase Auth resolves client-side,
  // the full hamburger/nav briefly rendered on `/` before flipping to
  // minimal, a visible layout jump — same CLS bug class as left-rail.tsx's
  // useShowLeftRail, same fix). A signed-in user hitting `/` is mid-redirect
  // to /latest anyway (see landing-redirect.tsx) — they're gone before a
  // moment of minimal nav could matter, so it's safe to apply unconditionally
  // rather than wait for auth state that isn't known at first render.
  const minimalNav = pathname === "/";
  const transparent = isLandingHero && !scrolled;

  const rightCluster = (
    <>
      {!loading && user && <NotificationBell />}
      {/* v1 entry point — a plain link to /search. docs/01-frontend-design-doc.md
          §8's richer vision (inline-expanding on desktop, full-screen
          overlay on mobile) is a separate polish pass, not blocking search
          itself from being usable today. */}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="ghost" size="icon" nativeButton={false} render={<Link href="/search" aria-label="Search" />}>
              <Search className="size-4.5" />
            </Button>
          }
        />
        <TooltipContent>Search</TooltipContent>
      </Tooltip>
      {/* Always visible, including on mobile — ThemePicker is already a
          single compact icon button (same footprint as Search/bell above),
          so unlike the old hidden-below-sm Write button it was never the
          source of the crowding this row used to have; no reason to bury
          it behind Settings > Appearance when it fits for free. */}
      <ThemePicker />
      {/* Write stays text+icon at sm: and up; on mobile it moves to a
          bottom-anchored thumb-reach FAB instead of squeezing into this row
          (see the fixed WriteFab render below) — docs/01-frontend-design-doc.md
          §14's "Primary action is bottom-anchored within thumb reach" spec,
          not implemented until now. Reintroducing it here as a plain inline
          button is exactly what caused the original crowding bug this
          comment used to describe. */}
      {!loading && user && (
        <Button size="sm" variant="secondary" className="hidden sm:inline-flex" nativeButton={false} render={<Link href="/write">Write</Link>} />
      )}
      {!loading && !user && (
        <Button size="sm" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      )}
      {!loading && user && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button className="rounded-full" aria-label="Account menu">
                <Avatar className="size-8">
                  <AvatarImage src={avatarPhotoUrl || undefined} alt={user.displayName ?? "Account"} />
                  <AvatarFallback>{initials(user.displayName ?? user.email)}</AvatarFallback>
                </Avatar>
              </button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem render={<Link href="/write">Write a post</Link>} />
            <DropdownMenuItem render={<Link href="/me">Dashboard</Link>} />
            {/* Added 2026-08-08 — the literal reported gap: nothing in
                this menu linked to the signed-in user's OWN public
                profile at all (only content-management surfaces did),
                which is why "no direct page to see followers" was a
                real complaint even though that feature already existed. */}
            <DropdownMenuItem render={<Link href="/author/me">View profile</Link>} />
            <DropdownMenuItem render={<Link href="/me/stats">Stats</Link>} />
            <DropdownMenuItem render={<Link href="/settings">Settings</Link>} />
            <DropdownMenuSeparator />
            {/* onClick, not onSelect — Base UI's Menu.Item has no onSelect
                prop (see theme-picker.tsx for the full finding); this was a
                pre-existing dead click, unrelated to today's work but found
                while debugging the same pattern there. */}
            <DropdownMenuItem onClick={() => signOut()}>Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );

  // docs/01-frontend-design-doc.md §14: "Primary action (Write...) is
  // bottom-anchored within thumb reach" on mobile — a spec that was never
  // actually built (the inline header button was just hidden below sm:
  // instead, see the comment on it above). This is that FAB. Fixed, not
  // reflowing any layout (out of flow entirely), so it's safe to gate on
  // user/loading despite those only resolving client-side post-mount — see
  // react-next-current-practices skill: a fixed-position element appearing
  // doesn't shift any sibling, unlike a className/width/padding change
  // would. Hidden on /write itself (already there) and at sm:+ (the inline
  // header button takes over).
  const showWriteFab = !loading && !!user && !pathname?.startsWith("/write");

  return (
    <>
    {showWriteFab && (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              size="icon"
              nativeButton={false}
              render={<Link href="/write" aria-label="Write a post" />}
              className="fixed bottom-5 right-5 z-40 size-14 rounded-full shadow-lg sm:hidden"
            >
              <PenLine className="size-5" />
            </Button>
          }
        />
        <TooltipContent side="left">Write a post</TooltipContent>
      </Tooltip>
    )}
    <header
      className={cn(
        // transform-gpu: forces the fixed/sticky header onto its own
        // compositing layer, which works around a longstanding iOS Safari
        // bug where a `position: fixed`/`sticky` element's hit-testing
        // coordinates can desync from where it's actually painted right
        // after load (the reported "can't tap the theme picker on mobile" —
        // the button visually sits under your thumb but the touch lands on
        // whatever's beneath it instead).
        "z-30 px-6 py-4 transform-gpu motion-safe:transition-colors motion-safe:duration-300",
        isLandingHero ? "fixed inset-x-0 top-0" : "sticky top-0",
        transparent ? "bg-transparent text-white" : "border-b border-border bg-background text-foreground",
      )}
    >
      {/* One tree, not two — a single flex row that reflows via Tailwind
          responsive prefixes instead of duplicating markup per breakpoint
          (the previous grid-below-lg / flex-at-lg split rendered fine on
          its own, but two parallel trees toggled by display classes proved
          to be exactly the kind of thing that's hard to visually debug —
          "which tree is actually showing" is an extra question that
          shouldn't exist). Hamburger only occupies layout space below lg
          (lg:hidden on the wrapper — display:none removes it from the flex
          row entirely, not just visually, so nothing needs to fill its
          spot at lg:+). Wordmark is flex-1 at every breakpoint, so it
          always absorbs the space between the hamburger slot and the icon
          cluster and pushes the icons to the end — text-center on mobile
          (roughly centers it between two unequal-width edges, the standard
          mobile-app-bar approximation of "centered") flips to lg:text-left
          once there's no hamburger competing for the left edge. */}
      <div className="flex items-center gap-3">
        <div className="lg:hidden">
          {!minimalNav && (
            <Sheet>
              <SheetTrigger
                render={
                  <Button variant="ghost" size="icon" aria-label="Open menu">
                    <Menu className="size-4.5" />
                  </Button>
                }
              />
              <SheetContent side="left" className="flex flex-col overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>Menu</SheetTitle>
                </SheetHeader>
                <nav className="flex flex-col gap-1 px-2" aria-label="Main navigation">
                  {RAIL_PRIMARY.filter((link) => !link.authOnly || (!loading && user)).map((link) => {
                    const Icon = link.icon;
                    return (
                      <SheetClose
                        key={link.href}
                        nativeButton={false}
                        render={<Link href={link.href} />}
                        className={cn(
                          "flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted",
                          link.active(pathname) ? "font-medium text-foreground bg-muted" : "text-foreground/70"
                        )}
                      >
                        <Icon className="size-4.5 shrink-0" />
                        {link.label}
                      </SheetClose>
                    );
                  })}
                  <div className="my-2 border-t border-border" />
                  {RAIL_SECONDARY.map((link) => (
                    <SheetClose
                      key={link.href}
                      nativeButton={false}
                      render={<Link href={link.href} />}
                      className={cn(
                        "rounded-md px-2 py-2 text-sm hover:bg-muted",
                        link.active(pathname) ? "font-medium text-foreground bg-muted" : "text-foreground/70"
                      )}
                    >
                      {link.label}
                    </SheetClose>
                  ))}
                </nav>
              </SheetContent>
            </Sheet>
          )}
        </div>

        <Link href={user ? "/latest" : "/"} className="min-w-0 flex-1 truncate text-center text-lg font-bold lg:text-left">
          Bright Analyst <span className="font-normal opacity-70">Blog</span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">{rightCluster}</div>
      </div>
    </header>
    </>
  );
}
