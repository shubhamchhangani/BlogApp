"use client";

import { getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Same analystauth project as analyst-client-v20-standalone (the main app)
// and bright-analyst-internal — a Bright Analyst customer who's already
// signed in elsewhere can sign in here with the exact same account, not a
// separate signup system. Values are public web-client config (restricted
// via Firebase Auth authorized domains + Firestore rules, not secrets).
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();

// Client-side Firestore — used ONLY for the small set of direct,
// rules-validated client writes (claps, per docs/02-database-design-doc.md
// §9): self-scoped, bounded, no HTML sanitization involved. Every other
// mutation (blog_posts, blog_authors, responses) stays server-mediated
// through src/app/api/* — see MANUAL.md's "server-mediated writes only" rule.
export const db = getFirestore(firebaseApp);
