import "server-only";

import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { NextResponse } from "next/server";

import { adminApp } from "@/lib/firebase-admin";

export class AuthError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Bearer <idToken> -> verified decoded token, or throws AuthError. Mirrors
 * marketing-engine/app/auth.py's require_internal_user() shape (verify via
 * the Admin SDK against the same analystauth project) minus its
 * @brightanalyst.com email-domain restriction — this app is open publishing,
 * any valid account may authenticate. checkRevoked:true matters specifically
 * BECAUSE there's no plan-tier or moderation backstop here: a disabled
 * account must lose publish rights immediately, not just at next natural
 * token refresh. */
export async function verifyRequest(request: Request): Promise<DecodedIdToken> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    throw new AuthError(401, "Missing bearer token");
  }
  const token = header.slice("Bearer ".length).trim();
  try {
    return await getAuth(adminApp).verifyIdToken(token, true);
  } catch {
    throw new AuthError(401, "Invalid or expired token");
  }
}

/** Soft version of verifyRequest that returns null if the token is missing
 * or invalid, rather than throwing. Used for routes that have different
 * behavior for anonymous vs. authenticated callers. */
export async function verifyOptionalRequest(request: Request): Promise<DecodedIdToken | null> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice("Bearer ".length).trim();
  try {
    return await getAuth(adminApp).verifyIdToken(token, true);
  } catch {
    return null;
  }
}

/** Same as verifyRequest, but additionally requires a verified email — the
 * safety floor for any action that publishes something publicly (not a
 * moderation gate, pure identity hygiene: Google sign-in is always
 * verified, email/password signup isn't, and blocking unverified throwaway
 * emails from publishing is cheap and uncontroversial even under an
 * otherwise-open publishing policy). */
export async function verifyRequestForPublish(request: Request): Promise<DecodedIdToken> {
  const decoded = await verifyRequest(request);
  if (!decoded.email_verified) {
    throw new AuthError(403, "Email must be verified before publishing");
  }
  return decoded;
}

/** Centralized so every route handler gets logging for free from one place,
 * rather than duplicating console.error at each catch site. AuthError cases
 * (expected control flow — 401/403/404/400/429) are NOT logged as errors;
 * only genuinely unexpected exceptions are, since Firebase App Hosting runs
 * on Cloud Run, which ships stdout/stderr to Google Cloud Logging
 * automatically — no new service/dependency needed, just actually calling
 * this. `context` (e.g. "PATCH /api/posts/[slug]") makes the log traceable
 * back to a specific route without needing a stack-trace-only guess. */
export function authErrorResponse(err: unknown, context?: string): NextResponse {
  if (err instanceof AuthError) {
    // 4xx AuthErrors are expected control flow (missing/invalid token, not
    // owned, not found, bad input, rate-limited) — not logged as errors. A
    // 5xx AuthError (e.g. "could not create post after retries") is a real
    // failure even though it's a typed AuthError, so it still gets logged.
    if (err.status >= 500) console.error(`[${context ?? "unknown route"}] ${err.message}`);
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error(`[${context ?? "unknown route"}] unexpected error`, err);
  return NextResponse.json({ error: "Internal error" }, { status: 500 });
}
