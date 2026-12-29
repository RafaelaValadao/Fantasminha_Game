ALTER TABLE ghost_state ADD COLUMN current_scene_id TEXT NOT NULL DEFAULT 'cemiterio';
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN scene_entered_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN wants_to_visit_scene_id TEXT;
--> statement-breakpoint
CREATE TABLE scenes (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL,
  status TEXT NOT NULL,
  layout_json TEXT NOT NULL,
  discovered_at INTEGER,
  requested_at INTEGER,
  permission_granted_at INTEGER,
  permission_denied_at INTEGER,
  last_visited_at INTEGER,
  visit_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE world_objects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  state TEXT NOT NULL,
  scene_id TEXT NOT NULL,
  spot TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  provision_id INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX world_objects_provision_id_unique ON world_objects (provision_id);
