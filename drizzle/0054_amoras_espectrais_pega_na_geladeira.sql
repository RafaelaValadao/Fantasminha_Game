UPDATE ghost_preferences
SET note = 'Têm gosto de lembrança doce. Pega na geladeira e come feliz.'
WHERE item_key = 'amoras-espectrais'
  AND note LIKE '%Colhe na amoreira%';
