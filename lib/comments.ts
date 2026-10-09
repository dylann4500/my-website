export type WritingComment = {
  id: string;
  parentId: string | null;
  body: string;
  isAuthor: boolean;
  deleted: boolean;
  createdAt: string;
};

export function parseCommentInput(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("Write a comment first.");
  const input = value as Record<string, unknown>;
  if (typeof input.body !== "string" || !input.body.trim()) throw new Error("Write a comment first.");
  const body = input.body.trim();
  if (body.length > 3000) throw new Error("Keep your comment under 3,000 characters.");
  const parentId = input.parentId === null || input.parentId === undefined ? null : input.parentId;
  if (parentId !== null && (typeof parentId !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(parentId))) {
    throw new Error("Choose a valid comment to reply to.");
  }
  return { body, parentId: parentId as string | null, website: input.website };
}
