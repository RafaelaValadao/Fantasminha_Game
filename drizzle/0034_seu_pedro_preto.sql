UPDATE ghost_npcs SET nome = 'Seu Pedro Preto' WHERE npc_key = 'pedra';
--> statement-breakpoint
UPDATE ghost_npcs SET dialogo_json = replace(dialogo_json, 'Seu Pedra', 'Seu Pedro Preto') WHERE dialogo_json LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE ghost_npc_encounters SET dialogo_json = replace(dialogo_json, 'Seu Pedra', 'Seu Pedro Preto') WHERE dialogo_json LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE messages SET text = replace(text, 'Seu Pedra', 'Seu Pedro Preto') WHERE text LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE thoughts SET text = replace(text, 'Seu Pedra', 'Seu Pedro Preto') WHERE text LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE events SET text = replace(text, 'Seu Pedra', 'Seu Pedro Preto') WHERE text LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE fragments SET text = replace(text, 'Seu Pedra', 'Seu Pedro Preto') WHERE text LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE ghost_stories SET body = replace(body, 'Seu Pedra', 'Seu Pedro Preto'), title = replace(title, 'Seu Pedra', 'Seu Pedro Preto') WHERE body LIKE '%Seu Pedra%' OR title LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE ghost_preferences SET label = replace(label, 'Seu Pedra', 'Seu Pedro Preto'), note = replace(note, 'Seu Pedra', 'Seu Pedro Preto') WHERE label LIKE '%Seu Pedra%' OR note LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE ghost_projects SET title = replace(title, 'Seu Pedra', 'Seu Pedro Preto'), note = replace(note, 'Seu Pedra', 'Seu Pedro Preto') WHERE title LIKE '%Seu Pedra%' OR note LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE ghost_discoveries SET title = replace(title, 'Seu Pedra', 'Seu Pedro Preto'), detail = replace(detail, 'Seu Pedra', 'Seu Pedro Preto') WHERE title LIKE '%Seu Pedra%' OR detail LIKE '%Seu Pedra%';
--> statement-breakpoint
UPDATE ghost_milestones SET title = replace(title, 'Seu Pedra', 'Seu Pedro Preto'), detail = replace(detail, 'Seu Pedra', 'Seu Pedro Preto') WHERE title LIKE '%Seu Pedra%' OR detail LIKE '%Seu Pedra%';
