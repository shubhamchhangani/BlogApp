"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { useGetMyAuthorProfileQuery } from "@/lib/api/blog-api";

// "View profile" from the account menu — the literal gap reported this
// pass ("no direct page to see followers"): the destination
// (/author/[slug]) always existed, nothing in the app's nav pointed at
// YOUR OWN one. Can't be a plain server redirect() the way /me/settings's
// is (that one doesn't need to know who's asking — this one does, and this
// app has no server session/cookie to resolve identity from on a page
// request, only client-side Firebase Auth) — so this resolves the signed-in
// uid's slug client-side, then replaces the URL, same "no server session"
// constraint documented throughout this app.
export default function MyProfileRedirect() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const router = useRouter();
  const { data, isSuccess } = useGetMyAuthorProfileQuery(undefined, { skip: !user });

  useEffect(() => {
    if (!isSuccess) return;
    // No profile yet — nothing to view; send them where they'd set one up
    // rather than a 404 on /author/undefined.
    router.replace(data?.profile ? `/author/${data.profile.slug}` : "/settings?tab=publishing");
  }, [isSuccess, data, router]);

  if (loading) return null;

  if (!user) {
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to view your profile</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  return null;
}
