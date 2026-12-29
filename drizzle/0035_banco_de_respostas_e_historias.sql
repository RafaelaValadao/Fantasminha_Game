CREATE TABLE banco_runs (
  id integer PRIMARY KEY AUTOINCREMENT,
  run_key text NOT NULL UNIQUE,
  nome text,
  ativa integer NOT NULL DEFAULT 0,
  iniciada_em integer NOT NULL,
  encerrada_em integer,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE banco_conteudo (
  id integer PRIMARY KEY AUTOINCREMENT,
  run_key text NOT NULL,
  tipo text NOT NULL,
  autor text NOT NULL,
  texto text NOT NULL,
  fonte text NOT NULL,
  fonte_id text NOT NULL,
  ghost_day integer,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX banco_conteudo_fonte_unique ON banco_conteudo (run_key, fonte, fonte_id);
