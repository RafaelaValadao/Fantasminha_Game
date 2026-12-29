-- Sem complemento depois de travessão (Rafa, 23/12/2026): o rabinho
-- "— sozinho, do meu jeito." sai dos registros já escritos dele.
UPDATE thoughts
SET text = replace(replace(text, ' — sozinho, do meu jeito.', '.'), ' — sozinha, do meu jeito.', '.')
WHERE text LIKE '% — sozinh_, do meu jeito.';
--> statement-breakpoint
UPDATE messages
SET text = replace(replace(text, ' — sozinho, do meu jeito.', '.'), ' — sozinha, do meu jeito.', '.')
WHERE sender = 'fantasminha' AND text LIKE '% — sozinh_, do meu jeito.';
