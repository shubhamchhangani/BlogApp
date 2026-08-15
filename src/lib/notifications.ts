"use client";

import { collection, deleteDoc, doc, limit as fsLimit, onSnapshot, orderBy, query, updateDoc, writeBatch } from "firebase/firestore";

import { db } from "@/lib/firebase-client";
import type { Notification } from "@/lib/types";

const NOTIFICATION_PAGE_SIZE = 20;

// The one deliberate onSnapshot listener in this app outside ClapButton's
// documented exception (see that component's own comment on why this app
// otherwise avoids spreading live listeners around) — a notification bell
// is exactly the "does need to feel live" case. Mounted once, in the
// header, only while signed in.
export function subscribeToNotifications(uid: string, callback: (notifications: Notification[]) => void): () => void {
  const q = query(collection(db, "blog_authors", uid, "notifications"), orderBy("created_at", "desc"), fsLimit(NOTIFICATION_PAGE_SIZE));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => d.data() as Notification)),
    () => callback([]),
  );
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  await updateDoc(doc(db, "blog_authors", uid, "notifications", notificationId), { read: true, read_at: new Date().toISOString() });
}

// "Remove this from my list" — a direct, self-scoped client delete (same
// trust model as unfollowing/unmuting), not a Cloud-Function-mediated
// action. subscribeToNotifications' onSnapshot listener picks up the
// deletion live, same as it already does for new notifications — no local
// state removal needed at the call site.
export async function deleteNotification(uid: string, notificationId: string): Promise<void> {
  await deleteDoc(doc(db, "blog_authors", uid, "notifications", notificationId));
}

export async function markAllNotificationsRead(uid: string, notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const batch = writeBatch(db);
  const readAt = new Date().toISOString();
  for (const id of notificationIds) {
    batch.update(doc(db, "blog_authors", uid, "notifications", id), { read: true, read_at: readAt });
  }
  await batch.commit();
}
