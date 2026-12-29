ALTER TABLE ghost_state ADD COLUMN felicidade REAL NOT NULL DEFAULT 62;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN genero TEXT;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN ultimo_feedback_pensamento_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE ghost_reactions ADD COLUMN aprendida_em INTEGER;
--> statement-breakpoint
CREATE TABLE ghost_affinities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL,
  target_key TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  positivos INTEGER NOT NULL DEFAULT 0,
  negativos INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_affinities_target_unique ON ghost_affinities (target_type, target_key);
