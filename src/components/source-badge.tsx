import { Badge } from "@/components/ui/badge";
import type { PostSource } from "@/lib/types";

// House (AI-pipeline, compliance-checked) and community (any signed-in
// account, no editorial review) content are NOT held to the same trust bar
// — this badge is the visible signal of that distinction on every card and
// article header, so identical visual/schema.org treatment doesn't imply
// identical vetting. Undefined `source` means a pre-schema legacy post,
// which predates community publishing entirely — treated as house content.
export function SourceBadge({ source }: { source?: PostSource }) {
  if (source === "user_submitted") {
    return (
      <Badge variant="outline" className="font-normal">
        Community
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="font-normal">
      Bright Analyst Research
    </Badge>
  );
}
