-- Cenários do backlog (Floresta, Salão Grande, Praia de Cemitério, A Rua
-- e Rio) criados a pedido da Rafa em 23/12/2026 e inseridos LIBERADOS
-- nesta run do Bento, para ela testar visualmente. Nome, descrição e
-- layout são sincronizados com SCENE_DEFS na primeira abertura
-- (ensureScenesAndObjects); o status liberado fica. Numa Nova alma as
-- linhas de cenários são apagadas e os lugares voltam a exigir
-- descoberta e permissão.
INSERT OR IGNORE INTO scenes (id, nome, descricao, status, layout_json, discovered_at, requested_at, permission_granted_at, permission_denied_at, last_visited_at, visit_count, created_at, updated_at) VALUES
  ('floresta', 'Floresta', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('salao', 'Salão Grande', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('praia', 'Praia de Cemitério', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('rua', 'A Rua', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('rio', 'Rio', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
-- Se algum deles já existir nesta run (não descoberto/pendente/negado),
-- libera agora para o teste visual.
UPDATE scenes SET status = 'liberado', permission_granted_at = COALESCE(permission_granted_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), discovered_at = COALESCE(discovered_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id IN ('floresta', 'salao', 'praia', 'rua', 'rio');
--> statement-breakpoint
-- Seu Pedra mudou de casa: da Praça para a clareira da Floresta.
UPDATE ghost_npcs SET scene_id = 'floresta', spot = 'clareira da floresta', x = 252, y = 128, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE npc_key = 'pedra';
