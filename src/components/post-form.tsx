"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DisclosureFields } from "@/components/disclosure-fields";
import { PostEditor } from "@/components/post-editor";
import { TopicPicker } from "@/components/topic-picker";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { ApiError } from "@/lib/api-client";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";
import type { BlogPost } from "@/lib/types";

export interface PostFormValues {
  title: string;
  subheadline: string;
  html_content: string;
  entities: string[];
  topics: string[];
  conflict_of_interest: string;
  disclaimer_ack: boolean;
}

const AUTOSAVE_DELAY_MS = 2000;

export function PostForm({
  initial,
  onSubmit,
  onAutosave,
  onAbandonIfEmpty,
  submitLabel = "Publish",
  alreadyPublished = false,
  currentStatus = "draft",
}: {
  initial?: Partial<PostFormValues>;
  onSubmit: (values: PostFormValues, status: "draft" | "published" | "unlisted") => Promise<BlogPost>;
  // Distinct from onSubmit: fires silently in the background (no toast, no
  // navigation) roughly AUTOSAVE_DELAY_MS after the last edit. Returning
  // `null` means "skipped, nothing saved" (e.g. not enough content yet to
  // be worth creating a doc over — see post-editor-page.tsx) rather than a
  // real save or an error; the status indicator reflects that distinction.
  // Omit to disable autosave entirely for a given usage.
  onAutosave?: (values: PostFormValues) => Promise<BlogPost | null>;
  // Best-effort cleanup hook: called when the user leaves this page having
  // never clicked Publish/Save draft themselves. The caller decides what
  // "abandoned" actually means for its own data (see post-editor-page.tsx's
  // createdThisSessionRef + hasMeaningfulContent) — this component only
  // knows "no explicit save happened," not whether there's anything to
  // clean up.
  onAbandonIfEmpty?: (values: PostFormValues) => void;
  submitLabel?: string;
  // Whether this post has EVER gone public (published OR unlisted — both
  // count, since both required the disclaimer the first time) — the
  // disclaimer acknowledgement is only required on the first draft→public
  // transition, not on every subsequent re-save or public↔unlisted toggle.
  // See docs/03-backend-architecture-design-doc.md §8.
  alreadyPublished?: boolean;
  // Drives which action buttons actually make sense to show — a real,
  // reported bug fixed 2026-08-08: this bar used to render Save
  // draft/Unlist/Publish unconditionally regardless of the post's actual
  // current status, so an already-unlisted post still showed "Unlist" (a
  // no-op) and an already-published/unlisted post still showed "Save
  // draft," which silently unpublished it back to draft with no
  // confirmation and a label that didn't say so.
  currentStatus?: "draft" | "published" | "unlisted";
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subheadline, setSubheadline] = useState(initial?.subheadline ?? "");
  const [html, setHtml] = useState(initial?.html_content ?? "");
  const [entities, setEntities] = useState<string[]>(initial?.entities ?? []);
  const [entityInput, setEntityInput] = useState("");
  const [topics, setTopics] = useState<string[]>(initial?.topics ?? []);
  const [conflictOfInterest, setConflictOfInterest] = useState(initial?.conflict_of_interest ?? "");
  const [disclaimerAck, setDisclaimerAck] = useState(alreadyPublished);
  const [saving, setSaving] = useState<"draft" | "published" | "unlisted" | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  // Whether there's a debounced autosave timer counting down right now —
  // read only inside event handlers (never during render), so a ref is
  // correct here and, unlike React state, mutating it directly in the
  // effect body doesn't trigger the set-state-in-effect lint rule (which
  // specifically flags setState, not ref writes).
  const pendingRef = useRef(false);
  // True once the user has explicitly clicked Publish/Save draft at least
  // once THIS session — an unambiguous "keep this" signal that overrides
  // the abandoned-empty-draft cleanup below, even if the content is later
  // trimmed back down to something trivial.
  const explicitlySavedRef = useRef(false);
  const valuesRef = useRef<PostFormValues>({
    title,
    subheadline,
    html_content: html,
    entities,
    topics,
    conflict_of_interest: conflictOfInterest,
    disclaimer_ack: disclaimerAck,
  });
  useEffect(() => {
    valuesRef.current = { title, subheadline, html_content: html, entities, topics, conflict_of_interest: conflictOfInterest, disclaimer_ack: disclaimerAck };
  });
  // post-editor-page.tsx recreates onAbandonIfEmpty fresh every render
  // (it closes over that component's own `slug` state) — the unmount
  // cleanup effect below only ever runs the closure from its FIRST render
  // (empty deps, deliberately), so without this ref it would call a
  // permanently-stale version with `slug` frozen at whatever it was on
  // mount (usually null), silently defeating the cleanup for any draft
  // created after mount. Routing through a ref, refreshed every render like
  // valuesRef above, keeps the cleanup calling whichever version is
  // actually current when it fires.
  const onAbandonIfEmptyRef = useRef(onAbandonIfEmpty);
  useEffect(() => {
    onAbandonIfEmptyRef.current = onAbandonIfEmpty;
  });

  useUnsavedChangesGuard(() => pendingRef.current || saveStatus === "saving" || saveStatus === "error");

  // Runs once on unmount only (empty deps) — catches every way this page
  // can be left (explicit navigation confirmed via the guard above, or any
  // other route change), reading the freshest values via valuesRef since a
  // cleanup closure from the FIRST render would otherwise see stale,
  // empty-string values from mount.
  // Deliberately empty deps: must run its cleanup exactly once on unmount,
  // not re-subscribe on every keystroke. Everything read inside is a ref,
  // refreshed every render (see onAbandonIfEmptyRef/valuesRef above), so
  // there's no actual staleness despite the empty deps array.
  useEffect(() => {
    return () => {
      if (!explicitlySavedRef.current) onAbandonIfEmptyRef.current?.(valuesRef.current);
    };
  }, []);

  const addEntity = () => {
    const value = entityInput.trim().toUpperCase();
    if (value && !entities.includes(value)) setEntities([...entities, value]);
    setEntityInput("");
  };

  // Autosave — Medium saves continuously while you write, not just on an
  // explicit click (confirmed against the reference screenshots' "Saving…"/
  // "Saved" indicator). Debounced, not a blind fixed-interval timer: in
  // practice this fires roughly every couple of seconds during active
  // typing anyway (matching "every few seconds"), without wasting a write
  // on every single keystroke. Skipped entirely while a manual
  // Publish/Save-draft click is already in flight (`saving !== null`), to
  // avoid the two racing.
  useEffect(() => {
    if (!onAutosave || !title.trim() || saving !== null) return;
    pendingRef.current = true;
    const timer = setTimeout(() => {
      pendingRef.current = false;
      setSaveStatus("saving");
      onAutosave({ title, subheadline, html_content: html, entities, topics, conflict_of_interest: conflictOfInterest, disclaimer_ack: disclaimerAck })
        .then((result) => setSaveStatus(result ? "saved" : "idle"))
        .catch(() => setSaveStatus("error"));
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [title, subheadline, html, entities, topics, conflictOfInterest, disclaimerAck, saving, onAutosave]);

  const confirm = useConfirm();

  const submit = async (status: "draft" | "published" | "unlisted") => {
    if (!title.trim()) {
      toast.error("Give your post a title first");
      return;
    }
    if (status === "published" && !alreadyPublished && !disclaimerAck) {
      toast.error("Please confirm the disclaimer before publishing");
      return;
    }
    setSaving(status);
    try {
      const post = await onSubmit({ title, subheadline, html_content: html, entities, topics, conflict_of_interest: conflictOfInterest, disclaimer_ack: disclaimerAck }, status);
      explicitlySavedRef.current = true;
      setSaveStatus("saved");
      const wasPublic = currentStatus !== "draft";
      toast.success(
        status === "published" ? "Published" : status === "unlisted" ? "Unlisted" : wasPublic ? "Unpublished — now only visible to you" : "Draft saved",
      );
      // Draft saves deliberately do NOT navigate — the whole point of a
      // Medium-style editor is that saving (auto or manual) never
      // interrupts writing. Publishing is the one save that's supposed to
      // take you somewhere else: the now-live article. Unpublishing (a
      // draft save from an already-public post) also stays put — you're
      // still editing the same post, it's just not live anymore.
      if (status === "published" || status === "unlisted") router.push(`/${post.slug}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        toast.error("Verify your email before publishing");
      } else {
        toast.error("Couldn't save — try again");
      }
    } finally {
      setSaving(null);
    }
  };

  // Pulls a live post back to draft — a real confirm step, since it's the
  // one action here that actively removes something already public from
  // view (Unlist/Publish only ever ADD visibility or swap between two
  // still-public states). Not gated behind useConfirm for "Save draft" on
  // an actual draft, since nothing is being taken away there.
  const unpublish = async () => {
    const ok = await confirm({
      title: "Unpublish this post?",
      description: "It will no longer be visible to anyone but you. You can publish or unlist it again at any time.",
      confirmLabel: "Unpublish",
      variant: "destructive",
    });
    if (ok) await submit("draft");
  };

  return (
    <div className="grid gap-5">
      {/* Sticky save-status + publish bar — Medium keeps this pinned at the
          top of the writer at all times, not buried below the fold with the
          rest of the form controls, so it's always visible as you scroll
          through a long draft. top-16 approximates HeaderNav's own height
          (py-4 plus its content) so this sits directly below it rather than
          overlapping. */}
      <div className="sticky top-16 z-20 -mt-2 flex items-center justify-between gap-3 border-b border-border bg-background/95 py-2.5 backdrop-blur">
        <span className="flex items-center gap-1.5 text-xs" aria-live="polite">
          {saveStatus === "saving" && (
            <>
              <Loader2 className="size-3.5 animate-spin opacity-60" />
              <span className="opacity-60">Saving…</span>
            </>
          )}
          {saveStatus === "saved" && (
            <>
              <Check className="size-3.5 opacity-60" />
              <span className="opacity-60">Saved</span>
            </>
          )}
          {saveStatus === "error" && (
            <>
              <AlertCircle className="size-3.5 text-destructive" />
              <span className="text-destructive">Couldn&apos;t save</span>
            </>
          )}
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* "Save draft" only when there's actually nothing public to lose —
              once a post has ever gone public, pulling it back to draft is
              the separate, confirm-gated "Unpublish" action below instead. */}
          {currentStatus === "draft" && (
            <Button size="sm" variant="secondary" onClick={() => submit("draft")} disabled={saving !== null}>
              {saving === "draft" ? "Saving…" : "Save draft"}
            </Button>
          )}
          {currentStatus !== "draft" && (
            <Button size="sm" variant="outline" onClick={() => void unpublish()} disabled={saving !== null}>
              {saving === "draft" ? "Unpublishing…" : "Unpublish"}
            </Button>
          )}
          {/* Not shown when already unlisted — clicking it would just
              re-save the identical status, a confusing no-op (the bug this
              whole status-aware rewrite fixes). */}
          {currentStatus !== "unlisted" && (
            <Button size="sm" variant="outline" onClick={() => submit("unlisted")} disabled={saving !== null}>
              {saving === "unlisted" ? "Saving…" : "Unlist"}
            </Button>
          )}
          <Button size="sm" onClick={() => submit("published")} disabled={saving !== null}>
            {saving === "published" ? "Publishing…" : submitLabel}
          </Button>
        </div>
      </div>
      <div>
        <Label htmlFor="title">Title</Label>
        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5 text-lg" placeholder="Your headline" />
      </div>
      <div>
        <Label htmlFor="subheadline">Subheadline</Label>
        <Input
          id="subheadline"
          value={subheadline}
          onChange={(e) => setSubheadline(e.target.value)}
          className="mt-1.5"
          placeholder="One line — also used as the preview description"
        />
      </div>
      <div>
        {/* Renamed from "Tickers / topics" — now that curated Topics (below)
            are a real, separate thing, keeping this label as-is would read
            as if this ticker input ALSO sets Topics, which it doesn't. */}
        <Label htmlFor="entities">Tickers</Label>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {entities.map((entity) => (
            <Badge key={entity} variant="outline" className="font-normal gap-1">
              {entity}
              <button type="button" onClick={() => setEntities(entities.filter((e) => e !== entity))} aria-label={`Remove ${entity}`}>
                ×
              </button>
            </Badge>
          ))}
          <Input
            id="entities"
            value={entityInput}
            onChange={(e) => setEntityInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addEntity();
              }
            }}
            onBlur={addEntity}
            placeholder="AAPL, then Enter"
            className="w-32 h-7"
          />
        </div>
      </div>
      <div>
        <Label>Topics</Label>
        <p className="mt-1 text-xs opacity-60">Up to 3, from the curated list — powers /topics discovery, distinct from tickers above.</p>
        <div className="mt-2">
          <TopicPicker selected={topics} onChange={setTopics} />
        </div>
      </div>
      <div>
        <Label>Body</Label>
        <div className="mt-1.5">
          <PostEditor value={html} onChange={setHtml} entities={entities} />
        </div>
      </div>
      <DisclosureFields
        conflictOfInterest={conflictOfInterest}
        onConflictOfInterestChange={setConflictOfInterest}
        disclaimerAck={disclaimerAck}
        onDisclaimerAckChange={setDisclaimerAck}
        requireAck={!alreadyPublished}
      />
    </div>
  );
}
