ALTER TABLE ghost_state ADD COLUMN impulso_curiosidade REAL NOT NULL DEFAULT 58;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN impulso_identidade REAL NOT NULL DEFAULT 52;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN impulso_criacao REAL NOT NULL DEFAULT 55;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN impulso_aconchego REAL NOT NULL DEFAULT 42;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN atividades_recentes_json TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
CREATE TABLE ghost_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  status TEXT NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0,
  total_stages INTEGER NOT NULL DEFAULT 3,
  scene_id TEXT,
  ghost_day INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_step_at INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE ghost_discoveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discovery_key TEXT NOT NULL UNIQUE,
  scene_id TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  spot TEXT NOT NULL,
  ghost_day INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
