/** Adapted from fetch-link-preview.ts's validateUrl — same new URL() try/catch
 * + http/https protocol allowlist, WITHOUT its DNS-based SSRF hostname check:
 * that check exists because that URL gets fetched server-side (an attacker
 * could point it at an internal IP); these URLs (author social links,
 * publication websites) are only ever stored and rendered as an `href` or a
 * JSON-LD `sameAs` value, never fetched by this server, so SSRF isn't a real
 * risk here. */
export function isValidHttpUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
