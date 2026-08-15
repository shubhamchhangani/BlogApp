import type { NextConfig } from "next";

// Same Firebase Storage bucket as NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET in
// .env.local — hardcoded rather than read from process.env here because
// next.config.ts's env-loading timing isn't guaranteed across Next.js
// tooling paths, and a silently-undefined bucket would produce a
// remotePatterns entry that matches nothing (pathname "/v0/b/undefined/o/**")
// rather than erroring loudly. Matches this file's sibling SITE_URL constants
// (layout.tsx, sitemap.ts), which are hardcoded literals for the same reason.
const FIREBASE_STORAGE_BUCKET = "analystauth.appspot.com";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // This app's own upload route (src/app/api/uploads/image/route.ts) —
      // public, tokenless URLs (confirmed via storage.rules' public read on
      // blog_post_images/{uid}/{fileName} and the route's own "no download
      // token" comment), so next/image's server-side optimizer fetch is
      // safe with no signed-URL/rotation concerns.
      { protocol: "https", hostname: "firebasestorage.googleapis.com", pathname: `/v0/b/${FIREBASE_STORAGE_BUCKET}/o/**` },
      // Posts written directly to Firestore by the separate marketing-engine
      // pipeline use Python's google-cloud-storage client, which returns a
      // different host shape (blob.public_url after blob.make_public() —
      // no signature/token either). pathname is scoped to this app's own
      // bucket specifically — storage.googleapis.com is a generic shared GCS
      // host, and a bare-hostname pattern would let the optimizer proxy-fetch
      // from *any* public bucket on the internet, not just this one.
      { protocol: "https", hostname: "storage.googleapis.com", pathname: `/${FIREBASE_STORAGE_BUCKET}/**` },
      // A blog_authors/{uid}.photo_url can ALSO be a Google Sign-In avatar
      // straight off the account, not just an uploaded/generated image —
      // see api/authors/me/route.ts's reconcilePhotoFromCustomer(), which
      // pulls this from customers/{uid}.photoUrl on the main SaaS app for
      // Google-authenticated users. Confirmed live 500 (Invalid src prop)
      // on /authors before this entry was added — this is real observed
      // data, not speculative. No path scoping possible/needed here (unlike
      // the two above): this is Google's own fixed avatar-serving host, not
      // a shared general-purpose bucket host.
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  // firebase-admin's auth submodule pulls in jwks-rsa (CommonJS) -> jose
  // (pure ESM) for ID-token verification. Turbopack's server bundler tries
  // to bundle that chain and hits a require()-of-ESM error at runtime —
  // confirmed live on Vercel: every route calling verifyIdToken() (all of
  // src/lib/server-auth.ts's verifyRequest()) 500'd with
  // "Error [ERR_REQUIRE_ESM]: require() of ES Module .../jose/dist/webapi/index.js
  // ... not supported." serverExternalPackages tells Next.js to leave these
  // packages unbundled and resolve them via Node's native require() at
  // runtime instead, which doesn't have this CJS/ESM interop problem —
  // the standard, documented fix for this exact firebase-admin-on-
  // Vercel/serverless class of issue.
  serverExternalPackages: ["firebase-admin"],
};

export default nextConfig;
