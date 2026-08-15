"use client";

import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { db } from "@/lib/firebase-client";

// blog_authors/{uid}/blocked/{blockedUid} — added 2026-08-08, researched
// against Instagram/Twitter/Medium first (mute alone — hides THEIR content
// from YOUR feed — doesn't stop them from following you or responding on
// your posts; this closes that gap). Direct client write, self-scoped,
// same shape as mutes.ts. The real enforcement (removing any existing
// follow both ways, blocking a future follow, blocking responses) lives
// server-side — see blogBlockCleanup (functions/), the following
// create-rule's blocked-check, and the responses route's own check — this
// module is just the create/delete/read of the block record itself.
export async function isBlocked(myUid: string, targetUid: string): Promise<boolean> {
  const snap = await getDoc(doc(db, "blog_authors", myUid, "blocked", targetUid));
  return snap.exists();
}

export async function blockUser(myUid: string, targetUid: string): Promise<void> {
  await setDoc(doc(db, "blog_authors", myUid, "blocked", targetUid), { created_at: serverTimestamp() });
}

export async function unblockUser(myUid: string, targetUid: string): Promise<void> {
  await deleteDoc(doc(db, "blog_authors", myUid, "blocked", targetUid));
}
