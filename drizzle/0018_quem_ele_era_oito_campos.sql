ALTER TABLE ghost_state ADD COLUMN profissao_descoberta text;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN onde_morava_descoberto text;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN quem_amava_descoberto text;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN sonho_descoberto text;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN ano_morte_descoberto text;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN ultima_descoberta_dia integer DEFAULT 1 NOT NULL;
