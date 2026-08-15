import "client-only";

import { ReactNodeViewRenderer } from "@tiptap/react";
import TiptapImage from "@tiptap/extension-image";
import type { DOMOutputSpec } from "@tiptap/pm/model";

import { ImageNodeView } from "@/components/editor/image-node-view";

// Extends the base Image node (docs/01-frontend-design-doc.md §16 — "image
// captions") with an optional `caption` attribute. Published output wraps
// captioned images in a semantic <figure>/<figcaption> (better for
// accessibility/SEO than a bare <img> + adjacent <p>); uncaptioned images
// stay a plain <img>, unchanged from the base extension. sanitize-html.ts's
// allowlist needs `figure`/`figcaption` for this to survive publish.
export const ImageWithCaption = TiptapImage.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      caption: {
        default: null,
        // Not reflected as a generic HTML attribute on the <img> itself —
        // renderHTML below handles it explicitly via <figcaption> instead.
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure",
        getAttrs: (element) => {
          if (typeof element === "string") return false;
          const img = element.querySelector("img");
          if (!img) return false;
          const figcaption = element.querySelector("figcaption");
          return {
            src: img.getAttribute("src"),
            alt: img.getAttribute("alt"),
            title: img.getAttribute("title"),
            // width/height: a custom getAttrs fully replaces the base Image
            // node's default per-attribute DOM extraction for this rule, so
            // without hand-extracting them here too, re-editing an
            // already-captioned image would reset its persisted dimensions
            // to null on next save (see reserve-image-aspect-ratio.ts for
            // what these enable at render time).
            width: img.getAttribute("width"),
            height: img.getAttribute("height"),
            caption: figcaption?.textContent?.trim() || null,
          };
        },
      },
      // Bare <img>, no wrapping <figure> — e.g. content from before this
      // extension existed. Caption stays null, everything else unchanged.
      {
        tag: this.options.allowBase64 ? "img[src]" : 'img[src]:not([src^="data:"])',
      },
    ];
  },

  renderHTML({ node }) {
    const imgSpec: DOMOutputSpec = [
      "img",
      {
        src: node.attrs.src,
        alt: node.attrs.alt ?? null,
        title: node.attrs.title ?? null,
        width: node.attrs.width ?? null,
        height: node.attrs.height ?? null,
      },
    ];
    if (!node.attrs.caption) return imgSpec;
    return ["figure", {}, imgSpec, ["figcaption", {}, node.attrs.caption]];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },
});
