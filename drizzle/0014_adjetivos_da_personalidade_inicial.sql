ALTER TABLE ghost_state ADD COLUMN adjetivos_json TEXT;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN aguardando_adjetivos INTEGER NOT NULL DEFAULT 0;
