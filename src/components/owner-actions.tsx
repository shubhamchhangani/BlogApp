"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { DeletePostDialog } from "@/components/delete-post-dialog";
import { SubmitToPublicationDialog } from "@/components/submit-to-publication-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

// Server-rendered [slug]/page.tsx has no visibility into who's viewing (no
// session cookie, only client-side Firebase Auth) — so Edit/Delete controls
// can't be decided server-side. This client component gates on the signed-in
// uid matching the post's owner before rendering anything; the API routes
// underneath still independently re-check ownership regardless (this is a
// UX convenience, not the real authorization boundary).
//
// isPublished/isCurated gate the new "Submit to Publication" action
// (Phase 4, docs/02-database-design-doc.md §3): only a published, not-yet-
// curated post is submittable — see that route handler's own comment on why
// drafts aren't (Publication curation is a Boost-style upgrade on an
// already-public post, not a publish gate).
export function OwnerActions({
  slug,
  ownerUid,
  isPublished,
  isCurated,
}: {
  slug: string;
  ownerUid: string | null | undefined;
  isPublished?: boolean;
  isCurated?: boolean;
}) {
  const { user } = useAuth();
  const router = useRouter();

  if (!user || !ownerUid || user.uid !== ownerUid) return null;

  return (
    <>
      <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/write/${slug}`}>Edit</Link>} />
      {isPublished && !isCurated && <SubmitToPublicationDialog slug={slug} onSubmitted={() => router.refresh()} />}
      {/* /latest, not / — a signed-in author who just deleted a post should
          land on the feed, not the signed-out marketing landing page. */}
      <DeletePostDialog slug={slug} onDeleted={() => router.push("/latest")} />
    </>
  );
}
