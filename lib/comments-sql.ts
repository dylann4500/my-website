// Keep removed comments only when they connect surviving replies to the thread.
// UNION also ensures that a malformed cycle cannot make this traversal infinite.
export const PRUNE_REMOVED_COMMENTS_SQL = `WITH RECURSIVE retained(id) AS (
  SELECT id FROM writing_comments WHERE article_id = ? AND deleted = 0
  UNION
  SELECT comment.parent_id FROM writing_comments AS comment
  JOIN retained ON comment.id = retained.id
  WHERE comment.article_id = ? AND comment.parent_id IS NOT NULL
)
DELETE FROM writing_comments
WHERE article_id = ? AND deleted = 1 AND id NOT IN (SELECT id FROM retained)
RETURNING id`;

// Validate the parent in the same statement as the insert, so a concurrently
// removed parent cannot leave a newly posted reply detached from its thread.
export const INSERT_COMMENT_SQL = `INSERT INTO writing_comments
  (id, article_id, parent_id, body, is_author, deleted, created_at)
  SELECT ?, ?, ?, ?, ?, 0, ?
  WHERE ? IS NULL OR EXISTS (
    SELECT 1 FROM writing_comments WHERE id = ? AND article_id = ?
  ) RETURNING id`;
