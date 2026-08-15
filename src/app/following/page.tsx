import type { Metadata } from "next";

import { WhoToFollow } from "@/components/who-to-follow";
import { FollowingFeed } from "./following-feed";

export const metadata: Metadata = {
  title: "Following",
  description: "New posts from authors, topics, and Publications you follow.",
};

export default function FollowingPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-col md:flex-row gap-12 lg:gap-16">
        {/* Main Feed Column */}
        <div className="flex-1 min-w-0 max-w-2xl">
          <FollowingFeed />
          
          <div className="mt-6 md:hidden">
            <WhoToFollow />
          </div>
        </div>

        {/* Right Rail */}
        <div className="hidden md:block md:w-72 lg:w-80 shrink-0">
          <div className="sticky top-24 space-y-8">
            <WhoToFollow />
          </div>
        </div>
      </div>
    </div>
  );
}
