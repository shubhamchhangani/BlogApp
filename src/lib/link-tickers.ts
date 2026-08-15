// Pure render-time transform, applied fresh on every request against the
// pristine stored html_content — never mutates/re-persists it, so there's no
// double-linking risk across repeated runs (the source never contains
// anchors to begin with; the "inside an <a> already" tracking below is
// defensive for a future where it might).
//
// Case-sensitive, word-boundary, FIRST-OCCURRENCE-ONLY matching, deliberately
// excluding lowercase mentions — tickers are conventionally written in caps
// in financial prose ("AAPL's revenue grew..."), and case-sensitive matching
// avoids false positives on common-word tickers like ON/ALL/SEE/IT.
export function linkTickers(html: string, tickers: string[]): string {
  const candidates = [...new Set(tickers.map((t) => t.trim()).filter((t) => /^[A-Z.]{1,6}$/.test(t)))];
  if (candidates.length === 0) return html;

  const segments = html.split(/(<[^>]+>)/);
  const linked = new Set<string>();
  let insideAnchor = false;

  return segments
    .map((segment) => {
      if (segment.startsWith("<")) {
        if (/^<a[\s>]/i.test(segment)) insideAnchor = true;
        if (/^<\/a>/i.test(segment)) insideAnchor = false;
        return segment;
      }
      if (insideAnchor) return segment;

      let text = segment;
      for (const ticker of candidates) {
        if (linked.has(ticker)) continue;
        const pattern = new RegExp(`\\b${ticker.replace(/\./g, "\\.")}\\b`);
        if (pattern.test(text)) {
          text = text.replace(pattern, (match) => `<a href="/ticker/${ticker}">${match}</a>`);
          linked.add(ticker);
        }
      }
      return text;
    })
    .join("");
}
