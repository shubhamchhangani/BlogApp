"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { ApiError, createResponse } from "@/lib/api-client";

// Plain text in, not rich HTML — the server builds+sanitizes the actual
// markup (buildResponseHtml in sanitize-html.ts) rather than trusting
// anything client-constructed. See docs/02-database-design-doc.md §5 for
// why responses get a plainer composer than the post editor.
//
// highlightId/highlightQuote: set when this composer is pre-loaded from
// "Highlight & discuss" (see HighlightableBody + highlight-context.tsx) —
// shows the quoted text above the textarea and threads highlight_id through
// to the response so the API route can validate + store it.
export function ResponseComposer({
  slug,
  parentResponseId,
  highlightId,
  highlightQuote,
  onClearHighlight,
  onDone,
}: {
  slug: string;
  parentResponseId?: string | null;
  highlightId?: string | null;
  highlightQuote?: string | null;
  onClearHighlight?: () => void;
  onDone?: () => void;
}) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const router = useRouter();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  if (!user) {
    return (
      <Button variant="outline" size="sm" onClick={() => openAuthModal("signin")}>
        Sign in to respond
      </Button>
    );
  }

  const submit = async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      await createResponse(slug, { text, parent_response_id: parentResponseId ?? null, highlight_id: highlightId ?? null });
      setText("");
      onClearHighlight?.();
      onDone?.();
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) toast.error("Verify your email before responding");
      else if (err instanceof ApiError && err.status === 429) toast.error("Slow down — try again in a bit");
      else toast.error("Couldn't post your response");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-2">
      {highlightQuote && (
        <div className="flex items-start justify-between gap-2 rounded-md border-l-2 border-primary bg-muted/50 px-3 py-2 text-sm italic opacity-80">
          <span>&ldquo;{highlightQuote}&rdquo;</span>
          {onClearHighlight && (
            <button
              type="button"
              onClick={onClearHighlight}
              aria-label="Remove highlighted quote"
              className="shrink-0 leading-none not-italic opacity-60 hover:opacity-100"
            >
              ×
            </button>
          )}
        </div>
      )}
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={highlightQuote ? "Add your thoughts on this highlight…" : parentResponseId ? "Write a reply…" : "What are your thoughts?"}
        rows={parentResponseId ? 2 : 3}
      />
      <div>
        <Button size="sm" onClick={submit} disabled={saving || !text.trim()}>
          {saving ? "Posting…" : parentResponseId ? "Reply" : "Respond"}
        </Button>
      </div>
    </div>
  );
}
