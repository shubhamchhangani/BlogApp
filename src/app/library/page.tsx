"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BookMarked } from "lucide-react";

import { NewListDialog } from "@/components/new-list-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { deleteList, listItemSlugs, listMyLists } from "@/lib/reading-lists";
import type { ReadingList } from "@/lib/types";

interface ListRow {
  list: ReadingList;
  itemCount: number;
}

// The full named-lists design (docs/02-database-design-doc.md §8), shipped
// 2026-08-08 — this page is now the index of ALL of a reader's lists (not a
// single flat bookmark feed, the v1 that shipped 2026-08-07). Client-
// rendered, same reasoning as /following: inherently a per-signed-in-reader
// view an ISR page can't serve.
export default function LibraryIndexPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const confirm = useConfirm();
  const [rows, setRows] = useState<ListRow[] | null>(null);

  const load = (uid: string) => {
    listMyLists(uid)
      .then(async (lists) => {
        const withCounts = await Promise.all(
          lists.map(async (list): Promise<ListRow> => ({ list, itemCount: (await listItemSlugs(list)).length })),
        );
        setRows(withCounts.sort((a, b) => a.list.name.localeCompare(b.list.name)));
      })
      .catch(() => setRows([]));
  };

  useEffect(() => {
    if (!user) return;
    load(user.uid);
  }, [user]);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to see your library</h1>
        <p className="mt-2 opacity-70">Posts you save show up here, organized into lists.</p>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  const handleDelete = async (row: ListRow) => {
    const ok = await confirm({
      title: `Delete "${row.list.name}"?`,
      description: `This removes the list and all ${row.itemCount} saved ${row.itemCount === 1 ? "post" : "posts"} in it. The posts themselves aren't affected.`,
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await deleteList(user.uid, row.list.list_id);
      toast.success("List deleted");
      load(user.uid);
    } catch {
      toast.error("Couldn't delete that list — try again");
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold">Your library</h1>
          <p className="mt-2 opacity-70">Posts you&apos;ve saved, organized into lists.</p>
        </div>
        <NewListDialog uid={user.uid} onCreated={() => load(user.uid)} />
      </div>

      {rows === null && (
        <div className="mt-8 grid gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-md" />
          ))}
        </div>
      )}

      {rows?.length === 0 && (
        <Empty className="mt-10 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookMarked />
            </EmptyMedia>
            <EmptyTitle>Nothing saved yet</EmptyTitle>
            <EmptyDescription>Bookmark a post from its article page, or create a list to organize your reading.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <div className="mt-8 grid gap-3">
        {rows?.map((row) => (
          <div key={row.list.list_id} className="flex items-center justify-between gap-3 rounded-md border border-border px-4 py-3">
            <Link href={`/library/${row.list.list_id}`} className="min-w-0 flex-1">
              <p className="truncate font-medium hover:text-primary">{row.list.name}</p>
              <p className="mt-0.5 text-xs opacity-50">
                {row.itemCount} {row.itemCount === 1 ? "post" : "posts"} · {row.list.is_private ? "Private" : "Public"}
              </p>
            </Link>
            <Button size="sm" variant="outline" onClick={() => handleDelete(row)}>
              Delete
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
