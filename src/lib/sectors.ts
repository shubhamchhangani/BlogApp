// Hand-duplicated from marketing-engine/app/aggregator/sic_sector_map.py's
// SIC_SECTORS — same cross-repo convention already used for chart-theme.ts's
// color tokens (no shared-package mechanism exists between these repos).
// Keep in sync by hand if the source list ever changes.
export const SECTOR_NAMES = [
  "Agriculture, Forestry & Fishing",
  "Mining",
  "Construction",
  "Manufacturing",
  "Transportation, Communications, Electric, Gas & Sanitary Services",
  "Wholesale Trade",
  "Retail Trade",
  "Finance, Insurance & Real Estate",
  "Services",
  "Public Administration",
] as const;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const SLUG_TO_NAME = new Map<string, string>(SECTOR_NAMES.map((name) => [slugify(name), name]));
const NAME_TO_SLUG = new Map<string, string>(SECTOR_NAMES.map((name) => [name, slugify(name)]));

export function sectorSlug(name: string): string | null {
  return NAME_TO_SLUG.get(name) ?? null;
}

export function sectorNameFromSlug(slug: string): string | null {
  return SLUG_TO_NAME.get(slug) ?? null;
}

export function isSectorName(entity: string): boolean {
  return NAME_TO_SLUG.has(entity);
}
