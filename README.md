# bright-analyst-blog

The public-facing blog at brightanalyst.blog — replaces the original WordPress-based publishing target. Built as a custom Next.js app instead of WordPress because the team knows React/Next.js, not WordPress/PHP; see project memory (`project_marketing_content_tool.md`) for the full reasoning.

Two content sources, one unified `blog_posts` collection: house content is generated/reviewed in `bright-analyst-internal` and published by `marketing-engine`'s `publishers/blog.py` (Admin SDK), and community content is written directly by any signed-in Bright Analyst account (same Firebase project, no separate signup) through this app's own auth-gated `/write` editor and `/api/posts/*` route handlers. See `MANUAL.md` for the full route list, data model, and — importantly — a list of manual deployment steps still required (Firestore composite indexes + rules aren't deployed yet).

## Stack

Next.js (App Router, SSG + ISR) + TypeScript + Tailwind + `@tailwindcss/typography` (article body styling) + Chart.js (embedded interactive charts, same components as `bright-analyst-internal`'s preview mode, ported since there's no shared-package mechanism across these repos) + `firebase-admin` (server-only Firestore reads — no client-side Firebase SDK, no auth needed since the collection is public-read).

## Setup

```bash
npm install
cp /Users/shubhamchhangani/Work/marketing-engine/secrets/firebase-service-account.json secrets/   # or from report-engine's secrets/ dir
cp .env.local.example .env.local          # already points at the shared analystauth Firebase project
npm run dev -- --port 3002
```

See `MANUAL.md` for the full command/env-var/gotcha reference.

## Deploying — Firebase App Hosting (not the static Hosting used by bright-analyst-internal)

This app needs real SSR/ISR (a public blog needs fresh content without a full rebuild, unlike the internal tool's auth-gated static export), so it deploys via [Firebase App Hosting](https://firebase.google.com/docs/app-hosting), not a static Hosting target. App Hosting requires:

- The Blaze (pay-as-you-go) plan on the `analystauth` Firebase project.
- A GitHub repo connected via `firebase apphosting:backends:create` (App Hosting deploys are GitHub-push-triggered, not `firebase deploy` from the CLI directly).
- No env vars needed in `apphosting.yaml` — `firebase-admin` picks up Application Default Credentials automatically from the Cloud Run service's attached service account in production; the `GOOGLE_APPLICATION_CREDENTIALS` file path in `.env.local` is local-dev-only.

Once a backend exists, connect the `brightanalyst.blog` custom domain via the Firebase Console.

## Status

Fully built and live-verified end-to-end (real article generated in `marketing-engine`, published to Firestore, rendered correctly here): article listing (`/`), article detail (`/[slug]`) with embedded Chart.js charts and schema.org `Article` structured data, `sitemap.xml`/`robots.txt`. Not yet deployed — needs the App Hosting backend created (Blaze plan + GitHub connection, see above).
