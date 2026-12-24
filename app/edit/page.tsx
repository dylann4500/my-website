import type { Metadata } from "next";
import { EditorApp } from "@/components/EditorApp";
import { EditorPasswordGate } from "@/components/EditorPasswordGate";
import { getPublishedContent } from "@/lib/content-server";
import { editorGate } from "@/lib/editor-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function EditorGate() {
  const gate = await editorGate("/edit");
  if (!gate.allowed) return <EditorPasswordGate configured={gate.configured} />;

  const content = await getPublishedContent();
  return <EditorApp initialContent={content} />;
}

export default function EditorPage() {
  return <EditorGate />;
}
