"use client";

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { db } from "@/lib/firebase-client";

// blog_authors/{uid}/mutes/{targetId} — docs/02-database-design-doc.md §10.
// Direct client writes, self-scoped, same shape as following/topic_follows.
// A thin shared module (not a component) since mutes are checked/toggled
// from a few different places (the overflow menu, /following's filter) —
// see types.ts's Mute interface for the "why read-time filter, not written
// into /latest or /trending" reasoning.
export type MuteTargetType = "author" | "publication" | "topic";

export async function isTargetMuted(myUid: string, targetId: string): Promise<boolean> {
  const snap = await getDoc(doc(db, "blog_authors", myUid, "mutes", targetId));
  return snap.exists();
}

export async function muteTarget(myUid: string, targetId: string, targetType: MuteTargetType): Promise<void> {
  await setDoc(doc(db, "blog_authors", myUid, "mutes", targetId), { target_type: targetType, created_at: serverTimestamp() });
}

export async function unmuteTarget(myUid: string, targetId: string): Promise<void> {
  await deleteDoc(doc(db, "blog_authors", myUid, "mutes", targetId));
}
