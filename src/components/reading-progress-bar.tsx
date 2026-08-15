"use client";

import { useEffect, useState } from "react";

// A thin, fixed progress bar tracking scroll position through the article —
// docs/01-frontend-design-doc.md §16. Cheap: one scroll listener, no
// dependency, passive so it never blocks scrolling itself. Deliberately not
// gated behind prefers-reduced-motion — this isn't a decorative animation,
// it's a genuinely useful reading-position indicator; only the smoothing
// transition on width changes is skipped for reduced-motion users (handled
// by the same global transition rules elsewhere, this component doesn't add
// its own).
export function ReadingProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - doc.clientHeight;
      setProgress(scrollable > 0 ? Math.min(1, Math.max(0, doc.scrollTop / scrollable)) : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div className="fixed inset-x-0 top-0 z-50 h-0.75 bg-transparent" aria-hidden>
      <div className="h-full" style={{ width: `${progress * 100}%`, background: "var(--primary)" }} />
    </div>
  );
}
