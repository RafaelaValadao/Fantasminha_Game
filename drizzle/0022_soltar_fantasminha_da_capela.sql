-- Rafa aprovou a tela nova e pediu para soltar o Fantasminha da capela:
-- encerra o modo de teste travado e o jogo volta ao normal. A Capela
-- Abandonada continua descoberta/liberada nesta vida, com os familiares
-- dela incorporados; nada mais muda.
UPDATE ghost_state SET teste_travado_capela = 0 WHERE id = 1;
