"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { ReportDialog } from "@/components/report-dialog";
import { ResponseComposer } from "@/components/response-composer";
import { Empty, EmptyTitle } from "@/components/ui/empty";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { ApiError, deleteResponse, getHiddenResponses, hideResponse, unhideResponse } from "@/lib/api-client";
import { useHighlightContext } from "@/lib/highlight-context";
import type { BlogResponse } from "@/lib/types";

export function ResponseItem({
  slug,
  response,
  replies,
  postOwnerUid,
}: {
  slug: string;
  response: BlogResponse;
  replies: BlogResponse[];
  postOwnerUid: string | null;
}) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const router = useRouter();
  const [replying, setReplying] = useState(false);
  const [showReplies, setShowReplies] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);
  const isOwnerViewing = !!postOwnerUid && user?.uid === postOwnerUid;
  const isHidden = response.status === "hidden";

  const remove = async () => {
    try {
      await deleteResponse(slug, response.response_id);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't remove that response");
    }
  };

  // "Hide" (post owner, on someone else's response) and "Unhide" both
  // refresh the SERVER-rendered response list too (router.refresh()) even
  // though the immediate visual feedback in this session comes from
  // ResponseThread's own client-side hidden-list state — keeps the two
  // sources from drifting if the owner reloads.
  const hide = async () => {
    try {
      await hideResponse(slug, response.response_id);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't hide that response");
    }
  };
  const unhide = async () => {
    try {
      await unhideResponse(slug, response.response_id);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't unhide that response");
    }
  };

  return (
    <div className="border-t border-border py-4">
      {/* Explicit locale — this list is passed in from the server component and
          rendered on first paint, so an unspecified locale risks the same
          server/client hydration mismatch as chart-caption.tsx. */}
      <div className="flex items-center gap-2 text-xs opacity-50">
        <span>{new Date(response.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
        {/* Only the post owner ever receives a hidden response in the first
            place (see ResponseThread's fetch gate below), so this badge is
            never shown to anyone it isn't meant for. */}
        {isHidden && <span className="rounded-full bg-muted px-2 py-0.5 font-medium">Hidden — visible only to you</span>}
      </div>
      <div className="prose prose-sm dark:prose-invert mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: response.html_content }} />
      <div className="mt-2 flex items-center gap-3 text-xs">
        {isHidden ? (
          <button type="button" className="opacity-70 hover:opacity-100" onClick={unhide}>
            Unhide
          </button>
        ) : (
          <>
            <button type="button" className="opacity-70 hover:opacity-100" onClick={() => setReplying((r) => !r)}>
              Reply
            </button>
            {user?.uid === response.author_uid && (
              <button type="button" className="opacity-70 hover:opacity-100" onClick={remove}>
                Remove
              </button>
            )}
            {replies.length > 0 && (
              <button type="button" className="opacity-70 hover:opacity-100" onClick={() => setShowReplies((s) => !s)}>
                {showReplies ? "Hide replies" : `Show ${replies.length} ${replies.length === 1 ? "reply" : "replies"}`}
              </button>
            )}
            {user?.uid !== response.author_uid && !isOwnerViewing && (
              <button
                type="button"
                className="opacity-70 hover:opacity-100"
                onClick={() => (user ? setReportOpen(true) : openAuthModal("signin"))}
              >
                Report
              </button>
            )}
            {isOwnerViewing && user?.uid !== response.author_uid && (
              <button type="button" className="opacity-70 hover:opacity-100" onClick={hide}>
                Hide
              </button>
            )}
          </>
        )}
      </div>
      {replying && (
        <div className="mt-3">
          <ResponseComposer slug={slug} parentResponseId={response.response_id} onDone={() => setReplying(false)} />
        </div>
      )}
      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="response"
        targetPath={`blog_posts/${slug}/responses/${response.response_id}`}
      />
      {showReplies && replies.length > 0 && (
        <div className="ml-6 mt-2 border-l border-border pl-4">
          {replies.map((reply) => (
            <ResponseItem key={reply.response_id} slug={slug} response={reply} replies={[]} postOwnerUid={postOwnerUid} />
          ))}
        </div>
      )}
    </div>
  );
}

// Builds the top-level/reply tree in memory from a flat, chronologically
// ordered list (one level of nesting only) rather than a second Firestore
// query per parent — see docs/02-database-design-doc.md §5.
export function ResponseThread({ slug, responses, postOwnerUid = null }: { slug: string; responses: BlogResponse[]; postOwnerUid?: string | null }) {
  const { user } = useAuth();
  const { pending, setPending } = useHighlightContext();
  // Server-rendered `responses` is always public-safe (only status:"visible",
  // see blog-data.ts's listVisibleResponses — this app has no server
  // session, so SSR can never know who's viewing). Hidden responses are
  // fetched client-side ONLY once useAuth() confirms the signed-in uid
  // actually owns the post, then merged in locally.
  const [hidden, setHidden] = useState<BlogResponse[]>([]);
  const isOwnerViewer = !!postOwnerUid && user?.uid === postOwnerUid;
  useEffect(() => {
    // Guard lives in the condition, not a synchronous setState on the
    // non-owner path — `hidden` only ever gets POPULATED here; the merge
    // below (`isOwnerViewer ? hidden : []`) is what actually keeps it from
    // ever rendering to a non-owner, including the moment identity flips
    // away from the owner (e.g. sign-out) before this effect re-runs.
    if (!isOwnerViewer) return;
    getHiddenResponses(slug)
      .then(({ responses }) => setHidden(responses))
      .catch(() => setHidden([]));
  }, [slug, isOwnerViewer]);

  const allResponses = useMemo(() => [...responses, ...(isOwnerViewer ? hidden : [])], [responses, hidden, isOwnerViewer]);
  const topLevel = useMemo(() => allResponses.filter((r) => !r.parent_response_id), [allResponses]);
  const repliesByParent = useMemo(() => {
    const map = new Map<string, BlogResponse[]>();
    for (const r of allResponses) {
      if (r.parent_response_id) {
        const list = map.get(r.parent_response_id) ?? [];
        list.push(r);
        map.set(r.parent_response_id, list);
      }
    }
    return map;
  }, [allResponses]);

  return (
    // id="responses" — HighlightableBody scrolls here after creating a
    // highlight, so "Highlight & discuss" lands the reader right on the
    // pre-loaded composer below.
    <section id="responses" className="mt-12">
      <h2 className="font-serif text-xl font-bold">{topLevel.length > 0 ? `Responses (${topLevel.length})` : "Responses"}</h2>
      <div className="mt-4">
        <ResponseComposer slug={slug} highlightId={pending?.id} highlightQuote={pending?.quote} onClearHighlight={() => setPending(null)} />
      </div>
      <div className="mt-2">
        {topLevel.length === 0 && (
          <Empty className="mt-4 border-0 p-6">
            <EmptyTitle className="text-sm font-normal opacity-60">No responses yet — be the first.</EmptyTitle>
          </Empty>
        )}
        {topLevel.map((response) => (
          <ResponseItem
            key={response.response_id}
            slug={slug}
            response={response}
            replies={repliesByParent.get(response.response_id) ?? []}
            postOwnerUid={postOwnerUid}
          />
        ))}
      </div>
    </section>
  );
}
