"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, MoreVertical } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth-context";
import { FollowButton } from "@/components/follow-button";
import { SizedImage } from "@/components/sized-image";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { ApiError, removeFollower } from "@/lib/api-client";
import { blockUser } from "@/lib/blocks";

interface UserListItem {
  type?: "author" | "publication";
  uid: string;
  slug: string;
  display_name: string;
  title: string | null;
  photo_url: string | null;
}

interface ListResponse {
  private: boolean;
  items: UserListItem[];
}

// "Remove" (only on your OWN followers list, silent/one-directional — see
// api/authors/me/followers/[followerUid]/route.ts) and "Block" (available
// on any list you're signed in to view, since it's about YOUR relationship
// with that person regardless of whose list you found them on) — both
// added 2026-08-08, researched against Instagram/Twitter first. Neither
// applies to a `type === "publication"` row (you can't remove/block a
// Publication) or to your own row (can't remove/block yourself).
function UserRowMenu({
  item,
  isOwnFollowersList,
  onRemoved,
}: {
  item: UserListItem;
  isOwnFollowersList: boolean;
  onRemoved: () => void;
}) {
  const confirm = useConfirm();
  const { user } = useAuth();

  const remove = async () => {
    try {
      await removeFollower(item.uid);
      toast.success(`Removed ${item.display_name} from your followers`);
      onRemoved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't remove that follower");
    }
  };

  const block = async () => {
    if (!user) return;
    const ok = await confirm({
      title: `Block ${item.display_name}?`,
      description: "They'll stop following you (if they do), won't be able to follow you again, and won't be able to respond to your posts.",
      confirmLabel: "Block",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await blockUser(user.uid, item.uid);
      toast.success(`Blocked ${item.display_name}`);
      onRemoved();
    } catch {
      toast.error("Couldn't block that account — try again");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" aria-label={`More options for ${item.display_name}`} className="rounded-md p-1.5 opacity-60 hover:bg-muted hover:opacity-100">
            <MoreVertical className="size-4" />
          </button>
        }
      />
      <DropdownMenuContent align="end">
        {isOwnFollowersList && <DropdownMenuItem onClick={() => void remove()}>Remove follower</DropdownMenuItem>}
        <DropdownMenuItem onClick={() => void block()} className="text-destructive">
          Block
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function UserList({ authorSlug, profileOwnerUid, type }: { authorSlug: string; profileOwnerUid: string; type: "followers" | "following" }) {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // Bumped to force a re-fetch after a Remove/Block — simpler than
  // optimistically splicing the removed item out of local state, and this
  // list is never large enough (capped server-side) for a refetch to be
  // noticeably slow.
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (authLoading) return;

    let mounted = true;
    const fetchList = async () => {
      try {
        const headers: HeadersInit = {};
        if (user) {
          const token = await user.getIdToken();
          headers["Authorization"] = `Bearer ${token}`;
        }

        const res = await fetch(`/api/authors/${authorSlug}/${type}`, { headers });
        if (!res.ok) throw new Error("Failed to fetch");

        const json = await res.json() as ListResponse;
        if (mounted) {
          setData(json);
          setLoading(false);
        }
      } catch {
        if (mounted) {
          setError(true);
          setLoading(false);
        }
      }
    };

    void fetchList();

    return () => { mounted = false; };
  }, [authorSlug, type, user, authLoading, refreshKey]);

  if (loading || authLoading) {
    return (
      <div className="py-8 space-y-4 animate-pulse">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4">
            <div className="size-10 rounded-full bg-muted/40 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-32 bg-muted/40 rounded" />
              <div className="h-3 w-48 bg-muted/40 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error || !data) {
    return <p className="py-8 text-center text-sm text-destructive">Failed to load {type}.</p>;
  }

  if (data.private) {
    return (
      <div className="py-12 flex flex-col items-center justify-center text-center">
        <div className="size-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <Lock className="size-6 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-medium">This list is private</h3>
        <p className="mt-1 text-sm opacity-70">Only the author can see who they are {type === "followers" ? "followed by" : "following"}.</p>
      </div>
    );
  }

  if (data.items.length === 0) {
    return <p className="py-8 text-center opacity-70">No {type} yet.</p>;
  }

  const isOwnFollowersList = type === "followers" && user?.uid === profileOwnerUid;

  return (
    <div className="divide-y divide-border">
      {data.items.map((item) => (
        <div key={`${item.type || "author"}-${item.uid}`} className="flex items-center justify-between py-4 gap-4">
          <Link href={item.type === "publication" ? `/publication/${item.slug}` : `/author/${item.slug}`} className="flex items-center gap-3 min-w-0 group">
            {item.photo_url ? (
              <SizedImage src={item.photo_url} alt="" className="size-10 shrink-0 rounded-full" />
            ) : (
              <div className="size-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                <span className="text-sm font-semibold">{item.display_name.charAt(0).toUpperCase()}</span>
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium truncate group-hover:underline">{item.display_name}</p>
              {item.title && <p className="text-xs opacity-60 truncate">{item.title}</p>}
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            {item.type !== "publication" && <FollowButton authorUid={item.uid} />}
            {item.type !== "publication" && user && user.uid !== item.uid && (
              <UserRowMenu item={item} isOwnFollowersList={isOwnFollowersList} onRemoved={() => setRefreshKey((k) => k + 1)} />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
