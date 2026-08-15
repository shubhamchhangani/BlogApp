import { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";

export const metadata: Metadata = {
  title: "Dashboard - Bright Analyst",
};

// The consolidated dashboard shell, added to this session as the single
// entry point for everything content/social — Stories/Stats (your own
// content) and Followers/Following/Blocked (your own relationships), all
// under one nav, one click from the account menu's new "Dashboard" link.
// Settings (Account/Publishing/Appearance/Notifications/Privacy — a
// genuinely different concern, account PREFERENCES rather than your
// content/activity) deliberately stays its own separate page rather than
// being folded in here too — Medium itself keeps "your stories" and
// "settings" as two destinations from the same avatar menu, not one
// mega-page — this nav just always keeps one click to get there.
const NAV_ITEMS = [
  { href: "/me/followers", label: "Followers" },
  { href: "/me/following", label: "Following" },
  { href: "/me/blocked", label: "Blocked" },
] as const;

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-invoke-path") || "";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col md:flex-row gap-12">
        {/* Left rail nav */}
        <div className="w-full md:w-48 shrink-0">
          <h1 className="text-xl font-bold mb-6">Dashboard</h1>
          <nav className="flex md:flex-col gap-2 overflow-x-auto">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors ${
                  pathname.startsWith(item.href) ? "bg-muted font-medium" : "hover:bg-muted/50"
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="my-1 border-t border-border md:my-2" />
            <Link href="/settings?tab=publishing" className="rounded-md px-3 py-2 text-sm whitespace-nowrap opacity-70 hover:bg-muted/50 hover:opacity-100">
              Settings
            </Link>
          </nav>
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
