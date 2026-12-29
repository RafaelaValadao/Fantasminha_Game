CREATE TABLE `ghost_reactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_type` text NOT NULL,
	`target_key` text NOT NULL,
	`emoji` text NOT NULL,
	`created_at` integer NOT NULL,
	`animada_em` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ghost_reactions_target_unique` ON `ghost_reactions` (`target_type`,`target_key`);
