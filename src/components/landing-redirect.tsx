"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/lib/auth-context";

// Firebase Auth is client-only in this app (no server session cookie — see
// auth-context.tsx), so `/` can't decide server-side whether to show the
// marketing page or redirect a signed-in visitor to their feed. This mounts
// invisibly on the landing page and redirects once auth state resolves —
// see docs/01-frontend-design-doc.md §14 for the accepted brief-flash
// tradeoff this implies for a signed-in visitor landing on `/`.
//
// Deliberately always targets /latest, never /onboarding — OnboardingGate
// (mounted app-wide in layout.tsx) owns that decision everywhere, including
// here. Having both this component AND OnboardingGate try to redirect the
// same `/` page load would race; keeping this one single-purpose avoids
// that entirely rather than needing to coordinate the two.
export function LandingRedirect() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace("/latest");
  }, [loading, user, router]);

  return null;
}
