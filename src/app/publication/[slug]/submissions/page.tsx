"use client";

import { doc, getDoc } from "firebase/firestore";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, decideSubmission, getSubmissions } from "@/lib/api-client";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import type { Publication, PublicationSubmission } from "@/lib/types";

function SubmissionRow({ pubId, submission, onDecided }: { pubId: string; submission: PublicationSubmission; onDecided: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  const decide = async (decision: "approved" | "rejected") => {
    setPending(true);
    try {
      await decideSubmission(pubId, submission.post_slug, decision, note.trim() || undefined);
      toast.success(decision === "approved" ? "Approved — now live under this Publication" : "Rejected");
      onDecided();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't record that decision — try again");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="border-t border-border py-4 first:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/${submission.post_slug}`} className="font-medium hover:text-primary">
            {submission.post_title ?? submission.post_slug}
          </Link>
          <p className="mt-0.5 text-xs opacity-50">Submitted {new Date(submission.submitted_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>
        </div>
        {submission.status === "pending" && (
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" onClick={() => decide("approved")} disabled={pending}>
              Approve
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRejecting((r) => !r)} disabled={pending}>
              Reject
            </Button>
          </div>
        )}
        {submission.status !== "pending" && (
          <span className={submission.status === "approved" ? "text-xs text-primary" : "text-xs opacity-50"}>
            {submission.status === "approved" ? "Approved" : "Rejected"}
          </span>
        )}
      </div>
      {submission.status === "rejected" && submission.review_note && <p className="mt-2 text-sm opacity-70">Note: {submission.review_note}</p>}
      {rejecting && (
        <div className="mt-3 grid gap-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why? (shown to the author)" rows={2} />
          <div>
            <Button size="sm" variant="destructive" onClick={() => decide("rejected")} disabled={pending}>
              {pending ? "Rejecting…" : "Confirm reject"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// Client-rendered, not SSR — this app has no server session (only
// client-side Firebase Auth), so "editors only" can't actually be enforced
// by the page itself; the real boundary is GET /api/publications/[pubId]/submissions
// re-checking editor_uids server-side against the verified token (see that
// route's own comment). Same shape as /following and /library: fetch on
// mount, gated by useAuth().
export default function SubmissionsQueuePage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined);
  const [submissions, setSubmissions] = useState<PublicationSubmission[] | null>(null);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    getDoc(doc(db, "publications", slug))
      .then((snap) => setPublication(snap.exists() ? (snap.data() as Publication) : null))
      .catch(() => setPublication(null));
  }, [slug]);

  const load = () => {
    getSubmissions(slug)
      .then(({ submissions }) => setSubmissions(submissions))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 403) setForbidden(true);
        else toast.error("Couldn't load submissions");
      });
  };

  useEffect(() => {
    if (!user) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, slug]);

  if (loading || publication === undefined) return null;

  if (!publication) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Publication not found</h1>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to review submissions</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Editors only</h1>
        <p className="mt-2 opacity-70">Only an editor of {publication.name} can review its submissions.</p>
      </div>
    );
  }

  const pending = submissions?.filter((s) => s.status === "pending") ?? [];
  const decided = submissions?.filter((s) => s.status !== "pending") ?? [];

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <p className="text-sm opacity-60">
        <Link href={`/publication/${slug}`} className="hover:opacity-100">
          {publication.name}
        </Link>
      </p>
      <h1 className="font-serif text-2xl font-bold">Submissions</h1>

      {submissions === null && <p className="mt-8 text-sm opacity-60">Loading…</p>}

      {submissions !== null && (
        <>
          <h2 className="mt-8 text-sm font-semibold opacity-60">{pending.length > 0 ? `Pending (${pending.length})` : "Pending"}</h2>
          {pending.length === 0 && <p className="mt-3 text-sm opacity-50">Nothing waiting on review.</p>}
          <div className="mt-2">
            {pending.map((s) => (
              <SubmissionRow key={s.post_slug} pubId={slug} submission={s} onDecided={load} />
            ))}
          </div>

          {decided.length > 0 && (
            <>
              <h2 className="mt-10 text-sm font-semibold opacity-60">History</h2>
              <div className="mt-2">
                {decided.map((s) => (
                  <SubmissionRow key={s.post_slug} pubId={slug} submission={s} onDecided={load} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
