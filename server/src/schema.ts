import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Singleton row (id = 1): o estado vivo do fantasminha.
// Relógio do mundo: 1 dia dele = 6 minutos reais TEMPORARIAMENTE
// (240x; 1 hora dele = 15 segundos nossos; era 24 minutos até
// 23/12/2026, quando a Rafa pediu pra diminuir — 12, depois 6 para teste). born_at/last_tick_at
// são instantes reais (ms); dia e hora dele derivam do tempo decorrido.
// dia_real_ms guarda a escala com que os
// instantes guardados foram escritos: na primeira abertura após a mudança,
// todos os instantes são reescalados uma única vez (ancorados no ponto de
// parada) para ele continuar no mesmo dia/hora, só andando mais rápido.
export const ghostState = sqliteTable("ghost_state", {
  id: integer("id").primaryKey(),
  nome: text("nome"),
  bornAt: integer("born_at").notNull(),
  lastTickAt: integer("last_tick_at").notNull(),
  fome: real("fome").notNull(),
  banheiro: real("banheiro").notNull(),
  banho: real("banho").notNull(),
  lazer: real("lazer").notNull(),
  sono: real("sono").notNull(),
  activity: text("activity", {
    enum: ["dormindo", "comendo", "banheiro", "banho", "lazer", "vagando", "pensando"],
  }).notNull(),
  activityEndsAt: integer("activity_ends_at").notNull(),
  thought: text("thought").notNull(),
  lastGhostMessageAt: integer("last_ghost_message_at").notNull(),
  lastFragmentDay: integer("last_fragment_day").notNull().default(0),
  currentSceneId: text("current_scene_id").notNull().default("cemiterio"),
  sceneEnteredAt: integer("scene_entered_at").notNull().default(0),
  wantsToVisitSceneId: text("wants_to_visit_scene_id"),
  // Última ordem da Guardiã de ir para um lugar (aba Lugares ou
  // Mortuário), Rafa, 24/12/2026 com ajuste na mesma noite: a ordem
  // faz ele ir na hora — e só fica registrada aqui. NÃO segura ele
  // no cenário mandado por 1 minuto (o "sim" da permanência saiu a
  // pedido dela): vontade própria, projeto, familiar e escrita
  // seguem livres em seguida. O teto de 1 minuto por cenário vale
  // só para ele PARADO (só vagando) e conta da chegada
  // (scene_entered_at). Null = nenhuma ordem registrada nesta vida.
  ordemGuardiaCenaId: text("ordem_guardia_cena_id"),
  ordemGuardiaEm: integer("ordem_guardia_em"),
  // Motores internos além das barras de necessidade (0-100): crescem com o
  // tempo e caem quando ele vive aquilo. São eles que, fora de urgência,
  // puxam as decisões — vontade própria, não piloto de necessidades.
  impulsoCuriosidade: real("impulso_curiosidade").notNull().default(58),
  impulsoIdentidade: real("impulso_identidade").notNull().default(52),
  impulsoCriacao: real("impulso_criacao").notNull().default(55),
  impulsoAconchego: real("impulso_aconchego").notNull().default(42),
  // Últimas atividades dele (JSON, mais recente por último): o anti-tédio usa
  // isso para o repetido perder graça e a novidade ganhar peso.
  atividadesRecentesJson: text("atividades_recentes_json").notNull().default("[]"),
  // Felicidade (0-100): sobe com feedback positivo da Guardiã (reações
  // 🖤👍🤣 e elogios no Mortuário), desce com o negativo (👎 e críticas) e
  // volta devagar para perto do meio com o tempo. Influencia o humor e
  // a vontade de continuar/repetir — sem virar comando: ele continua
  // decidindo sozinho, e necessidade urgente continua mandando.
  felicidade: real("felicidade").notNull().default(62),
  // Gênero que ele mesmo decidiu (se decidir): null = ainda não decidiu e a
  // interface/textos novos mantêm a forma atual. "feminino" muda toda a
  // concordância (da Fantasminha, ela, dela, obrigada...); "masculino"
  // confirma a forma atual. Histórico antigo nunca é reescrito.
  genero: text("genero", { enum: ["feminino", "masculino"] }),
  // Último pensamento dele sobre feedback da Guardiã: espaçamento para ele
  // comentar o elogio/crítica de vez em quando, sem spam nem frase-modelo.
  ultimoFeedbackPensamentoAt: integer("ultimo_feedback_pensamento_at").notNull().default(0),
  // Personalidade inicial: os 3 adjetivos que a Guardiã escolhe na
  // caixa quando uma vida nova começa (primeiro acesso ou após
  // Reiniciar confirmado). São eles que definem a personalidade —
  // sem base fixa por baixo (a base gentil, curiosa e motivada foi
  // apagada a pedido da Rafa em 24/12/2026) — e influenciam
  // comportamento, pensamentos e decisões; a personalidade evolui
  // com a vida e o feedback.
  // aguardando_adjetivos = 1 só numa vida nova ainda não começada: a
  // caixa aparece e a vida só anda depois dos 3 adjetivos. A vida em
  // andamento nunca volta para esse estado por atualização.
  adjetivosJson: text("adjetivos_json"),
  aguardandoAdjetivos: integer("aguardando_adjetivos").notNull().default(0),
  // Capítulo atual da vida dele (progressão narrativa): avança ao cruzar
  // marcos grandes / encher a barra "Se conhecendo". Cada capítulo novo
  // traz um NPC de visita rara (ghost_npcs), um por capítulo.
  capitulo: integer("capitulo").notNull().default(1),
  // Idade e história da morte que ELE descobriu sozinho, juntando pistas
  // (visitas de capítulo, fragmentos de memória, vivência): null enquanto
  // ainda está descobrindo. A exibição dos campos é binária:
  // "Ainda descobrindo" ou "Descoberto — {valor}".
  idadeDescoberta: text("idade_descoberta"),
  morteDescoberta: text("morte_descoberta"),
  // "Quem ele era (quando viveu)": os oito campos da verdade única dele,
  // descobertos sozinho por dicas, fragmentos e exploração (ou pela rede
  // de segurança: 10 dias dele sem nenhuma descoberta revela um campo).
  profissaoDescoberta: text("profissao_descoberta"),
  ondeMoravaDescoberto: text("onde_morava_descoberto"),
  quemAmavaDescoberto: text("quem_amava_descoberto"),
  sonhoDescoberto: text("sonho_descoberto"),
  anoMorteDescoberto: text("ano_morte_descoberto"),
  // Dia dele da última descoberta de identidade: o temporizador de
  // compaixão conta 10 dias dele a partir daqui e recomeça a cada descoberta.
  ultimaDescobertaDia: integer("ultima_descoberta_dia").notNull().default(1),
  // Conclusão pendente de confirmação (Rafa, 23/12/2026): concluir
  // NÃO descobre. Quando ele junta as peças sozinho (ritmo/rede de
  // segurança ou a sineta de ouro), o campo que ele concluiu fica
  // guardado aqui — sem revelar nada, a Identidade continua "Ainda
  // descobrindo" — e ele vai sozinho interagir com um familiar para
  // confirmar: só com o "acertou" do NPC o campo revela
  // (revelarCampoIdentidade limpa este campo). Null = nada pendente.
  // Desde 24/12/2026 o País em que viveu também confirma: "pais"
  // guarda a conclusão dele até um familiar confirmar no chute —
  // cor favorita e animal favorito são os únicos dados que ele
  // descobre sozinho, e só depois do Dia 3.
  conclusaoPendente: text("conclusao_pendente", {
    enum: ["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte", "pais"],
  }),
  // REGRA BASE DO GAME (Rafa, 23/12/2026): uma dica nunca desmente nem
  // anula outra, e a resposta que ele conclui tem que ter coerência com
  // todas as dicas que recebeu. Para isso, a verdade única desta vida
  // (os 8 campos) nasce uma vez, fica gravada aqui em JSON e nunca muda
  // no meio da run — nem quando o relógio dele é deslocado (pausa
  // offline, pular o sono, mudança de escala do dia). Dica nova só sai
  // se combinar com esta verdade; descoberta só revela valor daqui.
  // Null só em vida anterior a esta regra: na primeira abertura ela é
  // fixada respeitando o que ele já descobriu e as dicas já recebidas.
  verdadeJson: text("verdade_json"),
  // Objetivo do jogo: descobrir os 8 campos de "Quem ele era (quando
  // viveu)" — e só eles enchem a barra "Se conhecendo" (Rafa,
  // 23/12/2026). Ao completar, o jogo acaba sozinho, sem esperar
  // resposta: ele transcende onde estiver ("transcendendo"), agradece
  // ao Guardião/à Guardiã no Mortuário, volta à Praça do Cemitério
  // ("seguindo"), entra na covinha dele, ao lado da cova da vizinha, e
  // descansa em paz ("concluido"). Aí um popup resume a história dele
  // pelos 8 itens e pergunta se quer continuar com uma nova alma; se
  // não, a praça fica estável, só com os vaga-lumes, e o botão Nova
  // alma fica piscando. final_em é o instante em que a transcendência
  // começou: as fases do final derivam dele (6s transcendendo, depois
  // a ida à covinha, concluído aos 16s), e a pausa offline desloca
  // final_em junto para o final não andar com o jogo fechado.
  finalEstado: text("final_estado", {
    enum: ["transcendendo", "seguindo", "concluido"],
  }),
  finalEm: integer("final_em"),
  // Espelho da escolha perpétua O Guardião/A Guardiã (guardian_profile),
  // para os funis de texto respeitarem a denominação sem nova consulta.
  guardiaoTitulo: text("guardiao_titulo", { enum: ["guardiao", "guardia"] }),
  // Ponto especial atual dentro do cenário (mesa do quarto ao escrever,
  // armário ao guardar/pegar etc.); null usa o ponto da atividade.
  // A mesa do quarto é só para escrever Mortuário ou Livro: para
  // escrever qualquer um dos dois, ele vai obrigatoriamente até lá.
  currentSpotId: text("current_spot_id"),
  currentSpotUntil: integer("current_spot_until"),
  // Necessidade em casa (Rafa, 23/12/2026): se ele estiver fazendo
  // algo na Casa Assombrada em relação às necessidades dele, espera a
  // ação acabar + 1 minuto de tempo real para mudar sozinho de lugar.
  // Este é o instante real em que ele fica liberado para sair de casa
  // por vontade própria (null = sem espera). Ordem da Guardiã e
  // cuidado clicado por ela não esperam: a espera é só para a saída
  // autônoma. Pausa offline/manual desloca junto (tempo congelado
  // não conta); mudar de cenário zera.
  casaNecessidadeLiberadoEm: integer("casa_necessidade_liberado_em"),
  // Barrinha só enche na área do objeto (Rafa, 23/12/2026): instante
  // real em que ele chega na área do objeto de necessidade (geladeira,
  // privada, banheira, tapete, cama) e a barrinha começa a subir.
  // Antes disso ele está a caminho e a barrinha continua caindo.
  // Null = sem cuidado a caminho (atividade comum ou vida antiga).
  cuidadoComecaEm: integer("cuidado_comeca_em"),
  // Modo de teste pedido pela Rafa: travado dentro da Capela Abandonada
  // até ela mandar o jogo voltar ao normal. Não sai, não viaja e não
  // segue a rotina para outros cenários enquanto estiver ligado.
  testeTravadoCapela: integer("teste_travado_capela").notNull().default(0),
  // Escala do relógio com que os instantes desta vida foram escritos
  // (ms reais por dia dele). Linhas antigas guardam a escala anterior e
  // são reescaladas para 360000 (6 min temporários) na primeira abertura.
  diaRealMs: integer("dia_real_ms").notNull().default(3600000),
  // Navy, a fada Guardiã da Caverna de Cristais (Rafa, 23/12/2026): na
  // primeira entrada na caverna ela barra o Fantasminha brava e só deixa
  // ele entrar de verdade depois que a Guardiã resolve, no popup, um
  // problema simples de soma ou subtração. Errou: ele é expulso de
  // volta à tela anterior e pode tentar de novo depois (conta nova).
  // Acertou: navy_liberado = 1 para sempre nesta vida, ela vira
  // energética, carismática e sorridente, e a entrada é livre. Numa Nova
  // alma o desafio volta (a linha de estado nasce zerada de novo).
  // navy_desafio_* guarda a conta ativa (resposta nunca vai para a tela);
  // navy_cena_anterior é para onde ele volta se errar.
  navyLiberado: integer("navy_liberado").notNull().default(0),
  navyLiberadoEm: integer("navy_liberado_em"),
  navyDesafioA: integer("navy_desafio_a"),
  navyDesafioOp: text("navy_desafio_op", { enum: ["+", "-"] }),
  navyDesafioB: integer("navy_desafio_b"),
  navyDesafioAt: integer("navy_desafio_at"),
  navyCenaAnterior: text("navy_cena_anterior"),
  // Objeto que ele mais segurou na run (aba Fantasminhas): amostragem do
  // que está nas mãos a cada avanço do mundo. ultima_amostra_objetos_em
  // é o instante da última amostra (pausa offline desloca junto, para
  // tempo de jogo fechado não contar como segurando) e
  // objetos_nas_maos_json guarda os kinds da amostra anterior, para
  // contar quantas vezes ele pegou cada objeto.
  ultimaAmostraObjetosEm: integer("ultima_amostra_objetos_em").notNull().default(0),
  objetosNasMaosJson: text("objetos_nas_maos_json").notNull().default("[]"),
  // Customização visual dele (ainda não existe nenhuma): quando existir,
  // mora aqui em JSON e é copiada para o arquivo da alma na Nova alma,
  // para o desenho na aba Fantasminhas mostrar ele do jeito que era.
  customizacaoJson: text("customizacao_json"),
  // Pausar tempo (Rafa, 23/12/2026): botão no topo, no meio da tela,
  // congela tudo — relógio, necessidades, decisões, familiares e
  // descobertas. tempo_pausado_em é o instante real em que pausou;
  // null = tempo andando. Ao retomar, todos os instantes guardados
  // deslocam pelo tamanho da pausa, que nem a pausa offline, e ele
  // continua exatamente de onde parou.
  // Vida nova nasce pausada sozinha (Rafa, 24/12/2026): seedWorld já
  // grava tempo_pausado_em no nascimento, para o relógio não correr
  // enquanto a Guardiã decide os 3 adjetivos; beginLife limpa a
  // pausa no clique de começar, com o Dia 1 sempre às 3h da manhã.
  // E Nova alma com o tempo pausado funciona: a ação retoma sozinha
  // antes de recomeçar, em vez de recusar.
  tempoPausadoEm: integer("tempo_pausado_em"),
  // Pedido de objeto por cliques (Rafa, 23/12/2026; correção
  // 24/12/2026): quando ele pede um objeto, o sistema gera 3 opções
  // aleatórias entre os objetos da coleção que ele ainda não
  // descobriu nesta run, MENOS a sineta (sininho), e guarda os kinds
  // aqui em JSON. A Guardiã escolhe 1 para conceder; concedido (ou
  // nunca sorteado), volta a null. Se faltarem menos de 3 elegíveis,
  // ele nem pede. Pedido antigo sem opções válidas é reparado na
  // leitura (garantirOpcoesDoPedido sorteia na hora).
  pedidoObjetosJson: text("pedido_objetos_json"),
  // Id da mensagem do pedido já FECHADO nesta run (Rafa, 24/12/2026):
  // concedido um dos 3 objetos (ou ele já tinha o objeto clicado), o
  // pedido se encerra — limparPedidoObjetos grava aqui o id da
  // mensagem de pedido vigente. Pedido em aberto = mensagem de
  // pedido com id maior que este marcador e sem resposta dela depois.
  // Por id (não por instante) para nenhum deslocamento de relógio
  // (pausa offline/manual, reescala) reabrir pedido já concedido.
  // Null = nenhum pedido foi fechado nesta vida.
  pedidoFechadoId: integer("pedido_fechado_id"),
  // Salão Grande aberto nesta run a pedido da Rafa (23/12/2026), com a
  // Farrapa e o Lume já dentro como moradores visíveis para ela
  // ver/testar — mesmo espírito do teste da Capela: a presença deles
  // na cena e nos Familiares não espera o dia de descoberta de cada
  // um. As conversas e dicas continuam pelo rodízio normal. Numa Nova
  // alma a linha de estado nasce zerada e o Salão volta a exigir
  // descoberta e permissão.
  salaoAbertoTeste: integer("salao_aberto_teste").notNull().default(0),
  // TODOS os lugares e familiares liberados nesta run (Rafa,
  // 24/12/2026; repetido em 25/12/2026 para os 5 novos): pedido dela
  // para habilitar no Fantasminha atual os
  // 11 cenários e os 25 familiares já criados, cada familiar com pelo
  // menos 2 interações registradas. Com a marca ligada, as filas de
  // liberação (1 lugar novo por dia, 1 NPC novo por dia) não seguram
  // mais ninguém NESTA vida: cada familiar libera no dia do primeiro
  // encontro dele, sem a cascata de um por dia. Numa Nova alma a
  // linha de estado nasce zerada e as regras de descoberta voltam.
  todosLiberadosTeste: integer("todos_liberados_teste").notNull().default(0),
  // Desmaio por falta de cuidados (Rafa, 23/12/2026): travado a 20%
  // esperando a Guardiã mandar cuidar, as outras necessidades
  // continuam descendo. Se TODAS chegarem a 0%, ele desmaia no chão
  // onde estiver, com X nos olhos, e não levanta mais nesta vida:
  // cenário igual, nada interativo, sem mudar de lugar, só observar
  // — e o Nova alma brilhando, forçando o recomeço. desmaiado_em é o
  // instante do desmaio; null = acordado/vivendo. O relógio dele
  // congela aí (born_at acompanha o tempo real, que nem no final).
  desmaiadoEm: integer("desmaiado_em"),
});

