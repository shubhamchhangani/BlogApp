"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { EyeOff, Flag, MoreHorizontal, Share } from "lucide-react";
import { toast } from "sonner";

import { ReportDialog } from "@/components/report-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { isTargetMuted, muteTarget, unmuteTarget } from "@/lib/mutes";

// Spreads {...props} onto Button — DropdownMenuTrigger/SheetTrigger's
// `render` composition injects onClick/ref/aria-expanded/aria-haspopup onto
// whatever element it's given (see button.tsx's own `{...props}` spread
// for the same reason). An earlier version of this component only accepted
// `className`, silently dropping all of that — the button rendered but
// clicking it did nothing, since the actual open-on-click handler never
// reached the DOM node.
function OverflowTrigger({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button variant="ghost" size="icon" aria-label="More options" className={className} {...props}>
      <MoreHorizontal className="size-4" />
    </Button>
  );
}

/** Article-page "..." overflow menu — share, mute the author, report the
 * post. Medium's own reference UI groups exactly these under one overflow
 * trigger (docs/01-frontend-design-doc.md §12). Below `sm`, a `Sheet`
 * (`side="bottom"`) replaces the `DropdownMenu` — same desktop/mobile split
 * as `notification-bell.tsx`/`header-nav.tsx`, closing the
 * `04-backlog.md` "bottom sheets for share/overflow menus" gap. */
export function PostOverflowMenu({ slug, authorUid, title }: { slug: string; authorUid: string | null; title: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [muted, setMuted] = useState<boolean | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (!user || !authorUid) return;
    // .catch() matters here, not just style — see repost-button.tsx's
    // comment on the same pattern.
    isTargetMuted(user.uid, authorUid)
      .then(setMuted)
      .catch(() => setMuted(false));
  }, [user, authorUid]);

  const toggleMute = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    if (!authorUid) return;
    try {
      if (muted) {
        await unmuteTarget(user.uid, authorUid);
        setMuted(false);
        toast.success("Unmuted");
      } else {
        await muteTarget(user.uid, authorUid, "author");
        setMuted(true);
        toast.success("Muted — you won't see their posts in Following anymore");
      }
    } catch {
      toast.error("Couldn't update that — try again");
    }
  };

  // navigator.share is unavailable on desktop Chrome/Firefox (and any
  // non-HTTPS/non-secure context) — clipboard copy is the universal
  // fallback, not an error path.
  const share = async () => {
    const url = `${window.location.origin}/${slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // AbortError from the user dismissing the native share sheet is
        // expected, not a failure — nothing to report either way.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  const openReport = () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setReportOpen(true);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<OverflowTrigger className="hidden sm:inline-flex" />} />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={share}>
            <Share className="size-4" />
            Share
          </DropdownMenuItem>
          {authorUid && user?.uid !== authorUid && (
            <DropdownMenuItem onClick={toggleMute}>
              <EyeOff className="size-4" />
              {muted ? "Unmute author" : "Mute author"}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={openReport}>
            <Flag className="size-4" />
            Report post
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Sheet>
        <SheetTrigger render={<OverflowTrigger className="sm:hidden" />} />
        <SheetContent side="bottom" className="rounded-t-lg border-t">
          <SheetHeader>
            <SheetTitle className="sr-only">Post options</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-1 px-2 pb-2">
            <SheetClose
              className="flex items-center gap-2.5 rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted [&_svg]:size-4 [&_svg]:shrink-0"
              onClick={share}
            >
              <Share /> Share
            </SheetClose>
            {authorUid && user?.uid !== authorUid && (
              <SheetClose
                className="flex items-center gap-2.5 rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted [&_svg]:size-4 [&_svg]:shrink-0"
                onClick={toggleMute}
              >
                <EyeOff /> {muted ? "Unmute author" : "Mute author"}
              </SheetClose>
            )}
            <SheetClose
              className="flex items-center gap-2.5 rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted [&_svg]:size-4 [&_svg]:shrink-0"
              onClick={openReport}
            >
              <Flag /> Report post
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>

      <ReportDialog open={reportOpen} onOpenChange={setReportOpen} targetType="post" targetPath={`blog_posts/${slug}`} />
    </>
  );
}
