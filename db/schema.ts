import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const siteContent = sqliteTable("site_content", {
  id: integer("id").primaryKey(),
  content: text("content").notNull(),
  ownerEmail: text("owner_email"),
  updatedAt: text("updated_at").notNull(),
});

export const writingArticles = sqliteTable(
  "writing_articles",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    writtenAt: text("written_at").notNull(),
    blocks: text("blocks").notNull(),
    published: integer("published", { mode: "boolean" }).notNull().default(false),
    visibility: text("visibility", { enum: ["private", "unlisted", "public"] })
      .notNull()
      .default("private"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_writing_articles_published_written_at").on(
      table.published,
      table.writtenAt,
    ),
    index("idx_writing_articles_visibility_written_at").on(
      table.visibility,
      table.writtenAt,
    ),
  ],
);

export const writingComments = sqliteTable("writing_comments", {
  id: text("id").primaryKey(),
  articleId: text("article_id").notNull().references(() => writingArticles.id, { onDelete: "cascade" }),
  parentId: text("parent_id"),
  body: text("body").notNull(),
  isAuthor: integer("is_author", { mode: "boolean" }).notNull().default(false),
  deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
}, (table) => [index("idx_writing_comments_article_created").on(table.articleId, table.createdAt, table.id)]);

export const commentPostingLimits = sqliteTable("comment_posting_limits", {
  key: text("key").primaryKey(),
  lastPostedAt: integer("last_posted_at").notNull(),
  day: text("day").notNull(),
  count: integer("count").notNull(),
});
