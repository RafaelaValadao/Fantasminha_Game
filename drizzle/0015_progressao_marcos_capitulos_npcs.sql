ALTER TABLE ghost_state ADD COLUMN capitulo integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE TABLE ghost_milestones (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  milestone_key text NOT NULL,
  title text NOT NULL,
  detail text NOT NULL,
  ghost_day integer NOT NULL,
  ghost_clock text NOT NULL,
  created_at integer NOT NULL,
  retroativo integer DEFAULT 0 NOT NULL,
  celebrado_em integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_milestones_key_unique ON ghost_milestones (milestone_key);
--> statement-breakpoint
CREATE TABLE ghost_npcs (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  npc_key text NOT NULL,
  nome text NOT NULL,
  capitulo integer NOT NULL,
  status text NOT NULL,
  scene_id text NOT NULL,
  spot text NOT NULL,
  x real NOT NULL,
  y real NOT NULL,
  pergunta text,
  pista text,
  dialogo_json text,
  apareceu_em integer,
  interagiu_em integer,
  ghost_day integer,
  ghost_clock text,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_npcs_key_unique ON ghost_npcs (npc_key);
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_npcs_capitulo_unique ON ghost_npcs (capitulo);
