import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { INSERT_COMMENT_SQL, PRUNE_REMOVED_COMMENTS_SQL } from "../lib/comments-sql.ts";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE writing_articles (id TEXT PRIMARY KEY); INSERT INTO writing_articles VALUES ('a'), ('b');");
  db.exec(readFileSync(new URL("../drizzle/0004_windy_namorita.sql", import.meta.url), "utf8"));
  const insert = (id, parent = null, article = "a") => db.prepare(INSERT_COMMENT_SQL).get(id, article, parent, "hello", 0, "2026-10-09T09:00:00.000Z", parent, parent, article);
  const prune = (article = "a") => db.prepare(PRUNE_REMOVED_COMMENTS_SQL).all(article, article, article).map(row => row.id).sort();
  const remove = id => db.prepare("UPDATE writing_comments SET deleted = 1, body = '' WHERE id = ?").run(id);
  const ids = () => db.prepare("SELECT id FROM writing_comments ORDER BY id").all().map(row => row.id);
  return { db, insert, prune, remove, ids };
}

test("permanently removes a comment without replies", t => {
  const { insert, remove, prune, ids } = fixture(t);
  insert("root"); remove("root");
  assert.deepEqual(prune(), ["root"]);
  assert.deepEqual(ids(), []);
});

test("keeps removed parents and intermediate comments for surviving descendants", t => {
  const { db, insert, remove, prune, ids } = fixture(t);
  insert("root"); insert("middle", "root"); insert("reply", "middle");
  remove("root"); remove("middle");
  assert.deepEqual(prune(), []);
  assert.deepEqual(ids(), ["middle", "reply", "root"]);
  assert.equal(db.prepare("SELECT body FROM writing_comments WHERE id = 'root'").get().body, "");
  remove("reply");
  assert.deepEqual(prune(), ["middle", "reply", "root"]);
  assert.deepEqual(ids(), []);
});

test("prunes an empty branch while retaining a sibling thread", t => {
  const { insert, remove, prune, ids } = fixture(t);
  insert("root"); insert("empty-branch", "root"); insert("live-branch", "root");
  remove("root"); remove("empty-branch");
  assert.deepEqual(prune(), ["empty-branch"]);
  assert.deepEqual(ids(), ["live-branch", "root"]);
});

test("cleans up old empty placeholders only in the requested article", t => {
  const { insert, remove, prune, ids } = fixture(t);
  insert("old-placeholder"); insert("other-placeholder", null, "b");
  remove("old-placeholder"); remove("other-placeholder");
  assert.deepEqual(prune(), ["old-placeholder"]);
  assert.deepEqual(ids(), ["other-placeholder"]);
});

test("rejects a reply if its parent disappeared or belongs to another article", t => {
  const { insert, remove, prune, ids } = fixture(t);
  insert("root"); remove("root"); prune();
  assert.equal(insert("orphan", "root"), undefined);
  insert("other-root", null, "b");
  assert.equal(insert("cross-article", "other-root"), undefined);
  assert.deepEqual(ids(), ["other-root"]);
});
