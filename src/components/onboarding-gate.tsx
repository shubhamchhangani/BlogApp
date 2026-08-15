"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useAuth } from "@/lib/auth-context";
import { hasCompletedOnboarding } from "@/lib/onboarding";

// Mounted app-wide (layout.tsx) — the universal counterpart to
// LandingRedirect, which only covers the specific case of a visitor signing
// in from `/`. A reader who signs in from anywhere else (a shared article
// link, then clicking "Sign in" in the header) never touches that
// component at all; this is what catches that case instead.
//
// Skips `/` (LandingRedirect owns that page exclusively — both trying to
// redirect the same page load would race) and `/onboarding` itself
// (obvious self-loop). Checks once per confirmed-onboarded session via
// onboardedUidRef, caching the "yes" so later navigations don't re-read
// Firestore — but deliberately does NOT cache a "no": if the check finds
// they're not onboarded and redirects them, and they navigate away from
// /onboarding without finishing (e.g. browser back), the next eligible page
// re-checks and re-redirects, which is the correct persistent-nudge
// behavior rather than a one-shot that can be dodged.
export function OnboardingGate() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const onboardedUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (loading || !user || pathname === "/" || pathname === "/onboarding") return;
    if (onboardedUidRef.current === user.uid) return;
    hasCompletedOnboarding(user.uid)
      .then((done) => {
        if (done) {
          onboardedUidRef.current = user.uid;
        } else {
          router.push("/onboarding");
        }
      })
      // Best-effort nudge, not a hard gate — a transient Firestore error
      // (offline, rules not yet propagated, etc.) should never surface as
      // an unhandled rejection or block the page the user is actually
      // trying to read. Simply doesn't redirect this time; the next
      // eligible page load tries again.
      .catch(() => {});
  }, [loading, user, pathname, router]);

  return null;
}
