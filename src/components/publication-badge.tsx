import Link from "next/link";
import { Newspaper } from "lucide-react";

import { Badge } from "@/components/ui/badge";

/** "Published in [Publication]" — the visible surface of the editorial
 * curation Publications exist for (docs/01-frontend-design-doc.md §15's
 * "Boost" mapping). Reads publicationId/publicationName straight off the
 * post (denormalized at approval time, see BlogPost.publication_name in
 * types.ts) rather than fetching the Publication doc. */
export function PublicationBadge({ publicationId, publicationName }: { publicationId: string; publicationName: string }) {
  return (
    <Link href={`/publication/${publicationId}`}>
      <Badge variant="outline" className="gap-1 font-normal hover:bg-muted">
        <Newspaper className="size-3" />
        {publicationName}
      </Badge>
    </Link>
  );
}
