"use client";

import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import type { ReportTargetType } from "@/lib/types";

const REASONS = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment or abuse" },
  { value: "misinformation", label: "Misinformation" },
  { value: "impersonation", label: "Impersonation" },
  { value: "other", label: "Something else" },
];

/** Create-only, direct client write to reports/{reportId} — same reasoning
 * as claps/highlights/mutes: firestore.rules already enforces
 * reporter_uid == the caller's own verified uid and status == 'pending' at
 * write time, so there's nothing a route handler would add here (no
 * free-text sanitization needed for an internal-team-only moderation
 * queue, unlike a public-facing response body). No read-back, no
 * confirmation UI beyond a toast — the reporter never sees their own
 * report again (docs/02-database-design-doc.md §10: read/update/delete are
 * all `if false` for every client).
 *
 * Externally controlled (open/onOpenChange), not a self-contained
 * trigger — every call site so far opens this from inside a DropdownMenu
 * item, and nesting a DialogTrigger inside a DropdownMenuItem risks a
 * close/open race between the two overlays (the menu's own
 * close-on-select behavior firing at the same moment the dialog tries to
 * open). Lifting the open state to the caller sidesteps that entirely —
 * same reasoning the app's useConfirm()/ConfirmProvider pattern already
 * uses for imperative dialogs. */
export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetPath,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetPath: string;
}) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [reason, setReason] = useState("spam");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, "reports"), {
        reporter_uid: user.uid,
        target_type: targetType,
        target_path: targetPath,
        reason,
        note: note.trim() || null,
        status: "pending",
        created_at: serverTimestamp(),
        reviewed_by_uid: null,
        reviewed_at: null,
      });
      toast.success("Report submitted — thanks for flagging this.");
      onOpenChange(false);
      setNote("");
    } catch {
      toast.error("Couldn't submit that report — try again");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {targetType === "post" ? "post" : "response"}</DialogTitle>
          <DialogDescription>Flag this for the moderation team — they&apos;ll review it, you won&apos;t get a reply here.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Select value={reason} onValueChange={(value) => setReason(value ?? "spam")}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REASONS.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Additional context (optional)" rows={3} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancel</Button>} />
          <Button onClick={submit} disabled={submitting}>
            {submitting ? "Submitting…" : "Submit report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
