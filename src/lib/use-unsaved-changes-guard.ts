"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useConfirm } from "@/components/ui/confirm-dialog";

const LEAVE_CONFIRM_OPTIONS = {
  title: "Leave without saving?",
  description: "Your latest changes haven't finished saving yet. If you leave now, they'll be lost.",
  confirmLabel: "Leave",
  cancelLabel: "Stay",
  variant: "destructive" as const,
};

/**
 * Guards in-app navigation away from a page with unsaved work, on top of the
 * browser-native `beforeunload` prompt (which only covers a real tab
 * close/reload/typed-URL — it never fires for a Next.js client-side route
 * change, since the page never actually unloads for those).
 *
 * `getHasUnsavedChanges` is called lazily, inside event handlers only —
 * never read during render — so callers can safely close over refs (e.g. a
 * debounce-pending flag) the same way the pre-existing beforeunload handler
 * already did before this hook existed.
 *
 * Back/forward button coverage uses a "sentinel" history entry, marked via
 * `history.state` (checked live, not cached in a ref) so it self-heals if
 * something else in the app calls `history.replaceState` while a sentinel
 * is on top of the stack — callers that do their own history.replaceState
 * elsewhere (e.g. to swap a URL in place without a real navigation) should
 * pass through the existing `history.state` rather than clobbering it with
 * `null`, or they'll silently destroy an armed sentinel.
 *
 * Two residual, accepted limitations of the sentinel technique itself (both
 * inherent to this general approach, not bugs specific to this hook):
 * 1. The FIRST time a sentinel is armed in a session, it permanently adds
 *    one extra entry to the browser's history stack (pushState can't be
 *    "undone" without itself triggering a navigation) — so confirming
 *    "Leave" the first time can land one hop short of the page truly before
 *    this one (e.g. back on the pre-slug /write rather than the page before
 *    that), not stuck, not broken, just one entry short of ideal. Every
 *    later save-cycle in the same session reuses that same entry rather
 *    than stacking more of them, so this is a one-time, minor, non-data-
 *    lossy quirk, not a cumulative one.
 * 2. Next's own router also listens for `popstate`, so on some browsers a
 *    brief flash of the target route is possible before this hook's "stay"
 *    path restores the URL — there's no public "navigation is about to
 *    happen" API for client-side transitions in App Router yet.
 * Link clicks (the dominant real-world way users leave a page) are fully,
 * reliably guarded with neither caveat.
 */
export function useUnsavedChangesGuard(getHasUnsavedChanges: () => boolean) {
  const confirm = useConfirm();
  const router = useRouter();
  const getterRef = useRef(getHasUnsavedChanges);
  // Set right before a CONFIRMED, guard-triggered navigation so the guard
  // doesn't immediately re-intercept its own follow-up history call.
  const bypassRef = useRef(false);
  // Prevents a second confirm dialog stacking on top of one already open
  // (e.g. rapid double-click on a nav link, or back-button mashing).
  const confirmingRef = useRef(false);

  useEffect(() => {
    getterRef.current = getHasUnsavedChanges;
  });

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (getterRef.current()) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  // Capture-phase so this runs before Next's own <Link> click handling.
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (bypassRef.current || confirmingRef.current || !getterRef.current()) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same-page hash/anchor jump — not a real navigation away.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      e.preventDefault();
      e.stopPropagation();
      confirmingRef.current = true;
      confirm(LEAVE_CONFIRM_OPTIONS).then((leave) => {
        confirmingRef.current = false;
        if (!leave) return;
        bypassRef.current = true;
        router.push(url.pathname + url.search + url.hash);
      });
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, [confirm, router]);

  // Browser back/forward button — armed with exactly one extra "sentinel"
  // history entry, marked via `history.state` (not a ref) so the check is
  // always against the REAL, live history stack rather than this hook's own
  // possibly-stale belief about it. That distinction matters: this app's
  // autosave flow calls `history.replaceState(null, ...)` of its own accord
  // (see post-editor-page.tsx, swapping /write for /write/[slug] without a
  // real navigation) — if that fires while a sentinel we pushed is sitting
  // on top of the stack, it silently OVERWRITES our sentinel out from under
  // us. A ref-based "armed" flag would have no way to notice that and would
  // keep believing a sentinel exists that's actually gone, corrupting the
  // "back" count. Re-checking `history.state` fresh on every render instead
  // self-heals: the very next render after any such external replaceState
  // notices the marker is gone and re-arms.
  useEffect(() => {
    if (!bypassRef.current && getterRef.current() && (history.state as { __unsavedGuardSentinel?: boolean } | null)?.__unsavedGuardSentinel !== true) {
      history.pushState({ __unsavedGuardSentinel: true }, "", window.location.href);
    }
  });

  useEffect(() => {
    const popHandler = () => {
      if (bypassRef.current) {
        bypassRef.current = false;
        return;
      }
      if (confirmingRef.current || !getterRef.current()) return;
      // The browser already consumed the sentinel entry — restore it so
      // the page visibly stays put while the confirm dialog is up.
      history.pushState({ __unsavedGuardSentinel: true }, "", window.location.href);
      confirmingRef.current = true;
      confirm(LEAVE_CONFIRM_OPTIONS).then((leave) => {
        confirmingRef.current = false;
        if (!leave) return;
        bypassRef.current = true;
        history.back();
      });
    };
    window.addEventListener("popstate", popHandler);
    return () => window.removeEventListener("popstate", popHandler);
  }, [confirm]);
}
