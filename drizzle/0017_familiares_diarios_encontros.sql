DROP INDEX ghost_npcs_capitulo_unique;
--> statement-breakpoint
ALTER TABLE ghost_npcs ADD COLUMN encontros integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE ghost_npcs ADD COLUMN ultimo_encontro_dia integer;
--> statement-breakpoint
CREATE TABLE ghost_npc_encounters (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  npc_key text NOT NULL,
  ghost_day integer NOT NULL,
  ghost_clock text NOT NULL,
  pergunta text NOT NULL,
  pista text NOT NULL,
  dialogo_json text NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_npc_encounters_day_unique ON ghost_npc_encounters (ghost_day);
--> statement-breakpoint
ALTER TABLE tab_read_state ADD COLUMN seen_familiar_id integer DEFAULT 0 NOT NULL;
