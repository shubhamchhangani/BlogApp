"use client";

import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { db } from "@/lib/firebase-client";

// onboarding_status/{uid} — a tiny, dedicated collection, DELIBERATELY not
// a blog_authors/{uid} field (docs/02-database-design-doc.md §4's original
// sketch). blog_authors is genuinely an AUTHOR PROFILE — POST
// /api/authors/me requires a display_name, and every author-facing read
// path (/authors, /author/[slug]) assumes any profile that exists has a
// real name and slug. Storing onboarding status there would mean every
// signed-in reader who ever sees the picker gets a nameless stub "author"
// profile, breaking the /authors directory and risking a "By undefined"
// byline anywhere a post's author_uid happened to resolve to one. This
// collection exists for exactly one purpose and touches nothing else —
// same self-scoped-direct-client-write shape as following/topic_follows,
// see firestore.rules in analyst-client-v20-standalone.
export async function hasCompletedOnboarding(uid: string): Promise<boolean> {
  const snap = await getDoc(doc(db, "onboarding_status", uid));
  return snap.exists();
}

export async function markOnboardingComplete(uid: string): Promise<void> {
  await setDoc(doc(db, "onboarding_status", uid), { completed_at: serverTimestamp() });
}
