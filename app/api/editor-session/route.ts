import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import {
  authorizeEditorIdentity,
  EDITOR_COOKIE,
  editorPasswordConfigured,
  editorPasswordIsValid,
  standaloneEditor,
} from "@/lib/editor-auth";

export async function POST(request: Request) {
  if (standaloneEditor()) {
    const ip = request.headers.get("cf-connecting-ip");
    if (!ip || !env.EDITOR_LOGIN_LIMIT) {
      return NextResponse.json({ error: "Login unavailable." }, { status: 503 });
    }
    const { success } = await env.EDITOR_LOGIN_LIMIT.limit({ key: ip });
    if (!success) {
      return NextResponse.json({ error: "Try again in a minute." }, { status: 429 });
    }
  } else {
    const identity = await authorizeEditorIdentity(request);
    if (!identity.ok) {
      return NextResponse.json(
        { error: identity.message },
        { status: identity.status },
      );
    }
  }

  if (!editorPasswordConfigured()) {
    return NextResponse.json(
      { error: "The editor password has not been configured." },
      { status: 503 },
    );
  }

  const payload = (await request.json()) as { password?: unknown };
  const password =
    typeof payload.password === "string" ? payload.password.slice(0, 500) : "";
  if (!(await editorPasswordIsValid(password))) {
    return NextResponse.json(
      { error: "That password is incorrect." },
      { status: 401 },
    );
  }

  const response = NextResponse.json({ signedIn: true });
  response.cookies.set(EDITOR_COOKIE, env.EDITOR_SESSION_TOKEN, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ signedOut: true });
  response.cookies.set(EDITOR_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
