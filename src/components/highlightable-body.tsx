"use client";

import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";

import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import { hydrateEmbed } from "@/lib/embed-render";
import { useHighlightContext } from "@/lib/highlight-context";
import type { EmbedProvider } from "@/lib/parse-embed-url";
import type { Highlight } from "@/lib/types";

const CONTEXT_CHARS = 32;
const MIN_SELECTION_LENGTH = 3;

// Offsets into container.textContent for the current selection — the
// standard way to locate a Range without depending on which text node it
// landed in, since dangerouslySetInnerHTML content has no node identity we
// control. Paired with prefix/suffix context below, this is a plain
// text-quote-selector anchor (à la the W3C Web Annotation spec / hypothes.is),
// not full DOM-range serialization — good enough since re-anchoring only
// ever needs to re-locate a quote inside the same rendered HTML, never
// survive the article being re-edited.
function textOffsets(container: Node, range: Range) {
  const pre = document.createRange();
  pre.selectNodeContents(container);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  return { start, end: start + range.toString().length };
}

// Deliberately does NOT render existing highlights back as colored inline spans across
// the body (that needs re-anchoring every highlight against the live DOM on
// every load, a meaningfully bigger feature) — this pass only covers
// creating a highlight and jumping straight to "comment on it", the
// highest-value slice of the feature. See getTopHighlight in blog-data.ts
// for the one place existing highlights surface back to readers (the
// aggregate pull-quote).
export function HighlightableBody({ slug, html, highlights = [], className }: { slug: string; html: string; highlights?: Highlight[]; className: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const { setPending, openHighlight } = useHighlightContext();
  const [toolbar, setToolbar] = useState<{ top: number; left: number } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handleSelection = () => {
      const container = containerRef.current;
      const selection = window.getSelection();
      if (!container || !selection || selection.isCollapsed || selection.rangeCount === 0) {
        setToolbar(null);
        return;
      }
      const range = selection.getRangeAt(0);
      // Ignore selections outside this article body (e.g. the byline, action
      // row, or anything else on the page).
      if (!container.contains(range.commonAncestorContainer)) {
        setToolbar(null);
        return;
      }
      if (range.toString().trim().length < MIN_SELECTION_LENGTH) {
        setToolbar(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      setToolbar({ top: rect.top - 44, left: rect.left + rect.width / 2 });
    };

    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("keyup", handleSelection);
    return () => {
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("keyup", handleSelection);
    };
  }, []);

  // The one DOM-walk this component does over its own dangerouslySetInnerHTML
  // content: find each sanitized embed placeholder (`<div data-embed
  // data-embed-provider data-embed-id>`, already re-validated server-side by
  // sanitize-html.ts's uponSanitizeElement hook) and swap in the real,
  // trusted embed via the same hydrateEmbed() the editor's own live preview
  // uses (embed-node-view.tsx) — one source of truth for what a "real"
  // embed is allowed to render as. Re-runs whenever `html` changes so
  // navigating between articles client-side (or an author's live edit
  // preview, if this component is ever reused there) re-hydrates correctly.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.querySelectorAll<HTMLElement>("[data-embed]").forEach((el) => {
      const provider = el.getAttribute("data-embed-provider") as EmbedProvider | null;
      if (!provider) return;
      if (provider === "link") {
        const url = el.getAttribute("data-embed-url");
        if (!url) return;
        hydrateEmbed(el, provider, "", {
          url,
          title: el.getAttribute("data-embed-title"),
          description: el.getAttribute("data-embed-description"),
          image: el.getAttribute("data-embed-image"),
          siteName: el.getAttribute("data-embed-sitename"),
        });
        return;
      }
      const embedId = el.getAttribute("data-embed-id");
      if (embedId) hydrateEmbed(el, provider, embedId);
    });
  }, [html]);

  // Re-anchor existing highlights against the live DOM
  useEffect(() => {
    const container = containerRef.current;
    if (!container || highlights.length === 0) return;

    // Remove existing highlight marks first if re-running
    container.querySelectorAll("mark[data-highlight-id]").forEach((mark) => {
      const parent = mark.parentNode;
      if (!parent) return;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
    });

    const fullText = container.textContent ?? "";
    for (const hl of highlights) {
      if (!hl.anchor) continue;
      // Find the exact quote within the prefix/suffix context
      const { exact, prefix, suffix } = hl.anchor;
      const searchStr = prefix + exact + suffix;
      const searchIndex = fullText.indexOf(searchStr);
      if (searchIndex === -1) continue;
      
      const exactIndex = searchIndex + prefix.length;
      
      // We found the character offset in fullText. Now we need a DOM Range.
      // A simple tree walker to find the exact text nodes:
      let currentLen = 0;
      let startNode: Node | null = null;
      let startOffset = 0;
      let endNode: Node | null = null;
      let endOffset = 0;
      
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const nodeLen = node.textContent?.length || 0;
        if (!startNode && currentLen + nodeLen > exactIndex) {
          startNode = node;
          startOffset = exactIndex - currentLen;
        }
        if (startNode && !endNode && currentLen + nodeLen >= exactIndex + exact.length) {
          endNode = node;
          endOffset = exactIndex + exact.length - currentLen;
          break;
        }
        currentLen += nodeLen;
      }
      
      if (startNode && endNode) {
        try {
          const range = document.createRange();
          range.setStart(startNode, startOffset);
          range.setEnd(endNode, endOffset);
          const mark = document.createElement("mark");
          mark.setAttribute("data-highlight-id", hl.highlight_id);
          mark.className = "bg-primary/20 hover:bg-primary/30 cursor-pointer transition-colors";
          mark.onclick = () => openHighlight(hl.highlight_id);
          range.surroundContents(mark);
        } catch {
          // surroundContents fails if the range partially selects a non-text node (e.g. spans across elements)
          // For this pass, we just skip complex multi-node highlights.
        }
      }
    }
  }, [html, highlights, openHighlight]);

  const highlight = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    const container = containerRef.current;
    const selection = window.getSelection();
    if (!container || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const { start, end } = textOffsets(container, range);
    const fullText = container.textContent ?? "";
    const anchor = {
      exact: fullText.slice(start, end),
      prefix: fullText.slice(Math.max(0, start - CONTEXT_CHARS), start),
      suffix: fullText.slice(end, end + CONTEXT_CHARS),
    };
    if (!anchor.exact.trim()) return;

    setSaving(true);
    try {
      const ref = doc(collection(db, "blog_posts", slug, "highlights"));
      await setDoc(ref, {
        highlight_id: ref.id,
        author_uid: user.uid,
        quote_text: anchor.exact,
        anchor,
        created_at: serverTimestamp(),
        visibility: "public",
      });
      setPending({ id: ref.id, quote: anchor.exact });
      setToolbar(null);
      selection.removeAllRanges();
      openHighlight(ref.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {toolbar && (
        <div
          className="fixed z-50 -translate-x-1/2 rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-background shadow-lg"
          style={{ top: toolbar.top, left: toolbar.left }}
        >
          <button type="button" disabled={saving} onClick={highlight} className="disabled:opacity-50">
            {saving ? "Highlighting…" : "Highlight & discuss"}
          </button>
        </div>
      )}
      <div ref={containerRef} className={className} dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}
