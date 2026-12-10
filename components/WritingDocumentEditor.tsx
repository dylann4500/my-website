"use client";

import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { fromWritingDocument, toWritingDocument } from "@/lib/writing-document";
import type { WritingBlock } from "@/lib/writing";

const Footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { note: { default: "", parseHTML: (element) => element.getAttribute("data-footnote") } };
  },
  parseHTML() {
    return [{ tag: "sup[data-footnote]" }];
  },
  renderHTML({ node }) {
    return ["sup", mergeAttributes({
      "data-footnote": node.attrs.note,
      class: "writing-footnote-marker",
      title: node.attrs.note,
      "aria-label": `Footnote: ${node.attrs.note}`,
    })];
  },
});

const extensions = [
  StarterKit.configure({
    blockquote: false, bulletList: false, orderedList: false, codeBlock: false,
    code: false, horizontalRule: false, strike: false,
    link: { openOnClick: false, defaultProtocol: "https" },
  }),
  Image.extend({
    // Preserve existing image alt/caption when editing other parts of a draft.
    addAttributes() {
      return { ...this.parent?.(), alt: { default: "" } };
    },
  }),
  Footnote,
];

export function WritingDocumentEditor({
  blocks,
  onChange,
  onUpload,
  uploading,
}: {
  blocks: WritingBlock[];
  onChange: (blocks: WritingBlock[]) => void;
  onUpload: (file: File) => Promise<string | undefined>;
  uploading: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const props = useRef({ onChange, onUpload });
  useEffect(() => { props.current = { onChange, onUpload }; }, [onChange, onUpload]);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);

  async function insertImage(editor: Editor, file: File, replace = false) {
    const selection = editor.state.selection;
    let from = selection.from;
    let to = replace ? selection.to : from;
    let removed = false;
    const track = ({ transaction }: { transaction: { mapping: typeof editor.state.tr.mapping } }) => {
      removed ||= replace && transaction.mapping.mapResult(from, 1).deleted;
      from = transaction.mapping.map(from, 1);
      to = transaction.mapping.map(to, -1);
    };
    editor.on("transaction", track);
    try {
      const src = await props.current.onUpload(file);
      if (!src || editor.isDestroyed || removed) return;
      editor.commands.insertContentAt({ from, to: Math.max(from, to) }, {
        type: "image",
        attrs: { src, alt: replace ? selection.content().content.firstChild?.attrs.alt : file.name.replace(/\.[^.]+$/, "") },
      }, { updateSelection: false });
    } finally {
      editor.off("transaction", track);
    }
  }

  const editor = useEditor({
    extensions,
    content: toWritingDocument(blocks),
    immediatelyRender: false,
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Article body" },
      handleKeyDown(_view, event) {
        if (!editor || event.isComposing || event.altKey || !event.shiftKey ||
            !(event.metaKey || event.ctrlKey) || event.code !== "Digit8") return false;
        event.preventDefault();
        setNoteDraft((current) => current ?? editor.getAttributes("footnote").note ?? "");
        return true;
      },
      handlePaste(view, event) {
        const image = Array.from(event.clipboardData?.files ?? []).find((file) => file.type.startsWith("image/"));
        if (!image || !editor || editor.view !== view) return false;
        void insertImage(editor, image);
        return true;
      },
    },
    onUpdate({ editor }) {
      props.current.onChange(fromWritingDocument(editor.getJSON()));
    },
  });

  const selection = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      underline: editor?.isActive("underline") ?? false,
      image: editor?.isActive("image") ?? false,
      note: editor?.isActive("footnote") ?? false,
    }),
  });

  if (!editor) return null;
  const formats = [
    { name: "bold", label: "B", apply: () => editor.chain().focus().toggleBold().run() },
    { name: "italic", label: "I", apply: () => editor.chain().focus().toggleItalic().run() },
    { name: "underline", label: "U", apply: () => editor.chain().focus().toggleUnderline().run() },
  ] as const;

  function saveNote() {
    if (!editor || !noteDraft?.trim()) return;
    const note = noteDraft.trim();
    const chain = editor.chain().focus();
    if (editor.isActive("footnote")) chain.updateAttributes("footnote", { note }).run();
    else chain.insertContentAt(editor.state.selection.to, { type: "footnote", attrs: { note } }).run();
    setNoteDraft(null);
  }

  function editLink() {
    if (!editor) return;
    const value = window.prompt("Link URL (leave blank to remove)", editor.getAttributes("link").href ?? "");
    if (value === null) return;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!value.trim()) { chain.unsetLink().run(); return; }
    try {
      const href = new URL(/^[a-z][a-z\d+.-]*:/i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
      if (!["https:", "http:"].includes(href.protocol)) return;
      if (editor.state.selection.empty && !editor.isActive("link")) {
        chain.insertContent({ type: "text", text: href.href, marks: [{ type: "link", attrs: { href: href.href } }] }).run();
      } else chain.setLink({ href: href.href }).run();
    } catch {
      window.alert("Enter a valid web URL.");
    }
  }

  return (
    <>
      <div className="writing-document-toolbar" role="group" aria-label="Writing tools"
        onMouseDown={(event) => { if ((event.target as HTMLElement).closest("button")) event.preventDefault(); }}>
        {formats.map(({ name, label, apply }) => (
          <button type="button" key={name} className={`writing-format-${name}`}
            aria-label={name} aria-pressed={selection?.[name]} onClick={apply}>{label}</button>
        ))}
        <button type="button" onClick={editLink}>link</button>
        <button type="button" onClick={() => fileInput.current?.click()} disabled={uploading}>
          {uploading ? "uploading…" : selection?.image ? "replace image" : "image"}
        </button>
        <input type="file" hidden ref={fileInput} accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void insertImage(editor, file, selection?.image);
          }} />
        {selection?.image && (
          <button type="button" onClick={() => {
            const alt = window.prompt("Image caption and alt text", editor.getAttributes("image").alt ?? "");
            if (alt !== null) editor.chain().focus().updateAttributes("image", { alt: alt.slice(0, 500) }).run();
          }}>caption</button>
        )}
        <button type="button" title="Footnote (⌘⇧8 / Ctrl+Shift+8)"
          aria-keyshortcuts="Meta+Shift+8 Control+Shift+8"
          onClick={() => setNoteDraft(editor.getAttributes("footnote").note ?? "")}>{selection?.note ? "edit footnote" : "footnote"}</button>
      </div>
      {noteDraft !== null && (
        <form className="writing-note-form" onSubmit={(event) => { event.preventDefault(); saveNote(); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setNoteDraft(null); editor.commands.focus(); }
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              saveNote();
            }
          }}>
          <label>
            Footnote
            <textarea autoFocus rows={2} maxLength={4_000} value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)} />
          </label>
          <button type="submit" disabled={!noteDraft.trim()}>save footnote</button>
          <button type="button" onClick={() => { setNoteDraft(null); editor.commands.focus(); }}>cancel</button>
        </form>
      )}
      <EditorContent className="writing-document writing-article-body" editor={editor} />
    </>
  );
}
