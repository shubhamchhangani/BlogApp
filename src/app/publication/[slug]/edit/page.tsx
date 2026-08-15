"use client";

import { doc, getDoc } from "firebase/firestore";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, addPublicationEditor, removePublicationEditor, updatePublication } from "@/lib/api-client";
import { useGetAuthorProfilesBatchQuery } from "@/lib/api/blog-api";
import { useAuthModal } from "@/components/auth-modal";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase-client";
import type { BlogAuthor, Publication } from "@/lib/types";

// Purely presentational — the parent batches every editor's profile in one
// useGetAuthorProfilesBatchQuery call instead of each row fetching its own
// (was an N+1 getDoc-per-row, see docs/01-frontend-design-doc.md §6).
function EditorRow({
  uid,
  profile,
  isOwner,
  canRemove,
  onRemove,
}: {
  uid: string;
  profile: BlogAuthor | null | undefined;
  isOwner: boolean;
  canRemove: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{profile === undefined ? "…" : (profile?.display_name ?? uid)}</p>
        {isOwner && <p className="text-xs opacity-50">Owner</p>}
      </div>
      {canRemove && (
        <Button size="sm" variant="outline" onClick={onRemove}>
          Remove
        </Button>
      )}
    </div>
  );
}

// Owner-only — POST /api/publications/[pubId] (this route doesn't exist;
// see PATCH /api/publications/[pubId] and the editors sub-routes) enforce
// this server-side, this page's own gate is a UX convenience only, same
// convenience-vs-boundary split as owner-actions.tsx and every other
// ownership-gated page in this app. No self-serve "request to edit" flow —
// only the owner_uid stored at creation may ever reach this page usefully.
export default function EditPublicationPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, loading } = useAuth();
  const openAuthModal = useAuthModal();
  const router = useRouter();
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [disclosurePolicy, setDisclosurePolicy] = useState("");
  const [saving, setSaving] = useState(false);
  const [newEditorEmail, setNewEditorEmail] = useState("");
  const [addingEditor, setAddingEditor] = useState(false);
  const [editorUids, setEditorUids] = useState<string[]>([]);
  const { data: editorProfiles } = useGetAuthorProfilesBatchQuery(editorUids, { skip: editorUids.length === 0 });

  useEffect(() => {
    getDoc(doc(db, "publications", slug))
      .then((snap) => {
        if (!snap.exists()) {
          setPublication(null);
          return;
        }
        const pub = snap.data() as Publication;
        setPublication(pub);
        setName(pub.name);
        setDescription(pub.description);
        setLogoUrl(pub.logo_url ?? "");
        setWebsiteUrl(pub.website_url ?? "");
        setDisclosurePolicy(pub.disclosure_policy ?? "");
        setEditorUids(pub.editor_uids);
      })
      .catch(() => setPublication(null));
  }, [slug]);

  if (loading || publication === undefined) return null;

  if (!publication) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Publication not found</h1>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Sign in to edit this Publication</h1>
        <Button className="mt-6" onClick={() => openAuthModal("signin")}>
          Sign in
        </Button>
      </div>
    );
  }

  if (user.uid !== publication.owner_uid) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">Owner only</h1>
        <p className="mt-2 opacity-70">Only the owner of {publication.name} can edit its details.</p>
      </div>
    );
  }

  const saveDetails = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await updatePublication(slug, {
        name: name.trim(),
        description: description.trim(),
        logo_url: logoUrl.trim(),
        website_url: websiteUrl.trim(),
        disclosure_policy: disclosurePolicy.trim(),
      });
      toast.success("Saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save — try again");
    } finally {
      setSaving(false);
    }
  };

  const addEditor = async () => {
    if (!newEditorEmail.trim()) return;
    setAddingEditor(true);
    try {
      const { editor_uids } = await addPublicationEditor(slug, newEditorEmail.trim());
      setEditorUids(editor_uids);
      setNewEditorEmail("");
      toast.success("Editor added");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't add that editor — try again");
    } finally {
      setAddingEditor(false);
    }
  };

  const removeEditor = async (uid: string) => {
    try {
      const { editor_uids } = await removePublicationEditor(slug, uid);
      setEditorUids(editor_uids);
      toast.success("Editor removed");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't remove that editor — try again");
    }
  };

  return (
    <div className="mx-auto max-w-lg px-6 py-12">
      <h1 className="font-serif text-2xl font-bold">Edit {publication.name}</h1>

      <div className="mt-8 grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="pub-name">Name</Label>
          <Input id="pub-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-description">Description</Label>
          <Textarea id="pub-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-logo">Logo URL</Label>
          <Input id="pub-logo" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-website">Website URL</Label>
          <Input id="pub-website" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pub-disclosure">Standing disclosure</Label>
          <Textarea id="pub-disclosure" value={disclosurePolicy} onChange={(e) => setDisclosurePolicy(e.target.value)} rows={2} />
        </div>
        <div>
          <Button onClick={saveDetails} disabled={saving || !name.trim()}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>

      <h2 className="mt-10 text-sm font-semibold opacity-60">Editors</h2>
      <div className="mt-3 grid gap-2">
        {editorUids.map((uid) => (
          <EditorRow
            key={uid}
            uid={uid}
            profile={editorProfiles?.[uid]}
            isOwner={uid === publication.owner_uid}
            canRemove={uid !== publication.owner_uid}
            onRemove={() => removeEditor(uid)}
          />
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input
          value={newEditorEmail}
          onChange={(e) => setNewEditorEmail(e.target.value)}
          placeholder="colleague@brightanalyst.com"
          type="email"
        />
        <Button variant="outline" onClick={addEditor} disabled={addingEditor || !newEditorEmail.trim()}>
          {addingEditor ? "Adding…" : "Add"}
        </Button>
      </div>
    </div>
  );
}
