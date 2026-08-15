"use client";

import { useEffect } from "react";

// Fire-and-forget view increment on mount, hitting the genuinely dynamic
// /api/posts/[slug]/view route rather than anything inside the ISR-cached
// page render — see that route's docstring for why the two must be kept
// separate. sendBeacon (when available) survives the tab closing/navigating
// away immediately after load, which a plain fetch racing an unmount can miss.
export function ViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const url = `/api/posts/${encodeURIComponent(slug)}/view`;
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(url, new Blob([], { type: "application/json" }));
    } else {
      fetch(url, { method: "POST", keepalive: true }).catch(() => {});
    }
  }, [slug]);

  return null;
}
