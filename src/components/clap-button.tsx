"use client";

import { doc, getDoc, increment, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import { cn } from "@/lib/utils";

const MAX_CLAPS_PER_USER = 50;
const FLUSH_DELAY_MS = 600;

/** Multi-clap gesture — docs/00-product-decisions.md #7 /
 * docs/02-database-design-doc.md §5. Each authenticated reader can give
 * 1-50 claps per post; the Firestore rule on blog_posts/{slug}/claps/{uid}
 * enforces the cap and monotonic-increase server-side (this is a DIRECT
 * client write, not routed through /api — see that doc's §9 for why claps
 * qualify and responses don't). This component just debounces rapid taps
 * into one write instead of one write per click.
 *
 * `total` is this viewer's own optimistic view — initialTotal (a server-side
 * sum() aggregation computed at page render) plus this session's own
 * unflushed clicks. It does NOT live-update from other readers clapping
 * concurrently; that would need an onSnapshot listener, deliberately
 * deferred per docs/01-frontend-design-doc.md's "don't spread onSnapshot
 * listeners across the whole app" guidance. */
export function ClapButton({ slug, initialTotal }: { slug: string; initialTotal: number }) {
  const { user } = useAuth();
  const openAuthModal = useAuthModal();
  const [myCount, setMyCount] = useState(0);
  const [total, setTotal] = useState(initialTotal);
  // pendingRef drives the actual debounce/flush logic (mutated in event
  // handlers, never read during render — refs are fine there). `pending`
  // state is a render-safe mirror of the same value, kept in sync
  // alongside it, used only for the disabled/title computations below.
  const pendingRef = useRef(0);
  const [pending, setPending] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedRef = useRef(false);
  // Forces the emoji span to remount on every click (React `key` trick),
  // which restarts the `clap-bounce` CSS animation (globals.css) even under
  // rapid repeated taps — a plain class toggle wouldn't retrigger mid-animation.
  const [bounceKey, setBounceKey] = useState(0);

  useEffect(() => {
    if (!user || loadedRef.current) return;
    loadedRef.current = true;
    getDoc(doc(db, "blog_posts", slug, "claps", user.uid)).then((snap) => {
      if (snap.exists()) setMyCount((snap.data() as { count: number }).count ?? 0);
    });
  }, [user, slug]);

  const flush = (uid: string) => {
    const delta = pendingRef.current;
    pendingRef.current = 0;
    setPending(0);
    if (delta <= 0) return;
    const ref = doc(db, "blog_posts", slug, "claps", uid);
    getDoc(ref)
      .then((snap) =>
        snap.exists()
          ? updateDoc(ref, { count: increment(delta), updated_at: serverTimestamp() })
          : setDoc(ref, { count: delta, updated_at: serverTimestamp() }),
      )
      .then(() => setMyCount((c) => c + delta))
      .catch(() => {
        // Best-effort — a failed flush just means this viewer's own count
        // under-reports slightly next load; not worth a retry queue at this
        // scale. Roll back the optimistic total bump so it doesn't overstate.
        setTotal((t) => t - delta);
      });
  };

  const handleClick = () => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    if (myCount + pendingRef.current >= MAX_CLAPS_PER_USER) return;
    pendingRef.current += 1;
    setPending(pendingRef.current);
    setTotal((t) => t + 1);
    setBounceKey((k) => k + 1);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => flush(user.uid), FLUSH_DELAY_MS);
  };

  const atCap = !!user && myCount + pending >= MAX_CLAPS_PER_USER;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={handleClick}
            disabled={atCap}
            aria-pressed={myCount > 0}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
              myCount > 0 ? "border-primary text-primary bg-primary/10" : "border-border opacity-70 hover:opacity-100",
              atCap && "cursor-default",
            )}
          >
            <span aria-hidden key={bounceKey} className="clap-bounce inline-block">
              👏
            </span>
            <span className="tabular-nums">{total}</span>
          </button>
        }
      />
      <TooltipContent>{user ? `Clap (${Math.min(myCount + pending, MAX_CLAPS_PER_USER)}/${MAX_CLAPS_PER_USER} given)` : "Sign in to clap"}</TooltipContent>
    </Tooltip>
  );
}
