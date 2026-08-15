"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PostForm, type PostFormValues } from "@/components/post-form";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { ApiError, createPost, deletePost, getPost, updatePost } from "@/lib/api-client";
import type { BlogPost } from "@/lib/types";

// A post is worth persisting as a draft on its own (i.e. worth an autosave
// CREATE, not just an update to an already-existing doc) once there's a
// subheadline or real body text — not merely a title. This is the main
// defense against filling Firestore with one-line abandoned drafts: typing
// a headline and immediately navigating away creates nothing at all, so
// there's nothing to clean up later either. Once a draft legitimately
// exists (because it had real content at some point), ordinary autosave
// updates are allowed to proceed even if the content is later trimmed back
// down — that's editing an existing document, not creating new debris.
function hasMeaningfulContent(values: Pick<PostFormValues, "subheadline" | "html_content">): boolean {
  if (values.subheadline.trim()) return true;
  if (typeof document === "undefined") return values.html_content.trim().length > 0;
  const div = document.createElement("div");
  div.innerHTML = values.html_content;
  return (div.textContent ?? "").trim().length > 0;
}

// Single component behind BOTH /write (new post) and /write/[slug] (edit
// existing post) — the previous version of this flow was two separate page
// components, and the first autosave on a brand-new post used
// `router.replace("/write/" + slug)` to move between them. That's a REAL
// Next.js route change: it unmounts WritePage and mounts a fresh
// EditPostPage, which itself renders nothing (`if (!post) return null`)
// until its own getPost() fetch resolves — a visible blank flash right in
// the middle of typing, timed almost exactly to AUTOSAVE_DELAY_MS after the
// user starts writing. That's the "page blinks after a few seconds"
// symptom. Fix: manage the slug as local state and, the moment autosave
// creates the doc, swap the URL bar via the raw History API
// (`history.replaceState`) instead of a real Next.js navigation — the
// address bar updates (so reload/bookmark/share still land on the right
// URL) but nothing unmounts or refetches, so there's nothing to blink.
export function PostEditorPage({ slug: initialSlug }: { slug?: string }) {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const [slug, setSlug] = useState<string | null>(initialSlug ?? null);
  const [post, setPost] = useState<BlogPost | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Only true for a doc THIS component itself created via autosave this
  // session — never for a pre-existing draft the user opened to edit. Only
  // docs in this set are ever eligible for the abandoned-and-still-empty
  // cleanup below; a title-only draft someone deliberately saved in a past
  // session is never touched.
  const createdThisSessionRef = useRef(false);

  useEffect(() => {
    if (!user || !initialSlug) return;
    getPost(initialSlug)
      .then(({ post }) => setPost(post))
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Couldn't load this post"));
  }, [user, initialSlug]);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to write</h1>
        <p className="mt-2 opacity-70">Use your existing Bright Analyst account — no separate signup.</p>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Can&apos;t open this post</h1>
        <p className="mt-2 opacity-70">{loadError}</p>
      </div>
    );
  }

  if (initialSlug && !post) return null; // editing an existing post — wait for the one, real fetch

  // Returns null (not a BlogPost) to mean "skipped, nothing saved" — the
  // meaningful-content gate below deliberately declines to create a doc for
  // a bare title, and PostForm's status indicator treats null as "nothing
  // to report" rather than a real save or an error.
  const handleAutosave = async (values: PostFormValues): Promise<BlogPost | null> => {
    if (slug) {
      const { post } = await updatePost(slug, values);
      return post;
    }
    if (!hasMeaningfulContent(values)) return null;
    const { post } = await createPost({ ...values, status: "draft" });
    createdThisSessionRef.current = true;
    setSlug(post.slug);
    // Pass through whatever's already in history.state (not `null`) — a
    // brand-new post crossing the meaningful-content bar for the first time
    // is exactly when useUnsavedChangesGuard's back-button sentinel is
    // freshly armed (see its docs), and blindly clobbering state here would
    // silently destroy that marker on literally every first-time post
    // creation, not just as a rare race — this call always fires ~2s+ after
    // the arm effect does, so the collision is deterministic, not occasional.
    history.replaceState(history.state, "", `/write/${post.slug}`);
    return post;
  };

  // Best-effort janitor: if this page created a fresh draft via autosave
  // this session, the user never explicitly clicked Publish/Save draft
  // (PostForm only calls this when that's true), and it's STILL not
  // meaningful by the time they leave (they typed something substantial,
  // changed their mind, deleted it back down, then left) — delete it rather
  // than leaving permanent one-line debris in Firestore. Never touches a
  // pre-existing draft opened for editing, and never touches anything the
  // user explicitly chose to save.
  const handleAbandonIfEmpty = (values: PostFormValues) => {
    if (!createdThisSessionRef.current || !slug || hasMeaningfulContent(values)) return;
    deletePost(slug).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12 lg:max-w-4xl xl:max-w-5xl">
      <h1 className="text-2xl font-bold mb-6">{initialSlug ? "Edit post" : "New post"}</h1>
      <PostForm
        initial={
          post
            ? {
                title: post.title,
                subheadline: post.subheadline,
                html_content: post.html_content,
                entities: post.entities,
                topics: post.topics ?? [],
                conflict_of_interest: post.disclosure?.conflict_of_interest ?? "",
              }
            : undefined
        }
        submitLabel={post?.status === "published" ? "Save & publish" : "Publish"}
        // Both "published" and "unlisted" count as "has gone public before"
        // — the disclaimer was already required to get here either way, and
        // this is also what gates whether "Save draft" or the confirm-gated
        // "Unpublish" action shows (see post-form.tsx).
        alreadyPublished={post?.status === "published" || post?.status === "unlisted"}
        currentStatus={post?.status === "published" || post?.status === "unlisted" ? post.status : "draft"}
        onSubmit={async (values, status) => {
          try {
            if (slug) {
              const { post: updated } = await updatePost(slug, { ...values, status });
              return updated;
            }
            const { post: created } = await createPost({ ...values, status });
            createdThisSessionRef.current = true;
            setSlug(created.slug);
            // Same reasoning as handleAutosave above (both the "keep the
            // address bar honest without a real Next.js navigation" and the
            // "preserve history.state instead of clobbering it" points) —
            // only reachable here if the user clicks Publish/Save draft
            // before autosave ever got the chance to create the doc itself
            // (e.g. content was added and submitted within the same
            // debounce window).
            history.replaceState(history.state, "", `/write/${created.slug}`);
            return created;
          } catch (err) {
            if (err instanceof ApiError && err.status === 403) toast.error("Verify your email before publishing");
            throw err;
          }
        }}
        // No `status` in the autosave payload — it must never flip a
        // published post back toward draft, or silently publish a draft
        // early. PATCH /api/posts/[slug] leaves `status` untouched when the
        // field is omitted.
        onAutosave={handleAutosave}
        onAbandonIfEmpty={handleAbandonIfEmpty}
      />
    </div>
  );
}
