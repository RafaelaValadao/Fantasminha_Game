UPDATE ghost_npcs SET nome = replace(replace(nome, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), pista = replace(replace(pista, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), dialogo_json = replace(replace(dialogo_json, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita') WHERE npc_key = 'arvore' OR nome LIKE '%Bem dita%' OR pista LIKE '%Bem dita%' OR dialogo_json LIKE '%Bem dita%';
--> statement-breakpoint
UPDATE ghost_npc_encounters SET pista = replace(replace(pista, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), dialogo_json = replace(replace(dialogo_json, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita') WHERE npc_key = 'arvore' OR pista LIKE '%Bem dita%' OR dialogo_json LIKE '%Bem dita%';
--> statement-breakpoint
UPDATE ghost_state SET thought = replace(replace(thought, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE messages SET text = replace(replace(text, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE events SET text = replace(replace(text, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE thoughts SET text = replace(replace(text, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), decision = replace(replace(decision, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), context = replace(replace(context, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE ghost_stories SET title = replace(replace(title, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), body = replace(replace(body, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE fragments SET text = replace(replace(text, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE ghost_discoveries SET title = replace(replace(title, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), detail = replace(replace(detail, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE ghost_milestones SET title = replace(replace(title, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), detail = replace(replace(detail, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE scenes SET descricao = replace(replace(descricao, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE ghost_lives_archive SET resumo = replace(replace(resumo, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE banco_conteudo SET texto = replace(replace(texto, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), autor = replace(replace(autor, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
--> statement-breakpoint
UPDATE ghost_preferences SET label = replace(replace(label, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita'), note = replace(replace(note, 'Árvore Bem dita', 'Árvore Bendita'), 'Bem dita', 'Bendita');
