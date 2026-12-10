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

test("keeps legacy blocks readable and stores rich text without reparsing literal markers", () => {
  const { blocks } = sanitizeArticleInput({
    blocks: [
      { id: "legacy", type: "paragraph", text: "**old**\n\ntext" },
      { id: "new", type: "heading3", runs: [
        { text: "Literal **", bold: true, italic: true, underline: true, href: "javascript:alert(1)" },
        { text: "", note: "A footnote" },
      ] },
    ],
  });
  assert.equal(blocks[0].text, "**old**\n\ntext");
  assert.equal(blocks[0].runs, undefined);
  assert.equal(blocks[1].type, "heading3");
  assert.equal(blocks[1].text, "Literal **");
  assert.deepEqual(blocks[1].runs, [
    { text: "Literal **", bold: true, italic: true, underline: true },
    { text: "", note: "A footnote" },
  ]);
});
