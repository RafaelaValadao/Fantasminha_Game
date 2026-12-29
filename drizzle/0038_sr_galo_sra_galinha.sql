-- Sr. Galo e Sra. Galinha (Rafa, 23/12/2026): os dois da Floresta
-- agora chamam só assim, sem o "Preto/Preta" no nome. O nomezinho na
-- tela e a página nos Familiares vêm da definição e já se atualizam
-- sozinhos na abertura; aqui ficam os registros já salvos (diálogos,
-- Mortuário, Diário, pensamentos e banco) com o nome novo também.
UPDATE ghost_npcs SET nome = 'Sr. Galo' WHERE npc_key = 'galo';
--> statement-breakpoint
UPDATE ghost_npcs SET nome = 'Sra. Galinha' WHERE npc_key = 'galinha';
--> statement-breakpoint
UPDATE ghost_npcs SET dialogo_json = replace(replace(dialogo_json, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo'), pista = replace(replace(pista, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
--> statement-breakpoint
UPDATE ghost_npc_encounters SET dialogo_json = replace(replace(dialogo_json, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo'), pista = replace(replace(pista, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
--> statement-breakpoint
UPDATE messages SET text = replace(replace(text, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
--> statement-breakpoint
UPDATE events SET text = replace(replace(text, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
--> statement-breakpoint
UPDATE thoughts SET text = replace(replace(text, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo'), decision = replace(replace(decision, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo'), context = replace(replace(context, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
--> statement-breakpoint
UPDATE ghost_state SET thought = replace(replace(thought, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
--> statement-breakpoint
UPDATE banco_conteudo SET texto = replace(replace(texto, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo'), autor = replace(replace(autor, 'Galinha Preta', 'Sra. Galinha'), 'Galo Preto', 'Sr. Galo');
