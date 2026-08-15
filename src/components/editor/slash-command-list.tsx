"use client";

import { forwardRef, useCallback, useImperativeHandle, useState } from "react";

import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import type { SuggestionListRef } from "@/lib/suggestion-popup";

export interface SlashCommandItem {
  title: string;
  description: string;
  icon?: React.ComponentType<{ className?: string }>;
  picker?: "table-grid";
}

interface SlashCommandListProps {
  items: SlashCommandItem[];
  command: (item: SlashCommandItem & { size?: { rows: number; cols: number } }) => void;
}

const GRID_MAX_ROWS = 6;
const GRID_MAX_COLS = 6;

// Hoverable NxM grid — docs/04-backlog.md's "Table hover-grid size picker at
// insert time," previously deliberately skipped in favor of
// table-bubble-menu.tsx's grow-after-insert controls (still there,
// unchanged — this is additive, not a replacement). Keyboard-driven from
// SlashCommandList's own onKeyDown below (arrow keys move the hovered
// cell, Enter confirms) since focus never actually leaves the Tiptap editor
// — same "controlled from outside, not the widget's own keydown capture"
// constraint the rest of this file's docstring already explains.
function TableGridPicker({
  hovered,
  onHover,
  onConfirm,
}: {
  hovered: { rows: number; cols: number };
  onHover: (rc: { rows: number; cols: number }) => void;
  onConfirm: (rc: { rows: number; cols: number }) => void;
}) {
  return (
    <div className="w-fit rounded-md bg-popover p-3 shadow-lg ring-1 ring-foreground/10">
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${GRID_MAX_COLS}, 1.25rem)` }}>
        {Array.from({ length: GRID_MAX_ROWS * GRID_MAX_COLS }, (_, i) => {
          const row = Math.floor(i / GRID_MAX_COLS) + 1;
          const col = (i % GRID_MAX_COLS) + 1;
          const active = row <= hovered.rows && col <= hovered.cols;
          // The exact (rows, cols) corner — i.e. what arrow keys are
          // CURRENTLY on — gets its own stronger, solid-filled treatment,
          // distinct from the lighter tint on the rest of the selected
          // region. Without this, every cell in an already-included region
          // looked identical, and it wasn't obvious where keyboard focus
          // actually was versus what was just included in the selection.
          const isCorner = row === hovered.rows && col === hovered.cols;
          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              onMouseEnter={() => onHover({ rows: row, cols: col })}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onConfirm({ rows: row, cols: col })}
              className={`size-5 cursor-pointer rounded-[3px] border transition-colors ${
                isCorner ? "border-primary bg-primary" : active ? "border-primary bg-primary/20" : "border-border bg-muted/30"
              }`}
            />
          );
        })}
      </div>
      <p className="mt-2 text-center text-sm font-medium">
        {hovered.rows} × {hovered.cols}
      </p>
    </div>
  );
}

// The popup for the `/` slash-command menu. Built on shadcn's Command
// (cmdk) for the actual list rendering/styling/hover behavior — but driven
// as a CONTROLLED component from the outside, not cmdk's own internal
// keyboard capture: focus must stay in the Tiptap editor for typing to keep
// working (the popup itself is never focused, per
// src/lib/suggestion-popup.ts), so cmdk's normal "listens for keydown on
// its own DOM subtree" behavior would never fire here. Arrow keys/Enter are
// still forwarded from Tiptap via SuggestionListRef.onKeyDown (unchanged
// from before this refactor) — they just drive cmdk's `value` prop instead
// of a hand-rolled highlighted-index state. Mouse hover/click work through
// cmdk's own normal behavior for free, since those aren't keyboard-focus-
// dependent.
export const SlashCommandList = forwardRef<SuggestionListRef, SlashCommandListProps>(function SlashCommandList({ items, command }, ref) {
  const [selectedValue, setSelectedValue] = useState(items[0]?.title ?? "");
  // Non-null once an item with picker:"table-grid" is chosen — swaps the
  // whole popup body over to TableGridPicker until a size is confirmed
  // (Enter/click) or Escape closes the popup entirely (see
  // suggestion-popup.ts's shared onKeyDown: it unmounts on Escape BEFORE
  // this component ever sees the event, so there's no "back to the list"
  // step — reopening with `/` again is the escape hatch, an acceptable
  // tradeoff to avoid touching plumbing shared with the ticker-mention popup).
  const [gridItem, setGridItem] = useState<SlashCommandItem | null>(null);
  const [gridSize, setGridSize] = useState({ rows: 3, cols: 3 });

  // "Adjust state during render" (React's own recommended pattern for this
  // exact case) instead of an effect — resets the highlighted item back to
  // the first one whenever the FILTERED item set actually changes (typing
  // more of the query). Comparing a joined-titles key, not the `items`
  // array reference itself: Tiptap's suggestion.items() returns a fresh
  // array on every call even when the query hasn't changed, so a reference
  // comparison would reset the selection on every render and break arrow-key
  // navigation entirely.
  const itemsKey = items.map((item) => item.title).join("|");
  const [prevItemsKey, setPrevItemsKey] = useState(itemsKey);
  if (itemsKey !== prevItemsKey) {
    setPrevItemsKey(itemsKey);
    setSelectedValue(items[0]?.title ?? "");
  }

  const selectItem = useCallback(
    (item: SlashCommandItem) => {
      if (item.picker === "table-grid") {
        setGridItem(item);
        setGridSize({ rows: 3, cols: 3 });
        return;
      }
      command(item);
    },
    [command],
  );

  useImperativeHandle(
    ref,
    () => ({
      onKeyDown: ({ event }) => {
        if (gridItem) {
          if (event.key === "ArrowRight") {
            setGridSize((s) => ({ ...s, cols: Math.min(GRID_MAX_COLS, s.cols + 1) }));
            return true;
          }
          if (event.key === "ArrowLeft") {
            setGridSize((s) => ({ ...s, cols: Math.max(1, s.cols - 1) }));
            return true;
          }
          if (event.key === "ArrowDown") {
            setGridSize((s) => ({ ...s, rows: Math.min(GRID_MAX_ROWS, s.rows + 1) }));
            return true;
          }
          if (event.key === "ArrowUp") {
            setGridSize((s) => ({ ...s, rows: Math.max(1, s.rows - 1) }));
            return true;
          }
          if (event.key === "Enter") {
            command({ ...gridItem, size: gridSize });
            return true;
          }
          return false;
        }

        const currentIndex = items.findIndex((item) => item.title === selectedValue);
        if (event.key === "ArrowDown") {
          setSelectedValue(items[(currentIndex + 1) % items.length]?.title ?? "");
          return true;
        }
        if (event.key === "ArrowUp") {
          setSelectedValue(items[(currentIndex - 1 + items.length) % items.length]?.title ?? "");
          return true;
        }
        if (event.key === "Enter") {
          const current = items.find((item) => item.title === selectedValue);
          if (current) selectItem(current);
          return true;
        }
        return false;
      },
    }),
    [items, selectedValue, command, gridItem, gridSize, selectItem],
  );

  if (gridItem) {
    return <TableGridPicker hovered={gridSize} onHover={setGridSize} onConfirm={(size) => command({ ...gridItem, size })} />;
  }

  return (
    <Command
      value={selectedValue}
      onValueChange={setSelectedValue}
      shouldFilter={false}
      className="w-64 rounded-md shadow-lg ring-1 ring-foreground/10"
    >
      <CommandList>
        <CommandEmpty>No results</CommandEmpty>
        <CommandGroup>
          {items.map((item) => (
            <CommandItem key={item.title} value={item.title} onSelect={() => selectItem(item)} onMouseDown={(e) => e.preventDefault()}>
              <div className="flex items-center gap-3 w-full">
                {item.icon && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                    <item.icon className="size-4 opacity-70" />
                  </div>
                )}
                <div className="flex flex-col">
                  <span className="font-medium">{item.title}</span>
                  <span className="text-xs opacity-60">{item.description}</span>
                </div>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
});