// Escolha perpétua de como ele chama quem cuida dele: O Guardião ou
// A Guardiã. Feita uma única vez na primeira jogada (junto dos 3
// adjetivos, ou uma vez na abertura seguinte para vidas já em andamento)
// e NUNCA apagada por Nova alma — vale para todas as runs.
export const guardianProfile = sqliteTable("guardian_profile", {
  id: integer("id").primaryKey(),
  titulo: text("titulo", { enum: ["guardiao", "guardia"] }).notNull(),
  chosenAt: integer("chosen_at").notNull(),
});

// Livro mortuário: mensagens entre o fantasminha e a Guardiã.
// espontanea = 1 só nas mensagens por vontade própria dele (puxar assunto,
// pedir algo, contar descoberta, pedir permissão): são essas que contam
// no limite de 1 a 5 por dia dele. Resposta ao que a Guardiã escreveu (ou
// a uma ação dela, como prover algo ou decidir uma permissão) tem
// espontanea = 0: não entra na conta e nunca é bloqueada pelo limite.
// Ida a familiar não avisa no Mortuário (Rafa, 23/12/2026, sem flood):
// fica só no Diário. Descoberta avisa contando como descobriu.
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sender: text("sender", { enum: ["fantasminha", "guardia"] }).notNull(),
  kind: text("kind", { enum: ["conversa", "pedido", "pensamento", "agradecimento", "permissao"] }).notNull(),
  espontanea: integer("espontanea").notNull().default(1),
  text: text("text").notNull(),
  ghostDay: integer("ghost_day").notNull(),
  ghostClock: text("ghost_clock").notNull(),
  createdAt: integer("created_at").notNull(),
});

