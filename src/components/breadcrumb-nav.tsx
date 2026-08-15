import Link from "next/link";
import { ChevronRight } from "lucide-react";

import type { BreadcrumbTrailItem } from "@/lib/json-ld";

// Visible counterpart to breadcrumbJsonLd() (json-ld.ts) — same trail data,
// rendered as real, crawlable anchor text instead of only living inside an
// invisible <script type="application/ld+json">. Last item is the current
// page: plain text, not a link — standard breadcrumb convention, you don't
// link to the page you're already on.
export function BreadcrumbNav({ items }: { items: BreadcrumbTrailItem[] }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs opacity-60">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <span key={item.href} className="flex items-center gap-1.5">
            {index > 0 && <ChevronRight className="size-3 shrink-0" aria-hidden />}
            {isLast ? (
              <span aria-current="page" className="truncate">
                {item.name}
              </span>
            ) : (
              <Link href={item.href} className="truncate hover:underline hover:opacity-100">
                {item.name}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
