"use client";

import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { isTargetMuted, muteTarget, unmuteTarget } from "@/lib/mutes";

/** Mute/unmute a topic — the entry point mutes.ts's `target_type: "topic"`
 * support already had (read-time filter already applied in /following, see
 * mutes.ts's own comment) but never had a UI. Only muting AUTHORS had one
 * (post-overflow-menu.tsx) until now. Publication mute stays unbuilt —
 * there's no Publications feature yet (Phase 4, not started) for a mute
 * entry point to attach to. */
export function TopicMuteButton({ topicId }: { topicId: string }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [muted, setMuted] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    isTargetMuted(user.uid, topicId)
      .then(setMuted)
      .catch(() => setMuted(false));
  }, [user, topicId]);

  const handleClick = async () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setPending(true);
    try {
      if (muted) {
        await unmuteTarget(user.uid, topicId);
        setMuted(false);
        toast.success("Unmuted");
      } else {
        await muteTarget(user.uid, topicId, "topic");
        setMuted(true);
        toast.success("Muted — topic-followed posts won't show up in Following anymore");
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
            aria-label={muted ? "Unmute topic" : "Mute topic"}
            onClick={handleClick}
            disabled={pending || stillLoading}
          >
            <EyeOff className="size-4" />
          </Button>
        }
      />
      <TooltipContent>{muted ? "Muted — click to unmute" : "Mute this topic"}</TooltipContent>
    </Tooltip>
  );
}
