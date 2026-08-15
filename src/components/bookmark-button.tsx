"use client";

import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { addItemToList, createList, ensureDefaultList, isItemInList, listMyLists, removeItemFromList } from "@/lib/reading-lists";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import type { ReadingList } from "@/lib/types";

interface ListRow {
  list: ReadingList;
  saved: boolean;
}

/** Bookmark — a dropdown of the reader's OWN lists (docs/04-backlog.md's
 * "which list?" picker), not just a single-list toggle. Fetched once on
 * mount (this component only ever renders once per article page), reused
 * for both the trigger icon's filled/outline state (saved to ANY list) and
 * the dropdown's per-list checkboxes. A quick "New list" row at the bottom
 * creates a list AND saves this post to it in one step, so starting a new
 * list never requires leaving the article. */
export function BookmarkButton({ slug }: { slug: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [rows, setRows] = useState<ListRow[] | null>(null);
  const [newListName, setNewListName] = useState("");
  const [creating, setCreating] = useState(false);

  // Not an `async` function — a plain `.then()` chain instead, deliberately:
  // eslint-plugin-react-hooks' set-state-in-effect rule flags ANY `async`
  // function called from an effect regardless of internal await points,
  // even though the actual setState calls here only ever happen after a
  // real async boundary. Matches the same `.then()/.catch()` style already
  // used throughout this codebase's other data-fetching effects (e.g.
  // repost-button.tsx, /library/page.tsx) for the identical reason.
  const load = (): Promise<void> => {
    if (!user) return Promise.resolve();
    return listMyLists(user.uid)
      .then((lists) => Promise.all(lists.map((list) => isItemInList(user.uid, list.list_id, slug).then((saved) => ({ list, saved })))))
      .then((withSaved) => setRows(withSaved.sort((a, b) => a.list.name.localeCompare(b.list.name))))
      .catch(() => setRows([]));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, slug]);

  if (!user) {
    return (
      <Button variant="ghost" size="icon" aria-label="Sign in to save" onClick={() => openAuthModal("signin")}>
        <Bookmark className="size-4.5" />
      </Button>
    );
  }

  const anySaved = rows?.some((r) => r.saved) ?? false;
  const stillLoading = rows === null;

  const toggle = async (row: ListRow) => {
    try {
      if (row.saved) {
        await removeItemFromList(user.uid, row.list.list_id, slug);
      } else {
        await addItemToList(user.uid, row.list.list_id, slug, row.list.is_private);
      }
      setRows((prev) => prev?.map((r) => (r.list.list_id === row.list.list_id ? { ...r, saved: !r.saved } : r)) ?? null);
    } catch {
      toast.error("Couldn't update that — try again");
    }
  };

  // If the reader has no lists yet at all, one quick click still needs to
  // "just work" the way the old single-list BookmarkButton did — creates
  // (or finds) the default "Reading list" and saves to it, no dropdown
  // interaction required.
  const quickSave = async () => {
    setCreating(true);
    try {
      const list = await ensureDefaultList(user.uid);
      await addItemToList(user.uid, list.list_id, slug, list.is_private);
      toast.success("Saved to your library");
      await load();
    } catch {
      toast.error("Couldn't save — try again");
    } finally {
      setCreating(false);
    }
  };

  const addNewList = async () => {
    if (!newListName.trim()) return;
    setCreating(true);
    try {
      const list = await createList(user.uid, newListName.trim(), null, true);
      await addItemToList(user.uid, list.list_id, slug, list.is_private);
      setNewListName("");
      toast.success(`Saved to "${list.name}"`);
      await load();
    } catch {
      toast.error("Couldn't create that list — try again");
    } finally {
      setCreating(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={anySaved ? "secondary" : "ghost"}
            size="icon"
            aria-label={anySaved ? "Saved — manage lists" : "Save to a list"}
            disabled={stillLoading}
          >
            {anySaved ? <BookmarkCheck className="size-4.5" /> : <Bookmark className="size-4.5" />}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-64">
        {rows?.length === 0 ? (
          <div className="p-2">
            <Button size="sm" className="w-full" onClick={quickSave} disabled={creating}>
              {creating ? "Saving…" : "Save to your library"}
            </Button>
          </div>
        ) : (
          <>
            {/* DropdownMenuLabel wraps Base UI's Menu.GroupLabel, which
                needs a Menu.Group ancestor for its context — omitting this
                wrapper crashes the whole popup on open ("MenuGroupContext is
                missing"), caught live via Playwright, not assumed. */}
            <DropdownMenuGroup>
              <DropdownMenuLabel>Save to…</DropdownMenuLabel>
              {rows?.map((row) => (
                <DropdownMenuCheckboxItem
                  key={row.list.list_id}
                  checked={row.saved}
                  onCheckedChange={() => void toggle(row)}
                  onSelect={(e) => e.preventDefault()}
                >
                  {row.list.name}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <div className="flex items-center gap-1.5 p-1.5">
          <Input
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void addNewList()}
            placeholder="New list…"
            className="h-7 text-sm"
          />
          <Button size="icon-sm" variant="outline" onClick={addNewList} disabled={creating || !newListName.trim()} aria-label="Create list">
            <Plus className="size-3.5" />
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
