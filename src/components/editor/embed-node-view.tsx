"use client";

import { NodeViewWrapper } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import { Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { hydrateEmbed } from "@/lib/embed-render";
import type { EmbedProvider } from "@/lib/parse-embed-url";
import { cn } from "@/lib/utils";

const PROVIDER_LABEL: Record<EmbedProvider, string> = {
  youtube: "YouTube",
  twitter: "X (Twitter)",
  tradingview: "TradingView",
  link: "Link preview",
};

// The editing-time view for an embed node (embed-node.ts owns the schema/
// HTML side). Renders the SAME trusted preview a reader will eventually
// see, via the shared hydrateEmbed() — an author gets real WYSIWYG for
// what they just pasted, not a placeholder card that only resolves after
// publish.
export function EmbedNodeView({ node, deleteNode, selected }: NodeViewProps) {
  const provider = node.attrs.provider as EmbedProvider;
  const embedId = (node.attrs.embedId as string | null) ?? "";
  const linkUrl = node.attrs.url as string | null;
  const linkTitle = node.attrs.title as string | null;
  const linkDescription = node.attrs.description as string | null;
  const linkImage = node.attrs.image as string | null;
  const linkSiteName = node.attrs.siteName as string | null;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    hydrateEmbed(
      containerRef.current,
      provider,
      embedId,
      linkUrl ? { url: linkUrl, title: linkTitle, description: linkDescription, image: linkImage, siteName: linkSiteName } : undefined,
    );
  }, [provider, embedId, linkUrl, linkTitle, linkDescription, linkImage, linkSiteName]);

  return (
    <NodeViewWrapper className={cn("group relative my-2 rounded-lg", selected && "ring-2 ring-primary")}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium opacity-60">{PROVIDER_LABEL[provider]}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Remove embed"
          className="opacity-0 group-hover:opacity-100"
          onClick={() => deleteNode()}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
      <div ref={containerRef} contentEditable={false} />
    </NodeViewWrapper>
  );
}
