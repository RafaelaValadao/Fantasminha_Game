ALTER TABLE ghost_lives_archive ADD COLUMN verdade_json TEXT;
--> statement-breakpoint
UPDATE world_objects SET label = 'Pena preta' WHERE kind = 'peninha';
