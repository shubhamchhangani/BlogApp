"use client";

import { forwardRef, useEffect, useImperativeHandle, useState } from "react";

import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import type { SuggestionListRef } from "@/lib/suggestion-popup";

interface TickerMentionListProps {
  items: string[];
  command: (item: { id: string }) => void;
}

// Popup for the `$` ticker-mention trigger. Suggestions come from the
// post's own already-tagged tickers (see ticker-mention.ts) — there's no
// live ticker-universe API in this app to autocomplete against, so typing
// a symbol that isn't already tagged above just shows an empty-state hint.
// Built on Command (cmdk) the same way as slash-command-list.tsx — see that
// file's comment for why it's controlled externally rather than relying on
// cmdk's own internal keyboard capture.
export const TickerMentionList = forwardRef<SuggestionListRef, TickerMentionListProps>(function TickerMentionList({ items, command }, ref) {
  const [selectedValue, setSelectedValue] = useState(items[0] ?? "");

  useEffect(() => setSelectedValue(items[0] ?? ""), [items]);

  useImperativeHandle(
    ref,
    () => ({
      onKeyDown: ({ event }) => {
        const currentIndex = items.indexOf(selectedValue);
        if (event.key === "ArrowDown") {
          setSelectedValue(items[(currentIndex + 1) % items.length] ?? "");
          return true;
        }
        if (event.key === "ArrowUp") {
          setSelectedValue(items[(currentIndex - 1 + items.length) % items.length] ?? "");
          return true;
        }
        if (event.key === "Enter") {
          if (selectedValue) command({ id: selectedValue });
          return true;
        }
        return false;
      },
    }),
    [items, selectedValue, command],
  );

  return (
    <Command value={selectedValue} onValueChange={setSelectedValue} shouldFilter={false} className="w-40 rounded-md border border-border shadow-md">
      <CommandList>
        <CommandEmpty className="px-3 py-2 text-left text-sm">Tag a ticker above first</CommandEmpty>
        <CommandGroup>
          {items.map((ticker) => (
            <CommandItem key={ticker} value={ticker} onSelect={() => command({ id: ticker })} onMouseDown={(e) => e.preventDefault()}>
              <span className="font-medium">${ticker}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
});
