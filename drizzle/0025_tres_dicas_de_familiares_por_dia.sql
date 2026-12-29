DROP INDEX ghost_npc_encounters_day_unique;
--> statement-breakpoint
CREATE UNIQUE INDEX ghost_npc_encounters_day_npc_unique ON ghost_npc_encounters (ghost_day, npc_key);
--> statement-breakpoint
ALTER TABLE ghost_npcs ADD COLUMN anuncio_encontro_em integer;
