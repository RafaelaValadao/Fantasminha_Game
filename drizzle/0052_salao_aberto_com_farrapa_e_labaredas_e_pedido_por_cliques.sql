-- Pedido de objeto por cliques (Rafa, 23/12/2026): os 3 objetos
-- sorteados do único pedido da vida ficam guardados no estado.
ALTER TABLE ghost_state ADD COLUMN pedido_objetos_json text;
--> statement-breakpoint
-- Salão Grande aberto nesta run a pedido da Rafa (23/12/2026), com a
-- Farrapa e o Labaredas já dentro: marca no estado para a presença
-- deles valer nesta vida (ver schema.ts, salaoAbertoTeste).
ALTER TABLE ghost_state ADD COLUMN salao_aberto_teste integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE ghost_state SET salao_aberto_teste = 1 WHERE id = 1;
--> statement-breakpoint
-- O Salão entra liberado nesta run, como nos testes visuais anteriores
-- (migrações 0031/0036/0040): nome, descrição e layout sincronizam com
-- SCENE_DEFS na primeira abertura; o status liberado fica.
INSERT OR IGNORE INTO scenes (id, nome, descricao, status, layout_json, discovered_at, requested_at, permission_granted_at, permission_denied_at, last_visited_at, visit_count, created_at, updated_at) VALUES
  ('salao', 'Salão Grande', '', 'liberado', '{}', CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
--> statement-breakpoint
UPDATE scenes SET status = 'liberado', permission_granted_at = COALESCE(permission_granted_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), discovered_at = COALESCE(discovered_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000), updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = 'salao';
--> statement-breakpoint
-- Farrapa (oeste, perto da poltrona) e Labaredas (leste, perto das
-- velas) já morando no Salão nesta run: linhas de morador conhecido,
-- sem encontro registrado — as conversas deles continuam pelo rodízio
-- normal dos familiares. INSERT OR IGNORE: se a linha já existir,
-- nada muda.
INSERT OR IGNORE INTO ghost_npcs (npc_key, nome, capitulo, status, scene_id, spot, x, y, pergunta, pista, dialogo_json, apareceu_em, interagiu_em, ghost_day, ghost_clock, encontros, ultimo_encontro_dia, anuncio_encontro_em, created_at, updated_at)
SELECT 'trapinha', 'Farrapa', COALESCE((SELECT capitulo FROM ghost_state WHERE id = 1), 1), 'conhecido', 'salao', 'lado oeste do Salão Grande, perto da poltrona', 82, 152, NULL, NULL, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, NULL, 0, NULL, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE EXISTS (SELECT 1 FROM ghost_state WHERE id = 1);
--> statement-breakpoint
INSERT OR IGNORE INTO ghost_npcs (npc_key, nome, capitulo, status, scene_id, spot, x, y, pergunta, pista, dialogo_json, apareceu_em, interagiu_em, ghost_day, ghost_clock, encontros, ultimo_encontro_dia, anuncio_encontro_em, created_at, updated_at)
SELECT 'labaredas', 'Labaredas', COALESCE((SELECT capitulo FROM ghost_state WHERE id = 1), 1), 'conhecido', 'salao', 'lado leste do Salão Grande, perto das velas', 238, 154, NULL, NULL, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, NULL, NULL, 0, NULL, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE EXISTS (SELECT 1 FROM ghost_state WHERE id = 1);
--> statement-breakpoint
-- Se a linha de um dos dois já existir nesta run como morador, garante
-- o lugar certo dentro do Salão.
UPDATE ghost_npcs SET scene_id = 'salao', spot = 'lado oeste do Salão Grande, perto da poltrona', x = 82, y = 152, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE npc_key = 'trapinha';
--> statement-breakpoint
UPDATE ghost_npcs SET scene_id = 'salao', spot = 'lado leste do Salão Grande, perto das velas', x = 238, y = 154, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE npc_key = 'labaredas';
