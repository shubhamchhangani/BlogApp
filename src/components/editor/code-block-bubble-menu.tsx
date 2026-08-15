"use client";

import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Common-enough set for a finance/tech blog — matches lowlight's "common"
// bundle registered in post-editor.tsx (only languages actually registered
// there will highlight correctly; picking one outside this list just falls
// back to no highlighting, not an error).
const LANGUAGES = [
  { value: "plaintext", label: "Plain text" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "bash", label: "Bash" },
  { value: "sql", label: "SQL" },
  { value: "json", label: "JSON" },
  { value: "yaml", label: "YAML" },
  { value: "css", label: "CSS" },
  { value: "xml", label: "HTML/XML" },
];

// Shown only while the cursor is inside a code block — lets the author pick
// a language for syntax highlighting (docs/04-backlog.md's "upgrade the
// code block" item). A third independent BubbleMenu instance alongside
// FormattingBubbleMenu/TableBubbleMenu — Tiptap supports several
// simultaneously since their shouldShow conditions are mutually exclusive.
export function CodeBlockBubbleMenu({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor }) => editor.isActive("codeBlock")}
      className="rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
    >
      <Select
        value={(editor.getAttributes("codeBlock").language as string | null) ?? "plaintext"}
        onValueChange={(value) => editor.chain().focus().updateAttributes("codeBlock", { language: value as string }).run()}
      >
        <SelectTrigger aria-label="Code language" size="sm" className="border-none">
          <SelectValue>{(value: string) => LANGUAGES.find((lang) => lang.value === value)?.label ?? value}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {LANGUAGES.map((lang) => (
            <SelectItem key={lang.value} value={lang.value}>
              {lang.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </BubbleMenu>
  );
}
