CREATE TABLE `audio_prefs` (
	`id` integer PRIMARY KEY NOT NULL,
	`sons_ligados` integer,
	`ambiente_ligado` integer,
	`updated_at` integer DEFAULT 0 NOT NULL
);
