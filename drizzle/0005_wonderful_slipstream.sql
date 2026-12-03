-- Arif Mert Şengel — 2024501012
-- Reviewed generated SQL: id is new and must be assigned by SQLite during copy.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_cleanup_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`attachment` text,
	`cache_pending` integer DEFAULT true NOT NULL,
	`file_pending` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (strftime('%s','now')) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_cleanup_jobs`("task_id", "user_id", "attachment", "cache_pending", "file_pending", "created_at") SELECT "task_id", "user_id", "attachment", "cache_pending", "file_pending", "created_at" FROM `cleanup_jobs`;--> statement-breakpoint
DROP TABLE `cleanup_jobs`;--> statement-breakpoint
ALTER TABLE `__new_cleanup_jobs` RENAME TO `cleanup_jobs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;