import assert from "node:assert/strict";
import test from "node:test";
import { parseCommentInput } from "../lib/comments.ts";

test("rejects empty and oversized comments", () => {
  for (const input of [null, {}, { body: "  " }, { body: 123 }, { body: "x".repeat(3001) }]) {
    assert.throws(() => parseCommentInput(input));
  }
  assert.equal(parseCommentInput({ body: "x".repeat(3000) }).body.length, 3000);
});

test("accepts plain text and valid replies without trusting author claims", () => {
  assert.deepEqual(parseCommentInput({ body: "  <script>hello</script>  ", parentId: "abc-123", isAuthor: true }), {
    body: "<script>hello</script>", parentId: "abc-123", website: undefined,
  });
  for (const parentId of ["", "../other", 123, "x".repeat(101)]) assert.throws(() => parseCommentInput({ body: "hello", parentId }));
});
