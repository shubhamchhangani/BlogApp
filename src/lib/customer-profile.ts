"use client";

import { doc, getDoc } from "firebase/firestore";

import { db } from "@/lib/firebase-client";

// Read-only reference into analyst-client-v20-standalone's `customers/{uid}`
// collection — the canonical identity doc for anyone who's ever used the
// Bright Analyst SaaS product. Both apps run against the same Firebase
// project, so a signed-in person's Auth uid is identical in both (see
// firebase-client.ts's own comment) — that repo's firestore.rules already
// grants `allow read: if isOwner(uid)`, so this Just Works with zero rules
// changes on either side.
//
// Used here for the one-time prefill of a brand-new blog_authors/{uid}
// profile at signup/onboarding time. displayName/bio genuinely are
// independently-editable from that point on (blog_authors is this app's own
// profile, with fields customers/{uid} doesn't even have). The photo is the
// one exception: customers/{uid}.photoUrl is treated as the PRIMARY source
// for it — see api/authors/me/route.ts's reconcilePhotoFromCustomer, which
// re-syncs blog_authors/{uid}.photo_url from here on every profile fetch,
// not just at signup. A photo changed on this app also writes straight back
// to customers/{uid}.photoUrl (see api/authors/me/photo/route.ts), so the
// two apps' photos stay in sync in both directions.
export interface CustomerIdentity {
  displayName: string;
  photoUrl: string;
}

export async function getCustomerIdentity(uid: string): Promise<CustomerIdentity | null> {
  try {
    const snap = await getDoc(doc(db, "customers", uid));
    if (!snap.exists()) return null;
    const data = snap.data() as { displayName?: string; photoUrl?: string };
    if (!data.displayName && !data.photoUrl) return null;
    return { displayName: data.displayName ?? "", photoUrl: data.photoUrl ?? "" };
  } catch {
    // A blog-only user with no customers/{uid} doc gets a permission-denied
    // read here in some rule configurations (isOwner(uid) is satisfied, but
    // being defensive costs nothing) — treat any failure the same as "no
    // SaaS account exists," never a hard error blocking signup/onboarding.
    return null;
  }
}
