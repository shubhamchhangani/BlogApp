import { NextResponse } from "next/server";

import { fetchLinkPreview } from "@/lib/fetch-link-preview";
import { checkAndConsumeRateLimit } from "@/lib/rate-limit";
import { AuthError, authErrorResponse, verifyRequest } from "@/lib/server-auth";

// Signed-in only (verifyRequest, not verifyRequestForPublish) — this is a
// drafting aid the editor calls on paste, not a publish action itself; the
// real security boundary for what ends up in a PUBLISHED post is
// sanitize-html.ts's own re-validation, unchanged by whatever this route
// returns.
export async function POST(request: Request) {
  try {
    const decoded = await verifyRequest(request);

    const { allowed, retryAfterMs } = await checkAndConsumeRateLimit("link_preview", decoded.uid);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many link previews requested recently — try again later." },
        { status: 429, headers: retryAfterMs ? { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } : undefined },
      );
    }

    const body = await request.json().catch(() => null);
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    if (!url) throw new AuthError(400, "Missing url");

    const preview = await fetchLinkPreview(url);
    if (preview) return NextResponse.json({ preview });

    // Graceful degradation, not a 4xx — a blocked host, a timeout, or a page
    // with no OG tags all fall back to a minimal hostname-only card rather
    // than failing the paste outright (matches how every real link-preview
    // feature degrades). Still validates the raw input is at least a
    // well-formed http(s) URL before accepting it as a fallback card.
    let fallbackUrl: URL;
    try {
      fallbackUrl = new URL(url);
    } catch {
      throw new AuthError(400, "Not a valid URL");
    }
    if (fallbackUrl.protocol !== "http:" && fallbackUrl.protocol !== "https:") {
      throw new AuthError(400, "Only http/https links are supported");
    }
    return NextResponse.json({
      preview: { url: fallbackUrl.toString(), title: null, description: null, image: null, siteName: fallbackUrl.hostname },
    });
  } catch (err) {
    return authErrorResponse(err, "POST /api/link-preview");
  }
}
