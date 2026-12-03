CREATE TABLE `cleanup_jobs` (
	`task_id` integer PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`attachment` text,
	`cache_pending` integer DEFAULT true NOT NULL,
	`file_pending` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (strftime('%s','now')) NOT NULL
);
