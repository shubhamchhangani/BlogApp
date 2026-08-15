"use client";

import { createContext, useContext, useState } from "react";
import { FirebaseError } from "firebase/app";

import { doc, getDoc } from "firebase/firestore";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import { uploadImage } from "@/lib/api-client";
import { useSaveMyAuthorProfileMutation } from "@/lib/api/blog-api";
import { getCustomerIdentity } from "@/lib/customer-profile";

type AuthMode = "signin" | "signup";
type OpenAuthModal = (mode?: AuthMode) => void;

const AuthModalContext = createContext<OpenAuthModal | null>(null);

/** App-wide "Join"/"Sign in" modal — Medium's own reference screenshots show
 * exactly this pattern (a Dialog overlay, not a dedicated page), matching
 * docs/01-frontend-design-doc.md's full-reskin decision. Mounted once
 * (layout.tsx, alongside the existing ConfirmProvider — same imperative-
 * trigger-from-anywhere shape as useConfirm()), so every scattered sign-in
 * gate across the app (header-nav.tsx's button, clap-button.tsx's inline
 * gate, post-editor-page.tsx, onboarding/page.tsx, publication/new/page.tsx,
 * author/me/page.tsx) can call useAuthModal()'s openAuthModal() instead of
 * firing signInWithGoogle() directly — every gated action now offers the
 * email path too, not just Google. */
export function AuthModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("signin");

  const openAuthModal: OpenAuthModal = (initialMode = "signin") => {
    setMode(initialMode);
    setOpen(true);
  };

  return (
    <AuthModalContext.Provider value={openAuthModal}>
      {children}
      <AuthModalDialog open={open} onOpenChange={setOpen} mode={mode} setMode={setMode} />
    </AuthModalContext.Provider>
  );
}

export function useAuthModal(): OpenAuthModal {
  const ctx = useContext(AuthModalContext);
  if (!ctx) throw new Error("useAuthModal must be used within an AuthModalProvider (see layout.tsx)");
  return ctx;
}

function firebaseAuthErrorMessage(err: unknown): string {
  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "auth/email-already-in-use":
        return "An account with that email already exists — try signing in instead.";
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "That email/password combination doesn't match an account.";
      case "auth/weak-password":
        return "Choose a password with at least 6 characters.";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return ""; // user-initiated cancel — not an error worth surfacing
    }
  }
  return "Something went wrong — try again.";
}

interface AuthModalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
}

