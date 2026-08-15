"use client";

import { collection, doc, getDoc, getDocs, limit, orderBy, query } from "firebase/firestore";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { getPublicationsFeed, getTopicsFeed } from "@/lib/api-client";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import type { BlogPost, FeedEntry } from "@/lib/types";

function FeedEntryCard({ entry }: { entry: FeedEntry }) {
  return (
    <div className="py-6 first:pt-0 group">
      <Link href={`/${entry.post_slug}`} className="block">
        {entry.cover_image_url && (
          <Image
            src={entry.cover_image_url}
            alt=""
            width={1200}
            height={630}
            sizes="(min-width: 1024px) 640px, 100vw"
            className="mb-3 aspect-1200/630 w-full rounded-lg object-cover shadow-sm transition-shadow duration-200 group-hover:shadow-lg"
          />
        )}
        <h2 className="font-serif text-xl font-semibold transition-colors duration-200 group-hover:text-primary">{entry.title}</h2>
        <p className="mt-2 text-xs opacity-50">{new Date(entry.published_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
      </Link>
    </div>
  );
}

export function FollowingFeed() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const [entries, setEntries] = useState<FeedEntry[] | null>(null);

  useEffect(() => {
    if (!user) return;

    Promise.all([
      getDocs(query(collection(db, "blog_authors", user.uid, "feed"), orderBy("published_at", "desc"))).then((snap) =>
        snap.docs.map((d) => d.data() as FeedEntry),
      ),
      getDocs(collection(db, "blog_authors", user.uid, "topic_follows")),
      getDocs(collection(db, "blog_authors", user.uid, "following")),
      getDocs(collection(db, "blog_authors", user.uid, "mutes")),
    ])
      .then(async ([authorFeed, topicFollowsSnap, followingSnap, mutesSnap]) => {
        const mutedAuthorUids = new Set(mutesSnap.docs.filter((d) => d.data().target_type === "author").map((d) => d.id));
        const mutedTopicIds = new Set(mutesSnap.docs.filter((d) => d.data().target_type === "topic").map((d) => d.id));
        const mutedPublicationIds = new Set(mutesSnap.docs.filter((d) => d.data().target_type === "publication").map((d) => d.id));

        const topicIds = topicFollowsSnap.docs
          .filter((d) => !mutedTopicIds.has(d.id))
          .sort((a, b) => (b.data().created_at?.toMillis?.() ?? 0) - (a.data().created_at?.toMillis?.() ?? 0))
          .slice(0, 10)
          .map((d) => d.id);
        const topicFeed =
          topicIds.length === 0
            ? []
            : (await getTopicsFeed(topicIds)).posts.map(
                (post): FeedEntry => ({
                  post_slug: post.slug,
                  author_uid: post.author_uid ?? "",
                  publication_id: null,
                  published_at: post.published_at,
                  title: post.title,
                  cover_image_url: null,
                  added_at: post.published_at,
                }),
              );

        const publicationIds = followingSnap.docs
          .filter((d) => d.data().followee_type === "publication" && !mutedPublicationIds.has(d.id))
          .sort((a, b) => (b.data().created_at?.toMillis?.() ?? 0) - (a.data().created_at?.toMillis?.() ?? 0))
          .slice(0, 10)
          .map((d) => d.id);
        const publicationFeed =
          publicationIds.length === 0
            ? []
            : (await getPublicationsFeed(publicationIds)).posts.map(
                (post): FeedEntry => ({
                  post_slug: post.slug,
                  author_uid: post.author_uid ?? "",
                  publication_id: post.publication_id ?? null,
                  published_at: post.published_at,
                  title: post.title,
                  cover_image_url: null,
                  added_at: post.published_at,
                }),
              );

        const followedAuthorUids = followingSnap.docs
          .filter((d) => d.data().followee_type === "author" && !mutedAuthorUids.has(d.id))
          .sort((a, b) => (b.data().created_at?.toMillis?.() ?? 0) - (a.data().created_at?.toMillis?.() ?? 0))
          .slice(0, 20)
          .map((d) => d.id);
        const repostsByAuthor = await Promise.all(
          followedAuthorUids.map((authorUid) =>
            getDocs(query(collection(db, "blog_authors", authorUid, "reposts"), orderBy("reposted_at", "desc"), limit(3))),
          ),
        );
        const repostedSlugs = [...new Set(repostsByAuthor.flatMap((snap) => snap.docs.map((d) => d.id)))];
        const repostedPosts = await Promise.all(repostedSlugs.map((slug) => getDoc(doc(db, "blog_posts", slug))));
        const repostFeed = repostedPosts
          .filter((snap) => snap.exists() && snap.data()?.status === "published")
          .map((snap): FeedEntry => {
            const post = snap.data() as BlogPost;
            return {
              post_slug: post.slug,
              author_uid: post.author_uid ?? "",
              publication_id: post.publication_id ?? null,
              published_at: post.published_at,
              title: post.title,
              cover_image_url: null,
              added_at: post.published_at,
            };
          });

        const merged = new Map<string, FeedEntry>();
        for (const entry of [...authorFeed, ...topicFeed, ...publicationFeed, ...repostFeed]) {
          // Never show the user's own posts in their Following feed, and respect mutes
          if (entry.author_uid !== user.uid && !mutedAuthorUids.has(entry.author_uid) && !merged.has(entry.post_slug)) {
            merged.set(entry.post_slug, entry);
          }
        }
        setEntries([...merged.values()].sort((a, b) => +new Date(b.published_at) - +new Date(a.published_at)));
      })
      .catch(() => setEntries([]));
  }, [user]);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to see your feed</h1>
        <p className="mt-2 opacity-70">Posts from authors, topics, and Publications you follow show up here.</p>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <>
      <h1 className="font-serif text-2xl font-bold">Following</h1>
      <p className="mt-2 opacity-70">New posts from authors, topics, and Publications you follow — plus what they repost — most recent first.</p>

      {entries === null && (
        <div className="mt-8 grid gap-6 divide-y divide-border">
          {[0, 1, 2].map((i) => (
            <div key={i} className={i === 0 ? "grid gap-3" : "grid gap-3 pt-6"}>
              <Skeleton className="aspect-1200/630 w-full rounded-lg" />
              <Skeleton className="h-6 w-2/3" />
            </div>
          ))}
        </div>
      )}

      {entries?.length === 0 && (
        <Empty className="mt-10 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>Nothing here yet</EmptyTitle>
            <EmptyDescription>Follow some authors, topics, or Publications and their new posts will show up here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <div className="mt-8 divide-y divide-border">
        {entries?.map((entry) => (
          <FeedEntryCard key={entry.post_slug} entry={entry} />
        ))}
      </div>
    </>
  );
}
