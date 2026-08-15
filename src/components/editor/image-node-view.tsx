"use client";

import { NodeViewWrapper } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";

import { cn } from "@/lib/utils";

// The editing-time view for an image-with-caption node (image-with-caption.ts
// owns the schema/HTML serialization side). Caption is plain text only
// (a contentEditable div read on blur, not a nested ProseMirror rich-text
// node) — deliberately simple: a caption never needs bold/links/etc., and a
// real nested-node model would be a lot more schema complexity for no real
// benefit here.
export function ImageNodeView({ node, updateAttributes, selected }: NodeViewProps) {
  const caption = (node.attrs.caption as string | null) ?? "";
  const alt = (node.attrs.alt as string | null) ?? "";

  return (
    <NodeViewWrapper className={cn("my-2 rounded-lg", selected && "ring-2 ring-primary")}>
      <figure className="m-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- editor content, not a Next.js page image */}
        <img src={node.attrs.src} alt={alt} className="w-full rounded-lg" draggable={false} />
        <figcaption
          contentEditable
          suppressContentEditableWarning
          data-placeholder="Add a caption (optional)"
          className="mt-2 text-center text-sm opacity-60 outline-none empty:before:opacity-50 empty:before:content-[attr(data-placeholder)]"
          onBlur={(e) => updateAttributes({ caption: e.currentTarget.textContent?.trim() || null })}
        >
          {caption}
        </figcaption>
        {/* Alt text isn't part of the visible article — only surfaced here
            while the image is selected, so it doesn't sit as permanent
            extra chrome under every image in the writing view. Lighthouse's
            image-alt audit flagged published images having none at all
            (no UI ever let an author set it, even though the schema/
            renderHTML in image-with-caption.ts already supports it). */}
        {selected && (
          <input
            type="text"
            value={alt}
            onChange={(e) => updateAttributes({ alt: e.target.value || null })}
            placeholder="Alt text for screen readers (describe the image)"
            aria-label="Image alt text"
            className="mt-1 w-full rounded-md border border-border bg-transparent px-2 py-1 text-xs text-foreground/70 outline-none focus:border-primary"
          />
        )}
      </figure>
    </NodeViewWrapper>
  );
}
