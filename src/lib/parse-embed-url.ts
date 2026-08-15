// Shared by the editor (parsing what an author pastes) AND
// sanitize-html.ts (re-validating server-side before publish — never trust
// the client alone). This is the core of why third-party embeds are safe to
// ship at all: NOTHING here ever produces or accepts a raw <iframe src>.
// What gets stored in blog_posts.html_content is always just
// `<div data-embed data-embed-provider="..." data-embed-id="...">` — a
// minimal, validated (provider, id) pair — and the ACTUAL iframe/widget
// script only gets constructed later, by our own trusted code
// (embed-render.ts), from a fixed per-provider template with that id
// substituted in. An attacker who somehow got an arbitrary string into
// html_content still can't get an arbitrary iframe: isValidEmbedId() is
// re-checked at render time too, not just here.
// "link" is deliberately NOT produced by parseEmbedUrl() below — it's a
// distinct code path (POST /api/link-preview, server-side OG scraping),
// wired from post-editor.tsx's paste handler only when parseEmbedUrl
// returns null for an otherwise-bare URL. Included here so EmbedProvider
// stays the one shared type across embed-node.ts/embed-render.ts/
// sanitize-html.ts.
export type EmbedProvider = "youtube" | "twitter" | "tradingview" | "link";

const YOUTUBE_URL_RE = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;
const TWITTER_URL_RE = /(?:twitter\.com|x\.com)\/\w+\/status\/(\d{5,25})/;
const TRADINGVIEW_URL_RE = /tradingview\.com\/symbols\/([A-Za-z0-9]+)-([A-Za-z0-9.]+)/i;
const TRADINGVIEW_BARE_RE = /^([A-Za-z]{1,15}):([A-Za-z0-9.]{1,15})$/;

export interface ParsedEmbed {
  // Never "link" — that's a distinct code path (see EmbedProvider's own
  // comment above), so this stays narrowed for callers like
  // embed-url-dialog.tsx that need to pass a ParsedEmbed directly where an
  // EmbedInsertion (embed-node.ts) is expected.
  provider: Exclude<EmbedProvider, "link">;
  embedId: string;
}

/** Best-effort parse of whatever an author pastes into the "Embed" slash
 * command — a full URL for YouTube/X, either a full TradingView symbol URL
 * or a bare "EXCHANGE:SYMBOL" string. Returns null (not a guess) on
 * anything that doesn't clearly match one of these — fails closed. */
export function parseEmbedUrl(input: string): ParsedEmbed | null {
  const trimmed = input.trim();

  const yt = trimmed.match(YOUTUBE_URL_RE);
  if (yt) return { provider: "youtube", embedId: yt[1] };

  const tw = trimmed.match(TWITTER_URL_RE);
  if (tw) return { provider: "twitter", embedId: tw[1] };

  const tvUrl = trimmed.match(TRADINGVIEW_URL_RE);
  if (tvUrl) return { provider: "tradingview", embedId: `${tvUrl[1].toUpperCase()}:${tvUrl[2].toUpperCase()}` };

  const tvBare = trimmed.match(TRADINGVIEW_BARE_RE);
  if (tvBare) return { provider: "tradingview", embedId: `${tvBare[1].toUpperCase()}:${tvBare[2].toUpperCase()}` };

  return null;
}

/** The real security boundary — called again server-side at publish time
 * (sanitize-html.ts), not just trusted from whatever parseEmbedUrl produced
 * client-side. A strict per-provider shape, not "looks plausible." */
export function isValidEmbedId(provider: string, embedId: string): boolean {
  if (provider === "youtube") return /^[A-Za-z0-9_-]{11}$/.test(embedId);
  if (provider === "twitter") return /^\d{5,25}$/.test(embedId);
  if (provider === "tradingview") return /^[A-Za-z]{1,15}:[A-Za-z0-9.]{1,15}$/.test(embedId);
  return false;
}

/** Shared by embed-node.ts (parsing), sanitize-html.ts (re-validating), and
 * embed-render.ts (defense in depth before setting `.src`/`.href`) for the
 * generic "link" provider's url/image fields — the one place those fields
 * ever get interpreted as a URL rather than plain text. Deliberately only
 * "http:"/"https:" — never "javascript:"/"data:"/anything else, since these
 * values can originate from scraped, attacker-influenceable page content. */
export function isAbsoluteHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
