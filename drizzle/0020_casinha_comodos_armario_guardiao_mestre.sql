CREATE TABLE guardian_profile (
  id INTEGER PRIMARY KEY,
  titulo TEXT NOT NULL,
  chosen_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN guardiao_titulo TEXT;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN current_spot_id TEXT;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN current_spot_until INTEGER;
