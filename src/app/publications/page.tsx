import type { Metadata } from "next";
import Link from "next/link";
import { Newspaper } from "lucide-react";

import { SizedImage } from "@/components/sized-image";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { listPublications } from "@/lib/blog-data";

export const revalidate = 300; // Publications change rarely — gated creation, not user content

export const metadata: Metadata = {
  title: "Publications",
  description: "Branded, curated collections of research from the Bright Analyst Blog.",
};

export default async function PublicationsIndexPage() {
  const publications = await listPublications();

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="font-serif text-2xl font-bold">Publications</h1>
      <p className="mt-2 opacity-70">Curated, editorially-reviewed collections of research.</p>

      {publications.length === 0 && (
        <Empty className="mt-10 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Newspaper />
            </EmptyMedia>
            <EmptyTitle>No Publications yet</EmptyTitle>
            <EmptyDescription>Check back soon.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <div className="mt-8 grid gap-3">
        {publications.map((pub) => (
          <Link key={pub.pub_id} href={`/publication/${pub.slug}`} className="flex items-center gap-3 rounded-md border border-border px-4 py-3 hover:bg-muted">
            {pub.logo_url ? (
              <SizedImage src={pub.logo_url} alt="" className="size-10 shrink-0 rounded-md" />
            ) : (
              <div className="size-10 shrink-0 rounded-md bg-muted" aria-hidden />
            )}
            <div className="min-w-0">
              <p className="font-medium">{pub.name}</p>
              {pub.description && <p className="truncate text-sm opacity-60">{pub.description}</p>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
