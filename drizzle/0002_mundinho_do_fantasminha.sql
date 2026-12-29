DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE ghost_state (
  id INTEGER PRIMARY KEY,
  nome TEXT,
  born_at INTEGER NOT NULL,
  last_tick_at INTEGER NOT NULL,
  fome REAL NOT NULL,
  banheiro REAL NOT NULL,
  banho REAL NOT NULL,
  lazer REAL NOT NULL,
  sono REAL NOT NULL,
  activity TEXT NOT NULL,
  activity_ends_at INTEGER NOT NULL,
  thought TEXT NOT NULL,
  last_ghost_message_at INTEGER NOT NULL,
  last_fragment_day INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  ghost_day INTEGER NOT NULL,
  ghost_clock TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  ghost_day INTEGER NOT NULL,
  ghost_clock TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE provisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE fragments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  ghost_day INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
