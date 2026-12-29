-- País em que viveu entra na confirmação com familiar (Rafa,
-- 24/12/2026): a conclusão pendente passa a aceitar o valor "pais"
-- em ghost_state.conclusao_pendente. A coluna é texto puro no
-- SQLite (a enumeração vive só no schema do Drizzle, no código),
-- então nenhuma alteração de estrutura é necessária — esta
-- migração registra a mudança de regra.
SELECT 1;
