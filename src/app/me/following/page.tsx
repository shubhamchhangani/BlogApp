"use client";

import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { useGetMyAuthorProfileQuery } from "@/lib/api/blog-api";
import { UserList } from "@/app/author/[slug]/user-lists";

// Same shape as /me/followers/page.tsx — see that file's comment.
export default function MyFollowingPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const { data, isLoading } = useGetMyAuthorProfileQuery(undefined, { skip: !user });
  const profile = data?.profile ?? null;
  const loaded = !isLoading;

  if (loading) return null;

  if (!user) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to see who you follow</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  if (!loaded) return null;

  if (!profile) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">Set up your profile first</h1>
        <p className="mt-2 opacity-70">You need a publishing profile to follow authors and Publications.</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Following</h1>
      <div className="mt-6">
        <UserList authorSlug={profile.slug} profileOwnerUid={profile.uid} type="following" />
      </div>
    </div>
  );
}
