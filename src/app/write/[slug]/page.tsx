import { PostEditorPage } from "@/components/post-editor-page";

export default async function EditPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PostEditorPage slug={slug} />;
}
