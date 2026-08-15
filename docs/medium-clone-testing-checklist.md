# Medium Clone — Feature Testing Checklist

Use this as a reference doc when writing React Testing Library (unit/integration) and Playwright (e2e) tests. Each item lists the expected behavior so tests can assert against real Medium workflow, not just presence of UI.

---

## 1. Authentication & Onboarding
- [ ] Sign up with email/password — validation errors for invalid email, weak password, duplicate email
- [ ] Sign up with Google/social OAuth
- [ ] Login with correct/incorrect credentials
- [ ] Logout clears session and redirects to home
- [ ] Forgot password / reset password flow
- [ ] Protected routes redirect unauthenticated users to login
- [ ] Session persistence on page refresh (token/cookie)
- [ ] Onboarding: topic selection / interests prompt after first signup

## 2. Editor / Writing
- [ ] Create new story — title, subtitle, body
- [ ] Rich text formatting: bold, italic, headings (H1/H2), blockquote, links, ordered/unordered lists
- [ ] Insert image (drag-drop, paste, file picker), image captions
- [ ] Embed code block with syntax highlighting
- [ ] Embed external content (tweet, gist, YouTube) if supported
- [ ] Autosave draft while typing (debounced save, no data loss on refresh)
- [ ] Manual save as draft
- [ ] Preview post before publishing
- [ ] Word count / read-time estimate updates live
- [ ] Undo/redo in editor

## 3. Publishing Workflow
- [ ] Publish flow: add tags/topics (max limit, e.g. 5), choose cover image
- [ ] Publish to personal profile vs a publication (if publications supported)
- [ ] Edit published post — changes persist, "last edited" timestamp updates
- [ ] Unpublish / delete post (with confirmation dialog)
- [ ] Post visibility: public vs unlisted/draft
- [ ] Slug/URL generation from title, uniqueness handling

## 4. Reading Experience
- [ ] Post page renders title, author, date, read time, tags
- [ ] Images/embeds render correctly inside post body
- [ ] Reading progress indicator (scroll-based bar)
- [ ] Responsive typography (mobile/tablet/desktop)
- [ ] 404 page for non-existent post/slug

## 5. Engagement
- [ ] Clap/like a post (increment count, prevent double-count abuse per user rules)
- [ ] Un-clap / remove clap
- [ ] Comment on a post (nested/threaded replies if supported)
- [ ] Edit/delete own comment
- [ ] Highlight text in a post (if supported) and view others' highlights
- [ ] Clap/comment counts sync in real time or on refresh

## 6. Follow & Social
- [ ] Follow/unfollow a user
- [ ] Follow/unfollow a publication or tag
- [ ] Follower/following counts update correctly
- [ ] Following feed shows posts only from followed users/tags

## 7. Discovery & Feed
- [ ] Home feed shows recommended/for-you posts
- [ ] Tag/topic pages list posts filtered by tag
- [ ] Search — by title, author, tag; empty state for no results
- [ ] Trending/popular posts section (if implemented)
- [ ] Pagination or infinite scroll on feeds

## 8. Profile & Publications
- [ ] View own profile — bio, avatar, list of published posts
- [ ] Edit profile — name, bio, avatar upload, social links
- [ ] View another user's public profile
- [ ] Publication page (if supported) listing all its posts and writers

## 9. Bookmarks / Reading List
- [ ] Save a post to reading list
- [ ] Remove a post from reading list
- [ ] Reading list page lists all saved posts, persists across sessions

## 10. Notifications
- [ ] Notification on new follower
- [ ] Notification on clap/comment on own post
- [ ] Mark notifications as read
- [ ] Notification badge count updates

## 11. Settings
- [ ] Change email/password
- [ ] Notification preferences toggle
- [ ] Account deletion flow (with confirmation)

## 12. Non-Functional / Edge Cases
- [ ] Empty states: no posts, no comments, no followers, no search results
- [ ] Error states: network failure, server error (graceful message, no crash)
- [ ] Loading states/skeletons on slow network (throttle in Playwright)
- [ ] Form validation messages are accessible (screen reader/ARIA)
- [ ] Long title/body/username doesn't break layout (overflow handling)
- [ ] Unauthorized actions (e.g. edit someone else's post) are blocked at UI and API level
- [ ] Console has no errors/warnings during normal flows
- [ ] Mobile responsiveness across key breakpoints (375px, 768px, 1024px+)

---

## Suggested Test Split
- **React Testing Library:** component-level — editor input/formatting, form validation, clap button state, comment form, conditional rendering (empty/error/loading states).
- **Playwright:** full user journeys — signup → write → publish → clap/comment as a second user → follow → check feed/notifications; run cross-browser and at mobile viewport.

## Two-User Test Scenarios (important — many bugs only show here)
1. User A publishes a post → User B claps and comments → User A gets notified.
2. User A follows User B → User B publishes → post appears in User A's following feed.
3. User B tries to edit/delete User A's post via URL manipulation → should be blocked.
