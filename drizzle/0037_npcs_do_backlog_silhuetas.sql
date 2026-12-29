-- Silhuetas dos NPCs do backlog criadas a pedido da Rafa em
-- 23/12/2026: Galo Preto e Galinha Preta (Floresta, coringas de
-- "pó pó"), Os Amantes — a Lua e o Sol (A Rua), Morcego (Rio) e
-- Trapinha e Labaredas (Salão Grande, nomes provisórios). Os
-- moradores são incorporados ao cenário na primeira abertura
-- (ensureMoradores, quando o lugar está liberado), com nomezinho na
-- tela e página nos Familiares. Para a Rafa ver as silhuetas nesta
-- run do Bento, Floresta, Salão Grande, A Rua e Rio ficam liberados
-- agora (como nas migrações 0031 e 0036); numa Nova alma as linhas
-- de cenários são apagadas e os lugares voltam a exigir descoberta
-- e permissão, e os familiares só aparecem depois disso.
INSERT OR IGNORE INTO scenes (id, nome, descricao, status, layout_json, discovered_at, requested_at, permission_granted_at, permission_denied_at, last_visited_at, visit_count, created_at, updated_at) VALUES
  ('floresta', 'Floresta', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('salao', 'Salão Grande', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('rua', 'A Rua', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('rio', 'Rio', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
UPDATE scenes SET status = 'liberado', permission_granted_at = COALESCE(permission_granted_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), discovered_at = COALESCE(discovered_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id IN ('floresta', 'salao', 'rua', 'rio');
