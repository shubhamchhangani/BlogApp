"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// The publish-time compliance gate — docs/00-product-decisions.md #8 /
// docs/03-backend-architecture-design-doc.md §8. `tickers_discussed` is
// intentionally NOT a separate input here: it's derived from the post's
// existing entities/ticker tags at save time (see the POST/PATCH route
// handlers), so authors aren't asked to enter the same tickers twice.
export function DisclosureFields({
  conflictOfInterest,
  onConflictOfInterestChange,
  disclaimerAck,
  onDisclaimerAckChange,
  requireAck,
}: {
  conflictOfInterest: string;
  onConflictOfInterestChange: (value: string) => void;
  disclaimerAck: boolean;
  onDisclaimerAckChange: (value: boolean) => void;
  requireAck: boolean;
}) {
  return (
    <div className="rounded-md border border-border p-4 grid gap-3">
      <div>
        <Label htmlFor="conflict-of-interest">Conflicts of interest</Label>
        <Textarea
          id="conflict-of-interest"
          value={conflictOfInterest}
          onChange={(e) => onConflictOfInterestChange(e.target.value)}
          className="mt-1.5"
          placeholder="e.g. “I hold shares of AAPL” — or leave blank if none"
          rows={2}
        />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <Checkbox checked={disclaimerAck} onCheckedChange={(checked) => onDisclaimerAckChange(checked === true)} className="mt-0.5" />
        <span>
          I confirm this article is for informational purposes only, does not constitute investment advice, and I&apos;ve disclosed any
          relevant conflicts of interest above.
          {requireAck && <span className="text-destructive"> Required to publish.</span>}
        </span>
      </label>
    </div>
  );
}
