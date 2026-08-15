import type { BlogPost } from "@/lib/types";

// Hacker News uses gravity 1.8; deliberately gentler here (1.5) since
// financial analysis has a longer relevant half-life than tech-news items —
// a good ticker deep-dive shouldn't fall off Trending in a day the way an HN
// link does. log10(view_count) (Reddit's approach) gives diminishing
// returns per additional view rather than letting raw view count dominate
// over genuinely fresher posts.
const GRAVITY = 1.5;

export function hotScore(post: BlogPost, now: number = Date.now()): number {
  const ageHours = Math.max(0, (now - new Date(post.published_at).getTime()) / 3_600_000);
  const views = post.view_count ?? 0;
  return Math.log10(views + 1) / Math.pow(ageHours + 2, GRAVITY);
}

export function sortByHotScore(posts: BlogPost[]): BlogPost[] {
  const now = Date.now();
  return [...posts].sort((a, b) => hotScore(b, now) - hotScore(a, now));
}
