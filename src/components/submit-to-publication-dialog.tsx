"use client";

import { collection, getDocs, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, submitToPublication } from "@/lib/api-client";
import { db } from "@/lib/firebase-client";
import type { Publication } from "@/lib/types";

// Self-contained trigger (unlike ReportDialog) is fine here — this isn't
// opened from inside a DropdownMenuItem, so there's no close/open race to
// dodge. Publications list is fetched directly via the client SDK
// (`publications/{pubId}` is `allow read: if true`, unconditional — no
// structural-provability issue with the `where("status","==","active")`
// query the way a field-dependent rule would have), lazily on first open.
export function SubmitToPublicationDialog({ slug, onSubmitted }: { slug: string; onSubmitted?: () => void }) {
  const [open, setOpen] = useState(false);
  const [publications, setPublications] = useState<Publication[] | null>(null);
  // "" (not null) — must stay string-typed for the whole component
  // lifetime, same reasoning as ReportDialog's `reason` state: Select
  // decides controlled-vs-uncontrolled from whether the FIRST render's
  // value is undefined, and switching between the two later throws a React
  // warning.
  const [selected, setSelected] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || publications !== null) return;
    getDocs(query(collection(db, "publications"), where("status", "==", "active")))
      .then((snap) => setPublications(snap.docs.map((d) => d.data() as Publication)))
      .catch(() => setPublications([]));
  }, [open, publications]);

  const submit = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await submitToPublication(selected, slug);
      toast.success("Submitted for review");
      setOpen(false);
      onSubmitted?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't submit — try again");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm">Submit to Publication</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Submit to a Publication</DialogTitle>
          <DialogDescription>An editor will review it — if approved, it&apos;ll carry that Publication&apos;s byline.</DialogDescription>
        </DialogHeader>
        {publications === null && <p className="text-sm opacity-60">Loading…</p>}
        {publications?.length === 0 && <p className="text-sm opacity-60">No Publications are accepting submissions yet.</p>}
        {publications && publications.length > 0 && (
          <Select value={selected} onValueChange={(value) => setSelected(value ?? "")}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Choose a Publication" />
            </SelectTrigger>
            <SelectContent>
              {publications.map((pub) => (
                <SelectItem key={pub.pub_id} value={pub.pub_id}>
                  {pub.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancel</Button>} />
          <Button onClick={submit} disabled={submitting || !selected}>
            {submitting ? "Submitting…" : "Submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
