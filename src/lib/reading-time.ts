// ~225 wpm — the Medium/Ghost-convention estimate (Medium itself uses ~265,
// most others land closer to 200-240; splitting the difference reads well
// for financial prose specifically, which is denser than average).
const WORDS_PER_MINUTE = 225;

export function readingTimeMinutes(html: string): number {
  const text = html.replace(/<[^>]+>/g, " ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}
