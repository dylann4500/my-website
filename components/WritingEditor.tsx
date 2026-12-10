"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";
import { WritingDocumentEditor } from "@/components/WritingDocumentEditor";
import { WritingArticleView } from "@/components/WritingArticleView";
import {
  formatWritingDate,
  type WritingArticle,
  type WritingBlock,
} from "@/lib/writing";

function blankBlock(): WritingBlock {
  return { id: crypto.randomUUID(), type: "paragraph", text: "", url: "", alt: "" };
}

function blankArticle(): WritingArticle {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    slug: "",
    title: "",
    writtenAt: now,
    blocks: [blankBlock()],
    visibility: "private",
    createdAt: now,
    updatedAt: now,
  };
}

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.valueOf() - offset).toISOString().slice(0, 16);
}

type EditorTheme = "light" | "dark";
const EDITOR_THEME_STORAGE_KEY = "writing-editor-theme";

export function WritingEditor() {
  const [articles, setArticles] = useState<WritingArticle[]>([]);
  const [selected, setSelected] = useState<WritingArticle | null>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [saveState, setSaveState] = useState("Loading your writing…");
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const uploadPending = useRef(false);
  const [editorTheme, setEditorTheme] = useState<EditorTheme | null>(null);
  const selectedRef = useRef<WritingArticle | null>(null);
  const pendingSaves = useRef(new Map<string, Promise<void>>());
  const saveRef = useRef<(article: WritingArticle) => Promise<void>>(async () => {});

  function selectArticle(article: WritingArticle | null) {
    selectedRef.current = article;
    setSelected(article);
  }

  useEffect(() => {
    const saved = window.localStorage.getItem(EDITOR_THEME_STORAGE_KEY);
    // Read browser-only preferences after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEditorTheme(saved === "light" || saved === "dark"
      ? saved
      : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/writing")
      .then(async (response) => {
        const result = (await response.json()) as {
          articles?: WritingArticle[];
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || "Could not load writing");
        if (!active) return;
        const next = result.articles || [];
        setArticles(next);
        selectArticle(next[0] || blankArticle());
        setSaveState(next.length ? "All changes saved" : "New private draft");
      })
      .catch((error) => {
        if (active) setSaveState(error instanceof Error ? error.message : "Could not load writing");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!dirty || !selected) return;
    const timeout = window.setTimeout(() => void saveRef.current(selected), 1200);
    return () => window.clearTimeout(timeout);
  }, [dirty, selected]);

  function updateSelected(update: (article: WritingArticle) => WritingArticle) {
    if (!selectedRef.current) return;
    selectArticle(update(selectedRef.current));
    setDirty(true);
    setSaveState("Unsaved changes");
  }

  function toggleEditorTheme() {
    setEditorTheme((current) => {
      const active = current
        ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = active === "dark" ? "light" : "dark";
      window.localStorage.setItem(EDITOR_THEME_STORAGE_KEY, next);
      return next;
    });
  }

  function save(article = selectedRef.current) {
    if (!article) return Promise.resolve();
    const queue = pendingSaves.current;
    const pending = (queue.get(article.id) ?? Promise.resolve())
      .then(() => saveArticle(article))
      .finally(() => { if (queue.get(article.id) === pending) queue.delete(article.id); });
    queue.set(article.id, pending);
    return pending;
  }

  async function saveArticle(article: WritingArticle) {
    if (selectedRef.current === article) setSaveState("Saving…");
    try {
      const response = await fetch("/api/writing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ article }),
      });
      const result = (await response.json()) as {
        article?: WritingArticle;
        error?: string;
      };
      if (!response.ok || !result.article) {
        throw new Error(result.error || "Could not save this piece");
      }
      const saved = result.article;
      setArticles((current) => {
        const exists = current.some((item) => item.id === saved.id);
        const next = exists
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [saved, ...current];
        return next.sort((a, b) => b.writtenAt.localeCompare(a.writtenAt));
      });
      if (selectedRef.current !== article) return;
      selectArticle({ ...article, slug: saved.slug, createdAt: saved.createdAt, updatedAt: saved.updatedAt });
      setDirty(false);
      setSaveState(saved.visibility === "public"
        ? "Saved and visible on /writing"
        : saved.visibility === "unlisted"
          ? "Saved as unlisted — available by direct link"
          : "Saved as private");
    } catch (error) {
      if (selectedRef.current === article) setSaveState(error instanceof Error ? error.message : "Could not save");
    }
  }

  useEffect(() => {
    saveRef.current = async (article) => save(article);
  });

  function chooseArticle(article: WritingArticle) {
    if (selectedRef.current?.id === article.id) { setMode("edit"); return; }
    if (dirty && selectedRef.current) void save(selectedRef.current);
    selectArticle(article);
    setDirty(false);
    setMode("edit");
    setSaveState(article.visibility === "public"
      ? "Visible on the public writing list"
      : article.visibility === "unlisted"
        ? "Available by direct link"
        : "Private");
  }

  function createArticle() {
    if (dirty && selectedRef.current) void save(selectedRef.current);
    selectArticle(blankArticle());
    setDirty(true);
    setMode("edit");
    setSaveState("New private draft");
  }

  async function uploadImage(file: File) {
    if (uploadPending.current) return;
    uploadPending.current = true;
    setUploading(true);
    setSaveState("Uploading image…");
    try {
      const chunkSize = 1280 * 1024;
      const parts = Math.ceil(file.size / chunkSize);
      const createResponse = await fetch("/api/media?action=create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contentType: file.type, fileName: file.name, size: file.size, parts }),
      });
      const created = (await createResponse.json()) as { key?: string; uploadId?: string; error?: string };
      if (!createResponse.ok || !created.key || !created.uploadId) {
        throw new Error(created.error || "Upload could not be started");
      }
      for (let index = 0; index < parts; index += 1) {
        const response = await fetch(`/api/media?uploadId=${encodeURIComponent(created.uploadId)}&part=${index + 1}`, {
          method: "PUT",
          headers: { "content-type": "application/octet-stream" },
          body: file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize)),
        });
        if (!response.ok) throw new Error("An upload piece failed");
      }
      const completeResponse = await fetch("/api/media?action=complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          key: created.key,
          uploadId: created.uploadId,
          contentType: file.type,
          fileName: file.name,
          size: file.size,
          parts,
        }),
      });
      const completed = (await completeResponse.json()) as { url?: string; error?: string };
      if (!completeResponse.ok || !completed.url) throw new Error(completed.error || "Upload failed");
      setSaveState("Image uploaded");
      return completed.url;
    } catch (error) {
      setSaveState(error instanceof Error ? error.message : "Upload failed");
    } finally {
      uploadPending.current = false;
      setUploading(false);
    }
  }

  async function deleteSelected() {
    const article = selectedRef.current;
    if (!article || !window.confirm(`Delete “${article.title || "Untitled"}”? This cannot be undone.`)) return;
    await pendingSaves.current.get(article.id);
    const response = await fetch(`/api/writing?id=${encodeURIComponent(article.id)}`, { method: "DELETE" });
    if (!response.ok) {
      setSaveState("Could not delete this piece");
      return;
    }
    const next = articles.filter((item) => item.id !== article.id);
    setArticles(next);
    selectArticle(next[0] || blankArticle());
    setDirty(false);
    setSaveState("Piece deleted");
  }

  return (
    <main className={`writing-editor-shell${editorTheme ? ` is-${editorTheme}` : ""}`}>
      <header className="writing-editor-topbar">
        <div className="writing-editor-topbar-left">
          <a href="/edit">← site editor</a>
          <span>{saveState}</span>
        </div>
        <div className="writing-editor-actions">
          <button
            type="button"
            onClick={toggleEditorTheme}
            aria-label={`Switch to ${editorTheme === "dark" ? "light" : "dark"} mode`}
          >
            {editorTheme === "dark" ? "light" : "dark"}
          </button>
          <button type="button" aria-pressed={mode === "edit"} onClick={() => setMode("edit")}>edit</button>
          <button type="button" aria-pressed={mode === "preview"} onClick={() => setMode("preview")} disabled={uploading}>preview</button>
          <button className="writing-save-button" type="button" onClick={() => void save()} disabled={!selected}>save now</button>
          <button type="button" className="writing-piece-options" popoverTarget="writing-piece-options"
            aria-label="Piece options" disabled={!selected}>⋯</button>
          <div id="writing-piece-options" className="writing-piece-menu" popover="auto">
            <button type="button" disabled={uploading} onClick={(event) => {
              event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
              void deleteSelected();
            }}>Delete piece</button>
          </div>
        </div>
      </header>

      <div className="writing-editor-layout">
        <aside className="writing-drafts">
          <div className="writing-drafts-header">
            <strong>writing</strong>
            <button type="button" onClick={createArticle} disabled={uploading}>+ new</button>
          </div>
          <p className="writing-privacy-note">
            Public pieces appear on /writing. Unlisted pieces work by direct link. Private pieces are inaccessible.
          </p>
          <nav aria-label="Writing drafts">
            {articles.map((article) => (
              <button
                type="button"
                className={selected?.id === article.id ? "selected" : ""}
                key={article.id}
                disabled={uploading}
                onClick={() => chooseArticle(article)}
              >
                <span>{article.title || "Untitled"}</span>
                <small>{formatWritingDate(article.writtenAt)} · {article.visibility}</small>
              </button>
            ))}
          </nav>
        </aside>

        <section className="writing-page-stage">
          {selected && mode === "preview" && (
            <div className="writing-preview-paper">
              <WritingArticleView article={selected} />
            </div>
          )}
          {selected && (
            <div className="writing-paper" hidden={mode === "preview"}>
              <input
                className="writing-title-input"
                value={selected.title}
                onChange={(event) => updateSelected((article) => ({ ...article, title: event.target.value }))}
                placeholder="Untitled"
                aria-label="Piece title"
              />
              <div className="writing-meta-fields">
                <label>
                  written
                  <input
                    type="datetime-local"
                    value={toDateTimeLocal(selected.writtenAt)}
                    onChange={(event) => {
                      if (!event.target.value) return;
                      const writtenAt = new Date(event.target.value).toISOString();
                      updateSelected((article) => ({ ...article, writtenAt }));
                    }}
                  />
                </label>
                <label className="writing-ready-toggle">
                  <input
                    type="checkbox"
                    checked={selected.visibility !== "private"}
                    onChange={(event) => updateSelected((article) => ({
                      ...article,
                      visibility: event.target.checked ? "unlisted" : "private",
                    }))}
                  />
                  accessible by direct link
                </label>
                <label className="writing-ready-toggle">
                  <input
                    type="checkbox"
                    checked={selected.visibility === "public"}
                    onChange={(event) => updateSelected((article) => ({
                      ...article,
                      visibility: event.target.checked ? "public" : "unlisted",
                    }))}
                  />
                  show on writing page
                </label>
              </div>

              <WritingDocumentEditor
                key={selected.id}
                blocks={selected.blocks}
                onChange={(blocks) => updateSelected((article) => ({ ...article, blocks }))}
                onUpload={uploadImage}
                uploading={uploading}
              />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
