import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { collection, documentId, getDocs, query, where } from "firebase/firestore";

import { auth, db } from "@/lib/firebase-client";
import { subscribeToNotifications } from "@/lib/notifications";
import type { BlogAuthor, BlogPost, Notification } from "@/lib/types";

// Client-side, post-hydration, signed-in-user-only data ONLY — see
// docs/01-frontend-design-doc.md §6. Never import this into, or use it as
// the source of truth for, a Server Component / SSR-ISR route (/[slug],
// /latest, /trending, /topics/*, /ticker/*, /sector/*, /author/[slug],
// /publication/*) — those keep fetching server-side exactly as before.
// This exists to fix a confirmed real bug: getMyAuthorProfile()/getMyPosts()
// were each independently re-fetched by several client components with no
// shared cache, plus an N+1 getDoc loop in one editor list.
export const blogApi = createApi({
  reducerPath: "blogApi",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api",
    prepareHeaders: async (headers) => {
      const user = auth.currentUser;
      if (user) headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
      return headers;
    },
  }),
  tagTypes: ["MyProfile", "MyPosts"],
  endpoints: (builder) => ({
    getMyAuthorProfile: builder.query<{ profile: BlogAuthor | null }, void>({
      query: () => "/authors/me",
      providesTags: ["MyProfile"],
    }),

    saveMyAuthorProfile: builder.mutation<
      { profile: BlogAuthor },
      {
        display_name: string;
        title: string;
        bio: string;
        photo_url?: string;
        followers_visibility?: "public" | "private";
        social_links?: { platform: string; url: string }[];
      }
    >({
      query: (body) => ({ url: "/authors/me", method: "POST", body }),
      invalidatesTags: ["MyProfile"],
    }),

    // fetchBaseQuery passes FormData through as-is (no JSON stringify, no
    // Content-Type override) — same multipart pattern as the post editor's
    // own image uploads, just against a dedicated route so the result also
    // gets written back to customers/{uid}.photoUrl server-side.
    changeMyAuthorPhoto: builder.mutation<{ photo_url: string }, FormData>({
      query: (formData) => ({ url: "/authors/me/photo", method: "POST", body: formData }),
      invalidatesTags: ["MyProfile"],
    }),

    getMyPosts: builder.query<{ posts: BlogPost[]; stats?: Record<string, { clap_total: number; response_count: number }> }, void>({
      query: () => "/posts/mine",
      providesTags: ["MyPosts"],
    }),

    // Bypasses the REST baseQuery entirely — same direct-Firestore-read
    // EditorRow already did per-row, just batched into one chunked `in`
    // query instead of N individual getDoc calls. RTK Query's queryFn
    // escape hatch is exactly built for "this endpoint's source isn't the
    // app's own REST API."
    getAuthorProfilesBatch: builder.query<Record<string, BlogAuthor | null>, string[]>({
      queryFn: async (uids) => {
        const unique = Array.from(new Set(uids));
        const result: Record<string, BlogAuthor | null> = {};
        for (const id of unique) result[id] = null;

        for (let i = 0; i < unique.length; i += 30) {
          const chunk = unique.slice(i, i + 30);
          const snap = await getDocs(query(collection(db, "blog_authors"), where(documentId(), "in", chunk)));
          snap.forEach((doc) => {
            result[doc.id] = doc.data() as BlogAuthor;
          });
        }
        return { data: result };
      },
    }),

    // Bridges notifications.ts's existing onSnapshot listener into the RTK
    // Query cache via onCacheEntryAdded, so the header bell and a full
    // /notifications history page can share ONE live connection instead of
    // each mounting its own — the same duplicate-listener problem this file
    // exists to fix elsewhere, at smaller scale.
    getNotifications: builder.query<Notification[], string>({
      queryFn: () => ({ data: [] }),
      async onCacheEntryAdded(uid, { updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        await cacheDataLoaded;
        const unsubscribe = subscribeToNotifications(uid, (notifs) => updateCachedData(() => notifs));
        await cacheEntryRemoved;
        unsubscribe();
      },
    }),
  }),
});

export const {
  useGetMyAuthorProfileQuery,
  useSaveMyAuthorProfileMutation,
  useChangeMyAuthorPhotoMutation,
  useGetMyPostsQuery,
  useGetAuthorProfilesBatchQuery,
  useGetNotificationsQuery,
} = blogApi;
