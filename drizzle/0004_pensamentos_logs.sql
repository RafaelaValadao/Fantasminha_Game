CREATE TABLE thoughts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  decision TEXT,
  context TEXT,
  ghost_day INTEGER NOT NULL,
  ghost_clock TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
