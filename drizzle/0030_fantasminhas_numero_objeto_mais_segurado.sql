ALTER TABLE ghost_state ADD COLUMN ultima_amostra_objetos_em INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN objetos_nas_maos_json TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN customizacao_json TEXT;
--> statement-breakpoint
ALTER TABLE ghost_lives_archive ADD COLUMN numero INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_lives_archive ADD COLUMN objeto_kind TEXT;
--> statement-breakpoint
ALTER TABLE ghost_lives_archive ADD COLUMN objeto_label TEXT;
--> statement-breakpoint
ALTER TABLE ghost_lives_archive ADD COLUMN objeto_tempo_ms INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_lives_archive ADD COLUMN objeto_vezes INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_lives_archive ADD COLUMN customizacao_json TEXT;
--> statement-breakpoint
CREATE TABLE ghost_object_hold (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  total_ms INTEGER NOT NULL DEFAULT 0,
  vezes INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
