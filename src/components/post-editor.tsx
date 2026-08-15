"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { CodeBlockBubbleMenu } from "@/components/editor/code-block-bubble-menu";
import { EditorDragHandle } from "@/components/editor/drag-handle";
import { Embed } from "@/components/editor/embed-node";
import { EmbedUrlDialog } from "@/components/editor/embed-url-dialog";
import { FormattingBubbleMenu } from "@/components/editor/formatting-bubble-menu";
import { ImageWithCaption } from "@/components/editor/image-with-caption";
import { InsertFloatingMenu } from "@/components/editor/insert-floating-menu";
import { createSlashCommand } from "@/components/editor/slash-command";
import { TableBubbleMenu } from "@/components/editor/table-bubble-menu";
import { createTickerMention } from "@/components/editor/ticker-mention";
import { fetchLinkPreview, uploadImage } from "@/lib/api-client";
import { parseEmbedUrl } from "@/lib/parse-embed-url";

// Module-level, not per-instance — createLowlight(common) builds a fairly
// large highlighter registry (the "common" language bundle); building it
// fresh on every PostEditor mount would be wasteful, and the registry
// itself is stateless/shareable across editor instances.
const lowlight = createLowlight(common);

// Persists real dimensions onto inserted images so the published article can
// reserve layout space for them (see reserve-image-aspect-ratio.ts) instead
// of shifting content as each image loads in — a real CLS risk on
// image-heavy posts. createImageBitmap() reads the file's own header,
// entirely client-side, before/alongside the upload — no new dependency
// (neither `sharp` nor `image-size` is installed). Non-fatal on failure: the
// image still inserts, it just won't have persisted dimensions, same as
// every image inserted before this existed.
async function getImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height };
  } catch {
    return null;
  }
}

