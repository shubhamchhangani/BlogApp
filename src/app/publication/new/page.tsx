"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { ApiError, createPublication } from "@/lib/api-client";

// Client-side @brightanalyst.com check here is a UX convenience only (an
// early, friendly "you can't do this" instead of a confusing 403 after
// filling out the form) — POST /api/publications independently re-checks
// server-side against the verified token's email, which is the real
// authorization boundary, same convenience-vs-boundary split as
// OwnerActions' ownership check.
function isInternalTeamEmail(email: string | null | undefined): boolean {
  return !!email && /@brightanalyst\.com$/i.test(email);
}

export default function NewPublicationPage() {
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [disclosurePolicy, setDisclosurePolicy] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to create a Publication</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  if (!isInternalTeamEmail(user.email)) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Publications are invite-only</h1>
        <p className="mt-2 opacity-70">Creating a Publication is currently limited to the Bright Analyst team. Reach out if you&apos;d like to discuss one.</p>
      </div>
    );
  }

  const submit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const { publication } = await createPublication({
        name: name.trim(),
        description: description.trim(),
        logo_url: logoUrl.trim() || undefined,
        disclosure_policy: disclosurePolicy.trim() || undefined,
      });
      toast.success("Publication created");
      router.push(`/publication/${publication.slug}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't create that Publication — try again");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-6 py-12">
      <h1 className="font-serif text-2xl font-bold">New Publication</h1>
      <p className="mt-2 opacity-70">A branded, curated collection of posts with its own editorial review queue.</p>

      <div className="mt-8 grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="pub-name">Name</Label>
          <Input id="pub-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bright Analyst Research" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-description">Description</Label>
          <Textarea id="pub-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-logo">Logo URL (optional)</Label>
          <Input id="pub-logo" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-disclosure">Standing disclosure (optional)</Label>
          <Textarea
            id="pub-disclosure"
            value={disclosurePolicy}
            onChange={(e) => setDisclosurePolicy(e.target.value)}
            rows={2}
            placeholder="e.g. Bright Analyst Research holds no positions in securities discussed."
          />
        </div>
        <div>
          <Button onClick={submit} disabled={submitting || !name.trim()}>
            {submitting ? "Creating…" : "Create Publication"}
          </Button>
        </div>
      </div>
    </div>
  );
}
