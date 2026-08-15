"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

// Same gating pattern as owner-actions.tsx / publication-editor-link.tsx —
// server-rendered /publication/[slug]/page.tsx can't know who's viewing, so
// this client component gates on the signed-in uid matching owner_uid. The
// edit page itself independently re-checks (UX convenience, not the real
// boundary — PATCH /api/publications/[pubId] is the actual enforcement).
export function PublicationOwnerLink({ pubSlug, ownerUid }: { pubSlug: string; ownerUid: string }) {
  const { user } = useAuth();
  if (!user || user.uid !== ownerUid) return null;

  return <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/publication/${pubSlug}/edit`}>Edit</Link>} />;
}
