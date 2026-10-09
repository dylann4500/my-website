CREATE TABLE `comment_posting_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`last_posted_at` integer NOT NULL,
	`day` text NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `writing_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`article_id` text NOT NULL,
	`parent_id` text,
	`body` text NOT NULL,
	`is_author` integer DEFAULT false NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`article_id`) REFERENCES `writing_articles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_writing_comments_article_created` ON `writing_comments` (`article_id`,`created_at`,`id`);