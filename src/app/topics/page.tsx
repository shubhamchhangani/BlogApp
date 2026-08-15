import type { Metadata } from "next";
import Link from "next/link";

import { TopicFollowButton } from "@/components/topic-follow-button";
import { listTopics } from "@/lib/blog-data";
import { TOPIC_CATEGORIES } from "@/lib/topics";

export const revalidate = 300; // topics themselves change rarely — a curated, admin-seeded list, not user content

export const metadata: Metadata = {
  title: "Topics",
  description: "Browse and follow financial topics — strategy, vehicle, goal, macro lens, and advisor-specific coverage.",
};

export default async function TopicsIndexPage() {
  const topics = await listTopics();
  const byCategory = new Map(TOPIC_CATEGORIES.map((c) => [c, topics.filter((t) => t.category === c)]));

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="font-serif text-2xl font-bold">Topics</h1>
      <p className="mt-2 opacity-70">Follow a topic to bring more of that coverage into your feed.</p>

      <div className="mt-10 grid gap-8">
        {TOPIC_CATEGORIES.map((category) => {
          const topicsInCategory = byCategory.get(category) ?? [];
          if (topicsInCategory.length === 0) return null;
          return (
            <div key={category}>
              <h2 className="text-sm font-semibold opacity-60">{category}</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {topicsInCategory.map((topic) => (
                  <div key={topic.topic_id} className="flex items-center justify-between gap-3 rounded-md border border-border px-4 py-3">
                    <div className="min-w-0 truncate">
                      <Link href={`/topics/${topic.topic_id}`} className="block truncate font-medium hover:text-primary">
                        {topic.name}
                      </Link>
                      {typeof topic.follower_count === "number" && topic.follower_count > 0 && (
                        <p className="mt-0.5 truncate text-xs opacity-50">
                          {topic.follower_count} {topic.follower_count === 1 ? "follower" : "followers"}
                        </p>
                      )}
                    </div>
                    <TopicFollowButton topicId={topic.topic_id} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