// Diário do cemitério: decisões e acontecimentos da vida autônoma dele.
export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  ghostDay: integer("ghost_day").notNull(),
  ghostClock: text("ghost_clock").notNull(),
  createdAt: integer("created_at").notNull(),
});

// Coisas que a Guardiã proveu; ele usa quando decide (autonomia).
export const provisions = sqliteTable("provisions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  usedAt: integer("used_at"),
  createdAt: integer("created_at").notNull(),
});

// Fragmentos de identidade que ele descobre/constrói vivendo.
export const fragments = sqliteTable("fragments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  ghostDay: integer("ghost_day").notNull(),
  createdAt: integer("created_at").notNull(),
});

// Cenários persistentes: registrados uma vez (layout em layout_json) e prontos
// para revisitas. Lugar novo nasce bloqueado: ele pede permissão à Guardiã;
// concedida, fica liberado para sempre; negada, pode pedir de novo depois.
export const scenes = sqliteTable("scenes", {
  id: text("id").primaryKey(),
  nome: text("nome").notNull(),
  descricao: text("descricao").notNull(),
  status: text("status", {
    enum: ["liberado", "nao_descoberto", "pedido_pendente", "negado"],
  }).notNull(),
  layoutJson: text("layout_json").notNull(),
  discoveredAt: integer("discovered_at"),
  requestedAt: integer("requested_at"),
  permissionGrantedAt: integer("permission_granted_at"),
  permissionDeniedAt: integer("permission_denied_at"),
  lastVisitedAt: integer("last_visited_at"),
  visitCount: integer("visit_count").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

// Objetos persistentes do mundo (mantinha roxa, provisões, achados): visual
// próprio na cena, cenário/ponto onde estão e estado — usando, carregando
// (acompanha ele entre cenários), no_chao (fica naquele cenário), esperando
// (provisão não usada) ou guardado (consumido, fora da cena).
// no_armario = guardado no armário do quarto da casinha (até 20 itens;
// ele prefere o armário ao chão). carry_slot nulo, scene_id casinha.
// Regra física das duas mãos: carry_slot diz ONDE o objeto está no corpo
// dele — mao_esquerda, mao_direita (no máximo um objeto em cada mão;
// enrolado na mantinha também ocupa uma mão), bolsa (dentro da mochila, até
// 5) ou costas (a própria mochila equipada; o kind interno é "bolsa"). Objeto no chão/esperando/
// guardado tem carry_slot nulo e fica no cenário/ponto registrado.
export const worldObjects = sqliteTable("world_objects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  state: text("state", {
    enum: ["usando", "carregando", "na_bolsa", "nas_costas", "no_chao", "esperando", "guardado", "no_armario"],
  }).notNull(),
  carrySlot: text("carry_slot", {
    enum: ["mao_esquerda", "mao_direita", "bolsa", "costas"],
  }),
  sceneId: text("scene_id").notNull(),
  spot: text("spot").notNull(),
  x: real("x").notNull(),
  y: real("y").notNull(),
  provisionId: integer("provision_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

// Estado de leitura das abas (singleton, id = 1): até qual item de cada aba
// a Guardiã já viu. Os contadores verdes contam itens com id maior que o
// marcador da aba. A linha só nasce na primeira leitura após esta atualização,
// já com os máximos atuais — o histórico antigo não vira "novidade".
export const tabReadState = sqliteTable("tab_read_state", {
  id: integer("id").primaryKey(),
  seenThoughtId: integer("seen_thought_id").notNull().default(0),
  seenMessageId: integer("seen_message_id").notNull().default(0),
  seenEventId: integer("seen_event_id").notNull().default(0),
  seenFragmentId: integer("seen_fragment_id").notNull().default(0),
  seenStoryId: integer("seen_story_id").notNull().default(0),
  // Gostos/desgostos podem mudar de ideia (atualização, não só criação):
  // o marcador da identidade guarda o instante até onde ela já viu.
  seenPreferenceAt: integer("seen_preference_at").notNull().default(0),
  // Marca-texto roxo da Identidade: linha de base do que já foi desmarcado.
  // Traço (fragmento, gosto/desgosto/descobrindo, nome) acima da linha nasce
  // marcado; a marca fica durante a visita e só some quando ela SAI da aba
  // (clearIdentityMarkers avança a linha de base). Itens antigos nunca ganham
  // marca retroativa: a linha nasce nos máximos atuais.
  identityMarkerFragmentId: integer("identity_marker_fragment_id").notNull().default(0),
  identityMarkerPreferenceAt: integer("identity_marker_preference_at").notNull().default(0),
  identityMarkerName: text("identity_marker_name"),
  // Contador verde da aba Identidade (regra da Rafa, 24/12/2026): a aba
  // só notifica quando ele descobre um DADO NOVO de quem ele era
  // quando viveu — os 8 campos (nome, idade, profissão, onde morava,
  // quem amava, sonho, ano da morte, como morreu) e os 3 extras (cor
  // favorita, país, animal favorito). Fragmento solto, gosto novo,
  // marco e visita NÃO notificam mais. A linha de base é a foto
  // (JSON) desses 11 dados na última vez que ela viu a aba; o
  // contador é quantos dados estão descobertos agora e não estavam
  // (ou mudaram) na foto. Nulo = linha ainda não criada: nasce com a
  // foto atual, sem contar o histórico.
  seenIdentityJson: text("seen_identity_json"),
  // Contador verde da aba Familiares: encontros com id maior que este são novos.
  seenFamiliarId: integer("seen_familiar_id").notNull().default(0),
  // Contador verde da aba Objetos: objeto do catálogo descoberto com id
  // maior que este ainda não foi visto na aba. A migração 0026 nasce com
  // o máximo atual como linha de base — objeto antigo não vira novidade.
  seenObjectId: integer("seen_object_id").notNull().default(0),
  updatedAt: integer("updated_at").notNull(),
});

// Pensamentos (logs): fluxo literal da cabeça dele, somente leitura. Cada
// momento é um bloco (flow_id) com linhas intercaladas: pensamento entre
// aspas (entry_type = "pensamento"), ação curta (entry_type = "acao", texto
// na coluna decision) e contexto discreto no fim do bloco. Registros antigos
// ficam como "legado". Não é comunicação: falar com a Guardiã é só no
// mortuário, e ele só pensa nela quando está realmente pensando nela.
export const thoughts = sqliteTable("thoughts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  decision: text("decision"),
  context: text("context"),
  entryType: text("entry_type", { enum: ["legado", "pensamento", "acao"] })
    .notNull()
    .default("legado"),
  flowId: text("flow_id"),
  spot: text("spot"),
  ghostDay: integer("ghost_day").notNull(),
  ghostClock: text("ghost_clock").notNull(),
  createdAt: integer("created_at").notNull(),
});

// Livro do Fantasma: as histórias que ele escreve sozinho, quando a
// inspiração vem (lazer nos degraus do Cruzeiro de almas, pedra de pensar).
// Histórias curtas, rascunhos de história (pedaços soltos/inacabados) e
// continuações (story_key + part) de histórias que ele deixou pela metade e
// retomou depois. E, de vez em quando, um "memoria": história que ele acha
// que inventou, mas que é lembrança da vida que ele teve — ele não sabe;
// quem sabe é a leitora, pelo selo verde "Fragmento de Memória". A Guardiã
// só lê.
export const ghostStories = sqliteTable("ghost_stories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  storyKey: text("story_key").notNull(),
  part: integer("part").notNull().default(1),
  kind: text("kind", { enum: ["historia", "rascunho", "continuacao", "memoria"] }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  ghostDay: integer("ghost_day").notNull(),
  ghostClock: text("ghost_clock").notNull(),
  createdAt: integer("created_at").notNull(),
});

// Gostos e desgostos que ele descobre vivendo (aba Identidade). item_key é
// único: nada duplica, e ele pode mudar de ideia — o sentimento evolui
// (descobrindo → gosto/desgosto, ou o contrário) com a nota atualizada.
// Dúvida não vira certeza: fica em "descobrindo" até a vida decidir.
export const ghostPreferences = sqliteTable("ghost_preferences", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemKey: text("item_key").notNull().unique(),
  sentiment: text("sentiment", { enum: ["gosto", "desgosto", "descobrindo"] }).notNull(),
  label: text("label").notNull(),
  note: text("note").notNull(),
  ghostDay: integer("ghost_day").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

// Projetos e fios abertos dele: mini-objetivos próprios, perseguidos em
// etapas ao longo de várias decisões. Ele pode pausar, desistir, mudar de
// ideia e retomar depois — project_key único, nada duplica.
export const ghostProjects = sqliteTable("ghost_projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectKey: text("project_key").notNull().unique(),
  kind: text("kind", {
    enum: ["exploracao", "criacao", "identidade", "aconchego", "cuidado"],
  }).notNull(),
  title: text("title").notNull(),
  note: text("note").notNull(),
  status: text("status", {
    enum: ["ativo", "pausado", "concluido", "desistido"],
  }).notNull(),
  stage: integer("stage").notNull().default(0),
  totalStages: integer("total_stages").notNull().default(3),
  sceneId: text("scene_id"),
  ghostDay: integer("ghost_day").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  lastStepAt: integer("last_step_at").notNull().default(0),
});

// Microdescobertas nos cenários já liberados: cantos, inscrições, detalhes e
// objetos esquecidos que viram objetos persistentes do mundinho. Cada
// descoberta acontece uma vez (discovery_key único) e fica registrada.
export const ghostDiscoveries = sqliteTable("ghost_discoveries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  discoveryKey: text("discovery_key").notNull().unique(),
  sceneId: text("scene_id").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull(),
  spot: text("spot").notNull(),
  ghostDay: integer("ghost_day").notNull(),
  createdAt: integer("created_at").notNull(),
});

