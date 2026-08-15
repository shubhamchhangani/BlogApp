import "server-only";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

// Three environments, three credential sources, checked in order:
// 1. Vercel (and any other non-GCP host): no local filesystem persists
//    between invocations and there's no attached GCP service account, so
//    neither of the other two paths works. FIREBASE_SERVICE_ACCOUNT_JSON
//    carries the full service-account key as a JSON string env var,
//    parsed at cold-start and passed to cert() directly (not a file path).
// 2. Local dev: GOOGLE_APPLICATION_CREDENTIALS points at
//    secrets/firebase-service-account.json (a real file on disk).
// 3. Production on Firebase App Hosting: neither env var is set — the
//    Cloud Run service's attached service account provides Application
//    Default Credentials automatically, so initializeApp() with no args
//    is correct there.
function resolveCredential() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON));
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return cert(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  }
  return undefined;
}

const credential = resolveCredential();
const app = getApps().length ? getApps()[0] : initializeApp(credential ? { credential } : undefined);

export const db = getFirestore(app);
export const adminApp = app;
export { FieldValue };

