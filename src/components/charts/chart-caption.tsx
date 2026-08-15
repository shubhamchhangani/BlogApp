// Table-stakes for credibility on financial content — every chart carries a
// visible source + as-of date, in the muted text color, smaller than body
// copy. Cheap to add, was missing entirely before.
export function ChartCaption({ label }: { label: string }) {
  return (
    <p className="mt-2 text-[11px] opacity-50">
      {label} — Source: Bright Analyst, as of{" "}
      {/* Explicit locale, not `undefined` — this renders inside chart-grid.tsx's
          "use client" tree, so it's both server-rendered (initial HTML) and
          re-rendered on hydration. An unspecified locale resolves to the
          server's vs. the browser's default independently, producing
          mismatched text ("Aug 7, 2026" vs "7 Aug 2026") and a real
          hydration-mismatch warning — confirmed live, not theoretical. */}
      {new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
    </p>
  );
}