// Reações da Guardiã aos balões dele: botão direito (toque longo no
// celular) num pensamento ou numa entrada do Livro do Fantasma. Uma reação
// por balão, para sempre — índice único em (target_type, target_key),
// sem trocar nem remover. target_key é o flow_id do bloco de pensamento
// (ou "legado-<id>" nos registros antigos) e o id da história, como texto.
// animada_em marca quando a animação de resposta dele já tocou na cena:
// reação feita com ele dormindo fica pendente e anima quando ele acordar.
// aprendida_em marca quando a reação já entrou no aprendizado dele
// (felicidade + afinidades): 🖤👍🤣 positivos, 👎 negativo, 😭 e 👻 neutros
// (animam, mas não contam nem a favor nem contra). Reações feitas antes do
// aprendizado existir são processadas uma única vez, sem repetir animação.
export const ghostReactions = sqliteTable(
  "ghost_reactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    targetType: text("target_type", { enum: ["pensamento", "historia", "mortuario"] }).notNull(),
    targetKey: text("target_key").notNull(),
    emoji: text("emoji", { enum: ["🖤", "👍", "👎", "😭", "🤣", "👻"] }).notNull(),
    createdAt: integer("created_at").notNull(),
    animadaEm: integer("animada_em"),
    aprendidaEm: integer("aprendida_em"),
  },
  (table) => [uniqueIndex("ghost_reactions_target_unique").on(table.targetType, table.targetKey)],
);

