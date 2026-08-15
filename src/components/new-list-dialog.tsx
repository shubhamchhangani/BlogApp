"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createList } from "@/lib/reading-lists";
import type { ReadingList } from "@/lib/types";

// Self-contained trigger, same reasoning as SubmitToPublicationDialog — not
// opened from inside a DropdownMenuItem, so no close/open race to dodge.
export function NewListDialog({ uid, onCreated }: { uid: string; onCreated: (list: ReadingList) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const submit = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      // New lists start private, same default as the auto-created "Reading
      // list" — a reader explicitly opts a list into being public later via
      // the list's own detail page, not at creation time.
      const list = await createList(uid, name.trim(), description.trim() || null, true);
      toast.success("List created");
      onCreated(list);
      setOpen(false);
      setName("");
      setDescription("");
    } catch {
      toast.error("Couldn't create that list — try again");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm">New list</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New reading list</DialogTitle>
          <DialogDescription>Starts private — you can make it shareable from the list&apos;s own page.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="list-name">Name</Label>
            <Input id="list-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Earnings season reads" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="list-description">Description (optional)</Label>
            <Textarea id="list-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancel</Button>} />
          <Button onClick={submit} disabled={creating || !name.trim()}>
            {creating ? "Creating…" : "Create list"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
