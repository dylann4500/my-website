"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { WritingComment } from "@/lib/comments";

export function WritingComments({ slug }: { slug: string }) {
  const [comments, setComments] = useState<WritingComment[]>([]);
  const [isAuthor, setIsAuthor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [next, setNext] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [focused, setFocused] = useState(false);
  const [replyTo, setReplyTo] = useState<WritingComment | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const endpoint = `/api/comments?slug=${encodeURIComponent(slug)}`;

  async function load(after: string | null = null) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(endpoint + (after ? `&after=${encodeURIComponent(after)}` : ""), { cache: "no-store" });
      const data = await res.json() as { error?: string; comments: WritingComment[]; isAuthor: boolean; next: string | null };
      if (!res.ok) throw new Error(data.error);
      setComments(current => after ? [...current, ...data.comments].filter((item, index, all) => all.findIndex(other => other.id === item.id) === index) : data.comments);
      setIsAuthor(data.isAuthor);
      setNext(data.next);
      setLoaded(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Comments could not be loaded. Please try again.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  function fitTextarea() {
    const input = textarea.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`;
  }

  useLayoutEffect(() => { fitTextarea(); }, [body, loaded]);
  useEffect(() => {
    const input = textarea.current;
    if (!input) return;
    let width = input.clientWidth;
    const observer = new ResizeObserver(() => {
      if (input.clientWidth !== width) {
        width = input.clientWidth;
        fitTextarea();
      }
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [loaded]);

  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const website = new FormData(event.currentTarget).get("website");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, parentId: replyTo?.id || null, website }) });
      const data = await res.json() as { error?: string; comment: WritingComment };
      if (!res.ok) throw new Error(data.error);
      setComments(current => [...current, data.comment]);
      setBody("");
      setReplyTo(null);
      setNotice("Comment posted.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Your comment could not be posted. Please try again.");
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this comment? Replies will remain.")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${endpoint}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json() as { error?: string };
      if (!res.ok) throw new Error(data.error);
      setComments(current => current.map(comment => comment.id === id ? { ...comment, body: "", deleted: true } : comment));
      setNotice("Comment removed.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "The comment could not be removed. Please try again.");
    } finally { setBusy(false); }
  }

  const byId = new Map(comments.map(comment => [comment.id, comment]));
  const children = new Map<string | null, WritingComment[]>();
  for (const comment of [...comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))) {
    const parent = comment.parentId && byId.has(comment.parentId) ? comment.parentId : null;
    children.set(parent, [...(children.get(parent) || []), comment]);
  }
  const ordered: { comment: WritingComment; depth: number }[] = [];
  const stack = [...(children.get(null) || [])].reverse().map(comment => ({ comment, depth: 0 }));
  while (stack.length) {
    const item = stack.pop()!;
    ordered.push(item);
    for (const child of [...(children.get(item.comment.id) || [])].reverse()) stack.push({ comment: child, depth: item.depth + 1 });
  }

  return (
    <section className="writing-comments" aria-labelledby="comments-heading">
      {loading && !loaded && <p className="comment-muted" role="status">Loading comments…</p>}
      {loaded && <form className="comment-form" onSubmit={post}
        onFocus={() => setFocused(true)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
        <label className={replyTo ? undefined : "comment-input-label"} htmlFor="comment-body">{replyTo ? `Reply to ${replyTo.isAuthor ? "Dylan" : "Anonymous"}` : "Leave a comment"}</label>
        {replyTo && <button className="comment-cancel" type="button" disabled={busy} onClick={() => setReplyTo(null)}>Cancel reply</button>}
        <textarea ref={textarea} id="comment-body" value={body} onChange={event => setBody(event.target.value)} placeholder={replyTo ? "Write a reply…" : "Leave a comment…"} maxLength={3000} rows={1} required disabled={busy} />
        <div className="comment-trap" aria-hidden="true"><label>Website<input name="website" type="text" tabIndex={-1} autoComplete="off" /></label></div>
        <div className="comment-form-footer" hidden={!focused && !body && !replyTo}>
          <span className="comment-muted">{isAuthor ? "Posting as Dylan · Author" : "Posting anonymously"}</span>
          <button type="submit" disabled={busy || !body.trim()}>{busy ? "Please wait…" : replyTo ? "Post reply" : "Post comment"}</button>
        </div>
      </form>}
      {error && <p className="comment-error" role="alert">{error} {!loaded && <button type="button" disabled={loading} onClick={() => void load()}>Try again</button>}</p>}
      {notice && <p className="comment-muted" role="status">{notice}</p>}
      <h2 id="comments-heading">Comments</h2>
      {loaded && !comments.length && <p className="comment-muted">No comments yet.</p>}
      <div className="comment-list">
        {ordered.map(({ comment, depth }) => (
          <article key={comment.id} id={`comment-${comment.id}`} className="comment" style={{ marginLeft: `${Math.min(depth, 2)}rem` }}>
            <div className="comment-meta">
              <span>{comment.deleted ? "Comment removed" : comment.isAuthor ? <>Dylan <span className="comment-author">· Author</span></> : "Anonymous"}</span>
              <time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</time>
            </div>
            {comment.parentId && byId.has(comment.parentId) && <a className="comment-parent" href={`#comment-${comment.parentId}`}>Reply to {byId.get(comment.parentId)?.isAuthor ? "Dylan" : "Anonymous"}</a>}
            {!comment.deleted && <p className="comment-body">{comment.body}</p>}
            <div className="comment-actions">
              <button type="button" disabled={busy} onClick={() => { setReplyTo(comment); setNotice(""); textarea.current?.focus(); }}>Reply</button>
              {isAuthor && !comment.deleted && <button type="button" disabled={busy} onClick={() => void remove(comment.id)}>Remove</button>}
            </div>
          </article>
        ))}
      </div>
      {next && <button className="comment-more" disabled={loading} onClick={() => void load(next)}>{loading ? "Loading…" : "More comments"}</button>}
    </section>
  );
}
