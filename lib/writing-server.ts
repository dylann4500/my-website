import { desc, eq } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { getDb } from "@/db";
import { writingArticles } from "@/db/schema";
import {
  sanitizeArticleInput,
  sanitizeBlocks,
  type WritingArticle,
  type WritingSummary,
  type WritingVisibility,
} from "@/lib/writing";

const CREATE_WRITING_TABLE = `
  CREATE TABLE IF NOT EXISTS writing_articles (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    written_at TEXT NOT NULL,
    blocks TEXT NOT NULL,
    published INTEGER DEFAULT 0 NOT NULL,
    visibility TEXT DEFAULT 'private' NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`;

const CREATE_WRITING_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_writing_articles_visibility_written_at
  ON writing_articles (visibility, written_at DESC)
`;

export async function ensureWritingTable() {
  if (!env.DB) throw new Error("Database unavailable");
  await env.DB.prepare(CREATE_WRITING_TABLE).run();
  const columns = await env.DB.prepare("PRAGMA table_info(writing_articles)").all<{ name: string }>();
  if (!columns.results.some((column) => column.name === "visibility")) {
    try {
      await env.DB.prepare(
        "ALTER TABLE writing_articles ADD COLUMN visibility TEXT DEFAULT 'private' NOT NULL",
      ).run();
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes("duplicate column")) throw error;
    }
  }
  // Preserve the old published state when upgrading an existing database. The
  // save path keeps both columns synchronized, so this is safe to run repeatedly.
  await env.DB.prepare(
    "UPDATE writing_articles SET visibility = 'public' WHERE published = 1 AND visibility = 'private'",
  ).run();
  await env.DB.prepare(CREATE_WRITING_INDEX).run();
}

function toArticle(row: typeof writingArticles.$inferSelect): WritingArticle {
  return {
    ...row,
    visibility: normalizeVisibility(row.visibility, row.published),
    blocks: sanitizeBlocks(JSON.parse(row.blocks)),
  };
}

function normalizeVisibility(value: string, published = false): WritingVisibility {
  if (value === "public" || value === "unlisted" || value === "private") return value;
  return published ? "public" : "private";
}

function slugify(title: string) {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72) || "untitled";
}

async function uniqueSlug(title: string, id: string) {
  const base = slugify(title);
  let slug = base;
  let suffix = 2;
  while (true) {
    const [existing] = await getDb()
      .select({ id: writingArticles.id })
      .from(writingArticles)
      .where(eq(writingArticles.slug, slug))
      .limit(1);
    if (!existing || existing.id === id) return slug;
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
}

export async function getAllWritingArticles(): Promise<WritingArticle[]> {
  await ensureWritingTable();
  const rows = await getDb()
    .select()
    .from(writingArticles)
    .orderBy(desc(writingArticles.writtenAt));
  return rows.map(toArticle);
}

export async function getPublicWritingSummaries(): Promise<WritingSummary[]> {
  try {
    await ensureWritingTable();
    const rows = await getDb()
      .select({
        id: writingArticles.id,
        slug: writingArticles.slug,
        title: writingArticles.title,
        writtenAt: writingArticles.writtenAt,
        visibility: writingArticles.visibility,
        updatedAt: writingArticles.updatedAt,
      })
      .from(writingArticles)
      .where(eq(writingArticles.visibility, "public"))
      .orderBy(desc(writingArticles.writtenAt));
    return rows.map((row) => ({
      ...row,
      visibility: normalizeVisibility(row.visibility),
    }));
  } catch {
    return [];
  }
}

export async function getVisibleWritingArticle(slug: string) {
  try {
    await ensureWritingTable();
    const [row] = await getDb()
      .select()
      .from(writingArticles)
      .where(eq(writingArticles.slug, slug))
      .limit(1);
    return row && normalizeVisibility(row.visibility, row.published) !== "private"
      ? toArticle(row)
      : null;
  } catch {
    return null;
  }
}

export async function saveWritingArticle(value: unknown) {
  await ensureWritingTable();
  const input = sanitizeArticleInput(value);
  const now = new Date().toISOString();
  const id = input.id || crypto.randomUUID();
  const slug = await uniqueSlug(input.title, id);
  const [existing] = await getDb()
    .select({ createdAt: writingArticles.createdAt })
    .from(writingArticles)
    .where(eq(writingArticles.id, id))
    .limit(1);

  const row: typeof writingArticles.$inferInsert = {
    id,
    slug,
    title: input.title,
    writtenAt: input.writtenAt,
    blocks: JSON.stringify(input.blocks),
    published: input.visibility === "public",
    visibility: input.visibility,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  if (existing) {
    await getDb()
      .update(writingArticles)
      .set(row)
      .where(eq(writingArticles.id, id));
  } else {
    await getDb().insert(writingArticles).values(row);
  }

  const [saved] = await getDb()
    .select()
    .from(writingArticles)
    .where(eq(writingArticles.id, id))
    .limit(1);
  return toArticle(saved);
}

export async function deleteWritingArticle(id: string) {
  await ensureWritingTable();
  await getDb().delete(writingArticles).where(eq(writingArticles.id, id));
}
