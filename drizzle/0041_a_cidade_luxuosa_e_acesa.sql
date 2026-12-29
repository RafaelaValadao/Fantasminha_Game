-- "A Cidade" é o nome do lugar (Rafa, 23/12/2026): abandonada, mas
-- luxuosa, inteira e com bastante luz — nada caindo aos pedaços.
-- Só renomeia e atualiza a descrição do cenário já liberado nesta
-- run; status, permissão e visitas ficam como estão.
UPDATE scenes
SET nome = 'A Cidade',
    descricao = 'Uma cidade abandonada perto do cemitério, mas luxuosa e inteira, nada caindo aos pedaços: fachadas roxas polidas com quase todas as janelas acesas em âmbar e vermelho, vitrines brilhando atrás de toldos de veludo, letreiros de luzinhas, cordões de lâmpadas atravessando a avenida, torre de relógio parado com mostrador dourado aceso, tapete vermelho na porta, calçada de mármore, rua de paralelepípedo polido refletindo as luzes, postes ornamentais e uma fonte jorrando água violeta luminosa no meio. É o lugar mais iluminado do mundinho — e mesmo assim ninguém mora aqui ainda, ou ninguém aparece. Só a névoa baixa entre as luzes, lembrando que é pós-vida.',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = 'cidade';
