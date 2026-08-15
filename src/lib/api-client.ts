"use client";

import { auth } from "@/lib/firebase-client";
import type { BlogAuthor, BlogPost, BlogResponse, Publication, PublicationSubmission } from "@/lib/types";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiError(401, "Not signed in");
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body.error ?? "Request failed");
  return body as T;
}

export function getMyAuthorProfile() {
  return request<{ profile: BlogAuthor | null }>("/api/authors/me");
}

// Server-mediated (see that route's own comment) — the followee has no
// client-side path to delete someone else's follow doc directly.
export function removeFollower(followerUid: string) {
  return request<{ removed: boolean }>(`/api/authors/me/followers/${encodeURIComponent(followerUid)}`, { method: "DELETE" });
}

export function saveMyAuthorProfile(profile: {
  display_name: string;
  title: string;
  bio: string;
  photo_url?: string;
  followers_visibility?: "public" | "private";
}) {
  return request<{ profile: BlogAuthor }>("/api/authors/me", { method: "POST", body: JSON.stringify(profile) });
}

export function getMyPosts() {
  return request<{ posts: BlogPost[] }>("/api/posts/mine");
}

export function getPost(slug: string) {
  return request<{ post: BlogPost }>(`/api/posts/${encodeURIComponent(slug)}`);
}

interface PostPayload {
  title: string;
  subheadline: string;
  html_content: string;
  entities: string[];
  conflict_of_interest: string;
  disclaimer_ack: boolean;
  status: "draft" | "published" | "unlisted";
}

export function createPost(input: PostPayload) {
  return request<{ post: BlogPost }>("/api/posts", { method: "POST", body: JSON.stringify(input) });
}

export function updatePost(slug: string, input: Partial<PostPayload>) {
  return request<{ post: BlogPost }>(`/api/posts/${encodeURIComponent(slug)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deletePost(slug: string) {
  return request<{ deleted: boolean }>(`/api/posts/${encodeURIComponent(slug)}`, { method: "DELETE" });
}

export function createResponse(slug: string, input: { text: string; parent_response_id: string | null; highlight_id?: string | null }) {
  return request<{ response: BlogResponse }>(`/api/posts/${encodeURIComponent(slug)}/responses`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteResponse(slug: string, responseId: string) {
  return request<{ deleted: boolean }>(`/api/posts/${encodeURIComponent(slug)}/responses/${encodeURIComponent(responseId)}`, {
    method: "DELETE",
  });
}

// Same DELETE endpoint as deleteResponse() above — the route itself branches
// on WHO's calling it (response author → "removed", post owner → "hidden",
// see that route's own comment) — this is just a differently-named call site
// for the post-owner moderation UI, so the calling code reads clearly.
export function hideResponse(slug: string, responseId: string) {
  return request<{ hidden: boolean }>(`/api/posts/${encodeURIComponent(slug)}/responses/${encodeURIComponent(responseId)}`, {
    method: "DELETE",
  });
}

export function unhideResponse(slug: string, responseId: string) {
  return request<{ response: BlogResponse }>(`/api/posts/${encodeURIComponent(slug)}/responses/${encodeURIComponent(responseId)}/unhide`, {
    method: "POST",
  });
}

// Post-owner-only — the responses NOT included in the public
// listVisibleResponses() SSR fetch, fetched client-side once useAuth()
// confirms the viewer actually owns the post (see response-thread.tsx).
export function getHiddenResponses(slug: string) {
  return request<{ responses: BlogResponse[] }>(`/api/posts/${encodeURIComponent(slug)}/responses/hidden`);
}

// Doesn't go through request() — that helper always sends
// Content-Type: application/json, which would break a multipart upload
// (the browser needs to set Content-Type itself, with the correct
// multipart boundary, when the body is a FormData).
export async function uploadImage(file: File): Promise<{ url: string }> {
  const user = auth.currentUser;
  if (!user) throw new ApiError(401, "Not signed in");
  const token = await user.getIdToken();
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch("/api/uploads/image", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body.error ?? "Upload failed");
  return body as { url: string };
}

// Doesn't go through request() — this endpoint is deliberately
// unauthenticated (public data, see the route's own comment), and
// request() always requires a signed-in user / sends a Bearer token.
export async function getTopicsFeed(topicIds: string[]): Promise<{ posts: BlogPost[] }> {
  if (topicIds.length === 0) return { posts: [] };
  const response = await fetch(`/api/topics/feed?topics=${encodeURIComponent(topicIds.join(","))}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body.error ?? "Request failed");
  return body as { posts: BlogPost[] };
}

// Same reasoning as getTopicsFeed above — public data, unauthenticated.
export async function getPublicationsFeed(pubIds: string[]): Promise<{ posts: BlogPost[] }> {
  if (pubIds.length === 0) return { posts: [] };
  const response = await fetch(`/api/publications/feed?pubs=${encodeURIComponent(pubIds.join(","))}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, body.error ?? "Request failed");
  return body as { posts: BlogPost[] };
}

export function createPublication(input: { name: string; description: string; logo_url?: string; cover_url?: string; disclosure_policy?: string }) {
  return request<{ publication: Publication }>("/api/publications", { method: "POST", body: JSON.stringify(input) });
}

export function updatePublication(
  pubId: string,
  input: Partial<{
    name: string;
    description: string;
    logo_url: string;
    cover_url: string;
    website_url: string;
    disclosure_policy: string;
    status: "active" | "archived";
  }>,
) {
  return request<{ publication: Publication }>(`/api/publications/${encodeURIComponent(pubId)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function addPublicationEditor(pubId: string, email: string) {
  return request<{ editor_uids: string[] }>(`/api/publications/${encodeURIComponent(pubId)}/editors`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function removePublicationEditor(pubId: string, uid: string) {
  return request<{ editor_uids: string[] }>(`/api/publications/${encodeURIComponent(pubId)}/editors/${encodeURIComponent(uid)}`, {
    method: "DELETE",
  });
}

export function getSubmissions(pubId: string) {
  return request<{ submissions: PublicationSubmission[] }>(`/api/publications/${encodeURIComponent(pubId)}/submissions`);
}

export function submitToPublication(pubId: string, postSlug: string) {
  return request<{ submission: PublicationSubmission }>(`/api/publications/${encodeURIComponent(pubId)}/submissions`, {
    method: "POST",
    body: JSON.stringify({ post_slug: postSlug }),
  });
}

export function decideSubmission(pubId: string, postSlug: string, decision: "approved" | "rejected", reviewNote?: string) {
  return request<{ decided: string }>(`/api/publications/${encodeURIComponent(pubId)}/submissions/${encodeURIComponent(postSlug)}/decide`, {
    method: "POST",
    body: JSON.stringify({ decision, review_note: reviewNote }),
  });
}

export interface LinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string;
}

export function fetchLinkPreview(url: string) {
  return request<{ preview: LinkPreview }>("/api/link-preview", { method: "POST", body: JSON.stringify({ url }) });
}

export { ApiError };
