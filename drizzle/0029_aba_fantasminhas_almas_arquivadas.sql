CREATE TABLE ghost_lives_archive (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT,
  genero TEXT,
  adjetivos_json TEXT,
  dias_vividos INTEGER NOT NULL,
  desfecho TEXT NOT NULL,
  campos_json TEXT NOT NULL,
  resumo TEXT NOT NULL,
  vista INTEGER NOT NULL DEFAULT 0,
  encerrada_em INTEGER NOT NULL
);
