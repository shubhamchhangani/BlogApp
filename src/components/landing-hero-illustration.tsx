// The landing page's one real piece of visual identity (docs/01 §14) —
// deliberately not a reskin of Medium's own flower/hand-drawing art. An
// abstract sparkline + candlestick cluster in the site's own warm gold
// palette, CSS-only (no animation library): the line "draws" itself in on
// load via stroke-dashoffset, the candles rise in staggered, then everything
// settles into a very slow idle drift — see the `sparkline-draw`,
// `candle-rise`, and `illustration-float` keyframes in globals.css. All of
// it is skipped (elements render in their final state immediately) under
// prefers-reduced-motion, same as every other animation in this repo.
export function LandingHeroIllustration() {
  return (
    <svg viewBox="0 0 320 240" className="w-full max-w-md" role="img" aria-label="Abstract chart illustration">
      <g className="illustration-float">
        {/* Candlestick cluster */}
        {[
          { x: 24, y: 150, h: 60, up: true },
          { x: 56, y: 110, h: 90, up: false },
          { x: 88, y: 165, h: 45, up: true },
          { x: 120, y: 90, h: 110, up: true },
          { x: 152, y: 130, h: 70, up: false },
        ].map((bar, i) => (
          <rect
            key={bar.x}
            x={bar.x}
            y={bar.y}
            width="16"
            height={bar.h}
            rx="3"
            fill={bar.up ? "var(--positive)" : "var(--negative)"}
            opacity="0.55"
            className="candle-rise"
            style={{ animationDelay: `${i * 90}ms` }}
          />
        ))}

        {/* Sparkline drawn across the whole illustration */}
        <polyline
          points="10,190 50,140 90,160 130,80 170,110 210,50 250,70 300,30"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="sparkline-draw"
        />
        <circle cx="300" cy="30" r="6" fill="var(--primary)" />
      </g>
    </svg>
  );
}