// Afinidades aprendidas com o feedback da Guardiã: quanto ele tende a
// continuar/repetir cada coisa (atividade, série de história, objeto,
// lugar, projeto, tipo de projeto ou tema como "historias"/"explorar").
// score positivo = encorajado, negativo = desencorajado; acumula devagar
// com feedback repetido na mesma direção e desbota com o tempo. Um
// feedback só nunca vira a identidade dele do avesso.
export const ghostAffinities = sqliteTable(
  "ghost_affinities",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    targetType: text("target_type", {
      enum: ["atividade", "historia", "objeto", "cena", "projeto", "projeto_tipo", "tema"],
    }).notNull(),
    targetKey: text("target_key").notNull(),
    score: real("score").notNull().default(0),
    positivos: integer("positivos").notNull().default(0),
    negativos: integer("negativos").notNull().default(0),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [uniqueIndex("ghost_affinities_target_unique").on(table.targetType, table.targetKey)],
);

// Marcos da alma: momentos grandes da vida dele, uma vez cada
// (milestone_key único). Os já vividos antes desta atualização entram
// retroativamente a partir do histórico real (retroativo = 1, sem
// comemoração nem anúncio); marco novo nasce com celebrado_em nulo e a
// cena faz o pulo com brilho uma vez, quando a Guardiã vê.
export const ghostMilestones = sqliteTable(
  "ghost_milestones",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    milestoneKey: text("milestone_key").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull(),
    ghostDay: integer("ghost_day").notNull(),
    ghostClock: text("ghost_clock").notNull(),
    createdAt: integer("created_at").notNull(),
    retroativo: integer("retroativo").notNull().default(0),
    celebradoEm: integer("celebrado_em"),
  },
  (table) => [uniqueIndex("ghost_milestones_key_unique").on(table.milestoneKey)],
);

