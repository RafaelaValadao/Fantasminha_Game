-- Lume está no backlog e não pode existir ainda no jogo (Rafa,
-- 23/12/2026): sai o familiar, os encontros e qualquer registro dele.
DELETE FROM ghost_npc_encounters WHERE npc_key = 'lume';
--> statement-breakpoint
DELETE FROM ghost_npcs WHERE npc_key = 'lume';
--> statement-breakpoint
DELETE FROM banco_conteudo WHERE autor = 'Lume';
--> statement-breakpoint
DELETE FROM thoughts WHERE text GLOB '*Lume*' OR decision GLOB '*Lume*';
--> statement-breakpoint
DELETE FROM events WHERE text GLOB '*Lume*';
--> statement-breakpoint
DELETE FROM messages WHERE text GLOB '*Lume*';
--> statement-breakpoint
-- Gênero, religião e política proibidos em projetos (Rafa,
-- 23/12/2026): projeto ativo/pausado com tema proibido é cancelado.
UPDATE ghost_projects
SET status = 'desistido'
WHERE status IN ('ativo', 'pausado')
  AND (
    project_key = 'descobrir-meu-genero'
    OR lower(title) LIKE '%gênero%'
    OR lower(title) LIKE '%genero%'
    OR lower(title) LIKE '%religi%'
    OR lower(title) LIKE '%polític%'
    OR lower(title) LIKE '%politic%'
    OR lower(note) LIKE '%gênero%'
    OR lower(note) LIKE '%genero%'
    OR lower(note) LIKE '%religi%'
    OR lower(note) LIKE '%polític%'
    OR lower(note) LIKE '%politic%'
  );
--> statement-breakpoint
-- Coco gelado (Rafa, 23/12/2026): ele fez o único pedido da run
-- ("uma coisa macia pro meu canto") e a Guardiã respondeu "toma um
-- coco gelado" — coisa fora da coleção vira objeto único desta run.
-- Entra no armário do quarto, com a descrição combinada no chat.
INSERT INTO world_objects (kind, label, state, carry_slot, scene_id, spot, x, y, provision_id, created_at, updated_at)
SELECT
  'presente-unico',
  'Coco gelado',
  'no_armario',
  NULL,
  'casinha',
  'armário do quarto',
  103,
  72,
  NULL,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE EXISTS (
    SELECT 1 FROM messages p
    WHERE p.sender = 'fantasminha' AND p.kind = 'pedido'
      AND EXISTS (
        SELECT 1 FROM messages g
        WHERE g.sender = 'guardia' AND g.id > p.id
      )
  )
  AND NOT EXISTS (
    SELECT 1 FROM world_objects WHERE kind = 'presente-unico'
  );
--> statement-breakpoint
INSERT INTO ghost_discoveries (discovery_key, scene_id, title, detail, spot, ghost_day, created_at)
SELECT
  'presente-unico-da-run',
  'casinha',
  'Coco gelado',
  'A Guardiã me deu quando eu pedi uma coisa macia pro meu canto. Duro, gelado e meu troféu refrescante. Lembra casa cheia no calor — é o presente do único pedido desta vida, um objeto único desta run.',
  'armário do quarto',
  COALESCE((SELECT ghost_day FROM messages WHERE sender = 'fantasminha' AND kind = 'pedido' ORDER BY id LIMIT 1), 1),
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE EXISTS (
    SELECT 1 FROM world_objects WHERE kind = 'presente-unico'
  )
  AND NOT EXISTS (
    SELECT 1 FROM ghost_discoveries WHERE discovery_key = 'presente-unico-da-run'
  );
--> statement-breakpoint
-- As 3 histórias lançadas no Livro deste fantasminha a pedido da
-- Rafa (23/12/2026), textos exatamente como no chat, sem tag de
-- tópico: o Livro pode abordar sem posicionamento direto.
INSERT INTO ghost_stories (story_key, part, kind, title, body, ghost_day, ghost_clock, created_at)
SELECT
  'o-chapeu-da-sombra',
  1,
  'historia',
  'O chapéu da sombra',
  'Era uma vez uma sombra que trocava de chapéu todo dia. Um dia chapéu de palha, outro de flor, outro sem chapéu. As outras sombras perguntavam qual era o certo. Ela ria e dizia que chapéu era só chapéu.',
  CAST(MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) / 720000 AS INTEGER) + 1,
  printf('%02d:%02d', CAST((MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) % 720000) / 30000 AS INTEGER), CAST((MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) % 30000) / 500 AS INTEGER)),
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM ghost_state
WHERE id = 1
  AND NOT EXISTS (SELECT 1 FROM ghost_stories WHERE story_key = 'o-chapeu-da-sombra');
--> statement-breakpoint
INSERT INTO ghost_stories (story_key, part, kind, title, body, ghost_day, ghost_clock, created_at)
SELECT
  'as-velas-da-vila-de-pedra',
  1,
  'historia',
  'As velas da vila de pedra',
  'Numa vila de pedra, cada casa acendia uma vela diferente à noite. Umas azuis, umas vermelhas, umas nem acendiam. De manhã, todas tomavam café juntas na praça.',
  CAST(MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) / 720000 AS INTEGER) + 1,
  printf('%02d:%02d', CAST((MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) % 720000) / 30000 AS INTEGER), CAST((MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) % 30000) / 500 AS INTEGER)),
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM ghost_state
WHERE id = 1
  AND NOT EXISTS (SELECT 1 FROM ghost_stories WHERE story_key = 'as-velas-da-vila-de-pedra');
--> statement-breakpoint
INSERT INTO ghost_stories (story_key, part, kind, title, body, ghost_day, ghost_clock, created_at)
SELECT
  'os-passarinhos-e-o-galho-alto',
  1,
  'historia',
  'Os passarinhos e o galho alto',
  'Dois passarinhos disputavam o galho mais alto da árvore. Um queria mandar no vento, outro queria mandar na chuva. No fim, a árvore balançou e os dois caíram rindo no mesmo ninho.',
  CAST(MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) / 720000 AS INTEGER) + 1,
  printf('%02d:%02d', CAST((MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) % 720000) / 30000 AS INTEGER), CAST((MAX(0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 - born_at) % 30000) / 500 AS INTEGER)),
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM ghost_state
WHERE id = 1
  AND NOT EXISTS (SELECT 1 FROM ghost_stories WHERE story_key = 'os-passarinhos-e-o-galho-alto');