function AuthModalDialog({ open, onOpenChange, mode, setMode }: AuthModalDialogProps) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const [view, setView] = useState<"choice" | "email" | "profile">("choice");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Profile completion state
  const [saveProfile] = useSaveMyAuthorProfileMutation();
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  // Prefilled from the Angular SaaS app's customers/{uid} doc (read-only —
  // see customer-profile.ts's own comment on why this app never writes
  // back to it). Carried through to the final save whenever the user
  // doesn't pick a new file in the Photo step, so "fetching the profile
  // photo" from an existing Bright Analyst account actually happens instead
  // of silently requiring a fresh upload every time.
  const [prefilledPhotoUrl, setPrefilledPhotoUrl] = useState("");
  const [profileUid, setProfileUid] = useState<string | null>(null);

  const reset = () => {
    setView("choice");
    setName("");
    setEmail("");
    setPassword("");
    setError(null);
    setSubmitting(false);
    setProfileName("");
    setProfileBio("");
    setProfilePhoto(null);
    setPrefilledPhotoUrl("");
    setProfileUid(null);
  };

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  const checkProfileAndPrefill = async (uid: string, defaultName?: string) => {
    try {
      const authorDoc = await getDoc(doc(db, "blog_authors", uid));
      if (authorDoc.exists()) {
        handleOpenChange(false);
        return;
      }

      const identity = await getCustomerIdentity(uid);
      setProfileName(identity?.displayName || defaultName || name);
      setPrefilledPhotoUrl(identity?.photoUrl ?? "");
      setProfileUid(uid);
      setView("profile");
    } catch {
      handleOpenChange(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const cred = await signInWithGoogle();
      await checkProfileAndPrefill(cred.user.uid, cred.user.displayName || "");
    } catch (err) {
      const message = firebaseAuthErrorMessage(err);
      if (message) setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "signup") {
        if (!name.trim()) {
          setError("Enter your name.");
          return;
        }
        const cred = await signUpWithEmail(name.trim(), email, password);
        await checkProfileAndPrefill(cred.user.uid, name.trim());
      } else {
        const cred = await signInWithEmail(email, password);
        await checkProfileAndPrefill(cred.user.uid);
      }
    } catch (err) {
      setError(firebaseAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileUid) return;
    setSubmitting(true);
    setError(null);

    try {
      // A freshly-picked file wins; otherwise fall back to whatever photo
      // was prefilled from the SaaS account (§ above) — so a returning
      // Bright Analyst customer who doesn't bother uploading a new photo
      // still ends up with their existing one, not a blank avatar.
      const photo_url = profilePhoto ? (await uploadImage(profilePhoto)).url : prefilledPhotoUrl;

      await saveProfile({
        display_name: profileName.trim(),
        bio: profileBio.trim(),
        title: "",
        photo_url,
      }).unwrap();

      handleOpenChange(false);
    } catch {
      setError("Failed to save profile. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">
            {view === "profile" ? "Complete your profile" : mode === "signup" ? "Join Bright Analyst" : "Welcome back"}
          </DialogTitle>
        </DialogHeader>

        {view === "choice" && (
          <div className="grid gap-3">
            <Button variant="outline" onClick={handleGoogle} disabled={submitting}>
              Continue with Google
            </Button>
            <Button variant="ghost" onClick={() => setView("email")} disabled={submitting}>
              {mode === "signup" ? "Sign up with email" : "Sign in with email"}
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <p className="mt-1 text-center text-sm opacity-70">
              {mode === "signup" ? "Already have an account?" : "New here?"}{" "}
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => {
                  setMode(mode === "signup" ? "signin" : "signup");
                  setError(null);
                }}
              >
                {mode === "signup" ? "Sign in" : "Sign up"}
              </button>
            </p>
          </div>
        )}

        {view === "email" && (
          <form className="grid gap-3" onSubmit={handleEmailSubmit}>
            {mode === "signup" && (
              <div className="grid gap-1.5">
                <Label htmlFor="auth-modal-name">Name</Label>
                <Input id="auth-modal-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="auth-modal-email">Email</Label>
              <Input
                id="auth-modal-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="auth-modal-password">Password</Label>
              <Input
                id="auth-modal-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={6}
                required
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={submitting}>
              {submitting ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setView("choice")} disabled={submitting}>
              Back
            </Button>
          </form>
        )}

        {view === "profile" && (
          <form className="grid gap-4" onSubmit={handleProfileSubmit}>
            <div className="grid gap-1.5">
              <Label htmlFor="auth-modal-profile-photo">Photo</Label>
              <div className="flex items-center gap-3">
                {(profilePhoto || prefilledPhotoUrl) && (
                  // Deliberately NOT next/image: a freshly-picked file previews via
                  // URL.createObjectURL(), a blob: URL scoped to this tab — next/image's
                  // optimizer does a server-side fetch of `src` and can't resolve that.
                  // Also not an indexed/LCP image (behind a sign-up modal), so there's no
                  // real benefit to forcing `unoptimized` just to swap the element.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profilePhoto ? URL.createObjectURL(profilePhoto) : prefilledPhotoUrl}
                    alt=""
                    className="size-12 shrink-0 rounded-full object-cover"
                  />
                )}
                <Input
                  id="auth-modal-profile-photo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProfilePhoto(e.target.files?.[0] || null)}
                  disabled={submitting}
                />
              </div>
              {prefilledPhotoUrl && !profilePhoto && (
                <p className="text-xs opacity-60">Using your Bright Analyst account photo — pick a file to replace it.</p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="auth-modal-profile-name">Name</Label>
              <Input
                id="auth-modal-profile-name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                autoComplete="name"
                required
                disabled={submitting}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="auth-modal-profile-bio">Bio</Label>
              <Textarea
                id="auth-modal-profile-bio"
                value={profileBio}
                onChange={(e) => setProfileBio(e.target.value)}
                placeholder="Tell us a little about yourself"
                rows={3}
                disabled={submitting}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Finish"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
