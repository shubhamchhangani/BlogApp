"use client";

import { useShowLeftRail } from "@/components/left-rail";
import { cn } from "@/lib/utils";

// Wraps <main> so its left offset can never drift out of sync with whether
// LeftRail is actually rendered (see useShowLeftRail's own comment) — the
// signed-out landing page hides the rail entirely, so it must not reserve
// space for it either, or the hero renders shifted right with a dead gap
// on the left.
export function MainContent({ children }: { children: React.ReactNode }) {
  const showRail = useShowLeftRail();
  return (
    <main id="main-content" className={cn("flex-1 min-w-0", showRail && "lg:pl-56")}>
      {children}
    </main>
  );
}