// Familiares (Rafa, 23/12/2026): no máximo 1 NPC novo descoberto por
// dia dele. Com mais de 3 NPCs liberados nos lugares acessíveis, até
// 2 conversas por dia (a segunda, sempre com quem ele já conhece);
// com 3 ou menos liberados, só 1 conversa por dia. Antes da primeira aparição o cenário não o contém
// (a linha só nasce no dia da aparição); depois, ele fica para sempre
// no lugar dele, mesmo nos dias sem dica nova, e só some numa Nova
// alma. "aguardando" = é o próximo familiar da fila do dia, esperando
// ele ir falar (prioridade dele; a ida fica no Diário, sem Mortuário);
// "conhecido" = já apareceu e mora no cenário. A dica é um fio ligado
// a uma das perguntas — nunca a resposta pronta; ele confirma sozinho
// depois.
export const ghostNpcs = sqliteTable(
  "ghost_npcs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    npcKey: text("npc_key").notNull(),
    nome: text("nome").notNull(),
    capitulo: integer("capitulo").notNull(),
    status: text("status", { enum: ["aguardando", "conhecido"] }).notNull(),
    sceneId: text("scene_id").notNull(),
    spot: text("spot").notNull(),
    x: real("x").notNull(),
    y: real("y").notNull(),
    pergunta: text("pergunta", { enum: ["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte", "genero"] }),
    pista: text("pista"),
    dialogoJson: text("dialogo_json"),
    apareceuEm: integer("apareceu_em"),
    interagiuEm: integer("interagiu_em"),
    ghostDay: integer("ghost_day"),
    ghostClock: text("ghost_clock"),
    encontros: integer("encontros").notNull().default(0),
    ultimoEncontroDia: integer("ultimo_encontro_dia"),
    // Instante em que ele decidiu ir falar com o familiar nesta ida
    // (registro no Diário, sem Mortuário): uma ida por familiar por
    // dia dele, sem duplicar a cada busca da interface.
    anuncioEncontroEm: integer("anuncio_encontro_em"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [uniqueIndex("ghost_npcs_key_unique").on(table.npcKey)],
);

// Encontros diários com os familiares: 1 NPC novo por dia dele, até
// 2 conversas por dia com mais de 3 liberados (1 com 3 ou menos), (ghost_day + npc_key únicos: o
// mesmo familiar não dá duas dicas no mesmo dia). Cada familiar lembra
// das conversas anteriores e das dicas que já deu — nada de repetir
// dica nem fingir que é a primeira vez. Todas as dicas apontam para a
// mesma verdade única da vida dele, sem contradição entre familiares,
// fragmentos e memórias.
// EXCEÇÃO — Sr. Galo e Sra. Galinha (Rafa, 23/12/2026): assustados
// e coringas, só fazem "pó pó" quando ele interage — mesmo tratamento
// do Feiticeiro abaixo: pergunta/pista nulas, vaga do dia ocupada,
// dica nenhuma.
// EXCEÇÃO — O Feiticeiro (Rafa, 23/12/2026): ele ODEIA o Fantasminha,
// sempre ameaça ele gratuitamente quando interagem e NUNCA dá dica.
// Ele é o coringa do mal do rodízio: no dia em que é sorteado como
// uma das interações, o encontro dele ocupa uma das vagas do dia e a
// Guardiã "perde" aquela dica. Por isso pergunta/pista são anuláveis:
// encontro com o Feiticeiro grava pergunta = null e pista = null —
// conta como interação do dia, mas não conta como pista em campo
// nenhum, não entra nas fontes de descoberta e não gera aviso de
// pista guardada.
export const ghostNpcEncounters = sqliteTable(
  "ghost_npc_encounters",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    npcKey: text("npc_key").notNull(),
    ghostDay: integer("ghost_day").notNull(),
    ghostClock: text("ghost_clock").notNull(),
    pergunta: text("pergunta", { enum: ["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte", "genero"] }),
    pista: text("pista"),
    dialogoJson: text("dialogo_json").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("ghost_npc_encounters_day_npc_unique").on(table.ghostDay, table.npcKey),
  ],
);

