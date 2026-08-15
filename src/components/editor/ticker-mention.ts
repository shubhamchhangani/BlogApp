import "client-only";

import Mention from "@tiptap/extension-mention";

import { TickerMentionList } from "@/components/editor/ticker-mention-list";
import { createSuggestionRender } from "@/lib/suggestion-popup";

/** Configures Tiptap's built-in Mention extension for `$TICKER` chips.
 * Suggestions are sourced from the post's own already-tagged tickers
 * (`entities`), not a live ticker-universe API — this app has none (see
 * slash-command.ts's chart-embed note for the same underlying gap).
 * `entitiesRef` is a ref, not a plain array prop, because this extension is
 * built once when the editor is created (see post-editor.tsx) but entities
 * can keep changing afterward as the author edits tags — reading
 * `entitiesRef.current` at suggestion-time (not closure-capturing the array)
 * is what keeps suggestions current without recreating the whole editor. */
export function createTickerMention(entitiesRef: { current: string[] }) {
  return Mention.configure({
    HTMLAttributes: { class: "mention" },
    suggestion: {
      char: "$",
      items: ({ query }: { query: string }) =>
        entitiesRef.current.filter((ticker) => ticker.toLowerCase().startsWith(query.toLowerCase())).slice(0, 8),
      render: createSuggestionRender(TickerMentionList),
    },
  });
}
