UPDATE ghost_npcs SET npc_key = 'lume', nome = replace(nome, 'Labaredas', 'Lume'), pista = replace(replace(pista, 'Labaredas', 'Lume'), 'labaredas', 'lume'), dialogo_json = replace(replace(dialogo_json, 'Labaredas', 'Lume'), 'labaredas', 'lume') WHERE npc_key = 'labaredas' OR nome LIKE '%Labaredas%' OR pista LIKE '%Labaredas%' OR dialogo_json LIKE '%Labaredas%';
--> statement-breakpoint
UPDATE ghost_npc_encounters SET npc_key = 'lume', pista = replace(replace(pista, 'Labaredas', 'Lume'), 'labaredas', 'lume'), dialogo_json = replace(replace(dialogo_json, 'Labaredas', 'Lume'), 'labaredas', 'lume') WHERE npc_key = 'labaredas' OR pista LIKE '%Labaredas%' OR dialogo_json LIKE '%Labaredas%';
--> statement-breakpoint
UPDATE ghost_state SET thought = replace(replace(thought, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE messages SET text = replace(replace(text, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE events SET text = replace(replace(text, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE thoughts SET text = replace(replace(text, 'Labaredas', 'Lume'), 'labaredas', 'lume'), decision = replace(replace(decision, 'Labaredas', 'Lume'), 'labaredas', 'lume'), context = replace(replace(context, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE ghost_stories SET title = replace(replace(title, 'Labaredas', 'Lume'), 'labaredas', 'lume'), body = replace(replace(body, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE fragments SET text = replace(replace(text, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE ghost_discoveries SET title = replace(replace(title, 'Labaredas', 'Lume'), 'labaredas', 'lume'), detail = replace(replace(detail, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE ghost_milestones SET title = replace(replace(title, 'Labaredas', 'Lume'), 'labaredas', 'lume'), detail = replace(replace(detail, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE scenes SET descricao = replace(replace(descricao, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE ghost_lives_archive SET resumo = replace(replace(resumo, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE banco_conteudo SET texto = replace(replace(texto, 'Labaredas', 'Lume'), 'labaredas', 'lume'), autor = replace(replace(autor, 'Labaredas', 'Lume'), 'labaredas', 'lume');
--> statement-breakpoint
UPDATE ghost_preferences SET label = replace(replace(label, 'Labaredas', 'Lume'), 'labaredas', 'lume'), note = replace(replace(note, 'Labaredas', 'Lume'), 'labaredas', 'lume');
