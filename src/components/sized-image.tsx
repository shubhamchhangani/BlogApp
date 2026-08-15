import Image from "next/image";

import { cn } from "@/lib/utils";

// Fixed-size avatar/logo wrapper around next/image, for the size-N
// rounded-full|rounded-md `<img>` pattern used consistently across the app
// (author photos, publication logos). `fill` needs a positioned, sized
// ancestor — className (the caller's exact existing size-N/rounded-*
// classes) is merged onto that wrapper, so sizing stays purely CSS-driven
// and callers don't juggle a separate px-value prop. `sizes` defaults to the
// largest size any call site actually uses (size-20 = 80px) rather than
// threading a bespoke value through every one of them — these are small
// decorative thumbnails, not LCP candidates, so over-tuning `sizes` per site
// isn't worth the churn.
export function SizedImage({ src, alt, className, sizes = "80px" }: { src: string; alt: string; className?: string; sizes?: string }) {
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
    </div>
  );
}
