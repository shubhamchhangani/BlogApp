"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EmbedInsertion } from "@/components/editor/embed-node";
import { ApiError, fetchLinkPreview } from "@/lib/api-client";
import { parseEmbedUrl } from "@/lib/parse-embed-url";

// Opened via the "/embed" slash command (requestEmbed in post-editor.tsx),
// the same "close the suggestion popup, open a real dialog" pattern
// already used for image upload (requestImage). A real <Dialog> — not a
// text-input variant of slash-command-list.tsx's picker — because that
// popup is deliberately kept unfocusable (see its own file comment: focus
// must stay in the Tiptap editor for the arrow-key/Enter forwarding to
// work), which a URL text field genuinely needs to break out of.
//
// Same two-tier resolution as post-editor.tsx's paste-to-embed handler:
// parseEmbedUrl() first (instant, no network — YouTube/X/TradingView), and
// only for everything else does this fall through to the generic
// Open-Graph-scraped preview card via /api/link-preview. Both insertion
// paths need to support "any secure link," not just paste — a dialog-only
// gap here is exactly what left LinkedIn (or any other non-3-provider URL)
// rejected even after paste-to-embed shipped.
export function EmbedUrlDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (embed: EmbedInsertion) => void;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const reset = () => {
    setUrl("");
    setError(null);
    setLoadingPreview(false);
  };

  const handleSubmit = async () => {
    const parsed = parseEmbedUrl(url);
    if (parsed) {
      onSubmit(parsed);
      reset();
      onOpenChange(false);
      return;
    }

    setLoadingPreview(true);
    try {
      const { preview } = await fetchLinkPreview(url);
      onSubmit({ provider: "link", url: preview.url, title: preview.title, description: preview.description, image: preview.image, siteName: preview.siteName });
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load a preview for that link — try a different URL.");
      setLoadingPreview(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Embed a link</DialogTitle>
          <DialogDescription>YouTube, X (Twitter), and TradingView embed directly — any other secure link gets a preview card.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="embed-url">Link</Label>
          <Input
            id="embed-url"
            autoFocus
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && !loadingPreview && void handleSubmit()}
            placeholder="https://youtube.com/watch?v=… or any other link"
            disabled={loadingPreview}
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loadingPreview}>
            Cancel
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={!url.trim() || loadingPreview}>
            {loadingPreview ? "Loading preview…" : "Insert"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
