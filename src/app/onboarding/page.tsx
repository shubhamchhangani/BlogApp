"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { TopicFollowButton } from "@/components/topic-follow-button";
import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { markOnboardingComplete } from "@/lib/onboarding";
import { TOPIC_CATEGORIES, TOPICS } from "@/lib/topics";

// First-login topic picker — docs/01-frontend-design-doc.md's route table
// ("drives /following and recommendations from day one"). Uses the static
// TOPICS list directly (not listTopics()'s Firestore fetch) since this is a
// fully client-rendered picker with no need for live follower_count display
// — see src/lib/onboarding.ts for why "have they been onboarded" is tracked
// in its own dedicated collection rather than as a blog_authors field, the
// schema's original sketch.
export default function OnboardingPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const router = useRouter();
  const [finishing, setFinishing] = useState(false);

  const finish = async () => {
    if (!user) return;
    setFinishing(true);
    try {
      await markOnboardingComplete(user.uid);
    } finally {
      // /following, not /latest — now that topic-follows genuinely feed
      // into it (see docs/04-backlog.md), this is a real, meaningful
      // reflection of what was just picked, not just the generic feed.
      router.push("/following");
    }
  };

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to personalize your feed</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="font-serif text-2xl font-bold">What are you interested in?</h1>
      <p className="mt-2 opacity-70">
        Follow a few topics to shape what you see — you can always change these later from{" "}
        <span className="font-medium">Topics</span> in the header.
      </p>

      <div className="mt-8 grid gap-6">
        {TOPIC_CATEGORIES.map((category) => {
          const topicsInCategory = TOPICS.filter((t) => t.category === category);
          return (
            <div key={category}>
              <p className="text-xs font-medium opacity-50">{category}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {topicsInCategory.map((topic) => (
                  <div key={topic.topic_id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                    <span className="text-sm">{topic.name}</span>
                    <TopicFollowButton topicId={topic.topic_id} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-10 flex items-center gap-3">
        <Button onClick={finish} disabled={finishing}>
          Continue to your feed
        </Button>
        <Button variant="ghost" onClick={finish} disabled={finishing}>
          Skip for now
        </Button>
      </div>
    </div>
  );
}
