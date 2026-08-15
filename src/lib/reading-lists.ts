"use client";

import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import { FirebaseError } from "firebase/app";

import { db } from "@/lib/firebase-client";
import type { ReadingList } from "@/lib/types";

const DEFAULT_LIST_NAME = "Reading list";

// Every list query below explicitly filters `where("owner_uid","==",uid)`
// even though the collection path is already scoped to this uid's own
// subcollection — not redundant. firestore.rules' read condition depends on
// `resource.data.owner_uid` (a document FIELD, needed so the SAME rule also
// governs the public collection-group lookup by list_id in getListById
// below), and Firestore's list-query validator requires a query to
// structurally prove a field-dependent rule via a matching filter, even
// when the collection itself is already path-scoped to one user. This is
// the exact "topic_follows" lesson from earlier in this codebase, just
// hitting it again for a different collection.

export async function listMyLists(uid: string): Promise<ReadingList[]> {
  const snap = await getDocs(query(collection(db, "blog_authors", uid, "lists"), where("owner_uid", "==", uid)));
  return snap.docs.map((d) => d.data() as ReadingList);
}

// Finds (never creates) the reader's default "Reading list" — used by
// BookmarkButton's mount-time check, where "no list exists yet" and "not
// bookmarked" mean the same thing and neither should trigger a write.
async function findDefaultList(uid: string): Promise<ReadingList | null> {
  const snap = await getDocs(
    query(collection(db, "blog_authors", uid, "lists"), where("owner_uid", "==", uid), where("name", "==", DEFAULT_LIST_NAME), limit(1)),
  );
  return snap.empty ? null : (snap.docs[0].data() as ReadingList);
}

export async function createList(uid: string, name: string, description: string | null, isPrivate: boolean): Promise<ReadingList> {
  const ref = doc(collection(db, "blog_authors", uid, "lists"));
  const list: ReadingList = { list_id: ref.id, owner_uid: uid, name, description, is_private: isPrivate, created_at: serverTimestamp() };
  await setDoc(ref, list);
  return list;
}

// "Reading list" auto-created as the default on first bookmark, matching
// Medium's own default-list behavior (docs/02-database-design-doc.md §8) —
// found by NAME, not a fixed doc id: a fixed id like "default" would collide
// across every user in the collection-group lookup getListById uses, since
// Firestore auto-ids (used for every list including this one) are the only
// thing guaranteed globally unique here.
export async function ensureDefaultList(uid: string): Promise<ReadingList> {
  const existing = await findDefaultList(uid);
  if (existing) return existing;
  return createList(uid, DEFAULT_LIST_NAME, null, true);
}

// Cascades an is_private change onto every existing item — items denormalize
// owner_uid/is_private from their parent list specifically so item-level
// rules never need a cross-document get() (see firestore.rules' own
// comment), which means this function is what keeps that denormalization
// from drifting whenever a list's own privacy is toggled. Bounded cost:
// personal reading lists, not thousands of items.
export async function updateList(
  uid: string,
  listId: string,
  patch: Partial<{ name: string; description: string | null; is_private: boolean }>,
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, "blog_authors", uid, "lists", listId), patch, { merge: true });
  if (patch.is_private !== undefined) {
    const itemsSnap = await getDocs(query(collection(db, "blog_authors", uid, "lists", listId, "items"), where("owner_uid", "==", uid)));
    itemsSnap.docs.forEach((d) => batch.set(d.ref, { is_private: patch.is_private }, { merge: true }));
  }
  await batch.commit();
}

export async function deleteList(uid: string, listId: string): Promise<void> {
  const itemsSnap = await getDocs(query(collection(db, "blog_authors", uid, "lists", listId, "items"), where("owner_uid", "==", uid)));
  const batch = writeBatch(db);
  itemsSnap.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, "blog_authors", uid, "lists", listId));
  await batch.commit();
}

export async function isItemInList(uid: string, listId: string, slug: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, "blog_authors", uid, "lists", listId, "items", slug));
    return snap.exists();
  } catch (err) {
    // If the document doesn't exist, firestore.rules evaluating `resource.data.owner_uid`
    // will fail because `resource` is null, resulting in a permission-denied error rather
    // than a clean exists:false. Treat permission-denied as "not in list".
    if (err instanceof FirebaseError && err.code === "permission-denied") return false;
    throw err;
  }
}

export async function isInDefaultList(uid: string, slug: string): Promise<boolean> {
  const list = await findDefaultList(uid);
  if (!list) return false;
  return isItemInList(uid, list.list_id, slug);
}

// isPrivate is the PARENT LIST's current is_private — denormalized onto the
// item itself (see ReadingListItem in types.ts). Callers that already have
// the full ReadingList (BookmarkButton via ensureDefaultList) pass
// list.is_private directly rather than this function re-fetching it.
export async function addItemToList(uid: string, listId: string, slug: string, isPrivate: boolean): Promise<void> {
  await setDoc(doc(db, "blog_authors", uid, "lists", listId, "items", slug), { added_at: serverTimestamp(), owner_uid: uid, is_private: isPrivate });
}

export async function removeItemFromList(uid: string, listId: string, slug: string): Promise<void> {
  await deleteDoc(doc(db, "blog_authors", uid, "lists", listId, "items", slug));
}

// Two different filters depending on the list's own visibility — see this
// module's top comment on why an unfiltered (or wrongly-filtered) query
// against a field-dependent rule gets rejected outright rather than just
// returning fewer results. Only ever called after a caller has ALREADY
// confirmed (via getListById or listMyLists) that they're allowed to see
// this list at all, so the branch below is about query provability, not an
// additional authorization decision.
export async function listItemSlugs(list: ReadingList): Promise<string[]> {
  const itemsRef = collection(db, "blog_authors", list.owner_uid, "lists", list.list_id, "items");
  const q = list.is_private ? query(itemsRef, where("owner_uid", "==", list.owner_uid)) : query(itemsRef, where("is_private", "==", false));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.id);
}

// Public/shareable resolution — docs/02 §8: "a public list is viewable at
// /library/lists/[listId] by anyone with the link." The viewer doesn't know
// the owner's uid up front, so this is a collectionGroup query by the
// `list_id` FIELD (not a path get()).
//
// TWO separate queries, not one filtered only on list_id — confirmed by
// direct testing (not assumed) that a collectionGroup query Firestore can't
// structurally prove against a field-dependent rule is REJECTED outright,
// for every caller, even the list's own owner querying their own public
// list. A bare `where("list_id","==",id)` can't be proven against
// `is_private == false || owner_uid == me` since neither disjunct is
// pinned by that filter alone. Each query below adds the ONE extra filter
// that makes ITS branch of the OR provable: first try the public branch
// (works for anyone, no auth needed); if that comes back empty and the
// caller is signed in, try the "it's my own list" branch. Needs two
// collection-group composite indexes on `lists` — (list_id, is_private) and
// (list_id, owner_uid) — see firestore.indexes.json.
export async function getListById(listId: string, viewerUid: string | null): Promise<ReadingList | null> {
  const publicSnap = await getDocs(
    query(collectionGroup(db, "lists"), where("list_id", "==", listId), where("is_private", "==", false), limit(1)),
  );
  if (!publicSnap.empty) return publicSnap.docs[0].data() as ReadingList;

  if (!viewerUid) return null;
  const ownSnap = await getDocs(
    query(collectionGroup(db, "lists"), where("list_id", "==", listId), where("owner_uid", "==", viewerUid), limit(1)),
  );
  return ownSnap.empty ? null : (ownSnap.docs[0].data() as ReadingList);
}
