"use client";

import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { isTargetMuted, muteTarget, unmuteTarget } from "@/lib/mutes";

/** Mute/unmute a Publication — mutes.ts's `target_type: "publication"` has
 * existed since the mute feature shipped, just never had an entry point
 * (Publications didn't exist yet). Same pattern as TopicMuteButton. Now that
 * publication-follow feeds into /following (see that page's read-time
 * merge), a muted Publication's posts are correctly filtered out there too —
 * the publicationIds list itself excludes muted ones before the feed query
 * even runs, same "filter before fetching" approach as muted topics. */
export function PublicationMuteButton({ pubId }: { pubId: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [muted, setMuted] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    isTargetMuted(user.uid, pubId)
      .then(setMuted)
      .catch(() => setMuted(false));
  }, [user, pubId]);

  const handleClick = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setPending(true);
    try {
      if (muted) {
        await unmuteTarget(user.uid, pubId);
        setMuted(false);
        toast.success("Unmuted");
      } else {
        await muteTarget(user.uid, pubId, "publication");
        setMuted(true);
        toast.success("Muted");
      }
    } catch {
      toast.error("Couldn't update that — try again");
    } finally {
      setPending(false);
    }
  };

  const stillLoading = !!user && muted === null;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={muted ? "secondary" : "ghost"}
            size="icon"
            aria-label={muted ? "Unmute Publication" : "Mute Publication"}
            onClick={handleClick}
            disabled={pending || stillLoading}
          >
            <EyeOff className="size-4" />
          </Button>
        }
      />
      <TooltipContent>{muted ? "Muted — click to unmute" : "Mute this Publication"}</TooltipContent>
    </Tooltip>
  );
}
