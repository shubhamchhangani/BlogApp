// Ported from bright-analyst-internal's chart-theme.ts, adapted for this
// app's theme mechanism: bright-analyst-internal uses a `.dark` class toggle
// (see its theme-context.tsx), this public site only supports the OS-level
// `prefers-color-scheme` (no manual toggle for v1 — a public content site
// doesn't need one as urgently as an internal tool), so dark-mode detection
// here reads the media query directly instead of a DOM class.
export const BRAND_COLORS = {
  positive: "#4f7a52",
  negative: "#8c3225",
  neutral: "#6b5f45",
  textPrimaryLight: "#2a231b",
  textPrimaryDark: "#f0ede4",
  textMutedLight: "#948767",
  textMutedDark: "#a89f88",
  borderLight: "#ded9c8",
  borderDark: "#3a352c",
  // Replaces the old, unvalidated gold/brown palette — this 8-color set is
  // checked for pairwise distinguishability under protanopia/deuteranopia
  // (the two most common forms of color blindness) in both light and dark
  // surfaces. Use in this order for successive series; never encode
  // up/down with red/green hue alone (pair with a +/- sign or icon
  // elsewhere in the UI — deuteranopia makes the two nearly indistinguishable).
  chartPaletteLight: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"],
  chartPaletteDark: ["#5b9be8", "#f4915f", "#3fd6a8", "#f5c141", "#ef9dc0", "#3fbf3f", "#7c68c9", "#f06a68"],
  // The site's own brand accent (matches globals.css's --primary) — used as
  // the ONE signature color for the "primary" series on a chart, the same
  // way The Economist reserves red for the one series driving the
  // narrative. Distinct from the multi-series categorical palette above.
  signatureLight: "#8a6323",
  signatureDark: "#d4a744",
};

export function isDarkMode(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

export function chartMutedColor(): string {
  return isDarkMode() ? BRAND_COLORS.textMutedDark : BRAND_COLORS.textMutedLight;
}

export function chartGridColor(): string {
  return isDarkMode() ? BRAND_COLORS.borderDark : BRAND_COLORS.borderLight;
}

export function chartPalette(): string[] {
  return isDarkMode() ? BRAND_COLORS.chartPaletteDark : BRAND_COLORS.chartPaletteLight;
}

export function chartSignatureColor(): string {
  return isDarkMode() ? BRAND_COLORS.signatureDark : BRAND_COLORS.signatureLight;
}
