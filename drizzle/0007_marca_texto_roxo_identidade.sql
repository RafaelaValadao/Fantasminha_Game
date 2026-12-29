ALTER TABLE tab_read_state ADD COLUMN identity_marker_fragment_id integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE tab_read_state ADD COLUMN identity_marker_preference_at integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE tab_read_state ADD COLUMN identity_marker_name text;
--> statement-breakpoint
UPDATE tab_read_state SET identity_marker_fragment_id = (SELECT COALESCE(MAX(id), 0) FROM fragments), identity_marker_preference_at = (SELECT COALESCE(MAX(updated_at), 0) FROM ghost_preferences), identity_marker_name = (SELECT nome FROM ghost_state WHERE id = 1);
