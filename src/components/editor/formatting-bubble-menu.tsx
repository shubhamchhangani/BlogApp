"use client";

import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { Bold, Heading2, Heading3, Italic, Link2, Quote, Strikethrough } from "lucide-react";

import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Toggle (pressed/active styling) + Tooltip (label on hover) composed via
// Base UI's `render` prop — the framework's own mechanism for merging one
// primitive's behavior onto another's DOM element instead of nesting two
// <button>s (which TooltipTrigger + Toggle would otherwise produce, since
// both render a real <button> by default).
function Btn({ active, onClick, label, children }: { active?: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle pressed={active} onPressedChange={onClick} aria-label={label} onMouseDown={(e) => e.preventDefault()} size="sm" className="size-7 min-w-7 px-0">
            {children}
          </Toggle>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

// Medium-style floating selection toolbar (docs/01-frontend-design-doc.md
// §16) — appears when text is selected, not a fixed top toolbar. Tiptap's
// BubbleMenu (from @tiptap/react/menus, this version) handles show/hide +
// positioning natively; onMouseDown preventDefault on every button (same
// reasoning as slash-command-list.tsx) keeps the editor selection from
// collapsing before the click's onClick fires.
export function FormattingBubbleMenu({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu editor={editor} className="flex items-center gap-0.5 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md">
      <Btn label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
        <Bold className="size-4" />
      </Btn>
      <Btn label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <Italic className="size-4" />
      </Btn>
      <Btn label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
        <Strikethrough className="size-4" />
      </Btn>
      <Btn
        label="Link"
        active={editor.isActive("link")}
        onClick={() => {
          const url = window.prompt("Link URL", editor.getAttributes("link").href ?? "");
          if (url === null) return;
          if (url === "") {
            editor.chain().focus().unsetLink().run();
            return;
          }
          editor.chain().focus().setLink({ href: url }).run();
        }}
      >
        <Link2 className="size-4" />
      </Btn>
      <Separator orientation="vertical" className="mx-0.5 h-5" />
      <Btn
        label="Heading"
        active={editor.isActive("heading", { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="size-4" />
      </Btn>
      <Btn
        label="Subheading"
        active={editor.isActive("heading", { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="size-4" />
      </Btn>
      <Btn label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
        <Quote className="size-4" />
      </Btn>
    </BubbleMenu>
  );
}
