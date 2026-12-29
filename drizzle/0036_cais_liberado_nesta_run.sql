-- O Cais criado a pedido da Rafa em 23/12/2026, SEM os NPCs do backlog
-- (Malandra, Pirata e Barqueiro ficam para depois) e inserido LIBERADO
-- nesta run do Bento, para ela testar visualmente. Nome, descrição e
-- layout são sincronizados com SCENE_DEFS na primeira abertura
-- (ensureScenesAndObjects); o status liberado fica. Numa Nova alma as
-- linhas de cenários são apagadas e o lugar volta a exigir descoberta
-- e permissão.
INSERT OR IGNORE INTO scenes (id, nome, descricao, status, layout_json, discovered_at, requested_at, permission_granted_at, permission_denied_at, last_visited_at, visit_count, created_at, updated_at) VALUES
  ('cais', 'O Cais', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
-- Se ele já existir nesta run (não descoberto/pendente/negado), libera
-- agora para o teste visual.
UPDATE scenes SET status = 'liberado', permission_granted_at = COALESCE(permission_granted_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), discovered_at = COALESCE(discovered_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = 'cais';
