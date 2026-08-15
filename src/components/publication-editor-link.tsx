"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";

// Server-rendered /publication/[slug]/page.tsx has no visibility into who's
// viewing (same reasoning as owner-actions.tsx) — this client component
// gates the "Review submissions" link on the signed-in uid being in
// editor_uids. The submissions page itself independently re-checks via the
// Admin SDK (this is a UX convenience, not the real authorization
// boundary — that page just 404s/redirects a non-editor who guesses the URL).
export function PublicationEditorLink({ pubSlug, editorUids }: { pubSlug: string; editorUids: string[] }) {
  const { user } = useAuth();
  if (!user || !editorUids.includes(user.uid)) return null;

  return <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/publication/${pubSlug}/submissions`}>Review submissions</Link>} />;
}
