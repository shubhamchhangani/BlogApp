import "client-only";

import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";

import { EmbedNodeView } from "@/components/editor/embed-node-view";
import { isAbsoluteHttpUrl, isValidEmbedId, type EmbedProvider } from "@/lib/parse-embed-url";

export interface EmbedAttrs {
  provider: EmbedProvider;
  embedId: string;
}

// Only meaningful when provider === "link" — the generic, Open-Graph-scraped
// "any secure link" fallback (Medium's own Embedly-style behavior for
// providers with no rich embed). Populated ONCE, server-side, at paste time
// (POST /api/link-preview) and baked permanently into the node/HTML — never
// re-fetched at render time. embedId stays unused for this provider.
export interface LinkPreviewAttrs {
  url: string | null;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

// The one shared shape for "here's what to insert as an Embed node,"
// produced by BOTH insertion paths (the "/embed" dialog and paste-to-embed
// in post-editor.tsx) so there's a single source of truth for what
// editor.chain().insertContent({ type: "embed", attrs: ... }) needs, rather
// than each call site re-deriving its own attrs object shape.
export type EmbedInsertion =
  | { provider: "youtube" | "twitter" | "tradingview"; embedId: string }
  | { provider: "link"; url: string; title: string | null; description: string | null; image: string | null; siteName: string | null };

// A YouTube video / X (Twitter) post / TradingView chart, stored by
// reference only — see parse-embed-url.ts's file-level comment for the
// full reasoning. The saved (and published) HTML for this node is always
// just `<div data-embed data-embed-provider="…" data-embed-id="…">`, never
// a raw <iframe>/<script>; the real embed is built later, client-side, by
// embed-render.ts (reused by both this node's editor view and
// highlightable-body.tsx's published-article hydration).
export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      provider: { default: null },
      embedId: { default: null },
      // "link"-provider-only fields — see LinkPreviewAttrs above.
      url: { default: null },
      title: { default: null },
      description: { default: null },
      image: { default: null },
      siteName: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-embed]",
        getAttrs: (element) => {
          if (typeof element === "string") return false;
          const provider = element.getAttribute("data-embed-provider");
          if (provider === "link") {
            const url = element.getAttribute("data-embed-url");
            if (!url || !isAbsoluteHttpUrl(url)) return false;
            return {
              provider,
              url,
              title: element.getAttribute("data-embed-title"),
              description: element.getAttribute("data-embed-description"),
              image: element.getAttribute("data-embed-image"),
              siteName: element.getAttribute("data-embed-sitename"),
            };
          }
          const embedId = element.getAttribute("data-embed-id");
          if (!provider || !embedId || !isValidEmbedId(provider, embedId)) return false;
          return { provider, embedId };
        },
      },
    ];
  },

  renderHTML({ node }) {
    if (node.attrs.provider === "link") {
      return [
        "div",
        mergeAttributes({
          "data-embed": "",
          "data-embed-provider": "link",
          "data-embed-url": node.attrs.url,
          "data-embed-title": node.attrs.title,
          "data-embed-description": node.attrs.description,
          "data-embed-image": node.attrs.image,
          "data-embed-sitename": node.attrs.siteName,
        }),
        "Loading embed…",
      ];
    }
    return [
      "div",
      mergeAttributes({
        "data-embed": "",
        "data-embed-provider": node.attrs.provider,
        "data-embed-id": node.attrs.embedId,
      }),
      "Loading embed…",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedNodeView);
  },
});
