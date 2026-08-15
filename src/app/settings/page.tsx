"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { BookOpen, Globe, Lock, Moon, Sun, User, Bell, Shield, Palette, FileText } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthModal } from "@/components/auth-modal";
import { SizedImage } from "@/components/sized-image";
import { useAuth } from "@/lib/auth-context";
import { useChangeMyAuthorPhotoMutation, useGetMyAuthorProfileQuery, useSaveMyAuthorProfileMutation } from "@/lib/api/blog-api";
import { cn } from "@/lib/utils";

// ── Hydration-safe mount guard (same pattern as theme-picker.tsx) ──────────
function useHasMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

// ── Theme section (mirrors theme-picker.tsx OPTIONS) ──────────────────────
const THEME_OPTIONS = [
  { value: "light", label: "White", description: "Clean light background", icon: Sun },
  { value: "dark", label: "Black", description: "OLED-friendly dark mode", icon: Moon },
  { value: "reading", label: "Reading", description: "Warm sepia for long reads", icon: BookOpen },
  { value: "system", label: "System Default", description: "Follows your OS preference", icon: null },
] as const;

// ── Tab definitions ────────────────────────────────────────────────────────
const TABS = [
  { id: "account", label: "Account", icon: User },
  { id: "publishing", label: "Publishing", icon: FileText },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "privacy", label: "Privacy", icon: Shield },
] as const;
type TabId = (typeof TABS)[number]["id"];

// ── Account tab ────────────────────────────────────────────────────────────
function AccountTab() {
  const { user } = useAuth();
  // blog_authors/{uid}.photo_url — same field the header reads, ultimately
  // sourced from customers/{uid}.photoUrl on the main SaaS app (see
  // api/authors/me/route.ts's reconcilePhotoFromCustomer). Not
  // user.photoURL: Firebase Auth's own photoURL is never populated by
  // either app's real photo-upload flow, Google Sign-In or otherwise.
  const { data } = useGetMyAuthorProfileQuery(undefined, { skip: !user });
  const photoUrl = data?.profile?.photo_url;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Account</h2>
        <p className="mt-1 text-sm opacity-70">Your Bright Analyst account details.</p>
      </div>
      <div className="rounded-lg border border-border p-6 space-y-4">
        <div className="flex items-center gap-4">
          {photoUrl && <SizedImage src={photoUrl} alt="" className="size-14 rounded-full" />}
          <div>
            <p className="font-medium">{user?.displayName}</p>
            <p className="text-sm opacity-60">{user?.email}</p>
          </div>
        </div>
        <p className="text-xs opacity-50 border-t border-border pt-4">
          UID: <code className="font-mono">{user?.uid}</code>
        </p>
      </div>
      <p className="text-sm opacity-60">
        To change your name or profile photo, use the{" "}
        <button type="button" className="underline underline-offset-2" onClick={() => document.getElementById("settings-tab-publishing")?.click()}>
          Publishing
        </button>{" "}
        tab — the same photo also appears on your account in the main Bright Analyst platform.
      </p>
    </div>
  );
}

