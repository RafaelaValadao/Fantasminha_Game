UPDATE ghost_npcs SET nome = replace(nome, 'Lume', 'Seu Brasa'), pista = replace(pista, 'Lume', 'Seu Brasa'), dialogo_json = replace(dialogo_json, 'Lume', 'Seu Brasa') WHERE npc_key = 'lume' OR nome LIKE '%Lume%' OR pista LIKE '%Lume%' OR dialogo_json LIKE '%Lume%';
--> statement-breakpoint
UPDATE ghost_npc_encounters SET pista = replace(pista, 'Lume', 'Seu Brasa'), dialogo_json = replace(dialogo_json, 'Lume', 'Seu Brasa') WHERE npc_key = 'lume' OR pista LIKE '%Lume%' OR dialogo_json LIKE '%Lume%';
--> statement-breakpoint
UPDATE ghost_state SET thought = replace(thought, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE messages SET text = replace(text, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE events SET text = replace(text, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE thoughts SET text = replace(text, 'Lume', 'Seu Brasa'), decision = replace(decision, 'Lume', 'Seu Brasa'), context = replace(context, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE ghost_stories SET title = replace(title, 'Lume', 'Seu Brasa'), body = replace(body, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE fragments SET text = replace(text, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE ghost_discoveries SET title = replace(title, 'Lume', 'Seu Brasa'), detail = replace(detail, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE ghost_milestones SET title = replace(title, 'Lume', 'Seu Brasa'), detail = replace(detail, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE scenes SET descricao = replace(descricao, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE ghost_lives_archive SET resumo = replace(resumo, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE banco_conteudo SET texto = replace(texto, 'Lume', 'Seu Brasa'), autor = replace(autor, 'Lume', 'Seu Brasa');
--> statement-breakpoint
UPDATE ghost_preferences SET label = replace(label, 'Lume', 'Seu Brasa'), note = replace(note, 'Lume', 'Seu Brasa');
