import "client-only";

import { isAbsoluteHttpUrl, isValidEmbedId, type EmbedProvider } from "@/lib/parse-embed-url";

export interface LinkPreviewData {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

declare global {
  interface Window {
    twttr?: { widgets: { load: (el?: HTMLElement) => void } };
  }
}

let twitterWidgetsPromise: Promise<void> | null = null;

function loadTwitterWidgets(): Promise<void> {
  if (window.twttr?.widgets) return Promise.resolve();
  if (!twitterWidgetsPromise) {
    twitterWidgetsPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      // Official X/Twitter embed script — the only third-party script src
      // this module ever loads for the twitter provider, always this exact
      // fixed URL, never anything derived from embedId or page content.
      script.src = "https://platform.twitter.com/widgets.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Couldn't load Twitter widgets.js"));
      document.head.appendChild(script);
    });
  }
  return twitterWidgetsPromise;
}

/** Replaces `container`'s content with the REAL, trusted embed for
 * (provider, embedId). Re-validates embedId itself (never trusts a caller
 * blindly, even though both call sites — embed-node-view.tsx and
 * highlightable-body.tsx — already validated upstream) and only ever
 * constructs markup from a fixed per-provider template with that single
 * validated id substituted in. This is the one place in the app allowed to
 * build a third-party iframe/script — see parse-embed-url.ts's file-level
 * comment for the full threat model this closes off. */
export function hydrateEmbed(container: HTMLElement, provider: EmbedProvider, embedId: string, link?: LinkPreviewData): void {
  if (provider === "link") {
    if (!link || !isAbsoluteHttpUrl(link.url)) {
      container.replaceChildren();
      container.textContent = "This embed couldn't be loaded.";
      return;
    }
    // A generic Open-Graph "bookmark card" — Medium's own fallback for any
    // provider without a rich embed. Built entirely from DOM APIs
    // (.textContent/.src/.href), never innerHTML, same principle as every
    // other branch here — title/description/siteName all originate from
    // scraped third-party page content, so even if they contain
    // markup-looking text, .textContent renders it as inert plain text,
    // never re-parsed as HTML.
    const card = document.createElement("a");
    card.className = "not-prose flex gap-3 rounded-lg border border-border overflow-hidden no-underline hover:bg-muted/30 transition-colors";
    card.href = link.url;
    card.target = "_blank";
    // nofollow+ugc — this URL was pasted by a post author, not editorially
    // vetted the way an in-house link would be; same "don't vouch for
    // arbitrary user-submitted links" signal search engines expect from any
    // UGC platform.
    card.rel = "noopener noreferrer nofollow ugc";

    if (link.image && isAbsoluteHttpUrl(link.image)) {
      const img = document.createElement("img");
      img.src = link.image;
      img.alt = "";
      img.className = "h-24 w-24 shrink-0 object-cover sm:h-28 sm:w-40";
      img.loading = "lazy";
      card.appendChild(img);
    }

    const text = document.createElement("div");
    text.className = "flex min-w-0 flex-col justify-center gap-1 py-2 pr-3";

    if (link.title) {
      const title = document.createElement("div");
      title.className = "truncate text-sm font-medium text-foreground";
      title.textContent = link.title;
      text.appendChild(title);
    }
    if (link.description) {
      const desc = document.createElement("div");
      desc.className = "line-clamp-2 text-xs opacity-70";
      desc.textContent = link.description;
      text.appendChild(desc);
    }
    const site = document.createElement("div");
    site.className = "truncate text-xs opacity-50";
    site.textContent = link.siteName || new URL(link.url).hostname;
    text.appendChild(site);

    card.appendChild(text);
    container.replaceChildren(card);
    return;
  }

  if (!isValidEmbedId(provider, embedId)) {
    container.replaceChildren();
    container.textContent = "This embed couldn't be loaded.";
    return;
  }

  if (provider === "youtube") {
    const wrapper = document.createElement("div");
    wrapper.className = "relative aspect-video overflow-hidden rounded-lg bg-muted not-prose";
    const iframe = document.createElement("iframe");
    iframe.src = `https://www.youtube-nocookie.com/embed/${embedId}`;
    iframe.title = "YouTube video player";
    iframe.className = "absolute inset-0 h-full w-full";
    iframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    iframe.loading = "lazy";
    wrapper.appendChild(iframe);
    container.replaceChildren(wrapper);
    return;
  }

  if (provider === "twitter") {
    const blockquote = document.createElement("blockquote");
    blockquote.className = "twitter-tweet";
    const link = document.createElement("a");
    // "x" is a placeholder handle, not the real author — X's embed
    // resolves the actual tweet from the numeric status id alone; the
    // handle segment of the URL path is never checked.
    link.href = `https://twitter.com/x/status/${embedId}`;
    blockquote.appendChild(link);
    container.replaceChildren(blockquote);
    loadTwitterWidgets()
      .then(() => window.twttr?.widgets.load(container))
      .catch(() => {
        container.textContent = "Couldn't load this post.";
      });
    return;
  }

  // tradingview
  const widgetContainer = document.createElement("div");
  widgetContainer.className = "tradingview-widget-container not-prose";
  const script = document.createElement("script");
  script.src = "https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js";
  script.async = true;
  // Official TradingView embed shape: the widget's config is the script
  // tag's own text content, not a query string or attribute. embedId was
  // already checked against /^[A-Za-z]{1,15}:[A-Za-z0-9.]{1,15}$/ above,
  // and this is built via JSON.stringify (not string concatenation)
  // regardless, so there's no injection surface even if that regex were
  // ever loosened later.
  script.textContent = JSON.stringify({
    symbols: [[embedId]],
    chartOnly: false,
    width: "100%",
    height: "400",
    locale: "en",
    colorTheme: "dark",
    autosize: true,
    showVolume: false,
  });
  widgetContainer.appendChild(script);
  container.replaceChildren(widgetContainer);
}
