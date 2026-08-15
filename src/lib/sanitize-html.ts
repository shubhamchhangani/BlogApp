import "server-only";

import DOMPurify from "isomorphic-dompurify";

import { isAbsoluteHttpUrl, isValidEmbedId } from "@/lib/parse-embed-url";

const MAX_LINK_PREVIEW_TITLE = 300;
const MAX_LINK_PREVIEW_DESCRIPTION = 500;

// User-submitted post HTML is genuinely untrusted in a way marketing-engine's
// AI-pipeline content isn't (that's constrained by prompt + internally
// reviewed before publish) — this is what actually closes the stored-XSS
// vector a public multi-author platform would otherwise have. Allowlist
// matches Tiptap's configured output shape (see post-editor.tsx: StarterKit
// + TableKit + the ticker-mention Mention node + the Embed node) plus a
// plain <a href> for inline links; deliberately no <img>/<script>/<style>/
// event-handler attributes. `span` + `data-type`/`data-id` are for
// ticker-mention chips specifically (Mention's default renderHTML is
// `<span data-type="mention" data-id="…">`) — DOMPurify allows data-*
// attributes by default regardless (ALLOW_DATA_ATTR), but they're listed
// explicitly here anyway so the allowlist documents its own intent rather
// than relying on a reader knowing DOMPurify's defaults. `div` is allowed
// ONLY for the embed placeholder (`data-embed`); the uponSanitizeElement
// hook below strips any `div` that isn't one, so this doesn't reopen a
// generic arbitrary-HTML surface.
const ALLOWED_TAGS = [
  "p",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "s",
  "code",
  "pre",
  "blockquote",
  "br",
  "hr",
  "a",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "span",
  "img",
  "figure",
  "figcaption",
  "div",
];
const ALLOWED_ATTR = [
  "href",
  "class",
  "data-type",
  "data-id",
  "colspan",
  "rowspan",
  "src",
  "alt",
  "width",
  "height",
  "data-embed",
  "data-embed-provider",
  "data-embed-id",
  "data-embed-url",
  "data-embed-title",
  "data-embed-description",
  "data-embed-image",
  "data-embed-sitename",
];

// Third-party embeds (YouTube/X/TradingView, plus the generic Open-Graph
// "link" preview card — see embed-node.ts and parse-embed-url.ts) are the
// one case where a post body needs to carry a `<div>` at all. This hook
// runs INSIDE the same DOMPurify.sanitize() pass (not a second regex-based
// string post-process like stripUntrustedImages below, which is fragile
// against nesting/self-closing edge cases a real parsed-DOM check doesn't
// have to worry about) and enforces two things a tag/attribute allowlist
// alone can't express: (1) every surviving `div` MUST be a real embed
// placeholder, not a generic styling/layout escape hatch — anything else is
// removed outright; (2) its data is re-validated server-side with the exact
// same rules the editor/link-preview route use, so a request crafted
// directly against the posts API (bypassing the editor UI, and therefore
// parseEmbedUrl's/the link-preview route's own validation) can't smuggle in
// something these checks would reject — most importantly for "link": a
// `javascript:`/`data:` value in url or image, which would otherwise become
// an attacker-controlled `.href`/`.src` at render time (embed-render.ts).
// Any attacker-supplied text/child nodes inside the div are also discarded
// — the element is purely a data carrier; the actual embed is built
// entirely client-side from its data-embed-* attributes.
DOMPurify.addHook("uponSanitizeElement", (node, data) => {
  if (data.tagName !== "div") return;
  const el = node as unknown as Element;
  if (typeof el.getAttribute !== "function" || !el.hasAttribute("data-embed")) {
    el.remove();
    return;
  }
  const provider = el.getAttribute("data-embed-provider") ?? "";

  if (provider === "link") {
    const url = el.getAttribute("data-embed-url") ?? "";
    const image = el.getAttribute("data-embed-image");
    if (!isAbsoluteHttpUrl(url) || (image && !isAbsoluteHttpUrl(image))) {
      el.remove();
      return;
    }
    const title = el.getAttribute("data-embed-title");
    const description = el.getAttribute("data-embed-description");
    if (title && title.length > MAX_LINK_PREVIEW_TITLE) el.setAttribute("data-embed-title", title.slice(0, MAX_LINK_PREVIEW_TITLE));
    if (description && description.length > MAX_LINK_PREVIEW_DESCRIPTION) {
      el.setAttribute("data-embed-description", description.slice(0, MAX_LINK_PREVIEW_DESCRIPTION));
    }
    el.textContent = "Loading embed…";
    return;
  }

  const embedId = el.getAttribute("data-embed-id") ?? "";
  if (!isValidEmbedId(provider, embedId)) {
    el.remove();
    return;
  }
  el.textContent = "Loading embed…";
});

// Images only ever come from THIS app's own upload endpoint
// (/api/uploads/image, see that route + api-client.ts's uploadImage()) —
// the editor never lets an author type/paste an arbitrary <img src>. This
// is the server-side backstop for that: a request crafted directly against
// PATCH /api/posts/[slug] (bypassing the editor UI entirely) could still
// try to smuggle in an external tracking pixel or hotlinked image via a raw
// html_content string, which DOMPurify's tag/attribute allowlist alone
// wouldn't catch (img src isn't an XSS vector, but hotlinking/tracking is
// still a real abuse surface on an open publishing platform). Strips the
// whole tag rather than just the attribute — an <img> with no src is
// useless clutter, not a safer fallback.
const TRUSTED_IMAGE_PREFIX = "https://firebasestorage.googleapis.com/";

function stripUntrustedImages(html: string): string {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const match = tag.match(/\ssrc="([^"]*)"/i);
    return match && match[1].startsWith(TRUSTED_IMAGE_PREFIX) ? tag : "";
  });
}

export function sanitizePostHtml(dirty: string): string {
  return stripUntrustedImages(DOMPurify.sanitize(dirty, { ALLOWED_TAGS, ALLOWED_ATTR }));
}

// Responses (comments) get a STRICTER allowlist than post bodies — no
// headings/tables/block quotes, plain-text-ish formatting only. See
// docs/02-database-design-doc.md §5.
const RESPONSE_ALLOWED_TAGS = ["p", "strong", "em", "s", "code", "br", "a"];

export function sanitizeResponseHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, { ALLOWED_TAGS: RESPONSE_ALLOWED_TAGS, ALLOWED_ATTR });
}

/** Responses are composed as plain text (a Textarea, not a rich editor —
 * see ResponseComposer), so the server builds the HTML itself rather than
 * trusting any client-constructed markup: escape entities, split on blank
 * lines into paragraphs, single newlines become <br>. Still run through
 * sanitizeResponseHtml() afterwards as defense in depth even though this
 * function only ever emits allowlisted tags itself. */
export function buildResponseHtml(plainText: string): string {
  const escaped = plainText
    .trim()
    .slice(0, 2000)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const html = escaped
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((para) => `<p>${para.replace(/\n/g, "<br>")}</p>`)
    .join("");
  return sanitizeResponseHtml(html);
}
