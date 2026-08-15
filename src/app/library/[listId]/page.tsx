"use client";

import { doc, getDoc } from "firebase/firestore";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BookMarked } from "lucide-react";

import { PostCard } from "@/components/post-card";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import { addItemToList, deleteList, getListById, isItemInList, listItemSlugs, removeItemFromList, updateList } from "@/lib/reading-lists";
import type { BlogPost, ReadingList } from "@/lib/types";

// A URL like https://brightanalyst.blog/some-post-slug or a bare slug both
// resolve the same way — accepts whatever's easiest to paste.
function extractSlug(input: string): string {
  const trimmed = input.trim();
  try {
    const url = new URL(trimmed);
    return url.pathname.replace(/^\/+|\/+$/g, "");
  } catch {
    return trimmed.replace(/^\/+|\/+$/g, "");
  }
}

// The public/shareable half of the named-lists design
// (docs/02-database-design-doc.md §8: "a public list is viewable at
// /library/lists/[listId] by anyone with the link" — adapted to
// /library/[listId], see reading-lists.ts's getListById for why). Works for
// ANY visitor, signed in or not — resolves the list by id alone via a
// collectionGroup query, then firestore.rules' own is_private/owner_uid
// check is what actually determines whether getListById even returns data
// (a private list a non-owner queries for comes back as "not found," not a
// permission error, since the query itself is simply unauthorized to see
// that document at all — this page can't tell those two cases apart, and
// doesn't need to).
export default function LibraryListPage() {
  const { listId } = useParams<{ listId: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const confirm = useConfirm();
  const [list, setList] = useState<ReadingList | null | undefined>(undefined);
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [addSlugInput, setAddSlugInput] = useState("");
  const [addingPost, setAddingPost] = useState(false);

  const load = () => {
    getListById(listId, user?.uid ?? null)
      .then(async (found) => {
        setList(found);
        if (!found) {
          setPosts([]);
          return;
        }
        setNameDraft(found.name);
        const slugs = await listItemSlugs(found);
        const resolved = await Promise.all(slugs.map((slug) => getDoc(doc(db, "blog_posts", slug))));
        setPosts(
          resolved
            .filter((snap) => snap.exists() && snap.data()?.status === "published")
            .map((snap) => snap.data() as BlogPost),
        );
      })
      .catch(() => {
        setList(null);
        setPosts([]);
      });
  };

  useEffect(() => {
    // Wait for auth to resolve before the first load — otherwise a private
    // list's own owner would race in with viewerUid still null on the
    // very first attempt and incorrectly get "not found."
    if (authLoading) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listId, authLoading, user]);

  if (authLoading || list === undefined || posts === null) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <Skeleton className="h-8 w-64" />
        <div className="mt-8 grid gap-6">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">List not found</h1>
        <p className="mt-2 opacity-70">It may be private, or the link may be wrong.</p>
      </div>
    );
  }

  const isOwner = !!user && user.uid === list.owner_uid;

  const saveName = async () => {
    if (!nameDraft.trim() || nameDraft === list.name) {
      setRenaming(false);
      return;
    }
    try {
      await updateList(list.owner_uid, list.list_id, { name: nameDraft.trim() });
      setList({ ...list, name: nameDraft.trim() });
      setRenaming(false);
    } catch {
      toast.error("Couldn't rename that list — try again");
    }
  };

  const togglePrivacy = async () => {
    try {
      await updateList(list.owner_uid, list.list_id, { is_private: !list.is_private });
      setList({ ...list, is_private: !list.is_private });
      toast.success(list.is_private ? "List is now public — shareable via this link" : "List is now private");
    } catch {
      toast.error("Couldn't update that — try again");
    }
  };

  const handleDeleteList = async () => {
    const ok = await confirm({
      title: `Delete "${list.name}"?`,
      description: "This removes the list and everything saved in it. The posts themselves aren't affected.",
      confirmLabel: "Delete",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await deleteList(list.owner_uid, list.list_id);
      toast.success("List deleted");
      router.push("/library");
    } catch {
      toast.error("Couldn't delete that list — try again");
    }
  };

  // This list's own page is currently the ONLY way to add a post to a
  // NON-default list — BookmarkButton (the one-click icon on articles)
  // always saves to the reader's default "Reading list" only. A "which
  // list?" picker on BookmarkButton itself is a real, separate UX
  // improvement left for later; pasting a slug/URL here is the minimal
  // functional path to a genuinely usable multi-list feature in the
  // meantime — without it, every list but the default would be permanently
  // empty.
  const addPost = async () => {
    const slug = extractSlug(addSlugInput);
    if (!slug) return;
    setAddingPost(true);
    try {
      const snap = await getDoc(doc(db, "blog_posts", slug));
      if (!snap.exists() || snap.data()?.status !== "published") {
        toast.error("Couldn't find a published post at that link");
        return;
      }
      const post = snap.data() as BlogPost;
      if (await isItemInList(list.owner_uid, list.list_id, slug)) {
        toast.error("Already in this list");
        return;
      }
      await addItemToList(list.owner_uid, list.list_id, slug, list.is_private);
      setPosts((prev) => [post, ...(prev ?? [])]);
      setAddSlugInput("");
      toast.success("Added");
    } catch {
      toast.error("Couldn't add that — try again");
    } finally {
      setAddingPost(false);
    }
  };

  const removeItem = async (slug: string) => {
    try {
      await removeItemFromList(list.owner_uid, list.list_id, slug);
      setPosts((prev) => prev?.filter((p) => p.slug !== slug) ?? null);
    } catch {
      toast.error("Couldn't remove that — try again");
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {renaming ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={saveName}
                onKeyDown={(e) => e.key === "Enter" && saveName()}
                className="rounded-md border border-border bg-transparent px-2 py-1 font-serif text-2xl font-bold"
              />
            </div>
          ) : (
            <h1
              className={`font-serif text-2xl font-bold ${isOwner ? "cursor-pointer hover:opacity-80" : ""}`}
              onClick={() => isOwner && setRenaming(true)}
            >
              {list.name}
            </h1>
          )}
          {list.description && <p className="mt-1 opacity-70">{list.description}</p>}
          <p className="mt-2 text-xs opacity-50">{list.is_private ? "Private" : "Public — anyone with this link can view it"}</p>
        </div>
        {isOwner && (
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" variant="outline" onClick={togglePrivacy}>
              {list.is_private ? "Make public" : "Make private"}
            </Button>
            <Button size="sm" variant="outline" onClick={handleDeleteList}>
              Delete list
            </Button>
          </div>
        )}
      </div>

      {isOwner && (
        <div className="mt-6 flex gap-2">
          <Input
            value={addSlugInput}
            onChange={(e) => setAddSlugInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addPost()}
            placeholder="Paste a post link or slug to add it here"
          />
          <Button variant="outline" onClick={addPost} disabled={addingPost || !addSlugInput.trim()}>
            {addingPost ? "Adding…" : "Add"}
          </Button>
        </div>
      )}

      {posts.length === 0 && (
        <Empty className="mt-10 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookMarked />
            </EmptyMedia>
            <EmptyTitle>Nothing saved here yet</EmptyTitle>
            <EmptyDescription>
              {isOwner ? "Add a post above, or bookmark one from its article page." : "The owner hasn't added anything here yet."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <div className="mt-8 divide-y divide-border">
        {posts.map((post) => (
          <div key={post.slug} className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <PostCard post={post} />
            </div>
            {isOwner && (
              <Button size="sm" variant="ghost" className="mt-6 shrink-0" onClick={() => removeItem(post.slug)}>
                Remove
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
