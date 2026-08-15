/** Use this for EVERY `<script type="application/ld+json" dangerouslySetInnerHTML>`
 * — never call JSON.stringify() directly for that purpose. JSON.stringify()
 * does not escape `<` or `/`, so a value containing the literal substring
 * `</script>` closes the script tag early and anything after it renders as
 * real HTML/executes as real JS. This is exploitable wherever the JSON-LD
 * embeds user-controlled text (post title/meta_description, author
 * display_name/title/bio, or even a raw URL route param reflected into a
 * breadcrumb name) — none of those fields go through the DOMPurify pass
 * that html_content gets, since they're plain text fields, not HTML.
 * Escaping every less-than sign to the string "backslash-u-zero-zero-3c"
 * (the standard mitigation for embedding JSON inside a script tag)
 * neutralizes it without changing the JSON's parsed value at all. */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const SITE_URL = "https://brightanalyst.blog";

/** Stable canonical-URL-based @id for an author's Person node — shared by
 * author/[slug]/page.tsx's own Person JSON-LD and the inline Person object
 * every article embeds in its Article JSON-LD, so the same person resolves
 * as the same entity across pages (a documented Google/schema.org
 * disambiguation technique) even though each page's markup is fetched and
 * parsed independently. */
export function authorPersonId(slug: string): string {
  return `${SITE_URL}/author/${slug}#person`;
}

/** Same idea as authorPersonId, for a Publication's Organization node. */
export function publicationOrgId(slug: string): string {
  return `${SITE_URL}/publication/${slug}#organization`;
}

export interface BreadcrumbTrailItem {
  name: string;
  /** Relative path, matching every other href in this app — "/" for Home. */
  href: string;
}

/** Builds a BreadcrumbList block from the same relative-path trail a page
 * renders as its visible <BreadcrumbNav>, so there's one source of truth
 * per page instead of a hand-written JSON-LD array drifting from what's
 * actually on screen. */
export function breadcrumbJsonLd(items: BreadcrumbTrailItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.href === "/" ? "" : item.href}`,
    })),
  };
}
