UPDATE ghost_stories SET kind = 'rascunho' WHERE kind = 'fragmento';
--> statement-breakpoint
UPDATE ghost_stories SET title = REPLACE(title, '(fragmento)', '(rascunho de história)') WHERE title LIKE '%(fragmento)%';
--> statement-breakpoint
UPDATE ghost_stories SET title = REPLACE(title, 'Fragmento: ', 'Rascunho de história: ') WHERE title LIKE 'Fragmento: %';
--> statement-breakpoint
UPDATE world_objects SET spot = 'degraus do Cruzeiro de almas' WHERE spot = 'cantinho das histórias';
--> statement-breakpoint
UPDATE world_objects SET spot = 'névoa do Cruzeiro de almas' WHERE spot = 'fonte da lua';
--> statement-breakpoint
UPDATE scenes SET descricao = REPLACE(descricao, 'fonte da lua', 'Cruzeiro de almas'), layout_json = REPLACE(REPLACE(layout_json, 'cantinho das histórias', 'degraus do Cruzeiro de almas'), 'fonte da lua', 'névoa do Cruzeiro de almas') WHERE id = 'cemiterio';