// Matches sanitize-html.ts's ALLOWED_TAGS — what the editor can produce and
// what the server will actually keep are the same set, so there's no
// surprise stripping between what a writer sees and what publishes. Table
// support (docs/01-frontend-design-doc.md §5) added the table/row/cell/
// header tags there too; ticker mentions render as <span data-type=
// "mention" data-id="…">, and images as <img src="…">, both allowlisted
// there (images restricted server-side to this app's own upload domain).
export function PostEditor({ value, onChange, entities = [] }: { value: string; onChange: (html: string) => void; entities?: string[] }) {
  // The ticker-mention suggestion source (ticker-mention.ts) reads
  // `.current` fresh on every keystroke, without recreating the editor (and
  // losing cursor position/undo history) every time the author adds/removes
  // a ticker tag — a real ref is the correct tool here (unlike the
  // useState-box attempt this replaced, which the immutability lint rule
  // correctly rejected: useState's return is meant to be treated as
  // immutable outside its own setter, refs are the sanctioned mutable
  // escape hatch). The write itself happens in an effect, never directly in
  // the render body, which is what the render-phase-ref-write rule actually
  // objects to.
  const entitiesRef = useRef(entities);
  useEffect(() => {
    entitiesRef.current = entities;
  }, [entities]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  // Stable identity (empty deps) — safe to close over inside the
  // extensions useMemo below without needing to rebuild the editor.
  const requestImage = useCallback(() => fileInputRef.current?.click(), []);

  // Same "close the slash popup, open a real UI surface" shape as
  // requestImage, but a controlled Dialog (embed-url-dialog.tsx) instead of
  // a hidden file input — a URL needs real keyboard focus, which the
  // slash-command suggestion popup deliberately never has (see
  // slash-command-list.tsx).
  const [embedDialogOpen, setEmbedDialogOpen] = useState(false);
  const requestEmbed = useCallback(() => setEmbedDialogOpen(true), []);

  // useMemo, not a module-level constant — createTickerMention/
  // createSlashCommand need to close over THIS editor instance's
  // entitiesRef/requestImage/requestEmbed, so extensions must be built once
  // per PostEditor instance, not shared globally.
  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        // CodeBlockLowlight (added below) replaces StarterKit's default
        // plain, unhighlighted code block — must disable it here or Tiptap
        // registers two nodes named "codeBlock" and throws.
        codeBlock: false,
      }),
      CodeBlockLowlight.configure({ lowlight }),
      TableKit.configure({
        table: { resizable: false },
      }),
      ImageWithCaption,
      Embed,
      // eslint-disable-next-line react-hooks/refs -- createTickerMention only STORES this ref for later use inside a Tiptap suggestion callback (which runs on keystrokes, never during React's render phase) — verified by reading its source in ticker-mention.ts, it does not dereference `.current` here.
      createTickerMention(entitiesRef),
      // eslint-disable-next-line react-hooks/refs -- same reasoning as createTickerMention above: createSlashCommand only stores these callbacks for later use inside a Tiptap suggestion `run()` handler (a keystroke-triggered event, never React's render phase). requestImage/requestEmbed themselves touch refs/state setters, which is presumably why this gets flagged transitively — verified safe by reading the source.
      createSlashCommand(requestImage, requestEmbed),
    ],
    [requestImage, requestEmbed],
  );

  const editor = useEditor({
    extensions,
    content: value,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    editorProps: {
      attributes: {
        // "editor-prose" (not just Tailwind's max-w-none) — globals.css's
        // `.prose { max-width: 65ch }` is a plain, unlayered CSS rule, and
        // per CSS Cascade Layers semantics, unlayered rules always beat
        // layered ones (Tailwind's own utilities, including max-w-none,
        // live in `@layer utilities`) regardless of source order or which
        // one is "more specific-looking." That's why Title/Subheadline
        // (plain Inputs, nothing else competing) correctly filled the
        // widened /write container while the editor's actual text stayed
        // capped at 65ch even with max-w-none applied — confirmed live
        // 2026-08-07. `.prose.editor-prose` in globals.css overrides it via
        // higher selector specificity within that same unlayered bucket,
        // which source order/layers can't override.
        class: "prose prose-neutral dark:prose-invert editor-prose min-h-[300px] rounded-md border px-4 py-3 focus:outline-none",
        style: "border-color: var(--border)",
      },
      // Drag-and-drop and clipboard-paste image support — dispatched via
      // the raw ProseMirror `view` these hooks receive, not the React
      // `editor` variable: `editorProps` is captured once at useEditor()
      // call time, so closing over `editor` here would risk a stale
      // reference on a later drop/paste; `view` is always the live one.
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false; // an internal drag (e.g. reordering content), not a file drop
        const file = event.dataTransfer?.files?.[0];
        if (!file || !file.type.startsWith("image/")) return false;
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        Promise.all([uploadImage(file), getImageDimensions(file)])
          .then(([{ url }, dimensions]) => {
            const pos = coords?.pos ?? view.state.selection.from;
            const node = view.state.schema.nodes.image.create({ src: url, ...dimensions });
            view.dispatch(view.state.tr.insert(pos, node));
          })
          .catch(() => toast.error("Couldn't upload that image"));
        return true;
      },
      handlePaste: (view, event) => {
        const file = Array.from(event.clipboardData?.items ?? [])
          .find((item) => item.type.startsWith("image/"))
          ?.getAsFile();
        if (file) {
          event.preventDefault();
          Promise.all([uploadImage(file), getImageDimensions(file)])
            .then(([{ url }, dimensions]) => {
              const node = view.state.schema.nodes.image.create({ src: url, ...dimensions });
              view.dispatch(view.state.tr.replaceSelectionWith(node));
            })
            .catch(() => toast.error("Couldn't upload that image"));
          return true;
        }

        // Paste-to-embed — Medium/Notion's own rule: a link pasted on its
        // OWN empty line becomes a card; a link pasted mid-sentence stays a
        // normal (blue, clickable) link, which Tiptap's bundled Link
        // extension already handles correctly on its own — deliberately not
        // intercepted here.
        const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
        const isBareUrl = /^https?:\/\/\S+$/i.test(text);
        const onEmptyLine = view.state.selection.$from.parent.textContent.trim() === "";
        if (!isBareUrl || !onEmptyLine) return false;

        event.preventDefault();
        const parsed = parseEmbedUrl(text);
        if (parsed) {
          const node = view.state.schema.nodes.embed.create({ provider: parsed.provider, embedId: parsed.embedId });
          view.dispatch(view.state.tr.replaceSelectionWith(node));
          return true;
        }

        // Not one of the 3 known providers — fall back to a generic,
        // Open-Graph-scraped preview card (server-validated, see
        // /api/link-preview) so "paste literally any secure link" is true
        // the way it is on Medium, not just for the 3 hardcoded providers.
        fetchLinkPreview(text)
          .then(({ preview }) => {
            const node = view.state.schema.nodes.embed.create({
              provider: "link",
              url: preview.url,
              title: preview.title,
              description: preview.description,
              image: preview.image,
              siteName: preview.siteName,
            });
            view.dispatch(view.state.tr.replaceSelectionWith(node));
          })
          .catch(() => {
            // Total failure (network error, rate limit) — fall back to
            // exactly what the browser's default paste would have produced,
            // since preventDefault() already claimed this paste event.
            const link = view.state.schema.marks.link.create({ href: text });
            view.dispatch(view.state.tr.replaceSelectionWith(view.state.schema.text(text, [link])));
            toast.error("Couldn't load a preview for that link");
          });
        return true;
      },
    },
  });

  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value);
    }
  }, [value, editor]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again later
    if (!file || !editor) return;
    try {
      const [{ url }, dimensions] = await Promise.all([uploadImage(file), getImageDimensions(file)]);
      editor.chain().focus().setImage({ src: url, ...dimensions }).run();
    } catch {
      toast.error("Couldn't upload that image");
    }
  };

  return (
    <div>
      <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleFileChange} className="hidden" />
      <EmbedUrlDialog open={embedDialogOpen} onOpenChange={setEmbedDialogOpen} onSubmit={(embed) => editor?.chain().focus().insertContent({ type: "embed", attrs: embed }).run()} />
      {editor && <FormattingBubbleMenu editor={editor} />}
      {editor && <TableBubbleMenu editor={editor} />}
      {editor && <CodeBlockBubbleMenu editor={editor} />}
      {editor && <InsertFloatingMenu editor={editor} />}
      {editor && <EditorDragHandle editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}
