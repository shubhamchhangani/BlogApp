"use client";

import { FloatingMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { Plus } from "lucide-react";

// Medium's "+" button on an empty line — a clickable, discoverable trigger
// for the exact same slash-command menu (slash-command.tsx), for readers
// who'd never think to type "/". FloatingMenu's default shouldShow only
// renders while the cursor sits on an empty top-level node, matching
// Medium's own behavior (the button disappears once you start typing).
// Clicking inserts a literal "/" character rather than opening a second,
// separate menu implementation — the existing Suggestion plugin (already
// wired to the "/" trigger char) then takes over exactly as if the reader
// had typed it themselves, so there's only ever one slash-menu to maintain.
export function InsertFloatingMenu({ editor }: { editor: Editor }) {
  return (
    <FloatingMenu editor={editor}>
      <button
        type="button"
        aria-label="Insert"
        title="Insert (image, table, code, and more)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().insertContent("/").run()}
        className="flex size-7 items-center justify-center rounded-full border border-border text-muted-foreground hover:border-primary hover:text-primary"
      >
        <Plus className="size-4" />
      </button>
    </FloatingMenu>
  );
}
