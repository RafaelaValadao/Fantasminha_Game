-- Gênero, religião e política não são tópicos do Fantasminha
-- (Rafa, 23/12/2026): pensamentos já escritos com esses temas saem.
-- O Livro não é tocado — lá pode abordar sem posicionamento direto.
DELETE FROM thoughts
WHERE lower(text) LIKE '%gênero%'
   OR lower(text) LIKE '%genero%'
   OR lower(text) LIKE '%religi%'
   OR lower(text) LIKE '%polític%'
   OR lower(text) LIKE '%politic%';
