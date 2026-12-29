-- A Cidade criada a pedido da Rafa em 23/12/2026, SEM NPC nenhum
-- (Homem Rico, Malandro e Tecelão ficam no backlog, para depois) e
-- inserida LIBERADA nesta run do Bento, para ela validar visualmente.
-- Nome, descrição e layout são sincronizados com SCENE_DEFS na
-- primeira abertura (ensureScenesAndObjects); o status liberado fica.
-- Numa Nova alma as linhas de cenários são apagadas e o lugar volta a
-- exigir descoberta e permissão.
INSERT OR IGNORE INTO scenes (id, nome, descricao, status, layout_json, discovered_at, requested_at, permission_granted_at, permission_denied_at, last_visited_at, visit_count, created_at, updated_at) VALUES
  ('cidade', 'Cidade', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
-- Se ela já existir nesta run (não descoberta/pendente/negada), libera
-- agora para a validação visual.
UPDATE scenes SET status = 'liberado', permission_granted_at = COALESCE(permission_granted_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), discovered_at = COALESCE(discovered_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = 'cidade';
