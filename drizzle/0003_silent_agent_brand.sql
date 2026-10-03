ALTER TABLE `writing_articles` ADD `visibility` text DEFAULT 'private' NOT NULL;--> statement-breakpoint
UPDATE `writing_articles` SET `visibility` = 'public' WHERE `published` = true;--> statement-breakpoint
CREATE INDEX `idx_writing_articles_visibility_written_at` ON `writing_articles` (`visibility`,`written_at`);
