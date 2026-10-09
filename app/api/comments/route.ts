import { authorizeEditor, requestHasEditorPasswordSession } from "@/lib/editor-auth";
import { getVisibleWritingArticle } from "@/lib/writing-server";
import { parseCommentInput } from "@/lib/comments";
import { addComment, allowCommentPosting, hasComment, listComments, removeComment } from "@/lib/comments-server";

export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function isEditor(request: Request) {
  if (!requestHasEditorPasswordSession(request)) return false;
  return (await authorizeEditor(request)).ok;
}

async function articleFor(request: Request) {
  return getVisibleWritingArticle(new URL(request.url).searchParams.get("slug") || "");
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin === new URL(request.url).origin && request.headers.get("sec-fetch-site") !== "cross-site";
}

export async function GET(request: Request) {
  try {
    const article = await articleFor(request);
    if (!article) return response({ error: "This article is unavailable." }, 404);
    const after = new URL(request.url).searchParams.get("after");
    if (after && after.length > 150) return response({ error: "Invalid page." }, 400);
    return response({ ...await listComments(article.id, after), isAuthor: await isEditor(request) });
  } catch (error) {
    console.error("Load comments failed", error);
    return response({ error: "Comments could not be loaded. Please try again." }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return response({ error: "Please post from this website." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return response({ error: "Invalid comment." }, 400);
  try {
    const text = await request.text();
    if (text.length > 16_000) return response({ error: "Your comment is too long." }, 413);
    let input;
    try { input = parseCommentInput(JSON.parse(text)); } catch (error) {
      return response({ error: error instanceof Error ? error.message : "Invalid comment." }, 400);
    }
    if (input.website) return response({ error: "This comment could not be posted." }, 400);
    const article = await articleFor(request);
    if (!article) return response({ error: "This article is unavailable." }, 404);
    if (input.parentId && !await hasComment(article.id, input.parentId)) return response({ error: "That comment is unavailable." }, 400);
    const isAuthor = await isEditor(request);
    if (!isAuthor && !await allowCommentPosting(request)) return response({ error: "Please wait 30 seconds between comments. You can post up to 20 per day." }, 429);
    const comment = await addComment(article.id, input.body, input.parentId, isAuthor);
    if (!comment) return response({ error: "That comment was removed. Please refresh and try again." }, 409);
    return response({ comment }, 201);
  } catch (error) {
    console.error("Post comment failed", error);
    return response({ error: "Your comment could not be posted. Please try again." }, 503);
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return response({ error: "Please use this website." }, 403);
  try {
    if (!await isEditor(request)) return response({ error: "Sign in to the editor to remove comments." }, 403);
    const article = await articleFor(request);
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!article || !await hasComment(article.id, id)) return response({ error: "That comment is unavailable." }, 404);
    const removedIds = await removeComment(article.id, id);
    return response({ deleted: true, removedIds });
  } catch (error) {
    console.error("Remove comment failed", error);
    return response({ error: "The comment could not be removed. Please try again." }, 503);
  }
}
