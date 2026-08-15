import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequestForPublish } from "@/lib/server-auth";
import { generateUniquePublicationSlug } from "@/lib/slug";
import type { Publication } from "@/lib/types";

interface CreateBody {
  name?: string;
  description?: string;
  logo_url?: string;
  cover_url?: string;
  disclosure_policy?: string;
}

// Same isInternalTeam() email-domain check firestore.rules already uses for
// the marketing_* collections — reimplemented here (not shared code)
// because it's evaluated against the ADMIN-SDK-VERIFIED decoded token in a
// route handler, not inside a Firestore rule; the two enforce the same
// policy in two different layers, same as every other server-mediated
// collection in this app. See Publication's own comment in types.ts for why
// this is the simpler of the two gating options the schema doc left open
// (admin allowlist vs. a self-serve request queue).
function isInternalTeamEmail(email: string | undefined): boolean {
  return !!email && /@brightanalyst\.com$/i.test(email);
}

// Publications are NOT open self-serve creation like personal posting is —
// docs/02-database-design-doc.md §3. Gated to @brightanalyst.com accounts
// for v1; no rate limiting needed on top of that (the gate itself is the
// abuse control, unlike open-to-anyone /api/posts).
export async function POST(request: Request) {
  try {
    const decoded = await verifyRequestForPublish(request);
    if (!isInternalTeamEmail(decoded.email)) {
      throw new AuthError(403, "Only Bright Analyst team accounts may create a Publication");
    }

    const body = (await request.json()) as CreateBody;
    const name = (body.name ?? "").trim();
    if (!name) throw new AuthError(400, "name is required");

    let doc: Publication | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = await generateUniquePublicationSlug(attempt === 0 ? name : `${name}-${attempt}`);
      const candidate: Publication = {
        pub_id: slug,
        name,
        slug,
        description: (body.description ?? "").trim().slice(0, 500),
        logo_url: body.logo_url?.trim() || null,
        cover_url: body.cover_url?.trim() || null,
        owner_uid: decoded.uid,
        editor_uids: [decoded.uid],
        disclosure_policy: body.disclosure_policy?.trim() || null,
        status: "active",
        created_at: new Date().toISOString(),
      };
      try {
        await db.collection("publications").doc(slug).create(candidate);
        doc = candidate;
        break;
      } catch (writeErr) {
        const code = (writeErr as { code?: number })?.code;
        if (code !== 6) throw writeErr; // 6 = ALREADY_EXISTS
      }
    }
    if (!doc) throw new AuthError(500, "Could not create Publication — please try again");

    return NextResponse.json({ publication: doc }, { status: 201 });
  } catch (err) {
    return authErrorResponse(err, "POST /api/publications");
  }
}
