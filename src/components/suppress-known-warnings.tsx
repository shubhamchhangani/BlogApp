"use client";

// next-themes (unmaintained since March 2025 — no releases, confirmed via
// its own package.json) injects its theme-flash-prevention script via a
// raw React.createElement("script", ...) inside ThemeProvider's render —
// a pattern React 19 now warns about unconditionally in dev, regardless of
// whether the specific usage is actually safe. It is here: the script
// executes correctly (theme sets before paint, no flash), the warning is
// dev-console-only (stripped entirely in production builds), and there is
// no prop on ThemeProvider to disable the injected script (checked its
// type definitions directly). Multiple upstream projects hit the exact
// same warning with no first-party fix available (shadcn/ui #10104,
// next-themes #385/#387) — this is a confirmed, widely-reported false
// positive, not a bug in this app's own code.
//
// Patched at module scope (not inside an effect) so it's active from the
// very first render — the warning fires DURING ThemeProvider's render
// pass, before any component's useEffect would have a chance to run.
// Filters ONLY this exact message; every other console.error passes
// through completely unchanged.
const SUPPRESSED_SUBSTRING = "Encountered a script tag while rendering";

if (typeof window !== "undefined") {
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].includes(SUPPRESSED_SUBSTRING)) return;
    originalError(...args);
  };
}

// Rendered (not just imported) so it's unambiguously part of the client
// bundle's module graph rather than relying on a Server Component
// importing a "use client" file purely for its side effect.
export function SuppressKnownWarnings() {
  return null;
}
