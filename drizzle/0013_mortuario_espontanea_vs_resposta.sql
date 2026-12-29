ALTER TABLE messages ADD COLUMN espontanea INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
UPDATE messages SET espontanea = 0
WHERE sender = 'fantasminha'
  AND (SELECT sender FROM messages AS prev WHERE prev.id < messages.id ORDER BY prev.id DESC LIMIT 1) = 'guardia';
--> statement-breakpoint
UPDATE messages SET espontanea = 0
WHERE sender = 'fantasminha'
  AND espontanea = 1
  AND EXISTS (
    SELECT 1 FROM messages AS prev
    WHERE prev.id = (SELECT MAX(id) FROM messages WHERE id < messages.id)
      AND prev.sender = 'fantasminha'
      AND prev.espontanea = 0
      AND messages.created_at - prev.created_at <= 2000
  );
