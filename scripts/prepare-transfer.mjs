// Run on the owner's computer only. Private exports must never enter the build.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";

process.umask(0o077);
const directory = ".migration";
const origin = "https://dylnguyen.com";
const read = async (file) => JSON.parse(await readFile(directory + "/" + file, "utf8"));

await mkdir(directory + "/media", { recursive: true });
const response = await fetch(origin + "/api/content", { redirect: "error" });
assert.ok(response.ok, "Could not fetch the published site");
const { content } = await response.json();
assert.ok(content?.photos?.length && content.portraitUrl, "Check the published gallery before transferring");
await writeFile(directory + "/content.json", JSON.stringify(content));

const index = await read("index.json");
let articles;
try {
  ({ articles } = await read("writing.json"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const keys = new Set();
for (const match of JSON.stringify([content, articles]).matchAll(/\/api\/media\/([A-Za-z0-9._-]+)/g)) {
  const key = match[1];
  assert.ok(/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(key), "Invalid media key");
  keys.add(key);
}
const media = [];
for (const key of keys) {
  const file = await fetch(origin + "/api/media/" + key, { redirect: "error" });
  const type = file.headers.get("content-type")?.split(";")[0];
  assert.ok(file.ok && /^image\/(png|jpeg|gif|webp)$/.test(type), "Expected an image for " + key);
  const data = Buffer.from(await file.arrayBuffer());
  assert.ok(data.length && (!file.headers.has("content-length") ||
    data.length === Number(file.headers.get("content-length"))), "Incomplete upload " + key);
  await writeFile(directory + "/media/" + key, data);
  media.push({ key, type, bytes: data.length });
}
await writeFile(directory + "/media.json", JSON.stringify(media));
console.log("Downloaded", media.length, "images,", media.reduce((n, file) => n + file.bytes, 0), "bytes.");
if (!articles) {
  console.log("Waiting for the signed-in /api/writing export in .migration/writing.json.");
  process.exit(0);
}

// Never silently drop drafts, turn an unlisted essay public or import truncated rows.
assert.equal(articles.length, index.articles.length, "Recheck the article inventory");
const sql = [];
const db = new DatabaseSync(":memory:");
const quote = db.prepare("SELECT quote(?) AS value");
function insert(table, record) {
  const values = Object.values(record).map(value => {
    assert.ok(value === null || typeof value === "string" || Number.isInteger(value));
    if (typeof value === "string") assert.ok(!value.includes("\0"), "Unexpected NUL");
    return quote.get(value).value;
  });
  sql.push("INSERT INTO " + table + " (" + Object.keys(record).join(", ") + ") VALUES (" + values.join(", ") + ");");
}
insert("site_content", { id: 1, content: JSON.stringify(content), updated_at: new Date().toISOString() });
for (const article of articles) {
  const expected = index.articles.find(row => row.id === article.id);
  assert.ok(expected && expected.slug === article.slug && expected.visibility === article.visibility &&
    expected.updatedAt === article.updatedAt && Array.isArray(article.blocks), "Article snapshot changed or incomplete");
  insert("writing_articles", {
    id: article.id, slug: article.slug, title: article.title, written_at: article.writtenAt,
    blocks: JSON.stringify(article.blocks), published: Number(article.visibility === "public"),
    visibility: article.visibility, created_at: article.createdAt, updated_at: article.updatedAt,
  });
}
for (const row of index.comments) {
  insert("writing_comments", {
    id: row.id, article_id: row.article_id, parent_id: row.parent_id, body: row.body,
    is_author: Number(row.is_author), deleted: Number(row.deleted), created_at: row.created_at,
  });
}
db.close();
await writeFile(directory + "/seed.sql", sql.join("\n") + "\n");
console.log("Prepared", articles.length, "articles and", index.comments.length, "comments for an empty D1 database.");
