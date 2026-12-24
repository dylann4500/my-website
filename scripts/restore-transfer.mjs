// One-time transfer to an empty destination. Never run from GitHub Actions.
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const target = process.argv[2];
assert.ok(["--local", "--remote"].includes(target), "Select --local or --remote explicitly");
const config = "dist/server/wrangler.json";
const bindings = JSON.parse(await readFile(config, "utf8"));
const database = bindings.d1_databases.find(d => d.binding === "DB");
const bucket = bindings.r2_buckets.find(b => b.binding === "MEDIA");
assert.ok(bindings.vars?.EDITOR_MODE === "standalone" && database && bucket, "Build the independent Worker first");
if (target === "--remote") {
  assert.equal(database.database_id, process.env.CLOUDFLARE_D1_ID);
  assert.notEqual(database.database_id, "11111111-1111-4111-8111-111111111111");
}

const options = ["--config", config, target];
if (target === "--local") options.push("--persist-to", ".wrangler/transfer-test");
function wrangler(...args) {
  // Keep database logs (which may include portions of private text) local.
  return execFileSync(resolve("node_modules/.bin/wrangler"), [...args, ...options], {
    encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, CI: "true" },
  });
}

const dir = ".migration";
const media = JSON.parse(await readFile(dir + "/media.json", "utf8"));
const sql = await readFile(dir + "/seed.sql", "utf8");
const { articles, comments } = JSON.parse(await readFile(dir + "/index.json", "utf8"));
assert.equal(sql.trim().split("\nINSERT INTO ").length, 1 + articles.length + comments.length);
for (const { key, type, bytes } of media) {
  assert.match(key, /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/);
  assert.match(type, /^image\/(png|jpeg|gif|webp)$/);
  assert.equal((await stat(dir + "/media/" + key)).size, bytes);
}
const counts = () => JSON.parse(wrangler("d1", "execute", "DB", "--json", "--command",
  "SELECT (SELECT COUNT(*) FROM site_content) AS records, (SELECT COUNT(*) FROM writing_articles) AS articles, (SELECT COUNT(*) FROM writing_comments) AS comments;"))[0].results[0];
wrangler("d1", "migrations", "apply", "DB");
const before = counts();
assert.ok(before.records === 0 && before.articles === 0 && before.comments === 0, "Import requires an empty D1 database");
for (const { key, type } of media) {
  wrangler("r2", "object", "put", bucket.bucket_name + "/" + key, "--file", dir + "/media/" + key, "--content-type", type);
}
wrangler("d1", "execute", "DB", "--file", dir + "/seed.sql");
const after = counts();
assert.ok(after.records === 1 && after.articles === articles.length && after.comments === comments.length);
console.log("Verified restored rows", after, "and uploaded", media.length, "objects.");
