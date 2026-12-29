CREATE TABLE ghost_npc_encounters_new (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  npc_key text NOT NULL,
  ghost_day integer NOT NULL,
  ghost_clock text NOT NULL,
  pergunta text,
  pista text,
  dialogo_json text NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
INSERT INTO ghost_npc_encounters_new (id, npc_key, ghost_day, ghost_clock, pergunta, pista, dialogo_json, created_at)
SELECT id, npc_key, ghost_day, ghost_clock, pergunta, pista, dialogo_json, created_at FROM ghost_npc_encounters;
--> statement-breakpoint
DROP TABLE ghost_npc_encounters;
--> statement-breakpoint
ALTER TABLE ghost_npc_encounters_new RENAME TO ghost_npc_encounters;
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_npc_encounters_day_npc_unique ON ghost_npc_encounters (ghost_day, npc_key);