// Almas já acompanhadas (aba Fantasminhas, Rafa 23/12/2026): quando uma
// Nova alma começa, a história anterior NÃO some — ela é arquivada aqui
// com o resumo dela, parecido com o da transcendência. Se a história foi
// encerrada na metade, o resumo conta só o que foi descoberto e termina
// com ele indo dormir e continuando a dormir. desfecho "transcendeu" =
// descobriu os 8 dados e descansou em paz na covinha; "encerrada" = a
// Guardiã chamou outra alma antes do fim. campos_json guarda os 8 dados
// descobertos (null no que não deu tempo de descobrir). vista = 0 até a
// Guardiã abrir a aba Fantasminhas depois do arquivamento (contador
// verde da aba). A alma atual não mora aqui: ela é montada do estado vivo.
export const ghostLivesArchive = sqliteTable("ghost_lives_archive", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome"),
  genero: text("genero", { enum: ["feminino", "masculino"] }),
  adjetivosJson: text("adjetivos_json"),
  diasVividos: integer("dias_vividos").notNull(),
  desfecho: text("desfecho", { enum: ["transcendeu", "encerrada", "desmaiou"] }).notNull(),
  camposJson: text("campos_json").notNull(),
  // Verdade completa da run encerrada (nunca exibida): serve para a
  // próxima alma ser única contra as últimas 20 — no máximo 1
  // característica compartilhada com qualquer uma delas (Rafa,
  // 23/12/2026).
  verdadeJson: text("verdade_json"),
  resumo: text("resumo").notNull(),
  vista: integer("vista").notNull().default(0),
  encerradaEm: integer("encerrada_em").notNull(),
  // Sem nome descoberto, a alma é numerada na ordem das sem nome:
  // Fantasminha 1, 2, 3... (null quando o nome foi descoberto).
  numero: integer("numero"),
  // Objeto que ele mais segurou na run, para o desenho dele na aba
  // Fantasminhas (null se nunca segurou nada que desse para contar).
  objetoKind: text("objeto_kind"),
  objetoLabel: text("objeto_label"),
  objetoTempoMs: integer("objeto_tempo_ms"),
  objetoVezes: integer("objeto_vezes"),
  // Customização visual que ele tinha nesta vida (JSON), copiada do
  // estado vivo ao arquivar — o desenho acompanha qualquer customização
  // futura.
  customizacaoJson: text("customizacao_json"),
});

