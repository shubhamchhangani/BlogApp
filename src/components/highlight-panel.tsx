"use client";

import { useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useHighlightContext } from "@/lib/highlight-context";
import { ResponseItem } from "@/components/response-thread";
import { ResponseComposer } from "@/components/response-composer";
import type { BlogResponse, Highlight } from "@/lib/types";

export function HighlightPanel({
  slug,
  responses,
  highlights,
  postOwnerUid = null,
}: {
  slug: string;
  responses: BlogResponse[];
  highlights: Highlight[];
  postOwnerUid?: string | null;
}) {
  const { panelHighlightId, closeHighlight } = useHighlightContext();

  const highlight = useMemo(
    () => highlights.find((h) => h.highlight_id === panelHighlightId),
    [highlights, panelHighlightId]
  );

  const highlightResponses = useMemo(
    () => responses.filter((r) => r.highlight_id === panelHighlightId),
    [responses, panelHighlightId]
  );

  const topLevel = useMemo(() => highlightResponses.filter((r) => !r.parent_response_id), [highlightResponses]);
  
  const repliesByParent = useMemo(() => {
    const map = new Map<string, BlogResponse[]>();
    for (const r of highlightResponses) {
      if (r.parent_response_id) {
        const list = map.get(r.parent_response_id) ?? [];
        list.push(r);
        map.set(r.parent_response_id, list);
      }
    }
    return map;
  }, [highlightResponses]);

  return (
    <Sheet open={!!panelHighlightId} onOpenChange={(open) => !open && closeHighlight()}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader className="mb-6">
          <SheetTitle>Responses to this highlight</SheetTitle>
        </SheetHeader>

        {highlight && (
          <div className="mb-6 border-l-4 border-primary pl-4 text-sm opacity-80 italic">
            &ldquo;{highlight.quote_text}&rdquo;
          </div>
        )}

        <div className="mb-8">
          <ResponseComposer
            slug={slug}
            highlightId={panelHighlightId ?? undefined}
          />
        </div>

        <div className="space-y-4">
          {topLevel.length === 0 && (
            <div className="py-8 text-center text-sm opacity-50">
              No responses yet. Be the first to respond!
            </div>
          )}
          {topLevel.map((response) => (
            <ResponseItem
              key={response.response_id}
              slug={slug}
              response={response}
              replies={repliesByParent.get(response.response_id) ?? []}
              postOwnerUid={postOwnerUid}
            />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
