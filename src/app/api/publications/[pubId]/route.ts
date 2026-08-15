import { NextResponse } from "next/server";

import { db } from "@/lib/firebase-admin";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";
import { isValidHttpUrl } from "@/lib/url-validation";
import type { Publication } from "@/lib/types";

interface PatchBody {
  name?: string;
  description?: string;
  logo_url?: string;
  cover_url?: string;
  website_url?: string;
  disclosure_policy?: string;
  status?: "active" | "archived";
}

// Owner-only — docs/02-database-design-doc.md §3 doesn't specify who may
// edit an existing Publication's own details, only who may create one and
// who may review submissions (`editor_uids`). Scoped to `owner_uid` only,
// same reasoning `owner_uid`/`editor_uids` already split those two
// responsibilities: an editor can approve/reject submissions but shouldn't
// be able to unilaterally rebrand or archive the Publication itself.
export async function PATCH(request: Request, { params }: { params: Promise<{ pubId: string }> }) {
  const { pubId } = await params;
  try {
    const decoded = await verifyRequest(request);
    const ref = db.collection("publications").doc(pubId);
    const snap = await ref.get();
    if (!snap.exists) throw new AuthError(404, "Publication not found");
    const publication = snap.data() as Publication;
    if (publication.owner_uid !== decoded.uid) throw new AuthError(403, "Only the owner may edit this Publication");

    const body = (await request.json()) as PatchBody;
    const update: Partial<Publication> = {};
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) throw new AuthError(400, "name cannot be empty");
      update.name = name;
    }
    if (body.description !== undefined) update.description = body.description.trim().slice(0, 500);
    if (body.logo_url !== undefined) update.logo_url = body.logo_url.trim() || null;
    if (body.cover_url !== undefined) update.cover_url = body.cover_url.trim() || null;
    if (body.website_url !== undefined) {
      const websiteUrl = body.website_url.trim();
      // Validated (unlike logo_url/cover_url above, which this route has
      // never validated) because this one goes straight into the
      // Organization JSON-LD's `sameAs` — a malformed value there is a
      // silent structured-data defect, not just a broken <img>.
      if (websiteUrl && !isValidHttpUrl(websiteUrl)) throw new AuthError(400, "website_url must be a valid http(s) URL");
      update.website_url = websiteUrl || null;
    }
    if (body.disclosure_policy !== undefined) update.disclosure_policy = body.disclosure_policy.trim() || null;
    if (body.status !== undefined) update.status = body.status;

    await ref.update(update);
    return NextResponse.json({ publication: { ...publication, ...update } });
  } catch (err) {
    return authErrorResponse(err, "PATCH /api/publications/[pubId]");
  }
}
