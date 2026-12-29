ALTER TABLE tab_read_state ADD COLUMN seen_object_id integer NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE tab_read_state SET seen_object_id = COALESCE((SELECT MAX(id) FROM world_objects), 0);
