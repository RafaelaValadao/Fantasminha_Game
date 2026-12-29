ALTER TABLE `thoughts` ADD `entry_type` text DEFAULT 'legado' NOT NULL;--> statement-breakpoint
ALTER TABLE `thoughts` ADD `flow_id` text;--> statement-breakpoint
ALTER TABLE `thoughts` ADD `spot` text;--> statement-breakpoint
ALTER TABLE `tab_read_state` ADD `seen_story_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `tab_read_state` ADD `seen_preference_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE TABLE `ghost_stories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`story_key` text NOT NULL,
	`part` integer DEFAULT 1 NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`ghost_day` integer NOT NULL,
	`ghost_clock` text NOT NULL,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE TABLE `ghost_preferences` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_key` text NOT NULL,
	`sentiment` text NOT NULL,
	`label` text NOT NULL,
	`note` text NOT NULL,
	`ghost_day` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `ghost_preferences_item_key_unique` ON `ghost_preferences` (`item_key`);
