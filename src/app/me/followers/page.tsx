"use client";

import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { useGetMyAuthorProfileQuery } from "@/lib/api/blog-api";
import { UserList } from "@/app/author/[slug]/user-lists";

// A real, discoverable path to "see who follows me" — the literal gap
// reported this pass: the feature (UserList, /author/[slug]?tab=followers)
// already existed, but nothing in the app's navigation pointed at YOUR OWN
// version of it. Thin wrapper: resolve the signed-in user's own profile,
// then reuse UserList exactly as the public /author/[slug] page does —
// same component, same Remove/Block actions (correctly gated there on
// `profileOwnerUid === viewer`, which is always true here).
export default function MyFollowersPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const { data, isLoading } = useGetMyAuthorProfileQuery(undefined, { skip: !user });
  const profile = data?.profile ?? null;
  const loaded = !isLoading;

  if (loading) return null;

  if (!user) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to see your followers</h1>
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
        <p className="mt-2 opacity-70">You need a publishing profile before anyone can follow you.</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Your followers</h1>
      <div className="mt-6">
        <UserList authorSlug={profile.slug} profileOwnerUid={profile.uid} type="followers" />
      </div>
    </div>
  );
}