// ── Publishing tab ─────────────────────────────────────────────────────────
function PublishingTab() {
  const { user } = useAuth();
  const { data, isLoading } = useGetMyAuthorProfileQuery(undefined, { skip: !user });
  const [saveProfile, { isLoading: saving }] = useSaveMyAuthorProfileMutation();
  const [changePhoto, { isLoading: uploadingPhoto }] = useChangeMyAuthorPhotoMutation();
  const [displayName, setDisplayName] = useState("");
  const [title, setTitle] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [socialLinks, setSocialLinks] = useState<{ platform: string; url: string }[]>([]);
  // Populate the editable fields from the query result exactly once per
  // signed-in user — React's documented "adjust state during rendering"
  // pattern (a render-time comparison + conditional setState, not a
  // useEffect — this codebase's lint config flags calling setState
  // synchronously inside an effect body), so a later background refetch
  // (e.g. RTK Query's own cache invalidation after a save) can't clobber
  // whatever the user is actively typing.
  const [initializedForUid, setInitializedForUid] = useState<string | null>(null);
  if (!isLoading && user && initializedForUid !== user.uid) {
    setInitializedForUid(user.uid);
    const profile = data?.profile;
    setDisplayName(profile ? profile.display_name : (user.displayName ?? ""));
    setTitle(profile?.title ?? "");
    setBio(profile?.bio ?? "");
    setPhotoUrl(profile?.photo_url ?? "");
    setSocialLinks(profile?.social_links ?? []);
  }
  const loaded = !isLoading;

  const handleSave = async () => {
    try {
      // photoUrl, not user?.photoURL — Firebase Auth's own field is never
      // populated by the real upload flow (see AccountTab's comment), so
      // reading it here would silently blank out an existing photo on
      // every plain name/bio save. This is the same field the photo
      // upload below writes into local state.
      // Blank rows (started via "Add link" but never filled in) are dropped
      // here rather than sent — the route would reject them anyway
      // (sanitizeSocialLinks requires both fields), this just avoids a
      // pointless round-trip.
      const filledSocialLinks = socialLinks.filter((l) => l.platform.trim() && l.url.trim());
      await saveProfile({ display_name: displayName, title, bio, photo_url: photoUrl, social_links: filledSocialLinks }).unwrap();
      toast.success("Profile saved");
    } catch {
      toast.error("Couldn't save your profile — try again");
    }
  };

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const { photo_url } = await changePhoto(formData).unwrap();
      setPhotoUrl(photo_url);
      toast.success("Photo updated");
    } catch {
      toast.error("Couldn't upload that photo — try again");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Publishing profile</h2>
        <p className="mt-1 text-sm opacity-70">Your public byline shown on every post you publish.</p>
      </div>
      {!loaded ? (
        <div className="space-y-4">
          {[80, 56, 120].map((w) => (
            <div key={w} className="h-9 rounded-md bg-muted/40 animate-pulse" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4">
          <div className="flex items-center gap-4">
            {photoUrl ? (
              <SizedImage src={photoUrl} alt="" className="size-16 rounded-full" />
            ) : (
              <div className="flex size-16 items-center justify-center rounded-full bg-muted text-sm font-medium opacity-60">
                {displayName ? displayName[0]?.toUpperCase() : "?"}
              </div>
            )}
            <div>
              <Label htmlFor="settings-photo" className="w-fit cursor-pointer text-sm underline underline-offset-2">
                {uploadingPhoto ? "Uploading…" : "Change photo"}
              </Label>
              <input
                id="settings-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={uploadingPhoto}
                onChange={handlePhotoChange}
              />
              <p className="mt-1 text-xs opacity-50">Also updates your photo on the main Bright Analyst platform.</p>
            </div>
          </div>
          <div>
            <Label htmlFor="settings-display-name">Display name</Label>
            <Input id="settings-display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label htmlFor="settings-title">Title</Label>
            <Input
              id="settings-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Founder, Bright Analyst"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="settings-bio">Bio</Label>
            <Textarea id="settings-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={4} className="mt-1.5" />
          </div>
          <div>
            <Label>Social links</Label>
            <p className="mt-1 text-xs opacity-50">Shown on your author profile — also helps verify who you are to search engines.</p>
            <div className="mt-2 space-y-2">
              {socialLinks.map((link, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    value={link.platform}
                    onChange={(e) =>
                      setSocialLinks((prev) => prev.map((l, i) => (i === index ? { ...l, platform: e.target.value } : l)))
                    }
                    placeholder="e.g. LinkedIn"
                    className="w-32 shrink-0"
                  />
                  <Input
                    value={link.url}
                    onChange={(e) => setSocialLinks((prev) => prev.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)))}
                    placeholder="https://…"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSocialLinks((prev) => prev.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              {socialLinks.length < 6 && (
                <Button type="button" variant="outline" size="sm" onClick={() => setSocialLinks((prev) => [...prev, { platform: "", url: "" }])}>
                  Add link
                </Button>
              )}
            </div>
          </div>
          <Button onClick={handleSave} disabled={saving} className="w-fit">
            {saving ? "Saving…" : "Save profile"}
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Appearance tab ─────────────────────────────────────────────────────────
function AppearanceTab() {
  const { theme, setTheme } = useTheme();
  const hasMounted = useHasMounted();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Appearance</h2>
        <p className="mt-1 text-sm opacity-70">Choose your reading theme.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isActive = hasMounted && theme === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setTheme(option.value)}
              className={cn(
                "flex flex-col items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/30",
              )}
            >
              <div className={cn("flex size-8 items-center justify-center rounded-md", isActive ? "bg-primary text-primary-foreground" : "bg-muted")}>
                {Icon ? <Icon className="size-4" /> : <span className="text-xs font-semibold">A</span>}
              </div>
              <div>
                <p className="text-sm font-medium">{option.label}</p>
                <p className="mt-0.5 text-xs opacity-60">{option.description}</p>
              </div>
              {isActive && <span className="text-xs text-primary font-medium">Active</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Notifications tab ──────────────────────────────────────────────────────
function NotificationsTab() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="mt-1 text-sm opacity-70">Control how you&apos;re notified about activity on your posts.</p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        {[
          { label: "Claps", description: "When someone claps one of your posts", enabled: true },
          { label: "Responses", description: "When someone responds to your post", enabled: true },
          { label: "New followers", description: "When someone starts following you", enabled: true },
          { label: "Publication decisions", description: "When an editor approves or rejects your submission", enabled: true },
        ].map(({ label, description }) => (
          <div key={label} className="flex items-center justify-between px-4 py-3 gap-4">
            <div>
              <p className="text-sm font-medium">{label}</p>
              <p className="text-xs opacity-60">{description}</p>
            </div>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">On</span>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-border/50 bg-muted/20 p-4">
        <p className="text-sm font-medium">Email digest</p>
        <p className="mt-1 text-sm opacity-60">
          A weekly summary of your top notifications by email — coming soon. No email provider is wired in yet.
        </p>
      </div>
    </div>
  );
}

// ── Privacy tab ────────────────────────────────────────────────────────────
const VISIBILITY_OPTIONS = [
  { value: "public", label: "Public", description: "Anyone can see who follows you and who you follow", icon: Globe },
  { value: "private", label: "Only me", description: "Your followers and following lists are hidden from everyone else", icon: Lock },
] as const;

function PrivacyTab() {
  const { user } = useAuth();
  // Same query key/cache entry PublishingTab already uses on this same
  // page — RTK Query dedupes this against that call automatically, so
  // switching tabs no longer re-fetches.
  const { data, isLoading } = useGetMyAuthorProfileQuery(undefined, { skip: !user });
  const [saveProfile, { isLoading: saving }] = useSaveMyAuthorProfileMutation();
  const profile = data?.profile ?? null;
  const loaded = !isLoading;
  const [visibilityOverride, setVisibilityOverride] = useState<"public" | "private" | null>(null);
  const visibility = visibilityOverride ?? profile?.followers_visibility ?? "public";

  // The route requires display_name (and this whole save is a full-profile
  // upsert, same shape PublishingTab's own save already is) — a reader who
  // has no blog_authors profile yet (never published/set up a byline) has
  // nothing to make private in the first place, so the picker just doesn't
  // render for them rather than trying to create a bare profile from here.
  const handleSave = async (next: "public" | "private") => {
    if (!profile) return;
    setVisibilityOverride(next);
    try {
      await saveProfile({
        display_name: profile.display_name,
        title: profile.title,
        bio: profile.bio,
        photo_url: profile.photo_url,
        followers_visibility: next,
      }).unwrap();
      toast.success("Privacy setting saved");
    } catch {
      toast.error("Couldn't save that — try again");
      setVisibilityOverride(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Privacy</h2>
        <p className="mt-1 text-sm opacity-70">Manage what you&apos;ve muted and blocked, and who can see your connections.</p>
      </div>

      {loaded && profile && (
        <div>
          <p className="text-sm font-medium">Followers &amp; following list</p>
          <p className="mt-1 text-sm opacity-60">
            Your follower/following COUNTS are always visible on your profile — this only controls whether the actual list of names is.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {VISIBILITY_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isActive = visibility === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave(option.value)}
                  className={cn(
                    "flex flex-col items-start gap-3 rounded-lg border p-4 text-left transition-colors disabled:opacity-50",
                    isActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/30",
                  )}
                >
                  <div className={cn("flex size-8 items-center justify-center rounded-md", isActive ? "bg-primary text-primary-foreground" : "bg-muted")}>
                    <Icon className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{option.label}</p>
                    <p className="mt-0.5 text-xs opacity-60">{option.description}</p>
                  </div>
                  {isActive && <span className="text-xs text-primary font-medium">Active</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-border p-6 space-y-3">
        <p className="text-sm font-medium">Mutes</p>
        <p className="text-sm opacity-60">
          Authors and topics you&apos;ve muted are hidden from your{" "}
          <Link href="/following" className="underline underline-offset-2 hover:opacity-80">
            Following feed
          </Link>
          . Mute buttons appear on each author&apos;s profile page and on topic hub pages.
        </p>
      </div>
      <div className="rounded-lg border border-border/50 bg-muted/20 p-4">
        <p className="text-sm font-medium">Data export &amp; account deletion</p>
        <p className="mt-1 text-sm opacity-60">
          To request a data export or account deletion, contact{" "}
          <a href="mailto:privacy@brightanalyst.com" className="underline underline-offset-2 hover:opacity-80">
            privacy@brightanalyst.com
          </a>
          .
        </p>
      </div>
    </div>
  );
}

// ── Main settings page ─────────────────────────────────────────────────────
// Suspense wrapper is required around anything calling useSearchParams() in
// the App Router (deep-linking a specific tab, e.g. /settings?tab=publishing
// — used by /me/settings's redirect) — otherwise the whole route bails out
// of static rendering with no fallback. This page is fully client/auth-gated
// already (renders null while loading below) so `fallback={null}` matches
// the page's own already-established "nothing to show yet" moment.
export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsPageInner />
    </Suspense>
  );
}

function SettingsPageInner() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const initialTab: TabId = TABS.some((t) => t.id === requestedTab) ? (requestedTab as TabId) : "account";
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to access settings</h1>
        <p className="mt-2 opacity-70">Your account and publishing preferences are stored per-user.</p>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-2xl font-bold">Settings</h1>
      <p className="mt-1 opacity-60 text-sm">Manage your account, profile, and preferences.</p>

      <div className="mt-8 flex flex-col gap-8 sm:flex-row sm:gap-12">
        {/* Sidebar tab list */}
        <nav className="flex sm:flex-col gap-1 sm:w-44 shrink-0 overflow-x-auto" aria-label="Settings sections">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              id={`settings-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-left whitespace-nowrap transition-colors",
                activeTab === id ? "bg-primary/10 text-primary font-medium" : "opacity-70 hover:opacity-100 hover:bg-muted/40",
              )}
              aria-current={activeTab === id ? "page" : undefined}
            >
              <Icon className="size-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        {/* Tab panel */}
        <div className="min-w-0 flex-1">
          {activeTab === "account" && <AccountTab />}
          {activeTab === "publishing" && <PublishingTab />}
          {activeTab === "appearance" && <AppearanceTab />}
          {activeTab === "notifications" && <NotificationsTab />}
          {activeTab === "privacy" && <PrivacyTab />}
        </div>
      </div>
    </div>
  );
}
