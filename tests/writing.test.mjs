import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeArticleInput } from "../lib/writing.ts";

test("accepts each writing visibility", () => {
  for (const visibility of ["private", "unlisted", "public"]) {
    assert.equal(sanitizeArticleInput({ visibility }).visibility, visibility);
  }
});

test("keeps compatibility with the old published flag", () => {
  assert.equal(sanitizeArticleInput({ published: true }).visibility, "public");
  assert.equal(sanitizeArticleInput({ published: false }).visibility, "private");
});

test("defaults invalid writing visibility to private", () => {
  assert.equal(sanitizeArticleInput({ visibility: "secret" }).visibility, "private");
});
