CREATE TABLE tab_read_state (
  id INTEGER PRIMARY KEY,
  seen_thought_id INTEGER NOT NULL DEFAULT 0,
  seen_message_id INTEGER NOT NULL DEFAULT 0,
  seen_event_id INTEGER NOT NULL DEFAULT 0,
  seen_fragment_id INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
