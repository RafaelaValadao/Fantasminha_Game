-- Fragmento de Memória não repete run anterior (Rafa, 23/12/2026):
-- "A casa que cheirava a chuva" era lembrança do Bento e entrou
-- igual nesta run. Sai do Livro desta alma e da cópia dela no banco
-- (a run do Bento mantém a dela — é dele).
DELETE FROM banco_conteudo
WHERE fonte = 'livro'
  AND texto LIKE 'A casa que cheirava a chuva%'
  AND run_key IN (SELECT run_key FROM banco_runs WHERE ativa = 1);
--> statement-breakpoint
DELETE FROM ghost_stories
WHERE story_key = 'memoria-casa-que-cheirava-a-chuva';
