import type { Metadata } from "next";
import { EditorPasswordGate } from "@/components/EditorPasswordGate";
import { WritingEditor } from "@/components/WritingEditor";
import { editorGate } from "@/lib/editor-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function WritingEditorGate() {
  const gate = await editorGate("/edit/writing");
  if (!gate.allowed) return <EditorPasswordGate configured={gate.configured} />;

  return <WritingEditor />;
}

export default function WritingEditorPage() {
  return <WritingEditorGate />;
}
