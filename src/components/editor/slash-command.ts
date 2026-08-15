import "client-only";

import { Extension, type Editor, type Range } from "@tiptap/core";
import Suggestion from "@tiptap/suggestion";

import { SlashCommandList, type SlashCommandItem } from "@/components/editor/slash-command-list";
import { createSuggestionRender } from "@/lib/suggestion-popup";

interface RunnableItem extends SlashCommandItem {
  run: (ctx: { editor: Editor; range: Range; size?: { rows: number; cols: number } }) => void;
  // "table-grid" items don't run immediately on select — SlashCommandList
  // swaps in a hoverable size grid first (docs/04-backlog.md's "Table
  // hover-grid size picker at insert time," previously deliberately
  // skipped in favor of grow-after-insert controls; this ADDS the picker
  // rather than replacing table-bubble-menu.tsx's existing grow/shrink UI).
  picker?: "table-grid";
}

// Factory, not a static Extension — the Image item needs to trigger the
// hidden file-input in post-editor.tsx (see requestImage there), which the
// extension has no other way to reach; Embed needs the equivalent for
// requestEmbed (opens embed-url-dialog.tsx). Chart embeds (the four
// existing Chart.js components, driven by AI-pipeline-computed data this
// app never fetches fresh) intentionally aren't in this list — a separate,
// bigger feature, flagged to the user rather than silently stubbed. Embed
// here is specifically third-party (YouTube/X/TradingView) links, a
// narrower and self-contained feature.
import { Code, Heading2, Image as ImageIcon, Minus, Table as TableIcon, Video } from "lucide-react";

export function createSlashCommand(requestImage: () => void, requestEmbed: () => void) {
  const ITEMS: RunnableItem[] = [
    {
      title: "Image",
      description: "Upload a photo or screenshot",
      icon: ImageIcon,
      run: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        requestImage();
      },
    },
    {
      title: "Embed",
      description: "YouTube, X, or TradingView link",
      icon: Video,
      run: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        requestEmbed();
      },
    },
    {
      title: "Table",
      description: "Insert a table — hover to pick a size",
      icon: TableIcon,
      picker: "table-grid",
      run: ({ editor, range, size }) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertTable({ rows: size?.rows ?? 3, cols: size?.cols ?? 3, withHeaderRow: true })
          .run(),
    },
    {
      title: "Code block",
      description: "Insert a code block",
      icon: Code,
      run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setCodeBlock().run(),
    },
    {
      title: "Heading",
      description: "Section heading",
      icon: Heading2,
      run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setNode("heading", { level: 2 }).run(),
    },
    {
      title: "Divider",
      description: "Insert a horizontal rule",
      icon: Minus,
      run: ({ editor, range }) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
    },
  ];

  return Extension.create({
    name: "slashCommand",

    addOptions() {
      return {
        suggestion: {
          char: "/",
          startOfLine: false,
          items: ({ query }: { query: string }) => ITEMS.filter((item) => item.title.toLowerCase().includes(query.toLowerCase())),
          command: ({
            editor,
            range,
            props,
          }: {
            editor: Editor;
            range: Range;
            props: RunnableItem & { size?: { rows: number; cols: number } };
          }) => {
            props.run({ editor, range, size: props.size });
          },
          render: createSuggestionRender(SlashCommandList),
        },
      };
    },

    addProseMirrorPlugins() {
      return [
        Suggestion({
          editor: this.editor,
          ...this.options.suggestion,
        }),
      ];
    },
  });
}
