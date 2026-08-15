"use client";

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";

/** Follow/unfollow an author — a DIRECT client write to the reader's own
 * blog_authors/{uid}/following/{authorUid}, same reasoning as ClapButton:
 * self-scoped, no free-text content, nothing a route handler would add
 * value sanitizing (docs/02-database-design-doc.md §7). The mirror into the
 * followee's followers/ subcollection, the follower_count/following_count
 * denormalized counters, and any personalized-feed fan-out are all
 * Cloud-Function-only (blogFollowMirror/blogFeedFanout in
 * analyst-client-v20-standalone/functions) — this component never touches
 * any of that, only its own following/ doc. */
export function FollowButton({ authorUid }: { authorUid: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  // null = not yet known (still checking, or signed out) — deliberately
  // distinct from `false` so the button doesn't flash "Follow" then
  // "Following" on every load.
  const [following, setFollowing] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user || user.uid === authorUid) return;
    // .catch() matters here, not just style — same reasoning as
    // repost-button.tsx's identical fix (an unhandled rejection otherwise
    // surfaces as an uncaught "Missing or insufficient permissions" in the
    // Next.js dev overlay).
    getDoc(doc(db, "blog_authors", user.uid, "following", authorUid))
      .then((snap) => setFollowing(snap.exists()))
      .catch(() => setFollowing(false));
  }, [user, authorUid]);

  // Can't follow yourself — the firestore.rules `followeeUid != uid` check
  // is the real enforcement; this just avoids rendering a button that would
  // always fail.
  if (user?.uid === authorUid) return null;

  const handleClick = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setPending(true);
    const ref = doc(db, "blog_authors", user.uid, "following", authorUid);
    try {
      if (following) {
        await deleteDoc(ref);
        setFollowing(false);
      } else {
        await setDoc(ref, { followee_type: "author", created_at: serverTimestamp() });
        setFollowing(true);
      }
    } finally {
      setPending(false);
    }
  };

  // `following === null` only means "still disabled" while SIGNED IN and the
  // initial getDoc() hasn't resolved yet — a signed-OUT visitor stays null
  // forever (the effect above never runs without a user), and the button
  // must stay clickable for them so handleClick's openAuthModal() path
  // is reachable at all. Confirmed live: without the `!!user` check here,
  // the button renders permanently disabled for every signed-out visitor.
  const stillLoadingFollowState = !!user && following === null;

  return (
    <Button size="sm" variant={following ? "outline" : "default"} onClick={handleClick} disabled={pending || stillLoadingFollowState}>
      {following ? "Following" : "Follow"}
    </Button>
  );
}
