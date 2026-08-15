"use client";

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Repeat2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";

/** Repost/un-repost — a DIRECT client write to the reader's own
 * blog_authors/{uid}/reposts/{slug}, same self-scoped-no-free-text-content
 * reasoning as claps/follows (see Repost in types.ts — this schema didn't
 * exist in the original design doc at all, designed alongside this
 * component). Deliberately NOT wired into any follower's feed — reposting
 * only ever affects the reposter's own /author/[slug] profile today; see
 * docs/04-backlog.md for why that's a scoped-out decision, not an
 * oversight. */
export function RepostButton({ slug }: { slug: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [reposted, setReposted] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    // .catch() matters here, not just style — an unhandled rejection (e.g. a
    // request that lands before the fresh ID token propagates) otherwise
    // surfaces as an uncaught "Missing or insufficient permissions" in the
    // Next.js dev overlay instead of silently leaving the button in its
    // loading state, same class of bug as OnboardingGate's fix.
    getDoc(doc(db, "blog_authors", user.uid, "reposts", slug))
      .then((snap) => setReposted(snap.exists()))
      .catch(() => setReposted(false));
  }, [user, slug]);

  const handleClick = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setPending(true);
    const ref = doc(db, "blog_authors", user.uid, "reposts", slug);
    try {
      if (reposted) {
        await deleteDoc(ref);
        setReposted(false);
      } else {
        await setDoc(ref, { reposted_at: serverTimestamp() });
        setReposted(true);
        toast.success("Reposted to your profile");
      }
    } catch {
      toast.error("Couldn't update that — try again");
    } finally {
      setPending(false);
    }
  };

  // Same reasoning as FollowButton/TopicFollowButton: `reposted === null`
  // only means "still loading" while actually signed in — must stay
  // clickable when signed out so this can trigger sign-in at all.
  const stillLoading = !!user && reposted === null;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={reposted ? "secondary" : "ghost"}
            size="icon"
            aria-label={reposted ? "Remove repost" : "Repost"}
            onClick={handleClick}
            disabled={pending || stillLoading}
          >
            <Repeat2 className="size-4.5" />
          </Button>
        }
      />
      <TooltipContent>{reposted ? "Reposted — click to remove" : "Repost to your profile"}</TooltipContent>
    </Tooltip>
  );
}
