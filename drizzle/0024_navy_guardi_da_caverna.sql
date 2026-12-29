ALTER TABLE ghost_state ADD COLUMN navy_liberado INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN navy_liberado_em INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN navy_desafio_a INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN navy_desafio_op TEXT;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN navy_desafio_b INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN navy_desafio_at INTEGER;
--> statement-breakpoint
ALTER TABLE ghost_state ADD COLUMN navy_cena_anterior TEXT;
