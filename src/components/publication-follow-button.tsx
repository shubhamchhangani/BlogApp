"use client";

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";

/** Follow/unfollow a Publication — a DIRECT client write to the reader's own
 * blog_authors/{uid}/following/{pubId}, with followee_type: "publication".
 *
 * Exactly the same shape as FollowButton (author-follow) and
 * TopicFollowButton (topic-follow): self-scoped, no free-text content,
 * nothing a route handler would add value sanitizing
 * (docs/02-database-design-doc.md §7). The mirror into the publication's
 * publications/{pubId}/followers/ subcollection and the
 * publications/{pubId}.follower_count denormalized counter are both
 * Cloud-Function-only (blogFollowMirror's new publication branch) — this
 * component never touches either directly. */
export function PublicationFollowButton({ pubId }: { pubId: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  // null = not yet known (still checking Firestore, or signed out) —
  // deliberately distinct from `false` so the button doesn't flash "Follow"
  // then "Following" on every load. Same pattern as FollowButton.
  const [following, setFollowing] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    // .catch() matters here — same reasoning as follow-button.tsx's identical
    // fix (an unhandled rejection otherwise surfaces as an uncaught "Missing or
    // insufficient permissions" in the Next.js dev overlay).
    getDoc(doc(db, "blog_authors", user.uid, "following", pubId))
      .then((snap) => setFollowing(snap.exists()))
      .catch(() => setFollowing(false));
  }, [user, pubId]);

  const handleClick = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setPending(true);
    const ref = doc(db, "blog_authors", user.uid, "following", pubId);
    try {
      if (following) {
        await deleteDoc(ref);
        setFollowing(false);
      } else {
        await setDoc(ref, { followee_type: "publication", created_at: serverTimestamp() });
        setFollowing(true);
      }
    } finally {
      setPending(false);
    }
  };

  // Same reasoning as FollowButton: `following === null` only means "still
  // loading" while actually signed in — must stay clickable when signed out
  // so handleClick's openAuthModal() path is reachable at all.
  const stillLoadingFollowState = !!user && following === null;

  return (
    <Button size="sm" variant={following ? "outline" : "default"} onClick={handleClick} disabled={pending || stillLoadingFollowState}>
      {following ? "Following" : "Follow"}
    </Button>
  );
}