// Quanto ele segurou cada objeto nesta run (aba Fantasminhas): tempo
// acumulado nas mãos (amostrado a cada avanço, só com o jogo aberto) e
// quantas vezes pegou. O maior tempo é o objeto do desenho dele; a
// tabela é limpa na Nova alma, depois de arquivar o vencedor.
export const ghostObjectHold = sqliteTable("ghost_object_hold", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull().unique(),
  label: text("label").notNull(),
  totalMs: integer("total_ms").notNull().default(0),
  vezes: integer("vezes").notNull().default(0),
  updatedAt: integer("updated_at").notNull(),
});

// Banco de respostas e histórias (Rafa, 23/12/2026): banco INATIVO —
// nada no jogo lê daqui ainda; ele só é alimentado, para o motor
// próprio futuro aprender com as conversas e com cada run (começando
// pela run do Bento). Guarda as últimas 20 runs: quando a 21ª começa,
// a 1ª sai do banco e o ciclo continua. banco_runs registra cada run
// (ativa = a run em andamento); banco_conteudo guarda conversas do
// Mortuário, respostas/diálogos com familiares, histórias do Livro e
// conversas externas registradas pela Guardiã/Lua, sem duplicar
// (run_key + fonte + fonte_id únicos).
export const bancoRuns = sqliteTable("banco_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  runKey: text("run_key").notNull().unique(),
  nome: text("nome"),
  ativa: integer("ativa").notNull().default(0),
  iniciadaEm: integer("iniciada_em").notNull(),
  encerradaEm: integer("encerrada_em"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const bancoConteudo = sqliteTable(
  "banco_conteudo",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runKey: text("run_key").notNull(),
    tipo: text("tipo", { enum: ["conversa", "resposta", "historia"] }).notNull(),
    autor: text("autor").notNull(),
    texto: text("texto").notNull(),
    fonte: text("fonte", {
      enum: ["mortuario", "livro", "familiar", "conversa-externa"],
    }).notNull(),
    fonteId: text("fonte_id").notNull(),
    ghostDay: integer("ghost_day"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("banco_conteudo_fonte_unique").on(
      table.runKey,
      table.fonte,
      table.fonteId,
    ),
  ],
);

// Preferências de som da Guardiã (singleton, id = 1): a escolha dos
// dois botões de som (sons de interação e som de fundo) salva no
// servidor, além da cópia no aparelho (localStorage). Rafa,
// 23/12/2026: com a escolha só no aparelho, ela não persistia no
// celular dela — a música voltava como ligada numa abertura nova e
// começava no primeiro toque, que era justamente o botão Pausar
// (ele destravava o áudio), como se pausar ativasse a música
// desativada. Com a cópia no servidor, o mundinho restaura a escolha
// dela a cada abertura: desligado continua desligado. Coluna nula =
// ela ainda não mexeu naquele botão desde esta atualização (vale a
// cópia do aparelho). NÃO reseta em Nova alma: é preferência de quem
// joga, não da alma.
export const audioPrefs = sqliteTable("audio_prefs", {
  id: integer("id").primaryKey(),
  sonsLigados: integer("sons_ligados"),
  ambienteLigado: integer("ambiente_ligado"),
  updatedAt: integer("updated_at").notNull().default(0),
});
