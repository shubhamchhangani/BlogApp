"use client";

import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { ArrowDownToLine, ArrowRightToLine, Columns3, Rows3, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// A plain action button (no pressed state, unlike FormattingBubbleMenu's
// Btn) — Button + Tooltip composed via Base UI's `render` prop, same
// reasoning as formatting-bubble-menu.tsx.
function Btn({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
            {children}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

// Answers "why only 3×3, not a custom size" — rather than a size picker at
// insert time, this lets the table grow/shrink after insertion (the more
// standard pattern in Notion/Google Docs, and simpler to build well than a
// hover-grid). Shown only while the cursor is inside a table, via
// BubbleMenu's shouldShow — a second, independent BubbleMenu instance from
// FormattingBubbleMenu (Tiptap supports multiple simultaneously; only one
// is ever visible at a time since their shouldShow conditions don't overlap).
export function TableBubbleMenu({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor }) => editor.isActive("table")}
      className="flex items-center gap-0.5 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
    >
      <Btn label="Add row" onClick={() => editor.chain().focus().addRowAfter().run()}>
        <Rows3 className="size-4" />
      </Btn>
      <Btn label="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()}>
        <Columns3 className="size-4" />
      </Btn>
      <Btn label="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>
        <ArrowDownToLine className="size-4" />
      </Btn>
      <Btn label="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()}>
        <ArrowRightToLine className="size-4" />
      </Btn>
      <Separator orientation="vertical" className="mx-0.5 h-5" />
      <Btn label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
        <Trash2 className="size-4 text-destructive" />
      </Btn>
    </BubbleMenu>
  );
}
