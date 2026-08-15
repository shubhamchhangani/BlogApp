"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { deletePost } from "@/lib/api-client";

// Was a self-contained <AlertDialog> + <AlertDialogTrigger> — refactored
// onto the app-wide useConfirm() (confirm-dialog.tsx) as the first real
// consolidation of that pattern, per the request to actually use the new
// reusable popup system somewhere concrete, not just build it. Behavior is
// unchanged; this is strictly less code for the same result.
export function DeletePostDialog({ slug, onDeleted }: { slug: string; onDeleted: () => void }) {
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);

  const handleClick = async () => {
    const ok = await confirm({
      title: "Remove this post?",
      description:
        "It will no longer appear anywhere on the blog. The link stays reserved so it doesn't break for anyone who bookmarked it — visitors will see a \"removed\" notice instead of your content.",
      confirmLabel: "Remove",
      variant: "destructive",
    });
    if (!ok) return;

    setDeleting(true);
    try {
      await deletePost(slug);
      toast.success("Post removed");
      onDeleted();
    } catch {
      toast.error("Couldn't remove the post — try again");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Button variant="destructive" size="sm" onClick={handleClick} disabled={deleting}>
      {deleting ? "Removing…" : "Delete"}
    </Button>
  );
}
