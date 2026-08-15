"use client";

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";

/** Follow/unfollow a topic — a DIRECT client write to the reader's own
 * blog_authors/{uid}/topic_follows/{topicId}, same reasoning and shape as
 * FollowButton (docs/02-database-design-doc.md §11). blogTopicFollowCounter
 * maintains topics/{topicId}.follower_count; this component never touches
 * that directly. */
export function TopicFollowButton({ topicId }: { topicId: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    // .catch() matters here, not just style — see repost-button.tsx's
    // comment on the same pattern (an unhandled rejection otherwise
    // surfaces as an uncaught "Missing or insufficient permissions" in the
    // Next.js dev overlay).
    getDoc(doc(db, "blog_authors", user.uid, "topic_follows", topicId))
      .then((snap) => setFollowing(snap.exists()))
      .catch(() => setFollowing(false));
  }, [user, topicId]);

  const handleClick = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setPending(true);
    const ref = doc(db, "blog_authors", user.uid, "topic_follows", topicId);
    try {
      if (following) {
        await deleteDoc(ref);
        setFollowing(false);
      } else {
        await setDoc(ref, { created_at: serverTimestamp() });
        setFollowing(true);
      }
    } finally {
      setPending(false);
    }
  };

  // Same reasoning as FollowButton: `following === null` only means "still
  // loading" while actually signed in — must stay clickable when signed out
  // so this can trigger sign-in at all.
  const stillLoadingFollowState = !!user && following === null;

  return (
    <Button size="sm" variant={following ? "outline" : "default"} onClick={handleClick} disabled={pending || stillLoadingFollowState}>
      {following ? "Following" : "Follow"}
    </Button>
  );
}
