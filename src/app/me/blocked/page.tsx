"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { useAuthModal } from "@/components/auth-modal";
import { SizedImage } from "@/components/sized-image";
import { useAuth } from "@/lib/auth-context";
import { unblockUser } from "@/lib/blocks";

interface BlockedItem {
  uid: string;
  slug: string;
  display_name: string;
  title: string | null;
  photo_url: string | null;
}

export default function BlockedAccountsPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const [items, setItems] = useState<BlockedItem[] | null>(null);

  useEffect(() => {
    if (!user) return;
    user
      .getIdToken()
      .then((token) => fetch("/api/authors/me/blocked", { headers: { Authorization: `Bearer ${token}` } }))
      .then((res) => res.json())
      .then((json: { items: BlockedItem[] }) => setItems(json.items))
      .catch(() => setItems([]));
  }, [user]);

  const unblock = async (item: BlockedItem) => {
    if (!user) return;
    try {
      await unblockUser(user.uid, item.uid);
      setItems((prev) => prev?.filter((i) => i.uid !== item.uid) ?? null);
      toast.success(`Unblocked ${item.display_name}`);
    } catch {
      toast.error("Couldn't unblock that account — try again");
    }
  };

  if (loading) return null;

  if (!user) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to manage blocked accounts</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Blocked accounts</h1>
      <p className="mt-2 opacity-70">They can&apos;t follow you or respond to your posts. They aren&apos;t notified either way.</p>

      {items === null && <div className="mt-8 h-24 animate-pulse rounded-md bg-muted/40" />}

      {items?.length === 0 && (
        <Empty className="mt-8 border-0 p-6">
          <EmptyTitle className="text-sm font-normal opacity-60">No blocked accounts</EmptyTitle>
          <EmptyDescription>Block someone from their profile&apos;s followers/following list.</EmptyDescription>
        </Empty>
      )}

      {items && items.length > 0 && (
        <div className="mt-6 divide-y divide-border">
          {items.map((item) => (
            <div key={item.uid} className="flex items-center justify-between gap-4 py-4">
              <Link href={`/author/${item.slug}`} className="group flex min-w-0 items-center gap-3">
                {item.photo_url ? (
                  <SizedImage src={item.photo_url} alt="" className="size-10 shrink-0 rounded-full" />
                ) : (
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                    <span className="text-sm font-semibold">{item.display_name.charAt(0).toUpperCase()}</span>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium group-hover:underline">{item.display_name}</p>
                  {item.title && <p className="truncate text-xs opacity-60">{item.title}</p>}
                </div>
              </Link>
              <Button size="sm" variant="outline" onClick={() => void unblock(item)}>
                Unblock
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
