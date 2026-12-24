import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { unstable_dev } from "wrangler";

const config = "dist/server/wrangler.json";
const workerConfig = JSON.parse(await readFile(config, "utf8"));
const standalone = workerConfig.vars?.EDITOR_MODE === "standalone";

async function start(t, vars = {}) {
  const worker = await unstable_dev("dist/server/index.js", {
    config,
    local: true,
    persist: false,
    port: 0,
    inspectorPort: 0,
    logLevel: "error",
    vars,
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true },
  });
  t.after(() => worker.stop());
  return worker;
}

test("serves the portfolio and favicon from the built Worker", async (t) => {
  const worker = await start(t);
  const response = await worker.fetch("/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Dylan Nguyen<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/dylnguyen\.com\/"/);
  assert.match(html, /<link rel="icon" [^>]*favicon\.png/);
  const icon = await worker.fetch("/favicon.png");
  assert.equal(icon.status, 200);
  assert.ok(Buffer.from(await icon.arrayBuffer()).equals(await readFile("public/favicon.png")));
  if (standalone) {
    assert.equal((await worker.fetch("/api/writing")).status, 503);
  }
});

test("standalone editor requires the password and a session", { skip: !standalone }, async (t) => {
  const password = crypto.randomUUID();
  const worker = await start(t, {
    EDITOR_MODE: "standalone",
    EDITOR_PASSWORD: password,
    EDITOR_SESSION_TOKEN: crypto.randomUUID(),
  });
  const login = (password) => worker.fetch("/api/editor-session", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "127.0.0.1" },
    body: JSON.stringify({ password }),
  });
  assert.equal((await worker.fetch("/api/writing")).status, 401);
  assert.equal((await login("wrong")).status, 401);
  const response = await login(password);
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  const articles = await worker.fetch("/api/writing", { headers: { cookie } });
  assert.equal(articles.status, 200);
  assert.deepEqual((await articles.json()).articles, []);
});
