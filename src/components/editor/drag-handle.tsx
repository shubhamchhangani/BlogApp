"use client";

import { DragHandle } from "@tiptap/extension-drag-handle-react";
import type { Editor } from "@tiptap/react";
import { GripVertical } from "lucide-react";

// Block reordering (Medium/Notion-style) — MIT-licensed, free
// (@tiptap/extension-drag-handle-react, not the paid Tiptap Pro tier;
// verified before installing). Renders a grip icon next to whichever block
// the cursor/pointer is currently over; the package handles the actual
// drag-to-reorder mechanics internally.
export function EditorDragHandle({ editor }: { editor: Editor }) {
  return (
    <DragHandle editor={editor}>
      <div className="flex size-6 cursor-grab items-center justify-center rounded text-muted-foreground opacity-60 hover:bg-accent hover:opacity-100 active:cursor-grabbing">
        <GripVertical className="size-4" />
      </div>
    </DragHandle>
  );
}
