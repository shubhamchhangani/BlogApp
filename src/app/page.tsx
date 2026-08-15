import Link from "next/link";

import { LandingHeroIllustration } from "@/components/landing-hero-illustration";
import { LandingRedirect } from "@/components/landing-redirect";
import { PostCard } from "@/components/post-card";
import { Button } from "@/components/ui/button";
import { listPosts } from "@/lib/blog-data";
import { sortByHotScore } from "@/lib/ranking";

// The signed-out marketing landing page — docs/01-frontend-design-doc.md
// §14. Today's Latest feed (what used to live at `/`) is now at `/latest`;
// LandingRedirect sends signed-in visitors there client-side once auth
// state resolves. `/` itself stays public, ISR-cached, and fully
// crawlable — the marketing shell renders the same for every visitor, and
// the trending strip below is real, server-fetched content, not just copy.
export const revalidate = 60;

export default async function LandingPage() {
  const trending = sortByHotScore(await listPosts(200)).slice(0, 6);

  return (
    <div>
      <LandingRedirect />

      {/* Full-bleed video hero, docs/01-frontend-design-doc.md §14. The
          illustration (SVG, unchanged from before) stays as the base layer —
          it's always there, so the section still looks intentional (not a
          blank box) before a video file exists, and it's the permanent
          fallback for prefers-reduced-motion (video is hidden outright under
          reduced motion, see globals.css's .hero-video rule — no JS check
          needed, pure CSS). Drop the generated clip at
          `public/hero-video.mp4` — object-cover crops one 16:9 landscape
          master consistently across mobile/tablet/desktop, no separate
          portrait export needed. Text is forced to light colors regardless
          of the active site theme (White/Black/Reading) since it always sits
          over a dark video + gradient — a deliberate, common break from the
          normal theme system for a hero specifically. */}
      <section id="hero" className="relative isolate flex min-h-svh w-full items-center overflow-hidden">
        <div className="absolute inset-0 -z-20 flex items-center justify-center bg-[#171310]">
          <LandingHeroIllustration />
        </div>
        <video
          className="hero-video absolute inset-0 -z-10 h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          src="/hero-video.mp4"
        />
        {/* Readability layer over the looping video — see globals.css's
            .hero-overlay for why this is a radial vignette rather than a
            plain linear gradient (the video swings between bright and dark
            frames; a vignette holds contrast steady across the whole loop). */}
        <div className="hero-overlay absolute inset-0 -z-10" aria-hidden />

        <div className="relative mx-auto max-w-3xl px-6 py-24 text-center text-white">
          <h1 className="hero-text-shadow font-serif text-4xl sm:text-6xl font-bold leading-[1.1] text-balance">
            Sharper analysis, <span className="hero-accent">together.</span>
          </h1>
          <p className="hero-text-shadow mx-auto mt-5 max-w-lg text-lg text-white/80">
            Ticker deep-dives, sector analysis, and market research — backed by real data, written by analysts and readers who
            care about getting it right.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" nativeButton={false} render={<Link href="/latest">Start reading</Link>} />
            <Button
              size="lg"
              variant="outline"
              nativeButton={false}
              className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
              render={<Link href="/write">Write your first analysis</Link>}
            />
          </div>
        </div>
      </section>

      {trending.length > 0 && (
        <section className="border-t border-border py-14">
          <div className="mx-auto max-w-5xl px-6">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold">Trending this week</h2>
              <Link href="/trending" className="text-sm opacity-70 hover:opacity-100">
                See all →
              </Link>
            </div>
            <div className="mt-6 flex gap-4 overflow-x-auto pb-2 -mx-6 px-6 sm:mx-0 sm:px-0">
              {trending.map((post) => (
                <div
                  key={post.slug}
                  className="w-72 shrink-0 rounded-lg border border-border px-4 transition-shadow duration-200 hover:shadow-md"
                >
                  <PostCard post={post} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
