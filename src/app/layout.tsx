import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import Script from "next/script";
import { ThemeProvider } from "next-themes";
import { ViewTransitions } from "next-view-transitions";
import "./globals.css";

import { AuthModalProvider } from "@/components/auth-modal";
import { HeaderNav } from "@/components/header-nav";
import { LeftRail } from "@/components/left-rail";
import { MainContent } from "@/components/main-content";
import { OnboardingGate } from "@/components/onboarding-gate";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SuppressKnownWarnings } from "@/components/suppress-known-warnings";
import { AuthProvider } from "@/lib/auth-context";
import { safeJsonLd } from "@/lib/json-ld";
import { StoreProvider } from "@/lib/store-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Headings and pull-quotes only (see globals.css's prose overrides) — body
// copy stays Geist Sans. "Serif signals authority, sans signals precision,"
// the same split the FT/NYT commission bespoke type for, per the design
// research this redesign is based on.
const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const SITE_URL = "https://brightanalyst.blog";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Bright Analyst Blog — Data-Driven Market Analysis",
    template: "%s | Bright Analyst Blog",
  },
  description: "Ticker deep-dives, sector analysis, and market comparisons backed by real financial data — from the team behind Bright Analyst.",
  openGraph: {
    siteName: "Bright Analyst Blog",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BA Blog",
  },
  icons: {
    apple: "/apple-touch-icon.png",
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#8a6323",
};

// Sitewide Organization + WebSite JSON-LD — separate from each article's own
// Article block ([slug]/page.tsx), rendered once here rather than repeated
// per page.
const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Bright Analyst",
  url: "https://brightanalyst.com",
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Bright Analyst Blog",
  url: SITE_URL,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // ViewTransitions (next-view-transitions) must wrap <html> itself, per
    // that package's own docs — see feed→article transitions wired via its
    // <Link> in post-card.tsx. Chosen over React/Next's own experimental
    // ViewTransition integration because neither is available in this repo's
    // installed (and already-latest-stable) react@19.2.8/next@16.3.0 —
    // confirmed by grepping node_modules directly, not assumed — and pinning
    // a live app to a canary/experimental channel for this alone isn't a
    // reasonable tradeoff. This library is a thin, focused wrapper around the
    // standards-based `document.startViewTransition()` browser API (a no-op,
    // not an error, on browsers that don't support it yet).
    <ViewTransitions>
      <html
        lang="en"
        // next-themes sets data-theme client-side after mount (reading
        // localStorage or resolving "system"), which necessarily differs from
        // the server's first-pass render — suppressHydrationWarning on just
        // this element is next-themes' own documented fix, not a blanket
        // opt-out of hydration checking.
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} ${sourceSerif.variable} h-full antialiased`}
      >
        <body className="min-h-full flex flex-col">
          {/* Skip-to-main-content link — WCAG 2.4.1 (Bypass Blocks). Visually
              hidden until focused; a screen reader or keyboard user pressing Tab
              first lands here and can jump straight to <main>, skipping the
              repeated nav. `focus:not-sr-only` is Tailwind's built-in reveal. */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-4 focus:left-4 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:ring-2 focus:ring-primary"
          >
            Skip to main content
          </a>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationJsonLd) }} />
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteJsonLd) }} />
          {/* Patches console.error to filter next-themes' known, confirmed-
              harmless React 19 script-tag warning — see that file's own
              comment. Its patch runs at module-evaluation time (before any
              component renders), so placement here vs. deeper in the tree
              doesn't affect timing — kept next to ThemeProvider since
              that's the component it's specifically working around. */}
          <SuppressKnownWarnings />
          {/* "light"/"dark" are next-themes' own built-in names for system-preference
              resolution (see docs/01 §13) — labeled "White"/"Black" in the UI
              (theme-picker.tsx); "reading" is the new custom theme. */}
          <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem themes={["light", "dark", "reading"]}>
            {/* StoreProvider is a "use client" wrapper around {children} —
                see its own file comment for why this can't leak SSR/SEO
                content into client-only rendering. RTK/RTK Query is scoped
                to client-only, post-hydration, signed-in-user-only data
                (docs/01-frontend-design-doc.md §6) and must never become the
                source of truth for anything rendered below via Server
                Components + ISR. */}
            <StoreProvider>
              <AuthProvider>
                <ConfirmProvider>
                  <AuthModalProvider>
                    <TooltipProvider delay={300}>
                      <OnboardingGate />
                      <HeaderNav />
                      <LeftRail />
                      <MainContent>{children}</MainContent>
                      <Toaster />
                    </TooltipProvider>
                  </AuthModalProvider>
                </ConfirmProvider>
              </AuthProvider>
            </StoreProvider>
          </ThemeProvider>
          <footer className="border-t border-border px-6 py-8 text-center text-sm opacity-70">
            <p>Content on this blog is for informational purposes only and does not constitute investment advice.</p>
            <p className="mt-2">
              <a href="https://brightanalyst.com" className="underline">
                brightanalyst.com
              </a>
            </p>
          </footer>
          {/* Service worker registration — next/script (not a raw <script>) so
              it's actually inserted via document.createElement + appendChild
              and reliably executes; React only runs inline <script> content
              when the browser's HTML parser sees it in the initial document,
              not when React sets it via dangerouslySetInnerHTML on client
              renders. Deferred to after load via 'load' event to avoid
              blocking initial paint. Skipped if the browser doesn't support SW
              (Firefox Private Browsing, older Safari) — graceful degradation,
              not a hard error. */}
          <Script
            id="sw-register"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `if ('serviceWorker' in navigator) { window.addEventListener('load', function() { navigator.serviceWorker.register('/sw.js'); }); }`,
            }}
          />
        </body>
      </html>
    </ViewTransitions>
  );
}
