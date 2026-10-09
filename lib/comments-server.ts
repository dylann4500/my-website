import { env } from "cloudflare:workers";
import { INSERT_COMMENT_SQL, PRUNE_REMOVED_COMMENTS_SQL } from "@/lib/comments-sql";
import type { WritingComment } from "@/lib/comments";

function database() {
  if (!env.DB) throw new Error("Comments database unavailable");
  return env.DB;
}

export async function listComments(articleId: string, after: string | null) {
  // Clean up empty placeholders created before conditional deletion was added.
  await database().prepare(PRUNE_REMOVED_COMMENTS_SQL).bind(articleId, articleId, articleId).run();
  const rows = await database().prepare(`SELECT id, parent_id AS parentId, body,
    is_author AS isAuthor, deleted, created_at AS createdAt FROM writing_comments
    WHERE article_id = ? AND (? IS NULL OR (created_at || '/' || id) > ?)
    ORDER BY created_at, id LIMIT 101`).bind(articleId, after, after).all<WritingComment>();
  const comments = rows.results.slice(0, 100).map(row => ({ ...row, isAuthor: Boolean(row.isAuthor), deleted: Boolean(row.deleted) }));
  const last = comments.at(-1);
  return { comments, next: rows.results.length > 100 && last ? `${last.createdAt}/${last.id}` : null };
}

export async function hasComment(articleId: string, id: string) {
  return Boolean(await database().prepare("SELECT id FROM writing_comments WHERE id = ? AND article_id = ?").bind(id, articleId).first());
}

export async function allowCommentPosting(request: Request) {
  // Only retain a daily hash, never a visitor's raw IP address.
  const day = new Date().toISOString().slice(0, 10);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${env.EDITOR_SESSION_TOKEN || 'comments'}:${day}:${ip}`));
  const key = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
  const now = Date.now();
  const db = database();
  const result = await db.prepare(`INSERT INTO comment_posting_limits (key, last_posted_at, day, count)
    VALUES (?, ?, ?, 1) ON CONFLICT(key) DO UPDATE SET last_posted_at = excluded.last_posted_at,
    count = count + 1 WHERE last_posted_at <= ? AND count < 20 RETURNING key`)
    .bind(key, now, day, now - 30_000).first();
  await db.prepare("DELETE FROM comment_posting_limits WHERE day < ?").bind(day).run();
  return Boolean(result);
}

export async function addComment(articleId: string, body: string, parentId: string | null, isAuthor: boolean) {
  const comment: WritingComment = { id: crypto.randomUUID(), body, parentId, isAuthor, deleted: false, createdAt: new Date().toISOString() };
  const inserted = await database().prepare(INSERT_COMMENT_SQL)
    .bind(comment.id, articleId, parentId, body, isAuthor ? 1 : 0, comment.createdAt, parentId, parentId, articleId).first();
  return inserted ? comment : null;
}

export async function removeComment(articleId: string, id: string) {
  const db = database();
  const results = await db.batch<{ id: string }>([
    db.prepare("UPDATE writing_comments SET body = '', deleted = 1 WHERE id = ? AND article_id = ?").bind(id, articleId),
    db.prepare(PRUNE_REMOVED_COMMENTS_SQL).bind(articleId, articleId, articleId),
  ]);
  return results[1].results.map(row => row.id);
}
