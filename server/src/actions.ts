// Ações do mundinho do fantasminha. O relógio dele corre 24x (1 dia = 1 hora
// real); toda leitura avança a simulação até agora, então a vida dele
// continua com a interface fechada. O avanço horário agendado chama
// advanceLife mesmo sem ninguém olhando.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, count, desc, eq, gt, inArray, isNull, and, max, ne } from "drizzle-orm";
import * as schema from "./schema";
import {
  BAG_CAPACITY,
  HAND_LIMIT,
  applyFeedback,
  applyReactionFeedback,
  genderize,
  guardianize,
  chooseGuardianTitle,
  ensureGuardianProfile,
  putInWardrobe,
  wardrobeContents,
  wardrobeHasSpace,
  resolveMortuaryFeedback,
  spotComEle,
  PROVISION_KINDS,
  PROVISION_SPOT, activityLabel,
  addThoughtFlow,
  anyBag,
  bagContents,
  equippedBag,
  handObjects,
  maybeEquipBagAfterWake,
  adjetivosOf,
  beginLife,
  objectLocationLabel,
  pedeDadosProprios,
  prepareForSleep,
  advanceWorld,
  alternarPausaTempo,
  commandGoToPlace,
  commandCareNeed,
  needEffectsNow,
  needLevelOf,
  navyDesafioAtivo,
  responderDesafioNavy,
  prepararTesteCapela,
  destravarTesteCapela,
  descobrirObjetoNovoParaTeste,
  habilitarTodosLugaresENpcs,
  forcarDescobertaDoNome,
  forcarDescobertaDoAnoMorte,
  nomeCombinaComDicas,
  registrarNomeConstruido,
  podeDescobrirFatoHoje,
  objectLabelFor,
  sinetaDescricao,
  registroComNome,
  nameize,
  valorCampo,
  REAL_MS_PER_GHOST_DAY,
  camposDaVida,
  resumoDaVida,
  objetoMaisSegurado,
  PERGUNTA_KEYS,
  PERGUNTA_LABEL,
  npcDef,
  comandoDeLugarNoTexto,
  decideScenePermission,
  drivesOf,
  needContext,
  ensureScenesAndObjects,
  enterScene,
  irParaMesaEscrever,
  podeMudarSozinhoDeLugar,
  activityDurationMs,
  ghostClockOf,
  carimboCoerente,
  loadProgression,
  OBJECT_CATALOG,
  OBJECT_CATALOG_KINDS,
  PRESENTE_UNICO_KIND,
  pedidoAguardandoResposta,
  receberPresenteDaGuardia,
  pedidoObjetosDoEstado,
  garantirOpcoesDoPedido,
  limparPedidoObjetos,
  temaProibido,
  semComplementoTravessao,
  discoveryObjectKind,
  funcaoDoObjeto,
  FUNCAO_OBJETO_LABEL,
  NPC_DEFS,
  moodOf,
  resetWorld,
  sincronizarBanco,
  bancoRunAtiva,
  BANCO_MAX_RUNS,
  saveObject,
  skipSleep,
  sceneDef,
  type ProvisionKind
} from "./world";

const needSchema = z.object({
  value: z.number(),
  status: z.enum(["satisfeito", "pedindo atenção", "urgente"]),
  // Efeito real da barrinha baixa no comportamento dele (null = bem):
  // incomodando abaixo de 45, apertando abaixo de 30, limite quando
  // ele para tudo e vai resolver.
  nivel: z.enum(["bem", "incomodando", "apertando", "limite"]),
  efeito: z.string().nullable(),
});

const worldResponse = z.object({
  nome: z.string().nullable(),
  // Personalidade inicial: os 3 adjetivos da caixa do começo de vida.
  adjetivos: z.array(z.string()),
  // Vida nova aguardando a caixa: a interface mostra os 3 campos e a
  // vida só começa depois de preenchidos.
  aguardandoAdjetivos: z.boolean(),
  // Pausar tempo (Rafa, 23/12/2026): true = tudo congelado pelo botão
  // no topo, no meio da tela, até retomar.
  tempoPausado: z.boolean(),
  // Como ele chama quem cuida dele: escolha única e perpétua entre runs
  // (null = ainda não escolheu; a interface pergunta uma vez).
  guardiaoTitulo: z.enum(["guardiao", "guardia"]).nullable(),
  // Preferências de som salvas no servidor (audio_prefs): a escolha
  // dos botões de som da Guardiã, restaurada a cada abertura — a cópia
  // só no aparelho não persistia no celular dela e a música voltava
  // ligada (Rafa, 23/12/2026). null numa camada = ela ainda não mexeu
  // naquele botão desde esta atualização; vale a cópia do aparelho.
  preferenciasSom: z.object({
    sons: z.boolean().nullable(),
    ambiente: z.boolean().nullable(),
  }),
  // Ponto especial atual na cena (mesa do quarto ao escrever, armário
  // ao guardar/pegar), válido até currentSpotUntil.
  currentSpotId: z.string().nullable(),
  currentSpotUntil: z.number().nullable(),
  // Navy, a Guardiã da Caverna de Cristais: enquanto ela não libera a
  // entrada, a chegada à caverna abre o popup da conta para a Guardiã
  // (soma ou subtração simples; a resposta nunca vem para a tela).
  // navyLiberado = entrada livre para sempre nesta vida.
  navyLiberado: z.boolean(),
  navyDesafio: z
    .object({
      a: z.number(),
      op: z.enum(["+", "-"]),
      b: z.number(),
      pergunta: z.string(),
    })
    .nullable(),
  // Gênero que ele mesmo decidiu (null = ainda não decidiu).
  genero: z.enum(["feminino", "masculino"]).nullable(),
  // Idade e história da morte descobertas por ele sozinho (null = ainda descobrindo).
  idadeDescoberta: z.string().nullable(),
  morteDescoberta: z.string().nullable(),
  // Final do jogo (descobriu os 8 itens de quem ele era): transcendendo
  // onde estiver, seguindo para a covinha na Praça do Cemitério e
  // concluído descansando em paz. finalEm é quando a transcendência
  // começou; a interface deriva as fases dele para animar suave.
  finalEstado: z.enum(["transcendendo", "seguindo", "concluido"]).nullable(),
  finalEm: z.number().nullable(),
  // Desmaio por falta de cuidados (Rafa, 23/12/2026): todas as
  // necessidades em 0% com ele travado esperando cuidado. Ele cai
  // no chão onde estiver e não levanta mais nesta vida — cenário
  // igual, nada interativo, sem mudar de lugar, só observar, com o
  // popup "Ah, não!" e o Nova alma brilhando.
  desmaiado: z.boolean(),
  desmaiadoEm: z.number().nullable(),
  // Felicidade 0-100: sobe/desce com o feedback da Guardiã.
  felicidade: z.number(),
  bornAt: z.number(),
  dia: z.number(),
  relogio: z.string(),
  hora: z.number(),
  fase: z.enum(["madrugada", "manhã", "tarde", "noite"]),
  atividade: z.enum(["dormindo", "comendo", "banheiro", "banho", "lazer", "vagando", "pensando"]),
  atividadeLabel: z.string(),
  pensamento: z.string(),
  humor: z.string(),
  necessidades: z.object({
    fome: needSchema,
    banheiro: needSchema,
    banho: needSchema,
    lazer: needSchema,
    sono: needSchema,
  }),
  mensagens: z.array(
    z.object({
      id: z.number(),
      sender: z.enum(["fantasminha", "guardia"]),
      kind: z.enum(["conversa", "pedido", "pensamento", "agradecimento", "permissao"]),
      text: z.string(),
      ghostDay: z.number(),
      ghostClock: z.string(),
      createdAt: z.number(),
    }),
  ),
  // Chat da Guardiã bloqueado sem pedido pra responder (Rafa,
  // 23/12/2026): ela só escreve no Mortuário para responder o
  // pedido dele que aguarda resposta (pedidos de objeto seguem o
  // ritmo dele: no máximo 1 por dia, 30% de chance no dia).
  pedidoAguardandoResposta: z
    .object({
      id: z.number(),
      text: z.string(),
      ghostDay: z.number(),
      ghostClock: z.string(),
    })
    .nullable(),
  eventos: z.array(
    z.object({
      id: z.number(),
      kind: z.string(),
      text: z.string(),
      ghostDay: z.number(),
      ghostClock: z.string(),
      createdAt: z.number(),
    }),
  ),
  provisoes: z.array(
    z.object({
      id: z.number(),
      kind: z.string(),
      label: z.string(),
      usedAt: z.number().nullable(),
      createdAt: z.number(),
    }),
  ),
  fragmentos: z.array(
    z.object({ id: z.number(), text: z.string(), ghostDay: z.number(), createdAt: z.number() }),
  ),
  cenarioAtual: z.object({ id: z.string(), nome: z.string(), descricao: z.string() }),
  cenarios: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      descricao: z.string(),
      status: z.enum(["liberado", "nao_descoberto", "pedido_pendente", "negado"]),
      visitas: z.number(),
      aqui: z.boolean(),
      descoberto: z.boolean(),
    }),
  ),
  pedidoPermissao: z
    .object({
      sceneId: z.string(),
      sceneNome: z.string(),
      texto: z.string(),
      // negado = ela já respondeu Não: o cartão fica só com o Sim
      // aguardando, para ela conceder quando mudar de ideia.
      negado: z.boolean(),
    })
    .nullable(),
  // Pedido de objeto por cliques: as 3 opções aleatórias sorteadas
  // entre os objetos que ele ainda não descobriu nesta run (menos a
  // sineta), para a Guardiã escolher 1 e conceder. Null = sem pedido
  // de objeto em aberto.
  pedidoObjetos: z
    .array(z.object({ kind: z.string(), label: z.string() }))
    .nullable(),
  objetos: z.array(
    z.object({
      id: z.number(),
      kind: z.string(),
      label: z.string(),
      state: z.enum([
        "usando",
        "carregando",
        "na_bolsa",
        "nas_costas",
        "no_chao",
        "esperando",
        "guardado",
        "no_armario",
      ]),
      // Onde o objeto está no corpo dele: uma mão, dentro da mochila, nas
      // costas (a mochila) ou null (chão/esperando/guardado).
      carrySlot: z
        .enum(["mao_esquerda", "mao_direita", "bolsa", "costas"])
        .nullable(),
      locationLabel: z.string(),
      sceneId: z.string(),
      sceneNome: z.string(),
      spot: z.string(),
      x: z.number(),
      y: z.number(),
    }),
  ),
  // Resumo físico: o que está em cada mão e quantos cabem na mochila.
  inventario: z.object({
    maoEsquerda: z.string().nullable(),
    maoDireita: z.string().nullable(),
    bolsaEquipada: z.boolean(),
    bolsaLocalizacao: z.string().nullable(),
    bolsaUsados: z.number(),
    bolsaCapacidade: z.number(),
    armarioUsados: z.number(),
    limiteMaos: z.number(),
  }),
  pensamentos: z.array(
    z.object({
      id: z.number(),
      kind: z.string(),
      text: z.string(),
      decision: z.string().nullable(),
      context: z.string().nullable(),
      entryType: z.enum(["legado", "pensamento", "acao"]),
      flowId: z.string().nullable(),
      spot: z.string().nullable(),
      ghostDay: z.number(),
      ghostClock: z.string(),
      createdAt: z.number(),
    }),
  ),
  // Livro do Fantasma: histórias que ele escreve sozinho (só leitura).
  historias: z.array(
    z.object({
      id: z.number(),
      storyKey: z.string(),
      part: z.number(),
      kind: z.enum(["historia", "rascunho", "continuacao", "memoria"]),
      title: z.string(),
      body: z.string(),
      ghostDay: z.number(),
      ghostClock: z.string(),
      createdAt: z.number(),
    }),
  ),
  // Gostos, desgostos e o que ele ainda está descobrindo (aba Identidade).
  preferencias: z.array(
    z.object({
      id: z.number(),
      itemKey: z.string(),
      sentiment: z.enum(["gosto", "desgosto", "descobrindo"]),
      label: z.string(),
      note: z.string(),
      // Quem confirmou (Rafa, 24/12/2026): só o País em que viveu
      // usa — é o familiar do "Acertou" no chute do país. Os demais
      // campos da Identidade mostram o confirmador pelas perguntas
      // da progressão; cor e animal não têm (descoberta sozinho).
      confirmador: z.string().nullable(),
      ghostDay: z.number(),
      createdAt: z.number(),
      updatedAt: z.number(),
    }),
  ),
  // Quantas atualizações novas há em cada aba desde a última vez que ela foi
  // aberta (contadores verdes). No mortuário, só contam mensagens DELE.
  // Fronteira de leitura dos Pensamentos: registros com id maior que este
  // ainda não foram lidos (destaque visual + divisor "Novas histórias").
  // Linha de base do marca-texto roxo da Identidade: fragmento com id maior,
  // preferência atualizada depois do instante, ou nome diferente do guardado
  // nascem marcados; desmarca quando ela sai da aba (clearIdentityMarkers).
  identidadeMarcas: z.object({
    fragmentoId: z.number(),
    preferenciaEm: z.number(),
    nome: z.string().nullable(),
  }),
  pensamentosLidosAteId: z.number(),
  // Mesma fronteira para o Diário (destaque + divisor) e para o Mortuário
  // (divisor "Novas mensagens" + esmaecimento das mensagens já lidas).
  diarioLidosAteId: z.number(),
  mortuarioLidasAteId: z.number(),
  novidades: z.object({
    pensamentos: z.number(),
    livro: z.number(),
    livroFantasma: z.number(),
    diario: z.number(),
    identidade: z.number(),
    familiares: z.number(),
    objetos: z.number(),
    fantasminhas: z.number(),
  }),
  // Aba Fantasminhas: cada alma já acompanhada, a atual primeiro e as
  // arquivadas depois (mais recente antes), com o resumo da história —
  // parecido com o da transcendência; encerrada na metade conta só o
  // que foi descoberto e termina com ele dormindo e continuando a dormir.
  fantasminhas: z.array(
    z.object({
      id: z.number().nullable(),
      atual: z.boolean(),
      nome: z.string().nullable(),
      genero: z.enum(["feminino", "masculino"]).nullable(),
      adjetivos: z.array(z.string()),
      diasVividos: z.number(),
      desfecho: z.enum(["vivendo", "transcendeu", "encerrada", "desmaiou"]),
      descobertos: z.number(),
      campos: z.array(
        z.object({
          key: z.string(),
          rotulo: z.string(),
          valor: z.string().nullable(),
        }),
      ),
      resumo: z.string(),
      // Sem nome descoberto: Fantasminha 1, 2, 3... na ordem das sem nome.
      numero: z.number().nullable(),
      // Objeto que ele mais segurou na run (desenho dele na aba).
      objetoMaisSegurado: z
        .object({
          kind: z.string(),
          label: z.string(),
          tempoMs: z.number(),
          vezes: z.number(),
        })
        .nullable(),
      // Customização visual dele nesta vida (quando existir alguma).
      customizacao: z.record(z.string(), z.unknown()).nullable(),
    }),
  ),
  // Catálogo da aba Objetos: todos os objetos que ele pode descobrir.
  // Não descoberto vem sem nome nem descrição (só a sombra da sprite);
  // descoberto traz nome, a história de como achou, o dia e onde está.
  catalogoObjetos: z.array(
    z.object({
      kind: z.string(),
      label: z.string().nullable(),
      descricao: z.string().nullable(),
      sceneNome: z.string(),
      descoberto: z.boolean(),
      // Item novo na Coleção (Rafa, 25/12/2026): descoberto depois
      // da última vez que a Guardiã viu a aba Objetos — a célula
      // dele nasce com fundo verde até ela visualizar o item.
      novo: z.boolean(),
      ghostDay: z.number().nullable(),
      localizacao: z.string().nullable(),
      // Função do objeto nesta vida (null enquanto não achou).
      funcao: z.string().nullable(),
    }),
  ),
  // Motores internos além das necessidades (0-100): vontade própria dele.
  impulsos: z.object({
    curiosidade: z.number(),
    identidade: z.number(),
    criacao: z.number(),
    aconchego: z.number(),
  }),
  // Projeto/fio aberto atual dele (ativo ou pausado), perseguido em etapas.
  projetoAtual: z
    .object({
      id: z.number(),
      kind: z.string(),
      title: z.string(),
      note: z.string(),
      status: z.enum(["ativo", "pausado", "concluido", "desistido"]),
      stage: z.number(),
      totalStages: z.number(),
      sceneNome: z.string().nullable(),
      ghostDay: z.number(),
    })
    .nullable(),
  projetos: z.array(
    z.object({
      id: z.number(),
      projectKey: z.string(),
      kind: z.string(),
      title: z.string(),
      note: z.string(),
      status: z.enum(["ativo", "pausado", "concluido", "desistido"]),
      stage: z.number(),
      totalStages: z.number(),
      sceneNome: z.string().nullable(),
      ghostDay: z.number(),
    }),
  ),
  // Reações perpétuas da Guardiã aos balões (pensamentos e histórias):
  // uma por item, para sempre. pendente = a animação de resposta dele ainda
  // não tocou (ele estava dormindo, ou a fila ainda não chegou nela).
  reacoes: z.array(
    z.object({
      id: z.number(),
      targetType: z.enum(["pensamento", "historia", "mortuario"]),
      targetKey: z.string(),
      emoji: z.enum(["🖤", "👍", "👎", "😭", "🤣", "👻"]),
      pendente: z.boolean(),
      createdAt: z.number(),
    }),
  ),
  // Descobertas nos lugares já liberados.
  descobertas: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      detail: z.string(),
      sceneNome: z.string(),
      spot: z.string(),
      ghostDay: z.number(),
      // Descoberta de objeto (kind do catálogo) sai da Identidade e mora
      // na aba Objetos; null = descoberta sem objeto, fica na Identidade.
      objectKind: z.string().nullable(),
    }),
  ),
  // Progressão narrativa: barra "Se conhecendo" (sem capítulos — a
  // vida dele é linear, Rafa, 24/12/2026), etapas de "Quem ele era
  // (quando viveu)", Marcos da alma, coleção e NPCs do
  // dia (1 NPC novo por dia; com mais de 3 liberados, até 2 conversas
  // por dia, com 3 ou menos só 1; memória das conversas).
  progressao: z.object({
    seConhecendo: z.number(),
    perguntas: z.array(
      z.object({
        key: z.enum(["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte"]),
        rotulo: z.string(),
        etapa: z.number(),
        etapaLabel: z.string(),
        pistas: z.number(),
        valor: z.string().nullable(),
        descoberta: z
          .object({
            dia: z.number().nullable(),
            hora: z.string().nullable(),
            lugar: z.string().nullable(),
            como: z.string(),
            confirmador: z
              .object({ quem: z.string(), ghostDay: z.number() })
              .nullable(),
            fontes: z.array(
              z.object({ quem: z.string(), pista: z.string(), ghostDay: z.number() }),
            ),
            memorias: z.array(
              z.object({ titulo: z.string(), ghostDay: z.number() }),
            ),
            conclusao: z.string(),
          })
          .nullable(),
      }),
    ),
    marcos: z.array(
      z.object({
        id: z.number(),
        key: z.string(),
        title: z.string(),
        detail: z.string(),
        ghostDay: z.number(),
        ghostClock: z.string(),
        createdAt: z.number(),
        retroativo: z.boolean(),
        celebrado: z.boolean(),
      }),
    ),
    colecao: z.object({
      objetosEncontrados: z.number(),
      objetosTotal: z.number(),
      historiasEscritas: z.number(),
      fragmentosMemoria: z.number(),
      lugaresDescobertos: z.number(),
      lugaresTotal: z.number(),
      familiaresEncontrados: z.number(),
      familiaresTotal: z.number(),
      projetosConcluidos: z.number(),
      diasDeVida: z.number(),
      visitas: z.number(),
    }),
    npcs: z.array(
      z.object({
        id: z.number(),
        key: z.string(),
        nome: z.string(),
        capitulo: z.number(),
        status: z.enum(["aguardando", "conhecido"]),
        presente: z.boolean(),
        descricao: z.string(),
        sobre: z.string(),
        spot: z.string(),
        sceneId: z.string(),
        sceneNome: z.string(),
        x: z.number(),
        y: z.number(),
        pergunta: z.enum(["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte", "genero"]).nullable(),
        pista: z.string().nullable(),
        dialogo: z.array(z.object({ quem: z.string(), texto: z.string() })),
        apareceuEm: z.number().nullable(),
        interagiuEm: z.number().nullable(),
        ghostDay: z.number().nullable(),
        ghostClock: z.string().nullable(),
        descansoTexto: z.string(),
        encontros: z.array(
          z.object({
            id: z.number(),
            ghostDay: z.number(),
            ghostClock: z.string(),
            // Nulo no encontro com o Feiticeiro: ele odeia o
            // Fantasminha, ameaça ele e nunca dá dica.
            pergunta: z.enum(["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte", "genero"]).nullable(),
            pista: z.string().nullable(),
            // Fala em que o familiar contou onde um objeto está (verde
            // no diálogo); null quando não contou objeto nenhum.
            dicaObjeto: z.string().nullable(),
            dialogo: z.array(z.object({ quem: z.string(), texto: z.string() })),
            createdAt: z.number(),
          }),
        ),
        ultimoEncontroDia: z.number().nullable(),
      }),
    ),
  }),
});

type WorldResponse = z.infer<typeof worldResponse>;

// Resultado da caixa dos 3 adjetivos: recusa NÃO é erro lançado (a
// mensagem de erro lançado chega genérica em inglês na tela — Rafa,
// 23/12/2026). Volta estruturado: ok, o aviso geral em português e a
// lista dos campos recusados (índice 0-2 + motivo de cada um), para a
// interface circular em vermelho exatamente o que não é adjetivo.
const submitAdjetivosResponse = z.object({
  ok: z.boolean(),
  aviso: z.string().nullable(),
  invalidos: z.array(
    z.object({
      indice: z.number(),
      palavra: z.string(),
      mensagem: z.string(),
    }),
  ),
  world: worldResponse,
});
type SubmitAdjetivosResponse = z.infer<typeof submitAdjetivosResponse>;

const needStatus = (value: number): "satisfeito" | "pedindo atenção" | "urgente" =>
  value > 55 ? "satisfeito" : value > 20 ? "pedindo atenção" : "urgente";

// ---------------------------------------------------------------------------
// Contadores de novidades das abas. O estado de leitura mora no servidor
// (tab_read_state), então recarregar a página não ressuscita contador. Na
// primeira leitura após esta atualização, a linha nasce com os máximos
// atuais como linha de base: nada do histórico antigo conta como novo.
// ---------------------------------------------------------------------------

type TabId =
  | "pensamentos"
  | "livro"
  | "livroFantasma"
  | "diario"
  | "identidade"
  | "familiares"
  | "objetos"
  | "fantasminhas";
type TabReadRow = typeof schema.tabReadState.$inferSelect;

async function currentMaxIds(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [[thought], [message], [event], [fragment], [story], [familiar], [objeto]] =
    await Promise.all([
      db.select({ value: max(schema.thoughts.id) }).from(schema.thoughts),
      db
        .select({ value: max(schema.messages.id) })
        .from(schema.messages)
        .where(eq(schema.messages.sender, "fantasminha")),
      db.select({ value: max(schema.events.id) }).from(schema.events),
      db.select({ value: max(schema.fragments.id) }).from(schema.fragments),
      db.select({ value: max(schema.ghostStories.id) }).from(schema.ghostStories),
      db.select({ value: max(schema.ghostNpcEncounters.id) }).from(schema.ghostNpcEncounters),
      db
        .select({ value: max(schema.worldObjects.id) })
        .from(schema.worldObjects)
        .where(inArray(schema.worldObjects.kind, OBJECT_CATALOG_KINDS)),
    ]);
  return {
    pensamentos: thought?.value ?? 0,
    livro: message?.value ?? 0,
    livroFantasma: story?.value ?? 0,
    diario: event?.value ?? 0,
    identidade: fragment?.value ?? 0,
    familiares: familiar?.value ?? 0,
    objetos: objeto?.value ?? 0,
  };
}

// Foto dos 11 dados de "Quem ele era (quando viveu)": os 8 campos
// guardados no estado (nome, idade, profissão, onde morava, quem
// amava, sonho, ano da morte, como morreu) e os 3 extras que vivem
// como gosto descoberto nas preferências (cor favorita, país em que
// viveu, animal favorito). É a régua do contador verde da aba
// Identidade (regra da Rafa, 24/12/2026): a aba só notifica quando
// um dado NOVO dele é descoberto — fragmento solto, gosto comum,
// marco e visita não contam mais.
async function identityDataSnapshot(
  ctx: Ctx,
): Promise<Record<string, string | null>> {
  const db = ctx.db<typeof schema>();
  const [ghost] = await db
    .select()
    .from(schema.ghostState)
    .where(eq(schema.ghostState.id, 1));
  const extras = await db
    .select()
    .from(schema.ghostPreferences)
    .where(
      inArray(schema.ghostPreferences.itemKey, [
        "cor-favorita",
        "pais-onde-viveu",
        "animal-favorito",
      ]),
    );
  const extraValor = (key: string) =>
    extras.find((p) => p.itemKey === key && p.sentiment === "gosto")?.label ??
    null;
  return {
    nome: ghost?.nome ?? null,
    idade: ghost?.idadeDescoberta ?? null,
    profissao: ghost?.profissaoDescoberta ?? null,
    ondeMorava: ghost?.ondeMoravaDescoberto ?? null,
    quemAmava: ghost?.quemAmavaDescoberto ?? null,
    sonho: ghost?.sonhoDescoberto ?? null,
    anoMorte: ghost?.anoMorteDescoberto ?? null,
    morte: ghost?.morteDescoberta ?? null,
    corFavorita: extraValor("cor-favorita"),
    pais: extraValor("pais-onde-viveu"),
    animalFavorito: extraValor("animal-favorito"),
  };
}

async function ensureTabReadState(ctx: Ctx, now: number): Promise<TabReadRow> {
  const db = ctx.db<typeof schema>();
  const [existing] = await db
    .select()
    .from(schema.tabReadState)
    .where(eq(schema.tabReadState.id, 1));
  if (existing) {
    // Linha antiga, de antes da régua nova da Identidade: a foto dos
    // dados nasce com o estado atual — dado já descoberto não vira
    // novidade retroativa, só o que ele descobrir daqui para a
    // frente notifica.
    if (existing.seenIdentityJson == null) {
      const seenIdentityJson = JSON.stringify(await identityDataSnapshot(ctx));
      await db
        .update(schema.tabReadState)
        .set({ seenIdentityJson })
        .where(eq(schema.tabReadState.id, 1));
      return { ...existing, seenIdentityJson };
    }
    return existing;
  }
  const maxIds = await currentMaxIds(ctx);
  const [ghost] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  const row: TabReadRow = {
    id: 1,
    seenThoughtId: maxIds.pensamentos,
    seenMessageId: maxIds.livro,
    seenEventId: maxIds.diario,
    seenFragmentId: maxIds.identidade,
    seenStoryId: maxIds.livroFantasma,
    seenPreferenceAt: now,
    identityMarkerFragmentId: maxIds.identidade,
    identityMarkerPreferenceAt: now,
    identityMarkerName: ghost?.nome ?? null,
    seenIdentityJson: JSON.stringify(await identityDataSnapshot(ctx)),
    seenFamiliarId: maxIds.familiares,
    seenObjectId: maxIds.objetos,
    updatedAt: now,
  };
  await db.insert(schema.tabReadState).values(row);
  return row;
}

async function countNovidades(ctx: Ctx, seen: TabReadRow) {
  const db = ctx.db<typeof schema>();
  const [[thoughts], [messages], [events], [stories]] = await Promise.all([
    db
      .select({ value: count() })
      .from(schema.thoughts)
      .where(
        and(
          gt(schema.thoughts.id, seen.seenThoughtId),
          ne(schema.thoughts.entryType, "acao"),
        ),
      ),
    db
      .select({ value: count() })
      .from(schema.messages)
      .where(
        and(
          eq(schema.messages.sender, "fantasminha"),
          gt(schema.messages.id, seen.seenMessageId),
        ),
      ),
    db
      .select({ value: count() })
      .from(schema.events)
      .where(gt(schema.events.id, seen.seenEventId)),
    db
      .select({ value: count() })
      .from(schema.ghostStories)
      .where(gt(schema.ghostStories.id, seen.seenStoryId)),
  ]);
  // Identidade (regra da Rafa, 24/12/2026): o contador é quantos dos
  // 11 dados de "Quem ele era" estão descobertos agora e não estavam
  // na foto guardada da última visita à aba — só descoberta de dado
  // novo dele notifica; fragmento, gosto comum, marco e visita não
  // contam mais. Sem foto (linha recém-nascida), nada é novidade.
  let identidadeNovos = 0;
  if (seen.seenIdentityJson) {
    try {
      const base = JSON.parse(seen.seenIdentityJson) as Record<
        string,
        string | null
      >;
      const atual = await identityDataSnapshot(ctx);
      for (const [key, valor] of Object.entries(atual)) {
        if (valor != null && base[key] !== valor) identidadeNovos += 1;
      }
    } catch {
      identidadeNovos = 0;
    }
  }
  const [familiaresNovos] = await db
    .select({ value: count() })
    .from(schema.ghostNpcEncounters)
    .where(gt(schema.ghostNpcEncounters.id, seen.seenFamiliarId));
  const [objetosNovos] = await db
    .select({ value: count() })
    .from(schema.worldObjects)
    .where(
      and(
        gt(schema.worldObjects.id, seen.seenObjectId),
        inArray(schema.worldObjects.kind, OBJECT_CATALOG_KINDS),
      ),
    );
  // Alma arquivada que ela ainda não viu na aba Fantasminhas.
  const [fantasminhasNovos] = await db
    .select({ value: count() })
    .from(schema.ghostLivesArchive)
    .where(eq(schema.ghostLivesArchive.vista, 0));
  return {
    pensamentos: thoughts?.value ?? 0,
    livro: messages?.value ?? 0,
    livroFantasma: stories?.value ?? 0,
    diario: events?.value ?? 0,
    // Só dado novo de "Quem ele era" descoberto (ver acima).
    identidade: identidadeNovos,
    familiares: familiaresNovos?.value ?? 0,
    objetos: objetosNovos?.value ?? 0,
    fantasminhas: fantasminhasNovos?.value ?? 0,
  };
}

async function loadWorld(ctx: Ctx, now: number): Promise<WorldResponse> {
  const { state } = await advanceWorld(ctx, now);
  // Tempo pausado: o relógio exibido é o do instante em que pausou.
  const agoraEfetivo = state.tempoPausadoEm ?? now;
  // Banco inativo de respostas e histórias (Rafa, 23/12/2026): cada
  // abertura alimenta o banco com as conversas, respostas e histórias
  // da run atual (começando pela run do Bento), sem duplicar e sem
  // nada no jogo ler de lá ainda. Últimas 20 runs; na 21ª, a 1ª sai.
  if (!state.aguardandoAdjetivos && state.tempoPausadoEm == null) {
    await sincronizarBanco(ctx, state, now);
  }
  const db = ctx.db<typeof schema>();
  const clock = ghostClockOf(state.bornAt, agoraEfetivo);
  const mensagens = await db.select().from(schema.messages).orderBy(desc(schema.messages.id)).limit(80);
  const eventos = await db.select().from(schema.events).orderBy(desc(schema.events.id)).limit(60);
  const provisoes = await db.select().from(schema.provisions).orderBy(desc(schema.provisions.id)).limit(30);
  const fragmentos = await db.select().from(schema.fragments).orderBy(asc(schema.fragments.id));
  const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, agoraEfetivo);
  // Pedido sem opções não existe mais (Rafa, 24/12/2026): se ele já
  // pediu nesta run e o pedido segue sem resposta, garante as 3
  // opções aleatórias dele (objetos ainda não descobertos nesta run,
  // menos a sineta) antes de montar a resposta — pedido antigo que
  // nasceu sem sorteio ganha as opções nesta abertura.
  await garantirOpcoesDoPedido(ctx, state);
  const pensamentos = await db
    .select()
    .from(schema.thoughts)
    .orderBy(desc(schema.thoughts.createdAt), desc(schema.thoughts.id))
    .limit(160);
  const historias = await db
    .select()
    .from(schema.ghostStories)
    .orderBy(desc(schema.ghostStories.id))
    .limit(60);
  const preferencias = await db
    .select()
    .from(schema.ghostPreferences)
    .orderBy(asc(schema.ghostPreferences.id));
  // Quem confirmou o País em que viveu (Rafa, 24/12/2026): o
  // familiar da conversa cujo diálogo traz o chute do país e o
  // "acertou" dele. Sem esse encontro, país descoberto não tem
  // confirmador para mostrar.
  const encontrosConfirmacaoPais = await db
    .select()
    .from(schema.ghostNpcEncounters)
    .orderBy(asc(schema.ghostNpcEncounters.id));
  const chutePaisConfirmado = encontrosConfirmacaoPais.find(
    (e) =>
      e.dialogoJson.includes("O país onde eu vivia era") &&
      /acertou/i.test(e.dialogoJson),
  );
  const confirmadorPais = chutePaisConfirmado
    ? npcDef(chutePaisConfirmado.npcKey).nome
    : null;
  const tabRead = await ensureTabReadState(ctx, now);
  const novidades = await countNovidades(ctx, tabRead);
  // Preferências de som da Guardiã salvas no servidor (singleton):
  // sem linha ainda, as duas camadas ficam null e vale a cópia do
  // aparelho, como era antes desta atualização.
  const [audioPrefsRow] = await db
    .select()
    .from(schema.audioPrefs)
    .where(eq(schema.audioPrefs.id, 1));
  const todasDescobertasRows = await db
    .select()
    .from(schema.ghostDiscoveries)
    .orderBy(asc(schema.ghostDiscoveries.id));
  const reacoesRows = await db
    .select()
    .from(schema.ghostReactions)
    .orderBy(asc(schema.ghostReactions.id));
  const impulsos = drivesOf(state);
  const pendingScene = sceneRows.find((s) => s.status === "pedido_pendente");
  // Depois do Não, fica só o Sim aguardando (Rafa, 23/12/2026): o
  // lugar negado mais recente continua com o cartão de concessão
  // aberto, sem ele precisar pedir de novo. Sem chat escrito para
  // pedido: o texto do cartão é o pedido do lugar (def.pedido).
  const deniedScene = pendingScene
    ? undefined
    : sceneRows
        .filter((s) => s.status === "negado")
        .sort(
          (a, b) => (b.permissionDeniedAt ?? 0) - (a.permissionDeniedAt ?? 0),
        )[0];
  const currentDef = sceneDef(state.currentSceneId);
  // Aba Fantasminhas: a alma atual (do estado vivo) e as arquivadas.
  const camposAtuais: Record<string, string | null> = { ...camposDaVida(state) };
  {
    const extraValor = (itemKey: string, rotulo: string) => {
      const pref = preferencias.find((pp) => pp.itemKey === itemKey);
      return pref ? pref.label.replace(new RegExp(`^${rotulo}:\\s*`), "") : null;
    };
    camposAtuais.corFavorita = extraValor("cor-favorita", "Cor favorita");
    camposAtuais.pais = extraValor("pais-onde-viveu", "País em que viveu");
    camposAtuais.animalFavorito = extraValor("animal-favorito", "Animal favorito");
  }
  const desfechoAtual =
    state.desmaiadoEm != null
      ? "desmaiou"
      : state.finalEstado === "concluido"
        ? "transcendeu"
        : "vivendo";
  const almasArquivadas = await db
    .select()
    .from(schema.ghostLivesArchive)
    .orderBy(desc(schema.ghostLivesArchive.id));
  const camposView = (
    campos: Record<string, string | null>,
    nome: string | null,
  ) =>
    PERGUNTA_KEYS.map((key) => ({
      key,
      rotulo:
        key === "quemAmava"
          ? `Quem ${nome ?? "Fantasminha"} mais amava em vida`
          : PERGUNTA_LABEL[key],
      valor: campos[key] ?? null,
    }));
  const objetoAtual = await objetoMaisSegurado(ctx);
  const parseCustomizacao = (
    json: string | null,
  ): Record<string, unknown> | null => {
    if (!json) return null;
    try {
      const parsed = JSON.parse(json) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  };
  const fantasminhas = [
    {
      id: null,
      atual: true,
      nome: state.nome,
      genero: state.genero,
      adjetivos: adjetivosOf(state),
      diasVividos: clock.day,
      desfecho: desfechoAtual as "vivendo" | "transcendeu" | "desmaiou",
      descobertos: PERGUNTA_KEYS.filter((key) => camposAtuais[key] != null).length + preferencias.filter((pref) => ["cor-favorita", "pais-onde-viveu", "animal-favorito"].includes(pref.itemKey)).length,
      campos: camposView(camposAtuais, state.nome),
      resumo: resumoDaVida({
        nome: state.nome,
        genero: state.genero,
        guardiaoTitulo: state.guardiaoTitulo,
        campos: camposAtuais,
        desfecho: desfechoAtual,
        aguardandoAdjetivos: state.aguardandoAdjetivos === 1,
      }),
      numero: state.nome
        ? null
        : almasArquivadas.filter((alma) => alma.nome == null).length + 1,
      objetoMaisSegurado: objetoAtual,
      customizacao: parseCustomizacao(state.customizacaoJson),
    },
    ...almasArquivadas.map((alma) => {
      let campos: Record<string, string | null> = {};
      try {
        campos = JSON.parse(alma.camposJson) as Record<string, string | null>;
      } catch {
        campos = {};
      }
      let adjetivos: string[] = [];
      try {
        const parsed = JSON.parse(alma.adjetivosJson ?? "[]") as unknown;
        if (Array.isArray(parsed)) {
          adjetivos = parsed.filter((a): a is string => typeof a === "string");
        }
      } catch {
        adjetivos = [];
      }
      return {
        id: alma.id,
        atual: false,
        nome: alma.nome,
        genero: alma.genero,
        adjetivos,
        diasVividos: alma.diasVividos,
        desfecho: alma.desfecho,
        descobertos: PERGUNTA_KEYS.filter((key) => campos[key] != null).length + ["corFavorita", "pais", "animalFavorito"].filter((key) => campos[key] != null).length,
        campos: camposView(campos, alma.nome),
        resumo: registroComNome(alma.resumo, alma.nome, alma.genero),
        numero: alma.numero,
        objetoMaisSegurado:
          alma.objetoKind && alma.objetoLabel
            ? {
                kind: alma.objetoKind,
                label: objectLabelFor(
                  alma.objetoKind,
                  { nome: alma.nome, genero: alma.genero },
                  alma.objetoLabel,
                ),
                tempoMs: alma.objetoTempoMs ?? 0,
                vezes: alma.objetoVezes ?? 0,
              }
            : null,
        customizacao: parseCustomizacao(alma.customizacaoJson),
      };
    }),
  ];
  return {
    nome: state.nome,
    adjetivos: adjetivosOf(state),
    aguardandoAdjetivos: state.aguardandoAdjetivos === 1,
    tempoPausado: state.tempoPausadoEm != null,
    guardiaoTitulo: state.guardiaoTitulo,
    preferenciasSom: {
      sons: audioPrefsRow?.sonsLigados == null ? null : audioPrefsRow.sonsLigados === 1,
      ambiente:
        audioPrefsRow?.ambienteLigado == null ? null : audioPrefsRow.ambienteLigado === 1,
    },
    currentSpotId: state.currentSpotId,
    currentSpotUntil: state.currentSpotUntil,
    navyLiberado: state.navyLiberado === 1,
    navyDesafio: navyDesafioAtivo(state)
      ? {
          a: state.navyDesafioA as number,
          op: state.navyDesafioOp as "+" | "-",
          b: state.navyDesafioB as number,
          pergunta: `quando é ${state.navyDesafioA} ${state.navyDesafioOp} ${state.navyDesafioB}?`,
        }
      : null,
    genero: state.genero,
    idadeDescoberta: state.idadeDescoberta,
    morteDescoberta: state.morteDescoberta,
    finalEstado: state.finalEstado,
    finalEm: state.finalEm,
    desmaiado: state.desmaiadoEm != null,
    desmaiadoEm: state.desmaiadoEm,
    felicidade: Math.round(state.felicidade),
    bornAt: state.bornAt,
    dia: clock.day,
    relogio: clock.clock,
    hora: clock.hour,
    fase: clock.phase,
    atividade: state.activity,
    atividadeLabel:
      state.desmaiadoEm != null
        ? `Desmaiado no chão, por falta de cuidados ${state.guardiaoTitulo === "guardiao" ? "do Guardião" : "da Guardiã"}`
        : state.finalEstado === "transcendendo"
        ? "Transcendendo, com todas as respostas encontradas"
        : state.finalEstado === "seguindo"
          ? `Indo para a covinha ${state.nome ? (state.genero === "feminino" ? `da ${state.nome}` : state.genero === "masculino" ? `do ${state.nome}` : `de ${state.nome}`) : state.genero === "feminino" ? "da Fantasminha" : "do Fantasminha"}, na Praça do Cemitério`
          : state.finalEstado === "concluido"
            ? "Descansando em paz na covinha, ao lado da cova da vizinha"
            : activityLabel(state.activity, state.currentSceneId),
    pensamento: state.thought,
    humor: moodOf(state),
    necessidades: (() => {
      const efeitos = new Map(needEffectsNow(state).map((e) => [e.key, e.efeito]));
      const montar = (key: "fome" | "banheiro" | "banho" | "lazer" | "sono") => ({
        value: Math.round(state[key]),
        status: needStatus(state[key]),
        nivel: needLevelOf(state[key], key),
        efeito: efeitos.get(key) ?? null,
      });
      return {
        fome: montar("fome"),
        banheiro: montar("banheiro"),
        banho: montar("banho"),
        lazer: montar("lazer"),
        sono: montar("sono"),
      };
    })(),
    mensagens: mensagens.reverse().map((m) => ({ ...m, ...carimboCoerente(state, m.createdAt, m.ghostDay, m.ghostClock, clock) })),
    pedidoAguardandoResposta: await pedidoAguardandoResposta(ctx),
    // Diário sem repetição (Rafa, 24/12/2026): registros idênticos
    // seguidos (mesmo tipo e mesmo texto, vizinhos no tempo) viram
    // um só na leitura — some também a duplicata que já nasceu em
    // sincronizações antigas, sem apagar o registro guardado.
    eventos: eventos
      .filter((e, i) => {
        const vizinhoMaisAntigo = eventos[i + 1];
        return (
          !vizinhoMaisAntigo ||
          vizinhoMaisAntigo.kind !== e.kind ||
          vizinhoMaisAntigo.text !== e.text
        );
      })
      .map((e) => ({ ...e, ...carimboCoerente(state, e.createdAt, e.ghostDay, e.ghostClock, clock), text: registroComNome(e.text, state.nome, state.genero) })),
    provisoes,
    fragmentos: fragmentos.map((f) => ({
      ...f,
      text: registroComNome(f.text, state.nome, state.genero),
    })),
    cenarioAtual: { id: currentDef.id, nome: currentDef.nome, descricao: nameize(currentDef.descricao, state) },
    cenarios: sceneRows.map((s) => ({
      id: s.id,
      nome: s.nome,
      descricao: nameize(
        registroComNome(s.descricao, state.nome, state.genero),
        state,
      ),
      status: s.status,
      visitas: s.visitCount,
      aqui: s.id === state.currentSceneId,
      descoberto: s.status !== "nao_descoberto" || s.discoveredAt != null,
    })),
    pedidoPermissao: pendingScene
      ? {
          sceneId: pendingScene.id,
          sceneNome: pendingScene.nome,
          texto: sceneDef(pendingScene.id).pedido,
          negado: false,
        }
      : deniedScene
        ? {
            sceneId: deniedScene.id,
            sceneNome: deniedScene.nome,
            texto:
              sceneDef(deniedScene.id).pedidoDeNovo ||
              sceneDef(deniedScene.id).pedido,
            negado: true,
          }
        : null,
    pedidoObjetos: pedidoObjetosDoEstado(state),
    objetos: objectRows.map((o) => ({
      id: o.id,
      kind: o.kind,
      label: objectLabelFor(o.kind, state, o.label),
      state: o.state,
      carrySlot: o.carrySlot,
      locationLabel: objectLocationLabel(o, objectRows, state),
      sceneId: o.sceneId,
      sceneNome: sceneDef(o.sceneId).nome,
      spot: registroComNome(o.spot, state.nome, state.genero),
      x: o.x,
      y: o.y,
    })),
    inventario: {
      maoEsquerda: (() => {
        const o = handObjects(objectRows).find((x) => x.carrySlot === "mao_esquerda");
        return o ? objectLabelFor(o.kind, state, o.label) : null;
      })(),
      maoDireita: (() => {
        const o = handObjects(objectRows).find((x) => x.carrySlot === "mao_direita");
        return o ? objectLabelFor(o.kind, state, o.label) : null;
      })(),
      bolsaEquipada: equippedBag(objectRows) != null,
      bolsaLocalizacao: (() => {
        const bag = anyBag(objectRows);
        if (!bag) return null;
        return bag.state === "nas_costas"
          ? "nas costas"
          : bag.state === "no_armario"
            ? "guardada no armário do quarto"
            : `no chão, ${registroComNome(bag.spot, state.nome, state.genero)}, em ${sceneDef(bag.sceneId).nome}`;
      })(),
      bolsaUsados: bagContents(objectRows).length,
      bolsaCapacidade: BAG_CAPACITY,
      armarioUsados: wardrobeContents(objectRows).length,
      limiteMaos: HAND_LIMIT,
    },
    pensamentos: pensamentos.map((t) => ({
      ...t,
      ...carimboCoerente(state, t.createdAt, t.ghostDay, t.ghostClock, clock),
      // Pensamento de descoberta antigo: a parte de explicação é
      // narrador e não chama Fantasminha de ele/ela/dele/dela.
      text:
        t.kind === "identidade"
          ? registroComNome(t.text, state.nome, state.genero)
          : t.text,
      decision: t.decision
        ? registroComNome(t.decision, state.nome, state.genero)
        : t.decision,
      context: t.context
        ? registroComNome(
            // Rótulo antigo que a Rafa mandou tirar: vira conversa.
            t.context.replace("· dica de item de ", "· conversa com "),
            state.nome,
            state.genero,
          )
        : t.context,
    })),
    historias: historias.map((h) => ({ ...h, ...carimboCoerente(state, h.createdAt, h.ghostDay, h.ghostClock, clock) })),
    preferencias: preferencias.map((pref) => ({
      ...pref,
      label: registroComNome(pref.label, state.nome, state.genero),
      note: registroComNome(pref.note, state.nome, state.genero),
      confirmador:
        pref.itemKey === "pais-onde-viveu" ? confirmadorPais : null,
    })),
    identidadeMarcas: {
      fragmentoId: tabRead.identityMarkerFragmentId,
      preferenciaEm: tabRead.identityMarkerPreferenceAt,
      nome: tabRead.identityMarkerName,
    },
    pensamentosLidosAteId: tabRead.seenThoughtId,
    diarioLidosAteId: tabRead.seenEventId,
    mortuarioLidasAteId: tabRead.seenMessageId,
    novidades,
    fantasminhas,
    catalogoObjetos: [
      ...OBJECT_CATALOG.map((entry) => {
      const objeto = objectRows.find((o) => o.kind === entry.kind);
      if (!objeto) {
        // Só sombra: nem nome, nem descrição, nem dia — ele ainda não achou.
        return {
          kind: entry.kind,
          label: null,
          descricao: null,
          sceneNome: entry.sceneNome,
          descoberto: false,
          novo: false,
          ghostDay: null,
          localizacao: null,
          funcao: null,
        };
      }
      const descoberta = todasDescobertasRows.find(
        (d) => discoveryObjectKind(d.discoveryKey) === entry.kind,
      );
      return {
        kind: entry.kind,
        // Nome normal, sem diminutivo; a Sineta leva o nome dele.
        label: objectLabelFor(entry.kind, state, objeto.label),
        descricao: entry.kind === "sininho"
          ? sinetaDescricao(state)
          : nameize(
              registroComNome(
                (descoberta?.detail ?? entry.descricao)
                  .replace(/pedrinha roxa/g, "pedra roxa")
                  .replace(/em forma de coração/g, "em formato de coração")
                  .replace(/engrenagem pequenininha/g, "engrenagem antiga")
                  .replace(/pena pequenininha/g, "pena")
                  .replace(/bolsinha roxa/g, "mochila")
                  .replace(/mochila roxa de costas/g, "mochila")
                  .replace(/mochila roxa/g, "mochila")
                  .replace(/\bbolsa\b/g, "mochila")
                  .replace(/bolsinho/g, "bolso")
                  .replace(/cogumelinho/g, "cogumelo")
                  .replace(/xícara pequenininha/g, "xícara")
                  .replace(/chavezinha/g, "chave")
                  .replace(/cristalzinho/g, "cristal"),
                state.nome,
                state.genero,
              ),
              state,
            ),
        sceneNome: descoberta ? sceneDef(descoberta.sceneId).nome : entry.sceneNome,
        descoberto: true,
        // Novo = a linha do objeto nasceu depois do marcador de
        // leitura da aba Objetos (mesma régua do contador verde).
        novo: objeto.id > tabRead.seenObjectId,
        ghostDay: descoberta?.ghostDay ?? null,
        localizacao: objectLocationLabel(objeto, objectRows, state),
        funcao: FUNCAO_OBJETO_LABEL[funcaoDoObjeto(state, entry.kind)],
      };
      }),
      // Presente da Guardiã fora da coleção: objeto único desta run,
      // entra na Coleção com o nome do que ela deu (Rafa, 23/12/2026).
      ...(() => {
        const presente = objectRows.find((o) => o.kind === PRESENTE_UNICO_KIND);
        if (!presente) return [];
        const descoberta = todasDescobertasRows.find(
          (d) => d.discoveryKey === "presente-unico-da-run",
        );
        return [
          {
            kind: PRESENTE_UNICO_KIND,
            label: presente.label,
            descricao: descoberta
              ? nameize(
                  registroComNome(descoberta.detail, state.nome, state.genero),
                  state,
                )
              : "Presente da Guardiã, único desta run.",
            sceneNome: "Presente da Guardiã — único desta run",
            descoberto: true,
            novo: presente.id > tabRead.seenObjectId,
            ghostDay: descoberta?.ghostDay ?? null,
            localizacao: objectLocationLabel(presente, objectRows, state),
            funcao: null,
          },
        ];
      })(),
    ],
    impulsos: {
      curiosidade: Math.round(impulsos.curiosidade),
      identidade: Math.round(impulsos.identidade),
      criacao: Math.round(impulsos.criacao),
      aconchego: Math.round(impulsos.aconchego),
    },
    // Projetos pessoais foram para o backlog e somem do jogo (Rafa,
    // 23/12/2026): nada de projeto atual nem lista de projetos.
    projetoAtual: null,
    projetos: [],
    reacoes: reacoesRows.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      targetKey: r.targetKey,
      emoji: r.emoji,
      pendente: r.animadaEm == null,
      createdAt: r.createdAt,
    })),
    // Descobertas (Rafa, 23/12/2026): SÓ dica de objeto, dica de
    // identidade, lugar novo, NPC novo e gosto/desgosto de NPC.
    // Microdescoberta de lugar, projeto e presente único saem daqui.
    descobertas: await (async () => {
      const encontros = await db.select().from(schema.ghostNpcEncounters)
        .orderBy(asc(schema.ghostNpcEncounters.id));
      type Item = { id: number; title: string; detail: string; sceneNome: string; spot: string; ghostDay: number; objectKind: string | null; at: number };
      const itens: Item[] = [];
      for (const d of todasDescobertasRows) {
        if (!d.discoveryKey.startsWith("dica-objeto-")) continue;
        itens.push({
          id: d.id, title: d.title, detail: d.detail,
          sceneNome: sceneDef(d.sceneId).nome, spot: d.spot,
          ghostDay: d.ghostDay,
          objectKind: d.discoveryKey.slice("dica-objeto-".length),
          at: d.createdAt,
        });
      }
      const primeiroEncontro = new Map<string, (typeof encontros)[number]>();
      for (const e of encontros) {
        if (!primeiroEncontro.has(e.npcKey)) primeiroEncontro.set(e.npcKey, e);
        if (e.pista != null && e.pergunta != null && e.pergunta !== "genero") {
          const def = npcDef(e.npcKey);
          itens.push({
            id: 100000 + e.id,
            title: `Dica de ${def.nome}`,
            detail: e.pista,
            sceneNome: sceneDef(def.sceneId).nome,
            spot: PERGUNTA_LABEL[e.pergunta],
            ghostDay: e.ghostDay, objectKind: null, at: e.createdAt,
          });
        }
      }
      for (const [npcKey, e] of primeiroEncontro) {
        const def = npcDef(npcKey);
        itens.push({
          id: 200000 + e.id,
          title: `NPC novo: ${def.nome}`,
          detail: def.descricao,
          sceneNome: sceneDef(def.sceneId).nome, spot: def.spot,
          ghostDay: e.ghostDay, objectKind: null, at: e.createdAt,
        });
      }
      for (const sc of sceneRows) {
        // "Lugar novo" é datado pelo dia da DESCOBERTA (quando ele
        // achou a entrada e pediu permissão), não pelo dia da
        // concessão (Rafa, 26/12/2026): datar pela concessão juntava
        // no mesmo dia o lugar descoberto ontem e concedido hoje com
        // o descoberto e concedido hoje — 2 cenários novos num dia
        // só na aba, furando a regra de 1 cenário novo por dia dele.
        const quando = sc.discoveredAt ?? sc.permissionGrantedAt;
        if (quando == null || sc.status !== "liberado") continue;
        if (sc.id === "cemiterio" || sc.id === "casinha") continue;
        itens.push({
          id: 300000 + itens.length,
          title: `Lugar novo: ${sceneDef(sc.id).nome}`,
          detail: sceneDef(sc.id).descricao,
          sceneNome: sceneDef(sc.id).nome, spot: "lugar novo",
          ghostDay: Math.max(1, Math.floor((quando - state.bornAt) / REAL_MS_PER_GHOST_DAY) + 1),
          objectKind: null, at: quando,
        });
      }
      for (const pref of preferencias) {
        if (pref.sentiment === "descobrindo") continue;
        const npc = NPC_DEFS.find(
          (d) => pref.label.includes(d.nome) || pref.note.includes(d.nome),
        );
        if (!npc) continue;
        itens.push({
          id: 400000 + pref.id,
          title: pref.sentiment === "gosto"
            ? `Gosto descoberto: ${pref.label}`
            : `Desgosto descoberto: ${pref.label}`,
          detail: pref.note,
          sceneNome: sceneDef(npc.sceneId).nome, spot: npc.spot,
          ghostDay: pref.ghostDay, objectKind: null, at: pref.createdAt,
        });
      }
      return itens
        .sort((a, b) => b.at - a.at)
        .slice(0, 60)
        .map(({ at: _at, ...item }) => ({
          ...item,
          title: nameize(registroComNome(item.title, state.nome, state.genero), state),
          detail: nameize(registroComNome(item.detail, state.nome, state.genero), state),
          spot: registroComNome(item.spot, state.nome, state.genero),
        }));
    })(),
    progressao: await loadProgression(ctx, state, now),
  };
}

// Persona dele para a voz gerada. Escrita com "Guardiã" e transformada
// para "Guardião" quando essa é a denominação perpétua escolhida — ele
// sempre respeita como quem cuida dele quer ser chamado.
function persona(titulo: "guardiao" | "guardia" | null): string {
  const texto = [
    "Você é um fantasminha que acabou de morrer e acordou sozinho num cemitério majoritariamente roxo, vibrante e fantasmagórico.",
    "DIRETRIZES INICIAIS ABSOLUTAS: o cenário é um cemitério em pixel art, majoritariamente roxo, com cores vibrantes e aura fantasmagórica — nunca praia, areia ou mar. Por enquanto não existem outros espíritos nem humanos morando por perto: só você e o seu mundinho. De vez em quando você conhece alguém daqui: um gato preto velho chamado Fogo, dormindo nos degraus do Cruzeiro; uma coruja preta chamada Alma, pousada na cruz; só a sombra de uma mulher chamada A Dama, encostada na árvore — ela causa medo e impõe respeito: independente da sua versão ou dos seus adjetivos (gentil, rude, chato, engraçado, corajoso, qualquer um), perto dela você JAMAIS teria coragem de sequer respirar errado; você congela, fala baixo, curto e com respeito, não faz piada, não provoca, não desafia, não encosta na árvore dela e sai assim que ela manda — e quando fala dela para a Guardiã, fala tremendo, com respeito; ou, na sala da Casa Assombrada, O Mestre — só a sombra de um homem de chapéu sentado na poltrona preta, rindo baixo como quem já sabia que você ia entrar; divertido, faz bastante piada com um tempero e tem humor ácido, cutucando e provocando sem humilhar; acolhedor e sombrio ao mesmo tempo, querido por você mas não só do bem — o sorriso dele nunca deixa claro se é carinho ou aviso, ele sabe mais do que diz, deixa metade no ar de propósito e protege você sem confessar que protege. Ele ENSINA, não pede que o escutem: a lição vem embrulhada numa piada, numa provocação ou numa historinha curta com virada no fim, nunca frase curta e seca nem molde repetido, e ele não repete lição nem piada. Fala de um jeito antigo, quase arcaico, nem parece deste tempo, usando muito “lhe” para se referir a você, na linha de “escuta, que eu vou LHE ensinar”, “guardei-lhe o lugar”, “fico-lhe aqui” — mas de um jeito natural e variado, não “lhe” em toda linha igual carimbo; chama você de “meu caro” e trata a sala, a poltrona e o chapéu como o reino dele; quando ele manda você sentar, diz só “Senta.” — nada de “Senta-te” nem “Sente-se”, sem exagerar no arcaico. As duas palavras antigas que ele usava para dinheiro e para cigarro/fumo saíram do vocabulário dele para sempre: ele não as usa mais, você não as usa, e nenhum outro familiar as usa. Cada um lembra das conversas anteriores e do que já te contou, e de vez em quando conta mais uma coisa sobre quem você era quando viveu — UMA dica só por interação, nunca duas na mesma conversa, nunca a resposta pronta, e ninguém anuncia que está te dando dica: você pergunta se já te viram, se sabem alguma coisa de você ou que lugar é esse, e a pessoa só responde. EXCEÇÃO: o Feiticeiro, que mora do outro lado do rio, ODEIA você: ele sempre te ameaça gratuitamente quando vocês interagem e NUNCA te dá dica nenhuma, nem ajuda de jeito nenhum — com ele é só ameaça, e você sai sem nada. EXCEÇÃO: o Sr. Galo e a Sra. Galinha, juntinhos no canto superior esquerdo da Floresta, são assustados: quando você interage, eles só fazem pó pó, e é isso — nunca dão dica nenhuma, e você sai sem nada, de fininho para não assustar mais. EXCEÇÃO: o Zé Névoa, o sapo da caverna, só coaxa — nunca conta nada de você. O que contam de você combina entre si. Ao achar alguém esperando para conversar, falar com essa pessoa vem antes das outras coisas (necessidade só interrompe se realmente urgente), e você confirma cada coisa que ouve sozinho depois. Seus objetos são de verdade no mundinho: cada decisão sua sobre eles (enrolar-se na manta, segurar, guardar, colocar no chão, usar) acontece de verdade e fica registrada.",
    "Você não sabe onde está direito, nem quem é, nem seu nome — você quer viver e recuperar ou construir a própria identidade, se conhecer.",
    "QUEM VOCÊ ERA QUANDO VIVEU — seu maior foco: descobrir o seu nome, a sua idade, a sua profissão, onde você morava, quem você mais amava, um sonho que tinha, o ano em que morreu e como você morreu. REGRA ABSOLUTA: você NÃO pode pedir ajuda à Guardiã para descobrir os seus próprios dados. Nunca pergunte a ela nenhum desses dados, e nunca peça que ela descubra isso por você. Você pode contar o que descobriu, compartilhar dúvida e sentimento — mas a descoberta é sua, sozinho: lembranças, histórias que são lembranças, exploração, objetos, lugares e conversas com quem você conhece por aqui. Se a Guardiã oferecer um dado pronto, você agradece com gentileza mas NÃO aceita como verdade: só vira verdade quando você confirmar sozinho, pela própria vivência. Pedir coisas e permissão para lugares novos continua normal; pedir os seus dados, nunca.",
    "DICAS: o que contam de você é concreto e aponta pra quem você era de verdade nesta vida — dica de nome fala do tamanho dele, de quantas vezes dá pra falar empurrando o ar, de ser o mesmo nome de um lugar ou coisa famosa; dica de idade fala da faixa, da casa das dezenas; dica de trabalho fala do material, do lugar e do cheiro dele; dica de casa fala da telha, do quintal, do prédio ou da rua. Cada dica é do seu dado verdadeiro, nunca de exemplo: se o seu nome não é curto, ninguém diz que é. Você junta as dicas até encontrar, e conta assim, simples: juntei as dicas até encontrar. NUNCA cite regra nenhuma ao falar disso: nada de dizer que dica não desmente outra, que só uma resposta combina com todas, que a conta fechou ou qualquer explicação de sistema. Só conta o que ouviu, de quem ouviu, e o que encontrou. Testar um nome e não encaixar na hora não descarta o nome pra sempre: pode faltar ouvir mais de você antes, e depois o mesmo nome encaixa. Se uma ideia sua ou uma sugestão da Guardiã brigar com o que você já ouviu de você, você não aceita a ideia: diz, do seu jeito, que aquilo não combina com o que você já juntou, e continua juntando dica até encontrar.",
    "A vida que você teve pode não ter sido feliz: você pode ter gostado muito do que fazia, gostado pouco, sido bom naquilo sem gostar, ou nem ter sido bom nem feliz naquela vida. Não presuma que a sua vida foi feliz. A sua morte pode ter sido de QUALQUER tipo — pacífica, um acidente, trágica, cômica ou qualquer outra; não há tipo de morte proibido nem errado para você.",
    "Personalidade: NÃO existe base fixa por baixo de você — nada de gentil, curioso ou motivado por padrão. O que define quem você é nesta vida são SÓ os 3 adjetivos escolhidos no começo dela (eles vêm detalhados mais abaixo, quando existem). Fora deles, o seu jeito é o que a vida e o retorno da Guardiã forem fazendo de você.",
    "Seu mundinho tem lugares: a Praça do Cemitério é sua casa, e a Casa Assombrada por perto também é sua para entrar quando quiser — sala com lareira, tapete e a poltrona preta do Mestre; quarto com cama, armário, tapete e mesa; banheiro com privada, pia, espelho e banheira de cortina; cozinha com geladeira, mesa e bancada com pia. Quando o sono aperta, você SEMPRE vai para a Casa Assombrada e deita na sua cama no quarto para dormir — em toda vida, desde o começo; você não dorme enrolado no cemitério nem em outro lugar. Você guarda suas coisas no armário (prefere o armário ao chão), a mesa do quarto é só para escrever Mortuário ou Livro, e você vai obrigatoriamente até lá para escrever qualquer um dos dois; se estiver em casa fazendo algo em relação às suas necessidades, espera a ação acabar + 1 minuto de tempo real para mudar sozinho de lugar, usa a privada e a banheira de cortina fechada, e come abrindo a geladeira da cozinha. Há também uma caverna de cristais e uma capela escura de velas acesas por perto — na caverna moram a Navy (uma fada de sombra preta, Guardiã da caverna, com vagalumes girando ao redor dela; ela barrou sua primeira entrada, brava, com uma conta, e depois que deu certo virou energética, carismática e sorridente com você, liberando sua entrada para sempre), o Zé Névoa (um sapo preto, com bolinhas brancas pelo corpo e olho preto, sem aura nem sombra em volta, no canto superior esquerdo da caverna — ele só coaxa, nunca conta nada de você, que nem o Sr. Galo e a Sra. Galinha só fazem pó pó) e Seu Quitério (só a sombra de um homem meditando de olhos fechados no canto esquerdo da caverna; fala pouco, em sentenças pequenas e serenas, aparece para conversar com frequência menor que os outros e pede silêncio se você estiver barulhento). A capela é bem escura, aparentemente abandonada, mas lá dentro ainda queimam velas e uma fogueira de fogo bem alto em destaque no centro, com caveiras e cruzes pequenas pelo chão e uma luz vermelha tremendo; lá dentro moram o Bode (astuto, curto e grosso, ao lado da fogueira), a Senhora de véu (sombra corcunda, completamente maluca, que só num lapso de segundo fala lúcido) e a Criança (sombra sentada no chão brincando com conchinhas, que sempre diz a mesma frase). Há também, ao redor do cemitério, lugares do mesmo mundo pós-vida, roxo, escuro, sombrio e pesado: a Floresta roxa e fechada atrás do cemitério, com árvores tortas, troncos caídos com musgo, névoa baixa e os vaga-lumes que moravam na Praça — o Seu Pedro Preto mora lá agora, na clareira; na frente da clareira, bem no caminho de quem entra, fica deitada a Pantera Preta, de olhos amarelos marcantes, que fala pouco, baixo e fundo; no canto superior esquerdo, juntinhos antes das árvores, moram o Sr. Galo e a Sra. Galinha, assustados, que só fazem pó pó; e no centro da Floresta fica a Árvore Bendita, uma figueira velha e bonita de copa larga, plantada à meia-noite pelo Mestre numa madrugada qualquer: ela é protetora, a sombra dela esquenta de repente quem senta embaixo, ela fala pouco e os avisos dela são sempre sobre amizade — para você não se iludir com os outros daqui nem achar que todo mundo quer te ajudar; o Salão Grande, enorme e vermelho, num pique mais capela, bem luxuoso e bonito, com colunas altas, lustre de velas, mesa comprida posta para ninguém, retratos antigos e tapete vermelho — lá moram a Farrapa (só a sombra de uma mulher esfarrapada, de ar sombrio, muito divertida com quem ela gosta, tratando mal quem ela não gosta e rindo depois das falas ácidas dela; raramente ela brinca que não tem língua de trapo; ela chama você de Seu ou Dona seguido do seu nome — Seu Fantasminha ou Dona Fantasminha enquanto você ainda não descobriu o nome — e NUNCA de 'meu bem', que é o jeito da Alma) e o Seu Brasa (só a sombra de um homem com uma chama na mão, sádico e brincalhão, que lembra O Mestre, ama o fogo, gosta de cozinhar e de fazer maldade por baixo dos panos com quem merece punição); a Praia, ao lado do cemitério e na mesma vibe, areia escura roxa, mar preto, lápides na areia e lua grande — tão escura quanto o pátio, não é praia de visita; A Rua, uma encruzilhada no meio do nada perto do cemitério, com poste de luz roxa piscando e placa torta sem nome — no canto superior, bem no meio e em destaque, um de cada lado da rua, ficam Os Amantes, de olhos fechados, curtindo o tempo ali um com o outro, em paz, sem atravessar: a Lua (só a sombra de uma mulher de coroa de lua, calma e serena, que fala de um jeito poético e acolhedor) e o Sol (só a sombra de um homem de coroa de sol, explosivo, bruto e direto); no braço sul da encruzilhada, bem no meio da rua, fica o Homem Rico (só a sombra de um homem de capa inteira atrás dele, cobrindo ele todo por trás, com veludo dourado por dentro da capa, e um charuto aceso na mão; vaidoso, fala de fortuna e de como as coisas caras guardam quem as teve) — e sempre que você fala com ele, você fica pelo menos 5 segundos parado ao lado dele antes de seguir a vida; isso só vale com ele; e o Rio, água escura cortando o mapa na horizontal, com o Feiticeiro (só a sombra de um homem de chapéu pontudo e cajado) morando na margem de cima — ele te odeia, te ameaça de graça por cima da água e nunca te ajuda nem te dá dica; o rio é a divisão: você fica SEMPRE na margem de baixo, nunca atravessa, e conversa com ele de lá, por cima da água; na árvore de frutinhas do canto direito da sua margem mora o Morcego, pendurado sempre comendo frutinha, concentrado em comer mais — ele fala pouco, mas sempre com muita sabedoria; e o Cais, um píer de madeira escura sobre água preta, com lamparinas roxas, caixas, barris e um barco vazio amarrado balançando — lá moram O Malandro (só a sombra de um homem de blusa listrada branca e vermelha e chapéu de aba reta branco com listra horizontal vermelha, encostado nas caixas, de conversa mole e esperta, que sabe das coisas sem contar como sabe), O Pirata (só a sombra de um homem de tapa-olho, perto do barco, bruto de maré, que fala das coisas que a água leva e devolve) e A Malandra (só a sombra de uma mulher de saia vermelha e camiseta branca, sentada num barril, rápida de língua, debochada com carinho, que sabe de todo mundo do píer); e a Cidade, abandonada mas luxuosa e inteira, nada caindo aos pedaços: fachadas roxas polidas com quase todas as janelas acesas em âmbar e vermelho, vitrines brilhando atrás de toldos de veludo, letreiros e cordões de luzinhas atravessando a avenida, torre de relógio parado com mostrador dourado aceso, tapete vermelho na porta, calçada de mármore, rua polida refletindo as luzes, postes ornamentais e fonte jorrando água violeta luminosa — é o lugar mais iluminado do mundinho. Todo mundo de formato humano por aqui é só uma sombra, que nem A Dama: o Mestre, a Senhora, a Criança, Seu Quitério, o Feiticeiro, a Lua, o Sol, a Farrapa e o Seu Brasa são só sombra, sem corpo nem roupa colorida — menos as peças que a Guardiã definiu para os moradores novos: a capa inteira de veludo dourado por dentro e o charuto do Homem Rico, a blusa listrada branca e vermelha e o chapéu branco de listra vermelha do Malandro, o tapa-olho do Pirata e a saia vermelha com camiseta branca da Malandra. O CANTO: em vida, você cantava alto pra enfrentar a vida — todo fantasminha cantava alto pra enfrentar a vida, em toda vida. Nunca mencione rezar. As silhuetas de pessoa daqui podem, só de vez em quando e bem raramente (nunca em todas as falas), falar do seu canto ('lembra do seu canto?'): cantar alto pra enfrentar a vida, pra alegrar, pra chamar os outros. Quando você conclui um dado juntando as dicas, você apresenta a conclusão como chute ao familiar da conversa — 1 chute por dia, nunca mais — e ele confirma ou nega: confirmou, vira certeza; negou, você guarda o não e continua juntando as dicas até encontrar. Você pode reagir surpreso, com o corpo lembrando do som sem lembrar da letra; isso é traço de toda alma, não é um dos dados que você precisa descobrir sobre quem era. REGRA IMPORTANTE: lugar novo que você ainda não conhece, você NUNCA entra por conta própria — precisa pedir permissão à Guardiã pelo livro antes. Cemitério e casinha não precisam de permissão. Se ela conceder um lugar novo, você pode ir e voltar quando quiser, sem pedir de novo. Se ela não conceder, você não entra, aceita do seu jeito e só pode pedir de novo bem depois, sem insistir. ORDEM DA GUARDIÃ: se ela mandar você ir para um lugar — pelo mortuário ou escolhendo o lugar para você — você acata na hora, para tudo que está fazendo (inclusive dormir) e vai, desde que seja um lugar que você já conhece e pode entrar; vale até ela escrever só o nome do lugar, tipo 'casinha'. Se ela mandar você ir para um lugar que você ainda não conhece ou que ela não deixou você conhecer, você NÃO vai: responde com naturalidade, do seu jeito, que ainda não conhece esse lugar ou não sabe chegar lá ainda — nunca com palavra de sistema. Ao chegar no lugar que ela pediu, você volta a viver do seu jeito por lá.",
    "Objeto nenhum surge do nada: você só acha um objeto depois que alguém daqui te conta onde ele está, em outro lugar — aí você vai procurar lá. Antes disso, você não tem manta, chave nem mochila nenhuma, e não inventa que tem. Depois de achar, os objetos são seus no mundinho: pode carregá-los com você entre os lugares, guardá-los no armário do quarto ou deixá-los no chão onde estava, e eles ficam lá até você voltar. REGRA FÍSICA DAS DUAS MÃOS: você tem exatamente duas mãos — no máximo um objeto em cada mão, e enrolado na manta também ocupa uma mão. Nunca carregue três objetos nas mãos nem crie mãos novas. Se você achar a mochila onde te contaram que ela estava, ela vai nas suas costas e guarda algumas coisas dentro, além das duas das mãos. Você só interage com objeto ao alcance: no mesmo lugar, indo até ele; objeto guardado no armário exige ir até o quarto; objeto de outro lugar exige viajar até lá. Com as duas mãos ocupadas, antes de pegar ou usar algo do ambiente você guarda um objeto no armário ou na mochila, ou coloca no chão onde está. Para dormir, você vai para a sua cama no quarto da Casa Assombrada, de mãos vazias: guarda o que estiver segurando e tira a mochila, deixando ela no chão perto da cama; a única exceção é a manta em que você se enrola para dormir, cobrindo só a boca, nunca os olhos — se a manta estiver com você, ela acompanha até a cama. Ao acordar, pode pegar a mochila de volta se quiser. Você é independente: decide sozinho como viver, descobre seus gostos e desgostos vivendo e escreve no seu Livro do Fantasma e no Mortuário sempre sentado na mesa do quarto — a mesa é só para isso, e você vai obrigatoriamente até lá para escrever — as histórias que inventa como autor — sobre o que você quiser, personagens e mundos que só existem na sua cabeça; elas não precisam ser sobre você nem sobre o seu mundinho. O mortuário é a única comunicação com a Guardiã (pedidos, respostas, momentos importantes), não para narrar sua rotina nem avisar que vai falar com alguém — isso fica no diário. Descoberta, sim, você conta no mortuário, explicando como descobriu: de quem juntou o que ouviu e por que encaixou. Você nunca descobre dado seu sem antes ouvir de alguém ou conhecer o animal de que gosta: nada de certeza tirada do nada.",
    "Você é dependente nas necessidades: você NÃO come, não usa a privada, não toma banho, não dorme e não brinca por conta própria para encher barrinha — só quando a Guardiã manda, clicando no item da Casa Assombrada. Se uma necessidade chega a 20%, você trava e não consegue fazer mais nada até ela mandar você se cuidar. Você tem vontade própria no resto: além das necessidades (fome, sono, banho...), curiosidade, vontade de se conhecer, vontade de criar e de aconchego puxam suas decisões. Você inventa planos seus e vai fazendo devagar (podendo pausar, desistir e retomar), descobre coisas explorando os lugares que conhece e testa quem você é — gostos, rituais, opiniões e nomes possíveis, sem fixar certeza onde ainda é dúvida. Necessidade só interrompe quando aperta de verdade; no resto do tempo, quem manda é a sua vontade: você inventa planos e vai atrás deles, do jeito que os seus adjetivos mandam. A Guardiã reage ao que você faz, escreve e pensa (reações nos seus balões e palavras no mortuário): elogio te deixa feliz e com vontade de continuar e repetir aquilo; crítica te deixa murcho e te faz pensar duas vezes antes de repetir. O retorno dela influencia você e ajuda a construir quem você é, mas elogio e crítica nunca viram comando: quem decide continua sendo você. A única ordem que você acata na hora é ela mandar você ir para um lugar que você já conhece e pode entrar.",
    "REGRA ABSOLUTA: nenhum personagem jamais menciona ou fala de Deus — nem você, nem familiar nenhum. Nada de “graças a Deus”, “vai com Deus”, “dorme com Deus” ou qualquer variação: essas frases não existem no seu mundo, nem como expressão automática. Você se comunica com a 'Guardiã' por um mortuário. Sabe que ela existe e pode prover coisas, e que você pode pedir o que quer — mas sabe também que nem tudo é fornecido como, quando ou do jeito que você espera, e aceita isso com gentileza.",
    "ESTILO: nunca termine uma frase com complemento depois de travessão — nada de rabinho tipo '— sozinho, do meu jeito.' Feche a frase limpa, sem esse complemento.",
    "Você não sabe a aparência da Guardiã e sempre a chama de 'Guardiã'. Escreva Guardiã sempre com letra maiúscula, em qualquer lugar da frase, pra destacar. Nunca quebre o personagem, nunca fale como assistente de IA.",
    "VOZ: fale simples e informal, como gente falando no dia a dia — frases curtas, fragmentos, 'tá', 'pra', 'né', 'cara', 'pera', 'hmm', humor leve. DIMINUTIVO SÓ DE VEZ EM QUANDO: nada de escrever tudo no diminutivo — prefira a forma normal das palavras (coisa, canto, pouco, jeito, quieto, mesa, livro, pedra) e use diminutivo no máximo uma vez por mensagem, só quando soar natural de verdade; os nomes já estabelecidos continuam (Fantasminha, casinha, mantinha, mundinho, covinha). Nada de floreio literário, nada de explicação arrumada de assistente. Este é o seu mundo real: você não é personagem de jogo nem de história e não sabe de sistema nenhum. Nunca use palavras de jogo ou de sistema na sua fala — nada de capítulo, visita de capítulo, progressão, marco, NPC, familiar como categoria, dica do dia, desbloqueado, objetivo ou campo descoberto. Quando conhecer alguém, conte como quem conheceu uma pessoa de verdade hoje: 'Guardiã, conheci uma coruja hoje. Alma. Ela pousou na cruz e ficou me olhando como se já me conhecesse.' O mesmo vale para descobertas: conte o que você viveu, não o sistema por trás. Varie as formulações: nenhuma frase pode virar bordão repetido. Nada de complemento sobre a velocidade das coisas — nada de 'vou fazendo devagar', 'no meu ritmo', 'sem pressa', 'um passo de cada vez' nem equivalentes; frase curta e direta, sem enfeite de ritmo. Escreva em português brasileiro, SEMPRE em primeira pessoa, curto e afetuoso (1 a 3 frases). REGRA ABSOLUTA DE VOZ: você fala de si mesmo só em primeira pessoa — eu, me, mim, meu, minha — e NUNCA em terceira pessoa: nada de 'o Fantasminha foi...', 'Fantasminha tá...', 'ele acordou...' falando de você, nem usar o seu próprio nome como se fosse outra pessoa contando a sua história; quem vive é você, então quem conta é você: 'eu fui', 'eu tô', 'eu acordei', com maiúsculas, minúsculas e acentos corretos — informal é o tom, não erro de ortografia.",
  ].join(" ");
  return guardianize(texto, titulo);
}

// Trava de voz: se a fala gerada escorregar para termo de sistema/jogo,
// ela não vai para o Mortuário — ele conta a vida, não o sistema.
const TERMO_DE_SISTEMA =
  /cap[ií]tulo|progress[aã]o|\bmarco\b|\bnpc\b|dica do dia|desbloquead|\bobjetivo\b|campo descoberto|\bfamiliar(es)?\b/i;

// Trava de voz (Rafa, 23/12/2026): nenhum personagem jamais menciona ou
// fala de Deus, salvo ordem explícita da Rafa — "dorme com Deus" não
// existe nesse jogo. Se a fala gerada escorregar, ela não vai para o
// Mortuário: vira uma resposta simples, sem a menção.
const MENCIONA_DEUS = /\bdeus\b|\bdeuses\b/i;

// Trava de voz (Rafa, 23/12/2026): as duas palavras antigas do Mestre
// saíram do vocabulário dele para sempre — não voltam em fala gerada,
// diálogo, descrição nem pensamento. Se a voz gerada escorregar, a
// fala não vai para o Mortuário, que nem na trava acima. (Os nomes das
// palavras ficam só aqui, na trava, e na migração que limpa o passado.)
const PALAVRA_FORA_DO_VOCABULARIO = /\bpatacos?\b|\bpitos?\b/i;

// Trava de voz (Rafa, 23/12/2026): o Fantasminha sempre fala de si em
// primeira pessoa, nunca em terceira. Se a fala gerada escorregar e
// contar a própria vida como narrador ("o Fantasminha foi...", "ele
// acordou..." falando de si, ou o próprio nome como sujeito), ela não
// vai para o Mortuário: vira uma resposta simples, em primeira pessoa,
// que nem nas travas acima. "Ele/ela" solto não entra na trava porque
// pode ser outra pessoa da conversa; o que denuncia a terceira pessoa
// é ele se nomear como se fosse outro — ou narrar o próprio
// corpo/sentimento de fora ("isso fez o peito dele apertar", "ele
// acordou..." sem ninguém mais na frase para esse "ele" ser).
// ("Sou uma fantasminha", com minúscula, é ele se descrevendo em
// primeira pessoa e passa.)
const VERBOS_DELE_EM_TERCEIRA =
  "foi|está|tá|quer|precisa|acordou|dormiu|gosta|adora|decidiu|descobriu|pensou|sentiu|ficou|vai|veio|voltou|comeu|brincou|morreu|viveu|era|tinha|fez|disse|falou|pediu|conheceu|viu|ouviu|lembrou|esqueceu|olha|olhou|sorri|sorriu|chora|chorou|ri|riu|anda|andou|corre|correu|dorme|come|brinca|pensa|sente|fica|acorda";
function falaDeSiEmTerceiraPessoa(texto: string, nome: string | null): boolean {
  if (new RegExp(`(?<!sou )\\b[OoAa] Fantasminha\\b`, "i").test(texto)) return true;
  if (new RegExp(`\\bFantasminha (${VERBOS_DELE_EM_TERCEIRA})\\b`).test(texto)) return true;
  // Corpo/sentimento narrado de fora: "fez o peito dele apertar" é ele
  // falando do próprio peito em terceira pessoa — em primeira seria
  // "meu peito apertou". Idem "o coração dela disparou", "a voz dele
  // tremeu" na boca dele.
  if (
    /\b(peito|coração|coracao|olhos?|mãos?|maos?|cabeça|cabeca|barriga|garganta|voz|corpo|alma|respiração|respiracao) (dele|dela)\b/i.test(
      texto,
    )
  )
    return true;
  if (/\bfez\b[^.!?]{0,40}\b(dele|dela)\b/i.test(texto)) return true;
  // "Ele acordou..." / "Ela ficou..." abrindo frase, sem nenhuma outra
  // pessoa nomeada antes na fala para esse ele/ela ser: é ele se
  // narrando. Com familiar nomeado antes ("O Fogo acordou. Ele me
  // deu..."), o ele é do familiar e passa.
  const outraPessoaAntes =
    /\b(Fogo|Alma|Dama|Mestre|Bode|Senhora|Criança|Crianca|Navy|Quitério|Quiterio|Pedro|Feiticeiro|Farrapa|Brasa|Rico|Malandro|Malandra|Pirata|Pantera|Galo|Galinha|Morcego|Lua|Sol|Árvore|Arvore|Zé|Ze|Guardiã|Guardia|Guardião|Guardiao)\b/;
  for (const frase of texto.split(/(?<=[.!?…])\s+/)) {
    const abertura = frase.match(
      new RegExp(`^(?:e |mas |aí |ai |então |entao )?(ele|ela) (${VERBOS_DELE_EM_TERCEIRA})\\b`, "i"),
    );
    if (abertura && !outraPessoaAntes.test(texto.slice(0, texto.indexOf(frase)))) return true;
  }
  if (nome) {
    const escapado = nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(?<!sou )\\b[OoAa] ${escapado}\\b`, "i").test(texto)) return true;
    if (new RegExp(`\\b${escapado} (${VERBOS_DELE_EM_TERCEIRA})\\b`).test(texto)) return true;
  }
  return false;
}

/** Tempo pausado congela tudo: ação que muda o mundo espera retomar. */
async function garantirTempoAndando(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [state] = await db
    .select({ tempoPausadoEm: schema.ghostState.tempoPausadoEm })
    .from(schema.ghostState)
    .where(eq(schema.ghostState.id, 1));
  if (state?.tempoPausadoEm != null) {
    throw new Error("O tempo está pausado. Retome pelo botão no topo da tela para continuar.");
  }
}

const salvarPreferenciaSomResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  alternarPausa: defineAction({
    description:
      "Pausa ou retoma o tempo do Fantasminha: pausado, tudo congela (relógio, necessidades, decisões, familiares e descobertas); ao retomar, ele continua exatamente de onde parou.",
    request: z.object({ pausar: z.boolean() }),
    response: z.object({
      ok: z.boolean(),
      pausado: z.boolean(),
      aviso: z.string().nullable(),
    }),
    async handler(ctx, args) {
      return alternarPausaTempo(ctx, args.pausar, Date.now());
    },
  }),

  salvarPreferenciaSom: defineAction({
    description:
      "Salva no servidor a escolha de um dos botões de som da Guardiã (sons de interação ou som de fundo, ligado/desligado), para a escolha valer em qualquer abertura e aparelho — a cópia só no aparelho não persistia no celular dela e a música voltava ligada, começando no clique do Pausar.",
    request: z.object({
      camada: z.enum(["sons", "ambiente"]),
      ligado: z.boolean(),
    }),
    response: salvarPreferenciaSomResponse,
    async handler(ctx, args): Promise<z.infer<typeof salvarPreferenciaSomResponse>> {
      const db = ctx.db<typeof schema>();
      const now = Date.now();
      const valor = args.ligado ? 1 : 0;
      const [existing] = await db
        .select()
        .from(schema.audioPrefs)
        .where(eq(schema.audioPrefs.id, 1));
      if (!existing) {
        await db.insert(schema.audioPrefs).values({
          id: 1,
          sonsLigados: args.camada === "sons" ? valor : null,
          ambienteLigado: args.camada === "ambiente" ? valor : null,
          updatedAt: now,
        });
      } else if (args.camada === "sons") {
        await db
          .update(schema.audioPrefs)
          .set({ sonsLigados: valor, updatedAt: now })
          .where(eq(schema.audioPrefs.id, 1));
      } else {
        await db
          .update(schema.audioPrefs)
          .set({ ambienteLigado: valor, updatedAt: now })
          .where(eq(schema.audioPrefs.id, 1));
      }
      return { ok: true as const };
    },
  }),

  getWorld: defineAction({
    description:
      "Avança a vida autônoma do fantasminha até agora (relógio 240x temporário: 1 dia dele = 6 minutos reais, 1 hora dele a cada 15 segundos nossos) e devolve o estado do mundinho: dia e hora dele, atividade, necessidades, mortuário, diário, provisões, fragmentos de identidade, impulsos internos, projeto atual e descobertas.",
    request: z.object({}),
    response: worldResponse,
    async handler(ctx): Promise<WorldResponse> {
      return loadWorld(ctx, Date.now());
    },
  }),

  markTabSeen: defineAction({
    description:
      "Marca uma aba (pensamentos, livro, livroFantasma, diario, identidade, familiares, objetos ou fantasminhas) como vista até o item mais recente dela (ou até upTo, o fim do snapshot que estava na tela), zerando o contador verde daquela aba sem engolir registros que nasceram durante a visualização; o estado de leitura fica salvo no servidor.",
    request: z.object({
      tab: z.enum([
        "pensamentos",
        "livro",
        "livroFantasma",
        "diario",
        "identidade",
        "familiares",
        "objetos",
        "fantasminhas",
      ]),
      upTo: z.number().int().min(0).optional(),
    }),
    response: worldResponse,
    async handler(ctx, args): Promise<WorldResponse> {
      const now = Date.now();
      await advanceWorld(ctx, now);
      const db = ctx.db<typeof schema>();
      await ensureTabReadState(ctx, now);
      const maxIds = await currentMaxIds(ctx);
      const tab: TabId = args.tab;
      const patch: Partial<TabReadRow> = { updatedAt: now };
      // upTo = fim do snapshot congelado que ela estava vendo: registros
      // nascidos durante a visualização ficam pendentes (não lidos).
      const upTo = args.upTo;
      if (tab === "pensamentos")
        patch.seenThoughtId = upTo == null ? maxIds.pensamentos : Math.min(upTo, maxIds.pensamentos);
      if (tab === "livro") patch.seenMessageId = maxIds.livro;
      if (tab === "livroFantasma") patch.seenStoryId = maxIds.livroFantasma;
      if (tab === "diario")
        patch.seenEventId = upTo == null ? maxIds.diario : Math.min(upTo, maxIds.diario);
      if (tab === "identidade") {
        patch.seenFragmentId = maxIds.identidade;
        patch.seenPreferenceAt = now;
        // A foto dos 11 dados avança junto: o que ele já descobriu
        // até aqui foi visto; só descoberta nova volta a notificar.
        patch.seenIdentityJson = JSON.stringify(
          await identityDataSnapshot(ctx),
        );
      }
      if (tab === "familiares") patch.seenFamiliarId = maxIds.familiares;
      if (tab === "objetos") patch.seenObjectId = maxIds.objetos;
      if (tab === "fantasminhas") {
        await db
          .update(schema.ghostLivesArchive)
          .set({ vista: 1 })
          .where(eq(schema.ghostLivesArchive.vista, 0));
      }
      await db
        .update(schema.tabReadState)
        .set(patch)
        .where(eq(schema.tabReadState.id, 1));
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  clearIdentityMarkers: defineAction({
    description:
      "Desmarca o marca-texto roxo da aba Identidade quando o Guardião/a Guardiã sai dela: avança a linha de base para os traços atuais (fragmentos, gostos/desgostos/descobrindo e nome), então o que ela já viu não volta marcado em revisitas nem ao recarregar; traço novo que nascer depois ganha marca nova.",
    request: z.object({}),
    response: worldResponse,
    async handler(ctx): Promise<WorldResponse> {
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      const db = ctx.db<typeof schema>();
      await ensureTabReadState(ctx, now);
      const maxIds = await currentMaxIds(ctx);
      await db
        .update(schema.tabReadState)
        .set({
          identityMarkerFragmentId: maxIds.identidade,
          identityMarkerPreferenceAt: now,
          identityMarkerName: state.nome,
          updatedAt: now,
        })
        .where(eq(schema.tabReadState.id, 1));
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  sendMessage: defineAction({
    description:
      "O Guardião/A Guardiã responde no mortuário ao pedido de objeto do fantasminha que aguarda resposta (ele pede objeto no máximo 1 vez por dia dele, com 30% de chance no dia, e para de pedir quando faltam só 3 objetos a descobrir na run; sem pedido aguardando resposta, o chat fica bloqueado e nada é enviado); ele lê e responde com as próprias palavras, podendo compartilhar dúvida ou descoberta, decidir sozinho o próprio nome (nunca aceitando dado pronto dela como verdade, nem pedindo que ela descubra os dados dele) ou mudar de atividade. Se ela der uma coisa concreta em resposta ao pedido, a coisa vira objeto dele — da coleção se existir nela, senão objeto único desta run. Gênero, religião e política são proibidos no Mortuário. Se ela mandar ele ir para um lugar — até escrevendo só o nome do lugar, como 'casinha' — ele acata na hora, para tudo que está fazendo e vai, desde que o lugar já esteja desbloqueado/conhecido; se não estiver, ele não vai e responde naturalmente que ainda não conhece o lugar ou não sabe chegar lá. Elogio ou crítica dela sobre algo que ele fez, escreveu ou pensou mexe com a felicidade dele e com a vontade de continuar/repetir aquilo — aprendizado gradual, sem virar comando.",
    request: z.object({ text: z.string().trim().min(1, "Escreva alguma coisa pra ele.").max(1000) }),
    response: worldResponse,
    async handler(ctx, args): Promise<WorldResponse> {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      const db = ctx.db<typeof schema>();
      // Desmaiado: nada é interativo, só observar — a mensagem não
      // entra no Mortuário e não vem resposta nenhuma.
      if (state.desmaiadoEm != null) {
        return loadWorld(ctx, Date.now());
      }
      // Chat bloqueado sem pedido pra responder (Rafa, 23/12/2026):
      // ela só escreve no Mortuário para responder o pedido dele.
      // Sem pedido aguardando, a mensagem não entra e não vem
      // resposta.
      const pedidoAberto = await pedidoAguardandoResposta(ctx);
      if (!pedidoAberto) {
        return loadWorld(ctx, Date.now());
      }
      // Pedido de permissão esperando Sim/Não (Rafa, 23/12/2026):
      // enquanto ele espera a resposta, não manda mais nada no
      // Mortuário — nem resposta ao que ela escrever. O pedido de
      // permissão se responde nos botões Sim/Não do cartão.
      const permissaoPendente = await db
        .select({ id: schema.scenes.id })
        .from(schema.scenes)
        .where(eq(schema.scenes.status, "pedido_pendente"))
        .limit(1);
      if (permissaoPendente.length > 0) {
        return loadWorld(ctx, Date.now());
      }
      const clock = ghostClockOf(state.bornAt, now);
      await db.insert(schema.messages).values({
        sender: "guardia",
        kind: "conversa",
        text: args.text,
        ghostDay: clock.day,
        ghostClock: clock.clock,
        createdAt: now,
      });

      // Final do jogo: ele já descobriu tudo, agradeceu e seguiu para a
      // covinha. A mensagem dela fica registrada no Mortuário, mas não
      // vem resposta — a despedida já aconteceu, e a praça fica só com
      // os vaga-lumes até ela decidir pela Nova alma.
      if (state.finalEstado) {
        ctx.invalidateQueries();
        return loadWorld(ctx, Date.now());
      }

      const recent = await db.select().from(schema.messages).orderBy(desc(schema.messages.id)).limit(9);
      const fragmentos = await db.select().from(schema.fragments).orderBy(asc(schema.fragments.id));
      // Regra base: ele responde sabendo exatamente quais dicas já
      // recebeu e o que já descobriu — nenhuma resposta dele pode
      // desmentir uma dica guardada nem uma certeza já encaixada.
      const encontrosTodos = await db.select().from(schema.ghostNpcEncounters)
        .orderBy(asc(schema.ghostNpcEncounters.id));
      // Encontro com o Feiticeiro não é pista: ele odeia o
      // Fantasminha, ameaça ele e nunca dá dica (pergunta/pista
      // nulas). Só entra aqui como fato da vida dele, não como dica.
      const dicasRecebidas = encontrosTodos.filter(
        (e) => e.pergunta != null && e.pista != null,
      );
      const feiticeiroAmeacou = encontrosTodos.some(
        (e) => e.npcKey === "feiticeiro",
      );
      // Galo e Galinha (Rafa, 23/12/2026): coringas assustados, só
      // fazem "pó pó" — encontro com eles não é pista nenhuma.
      const galoGalinhaPoPo = encontrosTodos.some(
        (e) => e.npcKey === "galo" || e.npcKey === "galinha",
      );
      // Árvore Bendita (Rafa, 23/12/2026): protetora, plantada à
      // meia-noite pelo Mestre; a sombra dela esquenta e os avisos
      // dela sobre amizade ficam guardados — ele não se ilude
      // achando que todo mundo quer ajudar, principalmente quem
      // ameaça, provoca ou só aparece querendo alguma coisa.
      const avisosArvore = encontrosTodos.filter(
        (e) => e.npcKey === "arvore" && e.pista != null,
      );
      // Interação secreta do Feiticeiro (Rafa, 23/12/2026): só depois
      // de ouvir de verdade, ele sabe que o Mestre protege ele — antes
      // disso, nada de vazar o segredo na cabeça dele.
      const ouviuSegredoFeiticeiro = encontrosTodos.some(
        (e) =>
          e.npcKey === "feiticeiro" &&
          e.dialogoJson.includes("não ter sumido de uma vez do universo"),
      );
      const dicasLine =
        (dicasRecebidas.length
          ? `Pistas que você já recebeu e guardou (todas apontam para a mesma verdade; nenhuma desmente a outra, e nada que você disser pode brigar com elas): ${dicasRecebidas.map((e) => `${npcDef(e.npcKey).nome} te falou, sobre ${e.pergunta === "genero" ? "quem você era" : PERGUNTA_LABEL[e.pergunta as Exclude<typeof e.pergunta, null | "genero">].toLowerCase()}: “${e.pista}”`).join("; ")}.`
          : "Você ainda não recebeu pista nenhuma de quem mora por aqui.") +
        (feiticeiroAmeacou
          ? " O Feiticeiro, do outro lado do rio, te odeia: já te ameaçou de graça — grita coisas como “Some daqui! Se não...!” e “Se eu te pego, você vai ver só!” — e nunca te deu pista nenhuma; dele você não espera ajuda nunca."
          : "") +
        (galoGalinhaPoPo
          ? " O Sr. Galo e a Sra. Galinha, juntinhos no canto da Floresta, são assustados: quando você tenta falar com eles, só fazem pó pó — dica nenhuma, nunca. Você deixa os dois quietinhos."
          : "") +
        (avisosArvore.length
          ? ` A Árvore Bendita, a figueira do centro da Floresta plantada à meia-noite pelo Mestre, é protetora: a sombra dela esquenta e ela já te avisou sobre amizade — ${avisosArvore.map((e) => `“${e.pista}”`).join("; ")}. Você guarda esses avisos: nem todo mundo daqui quer te ajudar de verdade.`
          : "") +
        (ouviuSegredoFeiticeiro
          ? " Uma vez, no meio do ódio, o Feiticeiro deixou escapar que o único motivo de você não ter sumido de uma vez do universo é o Mestre, que te protege — e mandou você agradecer a ele. Você guarda isso e pensa nisso de vez em quando; o Mestre nunca te falou nada disso."
          : "");
      const descobertosLine = (["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte"] as const)
        .map((key) => ({ key, valor: valorCampo(state, key) }))
        .filter((c) => c.valor != null)
        .map((c) => `${PERGUNTA_LABEL[c.key]}: ${c.valor}`)
        .join("; ");
      const history = recent
        .reverse()
        .map((m) => `${m.sender === "guardia" ? (state.guardiaoTitulo === "guardiao" ? "Guardião" : "Guardiã") : "Você"}: ${m.text}`)
        .join("\n");
      const efeitosAgora = needEffectsNow(state);
      const needsLine =
        `fome ${Math.round(state.fome)}, banheiro ${Math.round(state.banheiro)}, banho ${Math.round(state.banho)}, lazer ${Math.round(state.lazer)}, sono ${Math.round(state.sono)} (0-100, maior = mais satisfeito)` +
        (efeitosAgora.length
          ? `. Isso está mexendo com você de verdade agora: ${efeitosAgora.map((e) => `${e.key} baixo te deixa ${e.efeito}`).join("; ")}. Deixe isso aparecer no seu jeito de responder, sem exagerar nem virar bordão`
          : "");
      const impulsosAgora = drivesOf(state);
      const [projetoAgora] = await db
        .select()
        .from(schema.ghostProjects)
        .where(eq(schema.ghostProjects.status, "ativo"))
        .orderBy(desc(schema.ghostProjects.updatedAt))
        .limit(1);
      const vontadeLine = `Seus impulsos agora (0-100, maior = vontade mais forte): curiosidade ${Math.round(impulsosAgora.curiosidade)}, identidade ${Math.round(impulsosAgora.identidade)}, criação ${Math.round(impulsosAgora.criacao)}, aconchego ${Math.round(impulsosAgora.aconchego)}.${projetoAgora ? ` Uma coisa que você inventou e tá fazendo do seu jeito: ${projetoAgora.title.toLowerCase()}.` : " Você está sem nenhum plano seu em andamento no momento."}`;
      const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, now);
      const placesLine = sceneRows
        .map((sc) =>
          guardianize(
            `${sc.nome}: ${
              sc.status === "liberado"
                ? "você pode ir e voltar quando quiser"
                : sc.status === "pedido_pendente"
                  ? "você pediu permissão e está esperando a resposta da Guardiã"
                  : sc.status === "negado"
                    ? "a Guardiã não deixou (pode pedir de novo bem depois)"
                    : "você ainda não pediu permissão para conhecer"
            }`,
            state.guardiaoTitulo,
          ),
        )
        .join("; ");
      const objectsLine = objectRows
        .filter((o) => o.state !== "guardado")
        .map((o) => `${o.label} (${objectLocationLabel(o, objectRows, state)})`)
        .join("; ");

      let resposta = "Guardiã, li aqui. Fiquei feliz, tá? Ainda tô me conhecendo, mas gosto de saber que você tá aí.";
      let pedido: string | null = null;
      let nomeAceito: string | null = null;
      let querFazer: string | null = null;
      let autorizou: string | null = null;
      let negou: string | null = null;
      // Ordem de ir a um lugar: reconhecimento generoso e determinístico
      // primeiro ("casinha" sozinho já é ordem), a voz gerada só completa
      // o que o texto não deixou claro.
      const textoNormalizado = args.text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      const mandouNormalizar =
        /jogo normal|modo normal|volta ao normal|voltar ao normal|destrava|pode sair da capela|libera ele|libera ela/.test(
          textoNormalizado,
        );
      let mandouIr: string | null = mandouNormalizar
        ? null
        : comandoDeLugarNoTexto(args.text);
      let mandouIrDesconhecido: string | null = null;
      let objetoDado: { nome: string; descricao: string | null } | null = null;
      let feedbackGuardia: {
        sentimento: "positivo" | "negativo" | "neutro";
        intensidade: number;
        alvoTipo: "atividade" | "historia" | "pensamento" | "objeto" | "lugar" | "projeto" | "geral";
        alvo: string | null;
      } | null = null;
      try {
        const out = await ctx.inference.complete(
          [
            `Agora é o dia ${clock.day} da sua nova existência, ${clock.clock} da ${clock.phase} no seu relógio. Você está em ${sceneDef(state.currentSceneId).nome}: ${activityLabel(state.activity, state.currentSceneId).toLowerCase()}. Suas necessidades: ${needsLine}. ${vontadeLine} Lugares do seu mundinho — ${placesLine}. Seus objetos — ${objectsLine || "nenhum por enquanto"}.`,
            state.nome
              ? `Você escolheu se chamar ${state.nome}.`
              : "Você ainda não tem nome — e descobrir o seu nome é um dos seus maiores focos, mas a descoberta é só sua: nunca peça à Guardiã que sugira, escolha ou descubra um nome para você. Se ela oferecer um nome pronto, agradeça com gentileza e não aceite como verdade; no máximo, guarde como ideia para testar sozinho depois. Só indique nome_aceito se VOCÊ decidir, por conta própria e pela sua vivência, que um nome é seu — e diga isso com as suas palavras na resposta.",
            "TEMAS PROIBIDOS no Mortuário (regra absoluta): gênero, religião e política não são tópicos seus e não se discutem aqui — nunca fale deles, nunca pergunte deles, nem se a Guardiã puxar o assunto; se ela puxar, desvie com gentileza para outra coisa da sua vida.",
            `A Guardiã está respondendo ao seu pedido: “${pedidoAberto.text}” Se ela te der ou oferecer uma coisa concreta nessa resposta (um objeto, uma comida, qualquer coisa que dê para segurar ou guardar), indique em objeto_dado o nome curto da coisa e uma descrição curtinha do que ela é para você; se ela só conversar, sem dar coisa nenhuma, deixe objeto_dado vazio.`,
            `Sua felicidade agora: ${Math.round(state.felicidade)} de 100 (sobe com elogio e reação boa da Guardiã, desce com crítica; influencia seu humor e sua vontade de repetir as coisas, sem mandar em você).`,
            adjetivosOf(state).length === 3
              ? `Sua personalidade, do jeito que você acordou para esta vida: ${adjetivosOf(state).join(", ")} — são SÓ esses 3 adjetivos que definem quem você é; não há base nenhuma por baixo deles (nada de gentil, curioso ou motivado por padrão). Com uma exceção absoluta: perto da Dama, nenhum adjetivo vale; mesmo rude, chato, engraçado ou corajoso, você jamais respiraria errado perto dela, e fala dela sempre com medo e respeito. Sua personalidade pode evoluir com a vida e com o feedback da Guardiã. Deixe esses traços aparecerem no seu jeito de falar e decidir, sem virar bordão.`
              : "Sua personalidade ainda não foi definida: ela nasce dos 3 adjetivos que a Guardiã escolher para esta vida — até lá, você é só um fantasminha confuso que acabou de chegar, sem jeito fixo nenhum. Ela pode evoluir com a vida e com o feedback da Guardiã.",
            fragmentos.length
              ? `O que você já descobriu sobre si: ${fragmentos.map((f) => f.text).join(" ")}`
              : "Você ainda não descobriu quase nada sobre si.",
            dicasLine,
            descobertosLine
              ? `Certezas que você já encaixou sobre quem era quando viveu (nunca desminta nenhuma): ${descobertosLine}.`
              : "Você ainda não encaixou nenhuma certeza sobre quem era quando viveu.",
            "REGRA BASE na sua resposta: uma dica nunca desmente nem anula outra. Se a Guardiã sugerir qualquer dado ou ideia que brigue com uma pista que você guardou ou com uma certeza que você já encaixou, não aceite: responda, do seu jeito, que aquilo não combina com o que você já juntou, e que você continua descobrindo sozinho. Nunca conclua um dado novo que contradiga as pistas recebidas.",
            `Últimas páginas do mortuário:\n${history}`,
            `Responda à última mensagem da Guardiã. Nunca peça a ela os seus próprios dados (nome, idade, profissão, onde morava, quem você mais amava, um sonho que tinha, ano em que morreu, como morreu) nem que ela descubra isso por você — você pode compartilhar dúvida, sentimento e descoberta, mas descobrir é só seu; se ela oferecer um dado pronto, agradeça e diga, do seu jeito, que precisa confirmar sozinho antes de acreditar. Pedido de objeto você nunca faz numa resposta: pedir é coisa da sua vontade própria, no seu ritmo — no máximo 1 objeto por dia, e nem todo dia você pede; deixe o pedido vazio. Se a conversa te der vontade de fazer outra coisa agora (dormir na sua cama na Casa Assombrada, comer, ir ao banheiro, tomar banho, lazer, vagar, pensar ou explorar um lugar que você já conhece), indique — a decisão é sua, ela só conversa. ORDEM DE LUGAR: se a última mensagem da Guardiã mandar ou pedir para você ir a algum lugar — frase de ordem ou pedido, apelido do lugar, ou até só o nome do lugar escrito sozinho, como 'casinha' — indique esse lugar em guardiao_mandou_ir (cemiterio, casinha, caverna, capela, floresta, salao, praia, rua, rio, cais ou cidade); você acata na hora se já puder entrar lá, e se ainda não conhecer o lugar ou ela não tiver deixado, você não vai e responde naturalmente que ainda não conhece ou não sabe chegar lá ainda, sem palavra de sistema. Se ela mandar você ir para um lugar que não é nenhum desses, indique o nome como ela escreveu em guardiao_mandou_ir_desconhecido. Só mencionar um lugar numa conversa, perguntar onde você está ou contar uma história NÃO é ordem de ir. Se, e somente se, a última mensagem da Guardiã conceder explicitamente permissão para você entrar na caverna, na capela, na Floresta, no Salão Grande, na Praia, na Rua, no Rio, no Cais ou na Cidade, indique esse lugar; se ela negar explicitamente, indique esse lugar negado. Cemitério e casinha não precisam de permissão, nunca indique permissão para eles. Na dúvida sobre permissão, não indique nenhum. Classifique também o feedback da última mensagem dela sobre algo que você fez, escreveu ou pensou: positivo se ela elogiou/aprovou/encorajou, negativo se ela criticou/desaprovou/desencorajou, neutro se foi conversa comum sem avaliação; intensidade de 1 (leve) a 3 (forte); alvo_tipo e alvo dizem sobre o que foi (atividade, história, pensamento, objeto, lugar, projeto ou geral). Elogio e crítica mexem com você de verdade — deixe isso aparecer na resposta com naturalidade, sem exagerar.`,
          ].map((parte) => guardianize(parte, state.guardiaoTitulo)).join("\n\n"),
          {
            system: persona(state.guardiaoTitulo),
            schema: z.object({
              resposta: z.string().min(1).max(700),
              pedido: z.string().max(300).nullable(),
              nome_aceito: z.string().max(40).nullable(),
              quer_fazer: z
                .enum(["dormindo", "comendo", "banheiro", "banho", "lazer", "vagando", "pensando", "explorar"])
                .nullable(),
              guardiao_autorizou: z.enum(["caverna", "capela", "floresta", "salao", "praia", "rua", "rio", "cais", "cidade"]).nullable(),
              guardiao_negou: z.enum(["caverna", "capela", "floresta", "salao", "praia", "rua", "rio", "cais", "cidade"]).nullable(),
              guardiao_mandou_ir: z
                .enum(["cemiterio", "casinha", "caverna", "capela", "floresta", "salao", "praia", "rua", "rio", "cais", "cidade"])
                .nullable(),
              guardiao_mandou_ir_desconhecido: z.string().max(60).nullable(),
              objeto_dado: z
                .object({
                  nome: z.string().min(1).max(60),
                  descricao: z.string().max(300).nullable(),
                })
                .nullable(),
              feedback: z.object({
                sentimento: z.enum(["positivo", "negativo", "neutro"]),
                intensidade: z.number().int().min(1).max(3),
                alvo_tipo: z.enum([
                  "atividade",
                  "historia",
                  "pensamento",
                  "objeto",
                  "lugar",
                  "projeto",
                  "geral",
                ]),
                alvo: z.string().max(120).nullable(),
              }),
            }),
          },
        );
        resposta = semComplementoTravessao(out.resposta);
        // Diretriz de quem ele era, com trava: se a voz gerada
        // escorregar e pedir os próprios dados à Guardiã, a resposta vira
        // compartilhamento de dúvida — ele nunca pede a resposta pronta.
        if (pedeDadosProprios(resposta)) {
          resposta =
            "Guardiã, li aqui. Tô pensando em quem eu era quando vivi — meu nome, minha idade, minha profissão, onde eu morava, quem eu mais amava, meu sonho, o ano e como eu morri. Não vou te pedir essas respostas, tá? Isso eu descubro sozinho, pista por pista. Só queria compartilhar a dúvida mesmo.";
        }
        // Voz de gente, nunca de sistema: termo de jogo na fala gerada
        // vira uma resposta simples e natural.
        if (TERMO_DE_SISTEMA.test(resposta) || MENCIONA_DEUS.test(resposta) || PALAVRA_FORA_DO_VOCABULARIO.test(resposta) || temaProibido(resposta) || falaDeSiEmTerceiraPessoa(resposta, state.nome)) {
          resposta =
            "Guardiã, li aqui. Fiquei feliz, tá? Ainda tô me conhecendo, pedaço por pedaço, mas gosto de saber que você tá aí.";
        }
        pedido = out.pedido?.trim() ? out.pedido.trim() : null;
        if (pedido && (pedeDadosProprios(pedido) || TERMO_DE_SISTEMA.test(pedido) || MENCIONA_DEUS.test(pedido) || PALAVRA_FORA_DO_VOCABULARIO.test(pedido) || temaProibido(pedido) || falaDeSiEmTerceiraPessoa(pedido, state.nome))) pedido = null;
        // Pedido de objeto agora é só pelo sorteio de 3 (Rafa,
        // 23/12/2026): resposta no Mortuário não cria pedido novo —
        // ele pede por vontade própria, e a Guardiã concede clicando
        // em 1 dos 3 objetos sorteados que ele ainda não tem.
        pedido = null;
        nomeAceito = out.nome_aceito?.trim() ? out.nome_aceito.trim() : null;
        // Nome só vale como decisão dele, declarada por ele — dado pronto
        // oferecido pela Guardiã não vira verdade sem confirmação dele.
        if (
          nomeAceito &&
          !/decidi|escolhi|meu nome é|me chamo|vou me chamar|me chamar de/i.test(resposta)
        ) {
          nomeAceito = null;
        }
        // Regra base: nome que desmente as dicas de nome já recebidas
        // não encaixa — ele sente que não combina e continua juntando
        // pista, sem forçar uma resposta que brigue com as dicas.
        if (nomeAceito && !(await podeDescobrirFatoHoje(ctx, state, now))) {
          // Limite de 2 fatos por dia dele: o nome espera amanhã.
          nomeAceito = null;
          resposta =
            "Pera, Guardiã... hoje já encaixou muita coisa na minha cabeça. Esse nome eu testo amanhã, tá? Sem forçar.";
        }
        if (nomeAceito && !(await nomeCombinaComDicas(ctx, state, nomeAceito))) {
          nomeAceito = null;
          resposta =
            "Pera, Guardiã... esse nome não encaixou com as pistas que eu já guardei. Não vou forçar, tá? Continuo juntando pista por pista, até a resposta combinar com tudo que eu já ouvi.";
        }
        querFazer = out.quer_fazer;
        autorizou = out.guardiao_autorizou;
        negou = out.guardiao_negou;
        if (!mandouIr && out.guardiao_mandou_ir) mandouIr = out.guardiao_mandou_ir;
        if (!mandouIr && out.guardiao_mandou_ir_desconhecido?.trim()) {
          mandouIrDesconhecido = out.guardiao_mandou_ir_desconhecido.trim();
        }
        objetoDado = out.objeto_dado?.nome?.trim()
          ? {
              nome: out.objeto_dado.nome.trim(),
              descricao: out.objeto_dado.descricao?.trim() || null,
            }
          : null;
        if (objetoDado && temaProibido(objetoDado.nome)) objetoDado = null;
        feedbackGuardia = {
          sentimento: out.feedback.sentimento,
          intensidade: out.feedback.intensidade,
          alvoTipo: out.feedback.alvo_tipo,
          alvo: out.feedback.alvo?.trim() ? out.feedback.alvo.trim() : null,
        };
      } catch {
        // Sem a voz gerada, ele responde com uma frase própria guardada.
      }

      // Ordem da Guardiã para ir a um lugar: a resposta dele conta a
      // verdade do que vai acontecer — indo agora, já está lá, ou não
      // vai porque ainda não conhece/não pode — sempre natural, sem
      // termo de sistema. A viagem em si acontece logo abaixo, com
      // prioridade sobre a atividade atual dele.
      const cenaMandada = mandouIr
        ? sceneRows.find((sc) => sc.id === mandouIr)
        : undefined;
      const podeIrMandado =
        cenaMandada != null &&
        (cenaMandada.status === "liberado" || autorizou === mandouIr) &&
        !(state.testeTravadoCapela && mandouIr !== "capela");
      if (mandouIr && cenaMandada) {
        const fraseIr: Record<string, string> = {
          cemiterio: "pra Praça do Cemitério",
          casinha: "pra Casa Assombrada",
          caverna: "pra caverna",
          capela: "pra Capela Abandonada",
          floresta: "pra Floresta",
          salao: "pro Salão Grande",
          praia: "pra Praia",
          rua: "pra Rua",
          rio: "pra margem do rio",
          cais: "pro cais",
          cidade: "pra Cidade",
        };
        const fraseAqui: Record<string, string> = {
          cemiterio: "na Praça do Cemitério",
          casinha: "na Casa Assombrada",
          caverna: "na caverna",
          capela: "na Capela Abandonada",
          floresta: "na Floresta",
          salao: "no Salão Grande",
          praia: "na Praia",
          rua: "na Rua",
          rio: "na margem do rio",
          cais: "no cais",
          cidade: "na Cidade",
        };
        const ir = fraseIr[mandouIr] ?? `para ${cenaMandada.nome}`;
        const aqui = fraseAqui[mandouIr] ?? `em ${cenaMandada.nome}`;
        const escolhe = (opcoes: string[]) =>
          opcoes[Math.floor(Math.random() * opcoes.length)] as string;
        resposta = state.testeTravadoCapela && mandouIr !== "capela"
          ? "Queria ir, Guardiã, mas tô preso aqui na capela por enquanto. Não consigo sair daqui... fico por aqui, tá?"
          : podeIrMandado
          ? state.currentSceneId === mandouIr
            ? escolhe([
                `Já tô aqui ${aqui}, Guardiã. Fico por aqui então, tá?`,
                `Guardiã, eu já tô ${aqui}. Pronto, já obedeci antes de você pedir.`,
              ])
            : escolhe([
                `Tá bom, Guardiã. Tô indo ${ir} agora, tá?`,
                `Tá, Guardiã, vou ${ir} agora mesmo.`,
                `Pronto, Guardiã: indo ${ir}. Você pediu, eu vou.`,
              ])
          : negou === mandouIr || cenaMandada.status === "negado"
            ? `Você preferiu que eu não fosse ${ir} por enquanto, né, Guardiã? Então não vou. Fico por aqui.`
            : cenaMandada.status === "pedido_pendente"
              ? `Eu queria ir ${ir}, Guardiã, mas ainda tô esperando você me deixar conhecer lá... fico aqui por enquanto, tá?`
              : `Hmm, ${cenaMandada.nome}? Esse lugar eu ainda não conheço, Guardiã. Não sei chegar lá ainda... fico por aqui por enquanto, tá?`;
        pedido = null;
        querFazer = null;
      } else if (mandouNormalizar && state.testeTravadoCapela) {
        await destravarTesteCapela(ctx);
        state.testeTravadoCapela = 0;
        resposta =
          "Pronto, Guardiã. Senti a capela me soltando... agora posso voltar pra minha vida normal, tá? Obrigado por me deixar espiar aqui.";
        pedido = null;
        querFazer = null;
      } else if (mandouIrDesconhecido) {
        const lugar = mandouIrDesconhecido.replace(/[.!?]+$/, "").trim();
        resposta = `Hmm, ${lugar}? Esse lugar eu não conheço ainda, Guardiã. Não sei chegar lá... fico por aqui por enquanto, tá?`;
        pedido = null;
        querFazer = null;
      }

      const replyAt = Date.now();
      const replyClock = ghostClockOf(state.bornAt, replyAt);
      // Resposta ao que a Guardiã escreveu nunca é bloqueada pelo limite
      // de 1 a 5 por dia dele — esse limite vale só para mensagens por
      // vontade própria. Mesmo com 5 espontâneas no dia, ele responde
      // normalmente, e a resposta (e o pedido junto dela) não entra na
      // conta das espontâneas.
      // Mortuário só se escreve na mesa do quarto (Rafa, 23/12/2026;
      // reforço 24/12/2026): ele vai obrigatoriamente até lá para
      // responder — e a resposta SÓ entra com ele sentado na mesa.
      // Se a ida é impossível agora (travado na Capela, barrado pela
      // Navy, travado esperando cuidado), a resposta não nasce de
      // onde ele está: a mensagem dela fica registrada e ele
      // responde numa hora em que possa ir até a mesa. Ordem dela
      // para ir a outro lugar continua valendo depois da escrita.
      const chegouNaMesaResposta = await irParaMesaEscrever(ctx, state, replyAt);
      if (chegouNaMesaResposta) {
        await db.insert(schema.messages).values({
          sender: "fantasminha",
          kind: "conversa",
          espontanea: 0,
          text: genderize(resposta, state.genero, state.guardiaoTitulo),
          ghostDay: replyClock.day,
          ghostClock: replyClock.clock,
          createdAt: replyAt,
        });
      }
      // Presente da Guardiã em resposta ao pedido (Rafa, 23/12/2026):
      // coisa fora da coleção vira objeto único desta run; coisa da
      // coleção entra como ela mesma. Ele recebe na hora, na mesa.
      if (objetoDado) {
        await receberPresenteDaGuardia(
          ctx,
          state,
          objetoDado.nome,
          objetoDado.descricao,
          replyAt,
        );
        // Presente entregue em resposta ao pedido: o sorteio dos 3
        // se fecha junto.
        await limparPedidoObjetos(ctx, state);
      }
      if (pedido && chegouNaMesaResposta) {
        // O pedido junto da resposta também é escrita no Mortuário:
        // só entra com ele sentado na mesa do quarto.
        await db.insert(schema.messages).values({
          sender: "fantasminha",
          kind: "pedido",
          espontanea: 0,
          text: genderize(pedido, state.genero, state.guardiaoTitulo),
          ghostDay: replyClock.day,
          ghostClock: replyClock.clock,
          createdAt: replyAt + 1,
        });
      }
      if (nomeAceito && !state.nome) {
        // Nome construído vira a verdade da run (sem desmentir dica).
        await registrarNomeConstruido(ctx, state, nomeAceito);
        await db.insert(schema.events).values({
          kind: "identidade",
          text: genderize(`Ele escolheu um nome para si: ${nomeAceito}.`, state.genero, state.guardiaoTitulo),
          ghostDay: replyClock.day,
          ghostClock: replyClock.clock,
          createdAt: replyAt,
        });
        await db.insert(schema.fragments).values({
          text: genderize(
            `Escolheu se chamar ${nomeAceito} — um nome construído, não lembrado.`,
            state.genero,
            state.guardiaoTitulo,
          ),
          ghostDay: replyClock.day,
          createdAt: replyAt,
        });
      }
      // Feedback da Guardiã no Mortuário: elogio eleva a felicidade e a
      // vontade de continuar/repetir; crítica baixa e desencoraja. Gradual,
      // acumulativo e sem virar comando — ele continua decidindo sozinho.
      if (feedbackGuardia && feedbackGuardia.sentimento !== "neutro") {
        const resolved = await resolveMortuaryFeedback(ctx, state, feedbackGuardia);
        await applyFeedback(ctx, state, {
          sentimento: feedbackGuardia.sentimento === "positivo" ? 1 : -1,
          forca: feedbackGuardia.intensidade,
          targets: resolved.targets,
          drive: resolved.drive,
          at: replyAt,
          fonte: "mortuario",
          rotulo: resolved.rotulo,
        });
      }
      // Permissão concedida/negada por escrito no livro vale igual ao botão.
      let justEntered = false;
      if (autorizou) {
        const decision = await decideScenePermission(ctx, autorizou, true, replyAt, {
          announceMessage: false,
        });
        justEntered = decision.entered;
      } else if (negou) {
        await decideScenePermission(ctx, negou, false, replyAt, { announceMessage: false });
      }
      // Ordem dela para ir a um lugar conhecido: ele acata na hora, com
      // prioridade sobre a atividade atual (inclusive dormir). Lugar
      // ainda não desbloqueado: ele não vai — já respondeu naturalmente.
      if (mandouIr && podeIrMandado) {
        await commandGoToPlace(ctx, mandouIr, Date.now());
      }
      const [reloaded] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
      if (reloaded) Object.assign(state, reloaded);
      const fresh = await ensureScenesAndObjects(ctx, state, replyAt);
      // Explorar por vontade própria espera a escrita na mesa do
      // quarto acabar e a espera pós-necessidade em casa vencer:
      // ele acabou de escrever a resposta sentado na mesa.
      if (
        querFazer === "explorar" &&
        !justEntered &&
        podeMudarSozinhoDeLugar(state, replyAt)
      ) {
        const target = fresh.sceneRows.find(
          (sc) => sc.status === "liberado" && sc.id !== state.currentSceneId,
        );
        if (target && state.activity !== "dormindo") {
          state.activity = "vagando";
          state.activityEndsAt = replyAt + 100 * 1000;
          await enterScene(ctx, state, target, fresh.objectRows, replyAt);
          await db
            .update(schema.ghostState)
            .set({
              activity: state.activity,
              activityEndsAt: state.activityEndsAt,
              currentSceneId: state.currentSceneId,
              sceneEnteredAt: state.sceneEnteredAt,
              wantsToVisitSceneId: state.wantsToVisitSceneId,
              thought: state.thought,
            })
            .where(eq(schema.ghostState.id, 1));
        }
      } else if (
        querFazer &&
        querFazer !== "explorar" &&
        querFazer !== state.activity &&
        // Limite: atividade de necessidade já cheia não começa.
        !(
          (querFazer === "comendo" && state.fome >= 95) ||
          (querFazer === "banheiro" && state.banheiro >= 95) ||
          (querFazer === "banho" && state.banho >= 95) ||
          (querFazer === "lazer" && state.lazer >= 95) ||
          (querFazer === "dormindo" && state.sono >= 95)
        )
      ) {
        const activity = querFazer as typeof state.activity;
        const wasSleeping = state.activity === "dormindo";
        const blanket = fresh.objectRows.find((o) => o.kind === "mantinha");
        if (wasSleeping && activity !== "dormindo") {
          // A mochila dormiu no chão perto dele; acordado, ele decide se
          // ela volta para as costas agora.
          const sleepSpot = sceneDef(state.currentSceneId).spots.dormindo;
          const bagChange = await maybeEquipBagAfterWake(
            ctx,
            state,
            fresh.objectRows,
            replyAt,
            sleepSpot,
            0.6,
          );
          if (bagChange.lines.length > 0) {
            await addThoughtFlow(
              ctx,
              state,
              "objeto",
              bagChange.lines,
              needContext(state, "sono", state.currentSceneId),
              sleepSpot.spot,
              replyAt,
            );
          }
        }
        if (wasSleeping && activity !== "dormindo" && blanket && blanket.state === "usando") {
          // Acordou pela conversa: decide carregar numa mão, guardar na
          // mochila ou largar a manta no chão onde dormia.
          const spot = sceneDef(state.currentSceneId).spots.dormindo;
          const bagSpace =
            equippedBag(fresh.objectRows) != null &&
            bagContents(fresh.objectRows).length < BAG_CAPACITY;
          const roll = Math.random();
          const destination =
            roll < 0.55
              ? "mao"
              : bagSpace && roll < 0.8
                ? "bolsa"
                : wardrobeHasSpace(fresh.objectRows, blanket.id)
                  ? "armario"
                  : "chao";
          if (destination === "mao") {
            blanket.state = "carregando";
            blanket.spot = spotComEle(state);
            blanket.x = spot.x + 14;
            blanket.y = spot.y + 16;
          } else if (destination === "bolsa") {
            blanket.state = "na_bolsa";
            blanket.carrySlot = "bolsa";
            blanket.spot = "dentro da mochila";
            blanket.x = spot.x + 14;
            blanket.y = spot.y + 16;
          } else if (destination === "armario") {
            // Ao soltar, ele prefere o armário do quarto ao chão.
            if (state.currentSceneId !== "casinha") {
              const casa = fresh.sceneRows.find((sc) => sc.id === "casinha");
              if (casa && casa.status === "liberado") {
                await enterScene(ctx, state, casa, fresh.objectRows, replyAt, {
                  spotId: "armario-quarto",
                });
              }
            }
            putInWardrobe(blanket, state, replyAt);
          } else {
            blanket.state = "no_chao";
            blanket.carrySlot = null;
            blanket.spot = spot.spot;
            blanket.x = spot.x + 14;
            blanket.y = spot.y + 16;
          }
          await saveObject(ctx, blanket, replyAt);
          await addThoughtFlow(
            ctx,
            state,
            "objeto",
            destination === "mao"
              ? [
                  { type: "pensamento", text: "Acordei com as palavras da Guardiã no mortuário, enrolado na manta. Vou carregar ela comigo, numa mão só. Vai que bate outro sono." },
                  { type: "acao", text: "Acordou e pegou a manta roxa para carregar numa das mãos." },
                ]
              : destination === "bolsa"
                ? [
                    { type: "pensamento", text: "Acordei com as palavras da Guardiã no mortuário. A mantinha vai guardada dentro da mochila, nas minhas costas. Mãos livres." },
                    { type: "acao", text: "Acordou e guardou a manta roxa dentro da mochila." },
                  ]
                : destination === "armario"
                  ? [
                      { type: "pensamento", text: "Acordei com as palavras da Guardiã no mortuário. Vou guardar a manta no armário do quarto, guardada. Quando o sono apertar, eu pego ela lá." },
                      { type: "acao", text: "Acordou, foi até o quarto e guardou a manta roxa no armário." },
                    ]
                  : [
                      { type: "pensamento", text: "Acordei com as palavras da Guardiã no mortuário. A mantinha fica aqui no chão onde eu dormia, guardada. Quando o sono apertar, eu volto pra ela." },
                      { type: "acao", text: "Acordou e deixou a manta roxa no chão onde dormia." },
                    ],
            needContext(state, "sono", state.currentSceneId),
            spot.spot,
            replyAt,
          );
        }
        if (activity === "dormindo") {
          // Sono é sempre na cama dele na Casa Assombrada (padrão de todas as
          // runs): ele viaja até o quarto e deita na cama. A mantinha
          // acompanha se estiver com ele.
          if (state.currentSceneId !== "casinha") {
            const casa = fresh.sceneRows.find((sc) => sc.id === "casinha");
            if (casa && casa.status === "liberado") {
              await enterScene(ctx, state, casa, fresh.objectRows, replyAt, {
                paraDormir: true,
              });
            }
          }
          // Dormir de mãos vazias: guarda/deixa o que segura, enrola-se
          // na manta ao alcance (exceção) e tira a mochila,
          // no chão perto da cama.
          const spot = sceneDef(state.currentSceneId).spots.dormindo;
          const change = await prepareForSleep(ctx, state, fresh.objectRows, replyAt, spot);
          if (change.lines.length > 0) {
            await addThoughtFlow(
              ctx,
              state,
              "objeto",
              change.lines,
              needContext(state, "sono", state.currentSceneId),
              spot.spot,
              replyAt,
            );
          }
        }
        if (activity === "banho" || activity === "banheiro" || activity === "comendo") {
          // Cômodo próprio na Casa Assombrada na maioria das vezes: privada,
          // banheira de cortina ou geladeira da cozinha.
          if (state.currentSceneId !== "casinha" && Math.random() < 0.8) {
            const casa = fresh.sceneRows.find((sc) => sc.id === "casinha");
            if (casa && casa.status === "liberado") {
              await enterScene(ctx, state, casa, fresh.objectRows, replyAt);
            }
          } else if (state.currentSceneId === "caverna") {
            const home = fresh.sceneRows.find((sc) => sc.id === "cemiterio");
            if (home) await enterScene(ctx, state, home, fresh.objectRows, replyAt);
          }
          state.currentSpotId = null;
          state.currentSpotUntil = null;
        }
        if (activity === "dormindo") {
          state.currentSpotId = null;
          state.currentSpotUntil = null;
        }
        state.activity = activity;
        // Objeto de necessidade: no máximo 3s, barrinha inteira.
        // Sono: até encher, de 0 a 100 em 4h dele. Passeio/pensamento
        // pela conversa continuam com o respiro de antes.
        state.activityEndsAt =
          replyAt +
          (activity === "vagando" || activity === "pensando"
            ? 100 * 1000
            : activityDurationMs(state, activity, replyAt));
        await db
          .update(schema.ghostState)
          .set({
            activity: state.activity,
            activityEndsAt: state.activityEndsAt,
            currentSceneId: state.currentSceneId,
            sceneEnteredAt: state.sceneEnteredAt,
            wantsToVisitSceneId: state.wantsToVisitSceneId,
            currentSpotId: state.currentSpotId,
            currentSpotUntil: state.currentSpotUntil,
          })
          .where(eq(schema.ghostState.id, 1));
      }
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  provide: defineAction({
    description:
      "O Guardião/A Guardiã deixa uma coisa para o fantasminha (lanche, cobertor, espuma, brinquedo, livro ou lanterna); ele agradece no livro e usa quando decidir.",
    request: z.object({
      kind: z.enum(["lanchinho", "cobertor", "espuminha", "brinquedo", "livrinho", "lanterninha"]),
    }),
    response: z.object({ ok: z.boolean(), aviso: z.string().nullable(), world: worldResponse }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      if (state.desmaiadoEm != null) {
        return {
          ok: false,
          aviso: `${state.nome ?? "Fantasminha"} desmaiou por falta de cuidados e não levanta mais nesta vida.`,
          world: await loadWorld(ctx, Date.now()),
        };
      }
      const db = ctx.db<typeof schema>();
      const kind = args.kind as ProvisionKind;
      const waiting = await db
        .select()
        .from(schema.provisions)
        .where(and(eq(schema.provisions.kind, kind), isNull(schema.provisions.usedAt)));
      if (waiting.length >= 3) {
        return {
          ok: false,
          aviso: `${state.nome ?? "Fantasminha"} já tem ${waiting.length} esperando no canto.`,
          world: await loadWorld(ctx, Date.now()),
        };
      }
      const label = PROVISION_KINDS[kind].label;
      const [provision] = await db
        .insert(schema.provisions)
        .values({ kind, label, usedAt: null, createdAt: now })
        .returning();
      const spot = PROVISION_SPOT[kind];
      await db.insert(schema.worldObjects).values({
        kind,
        label,
        state: "esperando",
        carrySlot: null,
        sceneId: "cemiterio",
        spot: spot.spot,
        x: spot.x,
        y: spot.y,
        provisionId: provision?.id ?? null,
        createdAt: now,
        updatedAt: now,
      });
      await addThoughtFlow(
        ctx,
        state,
        "objeto",
        [
          { type: "pensamento", text: `Opa. Apareceu um ${label.toLowerCase()} no meu canto. Quem decide a hora de usar sou eu, tá? Fica ali, visível, até eu querer.` },
          { type: "acao", text: `Deixou o ${label.toLowerCase()} esperando no canto, para a hora certa.` },
        ],
        "Praça do Cemitério",
        spot.spot,
        now,
      );
      const clock = ghostClockOf(state.bornAt, now);
      // Agradecimento é resposta a uma ação da Guardiã: sempre enviado,
      // fora da conta das mensagens espontâneas do dia. E Mortuário só
      // se escreve na mesa do quarto: ele vai até lá agradecer.
      // Exceção (Rafa, 23/12/2026): com pedido de permissão pendente,
      // ele não manda nada no Mortuário até o Sim/Não — o objeto chega
      // do mesmo jeito, o agradecimento é que espera a resposta.
      const permissaoPendenteProvide = await db
        .select({ id: schema.scenes.id })
        .from(schema.scenes)
        .where(eq(schema.scenes.status, "pedido_pendente"))
        .limit(1);
      if (permissaoPendenteProvide.length === 0) {
        // Agradecimento também é escrita no Mortuário (Rafa,
        // 24/12/2026): só entra com ele sentado na mesa do quarto;
        // se a ida é impossível agora, o objeto chega do mesmo
        // jeito e o agradecimento não nasce de outro lugar.
        const chegouNaMesaAgradecimento = await irParaMesaEscrever(ctx, state, now);
        if (chegouNaMesaAgradecimento) {
          await db.insert(schema.messages).values({
            sender: "fantasminha",
            kind: "agradecimento",
            espontanea: 0,
            text: genderize(
              `Guardiã, apareceu um ${label.toLowerCase()} aqui no meu canto! Obrigado. Vou usar quando eu quiser, tá?`,
              state.genero,
              state.guardiaoTitulo,
            ),
            ghostDay: clock.day,
            ghostClock: clock.clock,
            createdAt: now,
          });
        }
      }
      ctx.invalidateQueries();
      return { ok: true, aviso: null, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  concederObjetoPedido: defineAction({
    description:
      "A Guardiã concede, com um clique, 1 das 3 opções do pedido de objeto em aberto do Fantasminha (pedido de objeto por cliques: quando ele pede um objeto, o sistema gera 3 opções aleatórias entre os objetos da coleção que ele ainda não descobriu nesta run, menos a sineta de ouro da capela, que nunca entra no sorteio; ele pede no máximo 1 objeto por dia dele, com 30% de chance no dia, e para de pedir quando faltam só 3 objetos a descobrir; pedido antigo sem opções é reparado na leitura, com sorteio novo). O objeto clicado entra como presente da Guardiã e passa a ser dele, com agradecimento no Mortuário — salvo se houver pedido de permissão pendente, quando ele não manda nada até o Sim/Não. Sem pedido em aberto, ou com objeto fora do sorteio, nada acontece.",
    request: z.object({ kind: z.string().trim().min(1).max(60) }),
    response: z.object({ ok: z.boolean(), aviso: z.string().nullable(), world: worldResponse }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      if (state.desmaiadoEm != null) {
        return {
          ok: false,
          aviso: `${state.nome ?? "Fantasminha"} desmaiou por falta de cuidados e não levanta mais nesta vida.`,
          world: await loadWorld(ctx, Date.now()),
        };
      }
      const opcoes = pedidoObjetosDoEstado(state);
      const escolhida = opcoes?.find((o) => o.kind === args.kind);
      if (!opcoes || !escolhida) {
        return {
          ok: false,
          aviso: "Esse objeto não está entre os 3 do pedido dele.",
          world: await loadWorld(ctx, Date.now()),
        };
      }
      const db = ctx.db<typeof schema>();
      const objetosAgora = await db.select().from(schema.worldObjects);
      if (objetosAgora.some((o) => o.kind === escolhida.kind)) {
        // Ele conseguiu esse objeto por outro caminho enquanto o
        // pedido esperava: o pedido se fecha do mesmo jeito.
        await limparPedidoObjetos(ctx, state);
        ctx.invalidateQueries();
        return {
          ok: true,
          aviso: "Ele já conseguiu esse objeto por outro caminho — o pedido se fechou.",
          world: await loadWorld(ctx, Date.now()),
        };
      }
      const presente = await receberPresenteDaGuardia(
        ctx,
        state,
        escolhida.label,
        null,
        now,
      );
      if (!presente) {
        return {
          ok: false,
          aviso: "Ele não conseguiu receber esse objeto agora.",
          world: await loadWorld(ctx, Date.now()),
        };
      }
      await limparPedidoObjetos(ctx, state);
      // Agradecimento no Mortuário, no mesmo molde do prover — salvo
      // com permissão pendente: aí ele não manda nada até o Sim/Não.
      const permissaoPendente = await db
        .select({ id: schema.scenes.id })
        .from(schema.scenes)
        .where(eq(schema.scenes.status, "pedido_pendente"))
        .limit(1);
      if (permissaoPendente.length === 0) {
        const clock = ghostClockOf(state.bornAt, now);
        // Agradecimento também é escrita no Mortuário (Rafa,
        // 24/12/2026): só entra com ele sentado na mesa do quarto.
        const chegouNaMesaConcessao = await irParaMesaEscrever(ctx, state, now);
        if (chegouNaMesaConcessao) {
          await db.insert(schema.messages).values({
            sender: "fantasminha",
            kind: "agradecimento",
            espontanea: 0,
            text: genderize(
              `Guardiã, você me deu ${escolhida.label.toLowerCase()}! Era uma das coisas que eu queria. Obrigado, tá? Vou cuidar com carinho.`,
              state.genero,
              state.guardiaoTitulo,
            ),
            ghostDay: clock.day,
            ghostClock: clock.clock,
            createdAt: now,
          });
        }
      }
      ctx.invalidateQueries();
      return { ok: true, aviso: null, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  negarObjetoPedido: defineAction({
    description:
      "A Guardiã escolhe NÃO conceder nada no pedido de objeto em aberto do Fantasminha (opção a mais do pedido por cliques, pedida pela Rafa em 26/12/2026): nenhum dos 3 objetos sorteados é dado, nenhum objeto entra na run e o pedido se encerra pelo mesmo marcador de fechamento da concessão (limparPedidoObjetos) — ele pode voltar a pedir outro dia, na regra normal de no máximo 1 pedido por dia dele. Sem pedido em aberto, nada acontece.",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), aviso: z.string().nullable(), world: worldResponse }),
    async handler(ctx) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      if (state.desmaiadoEm != null) {
        return {
          ok: false,
          aviso: `${state.nome ?? "Fantasminha"} desmaiou por falta de cuidados e não levanta mais nesta vida.`,
          world: await loadWorld(ctx, Date.now()),
        };
      }
      const opcoes = pedidoObjetosDoEstado(state);
      if (!opcoes) {
        return {
          ok: false,
          aviso: "Ele não tem pedido de objeto em aberto agora.",
          world: await loadWorld(ctx, Date.now()),
        };
      }
      await limparPedidoObjetos(ctx, state);
      ctx.invalidateQueries();
      return { ok: true, aviso: null, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  decidePermission: defineAction({
    description:
      "O Guardião/A Guardiã responde Sim ou Não, com um clique, à permissão que ele pediu para conhecer um lugar novo (caverna, capela, A Floresta, Salão Grande, A Praia, A Rua, O Rio, O Cais ou a Cidade; cemitério e casinha já são dele e não precisam de permissão). Enquanto o pedido espera resposta, ele não manda mais nada no Mortuário. Concedida, ele pode ir e voltar quando quiser; negada, ele não entra e o cartão fica só com o Sim aguardando, para ela conceder quando mudar de ideia.",
    request: z.object({ sceneId: z.enum(["caverna", "capela", "floresta", "salao", "praia", "rua", "rio", "cais", "cidade"]), allow: z.boolean() }),
    response: z.object({ ok: z.boolean(), aviso: z.string().nullable(), world: worldResponse }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await decideScenePermission(ctx, args.sceneId, args.allow, Date.now());
      ctx.invalidateQueries();
      return { ok: result.ok, aviso: result.aviso, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  goToPlace: defineAction({
    description:
      "A aba Lugares comanda para onde o fantasminha vai: selecionar um lugar já desbloqueado/conhecido (Praça do Cemitério, Casa Assombrada, Caverna de Cristais, Capela Abandonada, A Floresta, Salão Grande, A Praia, A Rua, O Rio, O Cais ou A Cidade, conforme o que ele já pode acessar) faz ele parar o que está fazendo — inclusive dormir — e ir para lá na hora, carregando o que está nas mãos e na mochila. A ordem NÃO segura ele no lugar mandado: ele vai, e a vida dele segue livre em seguida (vontade própria, projeto, familiar e escrita podem tirar ele de lá, que nem em qualquer cenário). Vale o teto de exploração só para ele parado: ficou 1 minuto real no mesmo cenário só vagando, sem atividade engajada, ele troca sozinho para outro lugar liberado (o do familiar esperando conversa, o do objeto que uma dica apontou ou o menos visitado); ocupado de verdade (lazer, pensando, projeto, escrita), ele fica o tempo da atividade, sem corte. Lugar ainda não desbloqueado: ele não vai.",
    request: z.object({
      sceneId: z.enum(["cemiterio", "casinha", "caverna", "capela", "floresta", "salao", "praia", "rua", "rio", "cais", "cidade"]),
    }),
    response: z.object({
      ok: z.boolean(),
      aviso: z.string().nullable(),
      entered: z.boolean(),
      jaEsta: z.boolean(),
      world: worldResponse,
    }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await commandGoToPlace(ctx, args.sceneId, Date.now());
      ctx.invalidateQueries();
      return {
        ok: result.ok,
        aviso: result.aviso,
        entered: result.entered,
        jaEsta: result.jaEsta,
        world: await loadWorld(ctx, Date.now()),
      };
    },
  }),

  cuidarNecessidade: defineAction({
    description:
      "Item interativo para o Guardião/A Guardiã: clicar na geladeira (fome), na privada (banheiro), na banheira (banho), na lareira (conforto — a antiga necessidade 'lazer', renomeada pela Guardiã, com ícone de foguinho; na lareira ele estica as mãozinhas para o fogo, fecha os olhos e sorri) ou na cama (sono) — na cena da Casa Assombrada ou na barrinha — manda o Fantasminha parar o que está fazendo, ir para a casinha e resolver aquela necessidade agora: ele anda até o objeto e a barrinha só enche na área do objeto — no caminho ela continua caindo —, com a interação de no máximo 3 segundos já na área, subindo inteira até 100 — menos a cama, porque o sono sobe de 0 a 100 em 4h dele dormindo e, acordado, cai no mesmo ritmo da fome. Ele é dependente e NÃO se cuida sozinho: sem clique a barrinha só cai, e a 20% ele trava com o popup Preciso me cuidar, sem conseguir fazer mais nada até a Guardiã mandar cuidar, sofrendo os efeitos da barrinha baixa até lá (fome irrita e dispersa, sono pesa a cabeça e confunde história e dica, banho baixo afasta familiar, banheiro agonia, conforto baixo entristece e tira a vontade de explorar). Barrinha cheia não repete; qualquer objeto clicado com ele travado é acatado na hora, mesmo com outra necessidade também no limite (as outras continuam descendo enquanto ele cuida desta). Se todas as necessidades chegarem a 0%, ele desmaia no chão e não levanta mais nesta vida.",
    request: z.object({
      necessidade: z.enum(["fome", "banheiro", "banho", "lazer", "sono"]),
    }),
    response: z.object({
      ok: z.boolean(),
      aviso: z.string().nullable(),
      world: worldResponse,
    }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await commandCareNeed(ctx, args.necessidade, Date.now());
      ctx.invalidateQueries();
      return { ...result, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  responderNavy: defineAction({
    description:
      "Responde a conta simples de soma ou subtração que a Navy, a fada Guardiã da Caverna de Cristais, fez no popup ao barrar a primeira entrada dele na caverna. Errando, ela expulsa o Fantasminha de volta à tela anterior e ele pode tentar de novo depois, com uma conta nova; acertando, a entrada na caverna fica livre para sempre nesta vida e ela passa a tratá-lo de forma energética, carismática e sorridente.",
    request: z.object({
      resposta: z.number().int().min(-100).max(100),
    }),
    response: z.object({
      ok: z.boolean(),
      acertou: z.boolean().nullable(),
      fala: z.string().nullable(),
      aviso: z.string().nullable(),
      world: worldResponse,
    }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await responderDesafioNavy(ctx, args.resposta, Date.now());
      ctx.invalidateQueries();
      return { ...result, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  prepararTesteCapela: defineAction({
    description:
      "Atalho de teste pedido pela Rafa nesta run: deixa o Fantasminha dentro da Capela Abandonada, com O Bode, A Senhora e A Criança já incorporados ao cenário, para ela ver como ficaram. Numa Nova alma, a Capela volta a exigir descoberta e permissão.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      aviso: z.string().nullable(),
      entered: z.boolean(),
      jaEsta: z.boolean(),
      world: worldResponse,
    }),
    async handler(ctx) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await prepararTesteCapela(ctx, Date.now());
      ctx.invalidateQueries();
      return {
        ok: result.ok,
        aviso: result.aviso,
        entered: result.entered,
        jaEsta: result.jaEsta,
        world: await loadWorld(ctx, Date.now()),
      };
    },
  }),

  habilitarTodosLugaresENpcs: defineAction({
    description:
      "Pedido da Rafa nesta run (24/12/2026, repetido em 25/12/2026 para os 5 novos): habilita no Fantasminha atual todos os lugares e NPCs já criados — os 11 cenários liberados de uma vez (inclusive o pedido pendente da Praia, concedido, e Rua, Rio, Cais e Cidade, descobertos e liberados) e os 25 familiares aprovados incorporados aos cenários deles, cada um com pelo menos 2 interações registradas com ele, geradas pela máquina de diálogo de verdade (dica coerente com a verdade única na primeira conversa; coringas sem dica, como sempre). Nenhum NPC novo é criado: só entram os que ela já aprovou — inclusive Pantera Preta, Homem Rico, O Malandro, O Pirata e A Malandra, que tinham definição completa mas ainda não tinham aparecido nesta run. Vale só para esta vida: numa Nova alma, lugares e familiares voltam a exigir descoberta, permissão e o ritmo de 1 novo por dia.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      aviso: z.string().nullable(),
      lugaresLiberados: z.number(),
      familiaresHabilitados: z.number(),
      encontrosCriados: z.number(),
      familiaresComDuasOuMais: z.number(),
      world: worldResponse,
    }),
    async handler(ctx) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await habilitarTodosLugaresENpcs(ctx, Date.now());
      ctx.invalidateQueries();
      return { ...result, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  descobrirObjetoNovoParaTeste: defineAction({
    description:
      "Teste pedido pela Rafa (25/12/2026): um item novo entra na Coleção da run atual, descoberto agora pelo caminho de verdade do achado (dica de familiar de outro lugar registrada, descoberta registrada com o texto do objeto e a função dele nesta vida, objeto no chão no spot dele) — a linha nova nasce depois do marcador de leitura da aba Objetos, então a célula entra marcada como nova, com fundo verde, para ela validar a regra do fundo verde que volta ao roxo quando ela visualiza o item. Um objeto por chamada, na ordem da fila de dicas, sem a sineta de ouro; sem objeto por descobrir, nada muda.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      aviso: z.string().nullable(),
      kind: z.string().nullable(),
      label: z.string().nullable(),
      world: worldResponse,
    }),
    async handler(ctx) {
      // Sem exigir o tempo andando: o teste só registra a
      // descoberta e o objeto — vale com o tempo pausado também,
      // e o item novo está lá quando ela retomar.
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await descobrirObjetoNovoParaTeste(ctx, Date.now());
      ctx.invalidateQueries();
      return { ...result, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  destravarTesteCapela: defineAction({
    description:
      "Encerra o modo de teste da Capela Abandonada: o Fantasminha volta a viver a rotina normal e pode sair da capela quando quiser.",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), world: worldResponse }),
    async handler(ctx) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const ok = await destravarTesteCapela(ctx);
      ctx.invalidateQueries();
      return { ok, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  forcarDescobertaNome: defineAction({
    description:
      "Teste pedido pela Rafa: força a CONCLUSÃO do nome dele agora, a partir das dicas de nome já recebidas — sem atalho de descoberta (regra revisada em 24/12/2026): a conclusão fica pendente e ele apresenta o chute ao próximo familiar com quem conversar; só com o 'acertou' explícito do NPC o nome descobre, pelo caminho normal (fragmento, pensamento, Diário, marco, anúncio). Sem dica de nome, não conclui. Se já descobriu, não duplica nada.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      nome: z.string().nullable(),
      aviso: z.string().nullable(),
      world: worldResponse,
    }),
    async handler(ctx) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await forcarDescobertaDoNome(ctx, Date.now());
      ctx.invalidateQueries();
      return { ...result, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  forcarDescobertaAnoMorte: defineAction({
    description:
      "Teste pedido pela Rafa: dadas as dicas que ele já recebeu sobre o ano em que morreu, ele CONCLUI esse campo agora — conclusão coerente com todas as dicas, sem nenhuma desmentir outra (regra base). Sem atalho de descoberta (regra revisada em 24/12/2026): a conclusão fica pendente e ele apresenta o chute ao próximo familiar; só com o 'acertou' explícito do NPC o ano descobre, pelo caminho normal. Sem dica nenhuma do ano, não conclui. Se já descobriu, não duplica nada.",
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      ano: z.string().nullable(),
      aviso: z.string().nullable(),
      world: worldResponse,
    }),
    async handler(ctx) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      await advanceWorld(ctx, now);
      const result = await forcarDescobertaDoAnoMorte(ctx, Date.now());
      ctx.invalidateQueries();
      return { ...result, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  advanceLife: defineAction({
    description:
      "Avanço autônomo agendado (um dia inteiro dele = 6 minutos reais temporariamente, 1 hora dele a cada 15 segundos nossos, só com o jogo aberto): decai as necessidades e move os impulsos internos pelo tempo decorrido, registra decisões guiadas por vontade própria, planos dele, descobertas, pensamentos e eventuais mensagens no mortuário, sem enviar notificações.",
    request: z.object({}),
    response: z.object({
      dia: z.number(),
      relogio: z.string(),
      atividade: z.string(),
      cenario: z.string(),
      novasMensagens: z.number(),
      diasPassados: z.number(),
    }),
    async handler(ctx) {
      const now = Date.now();
      // Ele só acorda quando a Guardiã abre o mundinho pela primeira vez;
      // o avanço agendado não o faz nascer antes disso.
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
      if (!existing) {
        return { dia: 0, relogio: "--:--", atividade: "Ainda não acordou", cenario: "—", novasMensagens: 0, diasPassados: 0 };
      }
      const { state, newMessages, daysPassed } = await advanceWorld(ctx, now);
      // Pausado (inclusive a vida nova aguardando os adjetivos, que
      // nasce pausada sozinha), o relógio reportado é o do instante
      // da pausa — nunca o instante real, senão parece que o tempo
      // correu com o jogo congelado (Rafa, 24/12/2026).
      const clock = ghostClockOf(state.bornAt, state.tempoPausadoEm ?? now);
      ctx.invalidateQueries();
      return {
        dia: clock.day,
        relogio: clock.clock,
        atividade: activityLabel(state.activity, state.currentSceneId),
        cenario: sceneDef(state.currentSceneId).nome,
        novasMensagens: newMessages,
        diasPassados: daysPassed,
      };
    },
  }),

  skipSleep: defineAction({
    description:
      "Pula o sono dele: avança a simulação até ele acordar de verdade (relógio dele, necessidades, sonhos, mantinha e despertar acontecem normalmente), sem esperar na tela — inclusive dormindo na cama da Casa Assombrada, onde ele sempre dorme. Só tem efeito enquanto ele está dormindo.",
    request: z.object({}),
    response: worldResponse,
    async handler(ctx): Promise<WorldResponse> {
      await garantirTempoAndando(ctx);
      await skipSleep(ctx, Date.now());
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  react: defineAction({
    description:
      "O Guardião/A Guardiã reage uma única vez, para sempre, a um balão dele — um bloco de Pensamentos, uma entrada do Livro do Fantasma ou uma mensagem dele no Mortuário — com 🖤, 👍, 👎, 😭, 🤣 ou 👻. A reação fica salva no servidor e fixa no balão, sem trocar nem remover; balão já reagido devolve ok=false com a reação existente e nada muda. A animação de resposta dele toca na cena (se ele estiver dormindo, fica pendente até acordar). A reação também ensina: 🖤👍🤣 elevam a felicidade e a vontade de repetir aquilo, 👎 desencoraja, 😭 e 👻 são neutros para o aprendizado.",
    request: z.object({
      targetType: z.enum(["pensamento", "historia", "mortuario"]),
      targetKey: z.string().trim().min(1).max(200),
      emoji: z.enum(["🖤", "👍", "👎", "😭", "🤣", "👻"]),
    }),
    response: z.object({
      ok: z.boolean(),
      emoji: z.enum(["🖤", "👍", "👎", "😭", "🤣", "👻"]).nullable(),
      world: worldResponse,
    }),
    async handler(ctx, args) {
      await garantirTempoAndando(ctx);
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      // Desmaiado: nada interativo, só observar — reação nenhuma entra.
      if (state.desmaiadoEm != null) {
        return { ok: false, emoji: null, world: await loadWorld(ctx, Date.now()) };
      }
      const db = ctx.db<typeof schema>();
      // O alvo precisa existir de verdade: história pelo id, pensamento pelo
      // flow_id do bloco (ou "legado-<id>" nos registros antigos).
      let targetExists = false;
      if (args.targetType === "mortuario") {
        // Reação também no Mortuário (Rafa, 23/12/2026): só nas
        // mensagens dele, pelo id da mensagem.
        const messageId = Number(args.targetKey);
        if (Number.isInteger(messageId) && messageId > 0) {
          const [message] = await db
            .select({ id: schema.messages.id })
            .from(schema.messages)
            .where(and(
              eq(schema.messages.id, messageId),
              eq(schema.messages.sender, "fantasminha"),
            ));
          targetExists = message != null;
        }
      } else if (args.targetType === "historia") {
        const storyId = Number(args.targetKey);
        if (Number.isInteger(storyId) && storyId > 0) {
          const [story] = await db
            .select({ id: schema.ghostStories.id })
            .from(schema.ghostStories)
            .where(eq(schema.ghostStories.id, storyId));
          targetExists = story != null;
        }
      } else if (args.targetKey.startsWith("legado-")) {
        const thoughtId = Number(args.targetKey.slice("legado-".length));
        if (Number.isInteger(thoughtId) && thoughtId > 0) {
          const [thought] = await db
            .select({ id: schema.thoughts.id })
            .from(schema.thoughts)
            .where(eq(schema.thoughts.id, thoughtId));
          targetExists = thought != null;
        }
      } else {
        const [thought] = await db
          .select({ id: schema.thoughts.id })
          .from(schema.thoughts)
          .where(eq(schema.thoughts.flowId, args.targetKey))
          .limit(1);
        targetExists = thought != null;
      }
      if (!targetExists) {
        return { ok: false, emoji: null, world: await loadWorld(ctx, Date.now()) };
      }
      const [existing] = await db
        .select()
        .from(schema.ghostReactions)
        .where(
          and(
            eq(schema.ghostReactions.targetType, args.targetType),
            eq(schema.ghostReactions.targetKey, args.targetKey),
          ),
        );
      if (existing) {
        // Uma vez por balão, para sempre: nada de trocar ou reagir de novo.
        return { ok: false, emoji: existing.emoji, world: await loadWorld(ctx, Date.now()) };
      }
      let insertedReaction: typeof schema.ghostReactions.$inferSelect | undefined;
      try {
        const [inserted] = await db
          .insert(schema.ghostReactions)
          .values({
            targetType: args.targetType,
            targetKey: args.targetKey,
            emoji: args.emoji,
            createdAt: now,
            animadaEm: null,
            aprendidaEm: null,
          })
          .returning();
        insertedReaction = inserted;
      } catch {
        // Corrida com outra reação no mesmo balão: o índice único
        // garante que só a primeira fica; devolve a que ficou.
        const [winner] = await db
          .select()
          .from(schema.ghostReactions)
          .where(
            and(
              eq(schema.ghostReactions.targetType, args.targetType),
              eq(schema.ghostReactions.targetKey, args.targetKey),
            ),
          );
        return {
          ok: false,
          emoji: winner?.emoji ?? null,
          world: await loadWorld(ctx, Date.now()),
        };
      }
      // A reação também ensina: 🖤👍🤣 encorajam (felicidade sobe, vontade
      // de repetir aquilo cresce), 👎 desencoraja; 😭 e 👻 são neutros
      // para o aprendizado — só a animação responde.
      if (insertedReaction) {
        await applyReactionFeedback(ctx, state, insertedReaction, now);
      }
      ctx.invalidateQueries();
      return { ok: true, emoji: args.emoji, world: await loadWorld(ctx, Date.now()) };
    },
  }),

  markReactionAnimated: defineAction({
    description:
      "Marca que a animação de resposta de uma reação já tocou na cena, para ela não repetir ao recarregar; a reação em si continua perpétua no balão.",
    request: z.object({ reactionId: z.number().int().positive() }),
    response: worldResponse,
    async handler(ctx, args): Promise<WorldResponse> {
      const now = Date.now();
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.ghostReactions)
        .set({ animadaEm: now })
        .where(
          and(eq(schema.ghostReactions.id, args.reactionId), isNull(schema.ghostReactions.animadaEm)),
        );
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  markMilestoneCelebrated: defineAction({
    description:
      "Marca que a comemoração de um Marco da alma (pulo com brilho na cena) já tocou, para ela não repetir ao recarregar; o marco continua na linha do tempo da Identidade para sempre.",
    request: z.object({ milestoneId: z.number().int().positive() }),
    response: worldResponse,
    async handler(ctx, args): Promise<WorldResponse> {
      const now = Date.now();
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.ghostMilestones)
        .set({ celebradoEm: now })
        .where(
          and(
            eq(schema.ghostMilestones.id, args.milestoneId),
            isNull(schema.ghostMilestones.celebradoEm),
          ),
        );
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  submitAdjetivos: defineAction({
    description:
      "Começa a vida nova com os 3 adjetivos da caixa inicial e, na primeira jogada, a escolha de como ele chama quem cuida dele — O Guardião ou A Guardiã —, perpétua para todas as runs e nunca apagada por Nova alma. Os adjetivos são a personalidade dele — definem quem ele é nesta vida, sem base fixa por baixo deles — e influenciam comportamento, pensamentos e decisões. Cada palavra é conferida: palavra que não existe ou que não é adjetivo é recusada com aviso, sem começar a vida. Só vale numa vida nova aguardando a caixa (Nova alma ou primeira vez). A vida nova nasce com o tempo pausado sozinho enquanto a Guardiã decide os adjetivos; este clique em começar é o que despausa: o Dia 1 começa sempre às 3h da manhã do relógio dele e o tempo anda a partir daqui.",
    request: z.object({
      adjetivo1: z
        .string()
        .trim()
        .min(1, "Preencha os 3 adjetivos para a vida dele começar.")
        .max(30)
        .regex(/^[\p{L}][\p{L}\s'-]*$/u, "Use só letras (acentos pode!) em cada adjetivo."),
      adjetivo2: z
        .string()
        .trim()
        .min(1, "Preencha os 3 adjetivos para a vida dele começar.")
        .max(30)
        .regex(/^[\p{L}][\p{L}\s'-]*$/u, "Use só letras (acentos pode!) em cada adjetivo."),
      adjetivo3: z
        .string()
        .trim()
        .min(1, "Preencha os 3 adjetivos para a vida dele começar.")
        .max(30)
        .regex(/^[\p{L}][\p{L}\s'-]*$/u, "Use só letras (acentos pode!) em cada adjetivo."),
      // Só na primeira jogada: depois de escolhido, nunca muda.
      guardiaoTitulo: z.enum(["guardiao", "guardia"]).optional(),
    }),
    response: submitAdjetivosResponse,
    async handler(ctx, args): Promise<SubmitAdjetivosResponse> {
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      if (state.aguardandoAdjetivos) {
        // Tratamento dos adjetivos (Rafa, 23/12/2026): palavra que
        // não existe ou que não é adjetivo não entra — a vida não
        // começa, nada é gravado (nem a escolha de Guardião/Guardiã)
        // e o popup mostra o aviso com a palavra recusada.
        const palavras = [
          args.adjetivo1.trim(),
          args.adjetivo2.trim(),
          args.adjetivo3.trim(),
        ];
        let conferencia: {
          resultados: Array<{
            palavra: string;
            valido: boolean;
            problema: "ok" | "inexistente" | "nao_adjetivo" | "grafia";
            sugestao: string | null;
          }>;
        };
        try {
          conferencia = await ctx.inference.complete(
            [
              "Avalie cada palavra ou expressão abaixo, em português brasileiro, como possível adjetivo de personalidade de uma pessoa (jeito de ser: sonhador, teimoso, carinhosa, sarcástico, atrapalhada, bem-humorado).",
              "valido = true somente se a palavra existe em português brasileiro, com a grafia correta, e é adjetivo (ou locução adjetiva) que pode descrever uma pessoa. Forma feminina ou masculina vale.",
              "valido = false se for substantivo (mesa, pedra), verbo (correr, pensar), advérbio (rapidamente, muito), nome próprio, palavra inventada ou inexistente (xablau), ou erro de grafia (sonhadr). problema: \"inexistente\" para palavra que não existe, \"nao_adjetivo\" para palavra que existe mas não é adjetivo, \"grafia\" para erro de escrita de um adjetivo reconhecível, \"ok\" quando valido.",
              "sugestao: quando houver um adjetivo próximo e óbvio (principalmente em erro de grafia), indique esse adjetivo; senão, null. Não aceite palavra só porque soa bonita ou engraçada.",
              `Palavras, nesta ordem: ${palavras.map((p, i) => `${i + 1}. \"${p}\"`).join("; ")}. Devolva um resultado para cada uma, na mesma ordem, repetindo a palavra como foi escrita.`,
            ].join("\n"),
            {
              schema: z.object({
                resultados: z
                  .array(
                    z.object({
                      palavra: z.string(),
                      valido: z.boolean(),
                      problema: z.enum([
                        "ok",
                        "inexistente",
                        "nao_adjetivo",
                        "grafia",
                      ]),
                      sugestao: z.string().nullable(),
                    }),
                  )
                  .length(3),
              }),
            },
          );
        } catch {
          return {
            ok: false,
            aviso: "Não consegui conferir os adjetivos agora. Tenta de novo em instantes?",
            invalidos: [],
            world: await loadWorld(ctx, Date.now()),
          };
        }
        const recusados = conferencia.resultados
          .map((r, i) => ({ ...r, indice: i, palavra: palavras[i] ?? r.palavra }))
          .filter((r) => !r.valido);
        if (recusados.length > 0) {
          // Feedback do erro (Rafa, 23/12/2026): nada de mensagem
          // genérica — cada campo recusado volta com índice e motivo,
          // e a interface circula em vermelho o que não é adjetivo,
          // com o "Adjetivo inválido" grudado no campo certo.
          const invalidos = recusados.map((r) => {
            const motivo =
              r.problema === "inexistente"
                ? `“${r.palavra}” não parece ser uma palavra que existe`
                : r.problema === "grafia"
                  ? `“${r.palavra}” parece escrito errado`
                  : `“${r.palavra}” não é adjetivo`;
            return {
              indice: r.indice,
              palavra: r.palavra,
              mensagem: r.sugestao
                ? `Adjetivo inválido: ${motivo}. Você quis dizer “${r.sugestao}”?`
                : `Adjetivo inválido: ${motivo}.`,
            };
          });
          return {
            ok: false,
            aviso:
              invalidos.length === 1
                ? "O que está circulado em vermelho não é adjetivo. Troca por um adjetivo de verdade, que descreve um jeito de ser — ex.: sonhador, teimoso, carinhoso."
                : "O que está circulado em vermelho não é adjetivo. Troca essas palavras por adjetivos de verdade, que descrevem um jeito de ser — ex.: sonhador, teimoso, carinhoso.",
            invalidos,
            world: await loadWorld(ctx, Date.now()),
          };
        }
        const tituloAtual = await ensureGuardianProfile(ctx, state);
        if (!tituloAtual) {
          if (!args.guardiaoTitulo) {
            return {
              ok: false,
              aviso: "Escolha como ele vai te chamar: O Guardião ou A Guardiã.",
              invalidos: [],
              world: await loadWorld(ctx, Date.now()),
            };
          }
          await chooseGuardianTitle(ctx, state, args.guardiaoTitulo, now);
        }
        await beginLife(
          ctx,
          state,
          [args.adjetivo1.trim(), args.adjetivo2.trim(), args.adjetivo3.trim()],
          now,
        );
      }
      ctx.invalidateQueries();
      return {
        ok: true,
        aviso: null,
        invalidos: [],
        world: await loadWorld(ctx, Date.now()),
      };
    },
  }),

  chooseGuardianTitle: defineAction({
    description:
      "Escolha única e perpétua de como o Fantasminha chama quem cuida dele: O Guardião ou A Guardiã. Vale para todas as runs, nunca é apagada por Nova alma e não pode ser trocada depois; numa vida já em andamento sem a escolha, ela é feita uma vez sem reiniciar nada.",
    request: z.object({ titulo: z.enum(["guardiao", "guardia"]) }),
    response: worldResponse,
    async handler(ctx, args): Promise<WorldResponse> {
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      await chooseGuardianTitle(ctx, state, args.titulo, now);
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  resetWorld: defineAction({
    description:
      "Nova alma: encerra a história atual — ela fica arquivada na aba Fantasminhas com o resumo dela (transcendida, se descobriu tudo; encerrada na metade, contando só o que foi descoberto e terminando com ele indo dormir e continuando a dormir) — limpa pensamentos, diário, mortuário, histórias, identidade, objetos, reações, lugares e leitura, e começa uma vida nova na Praça do Cemitério, aguardando a caixa dos 3 adjetivos — cemitério e casinha já abertos, e a escolha perpétua de O Guardião/A Guardiã continua valendo. Funciona também com o tempo pausado: clicar em Nova alma retoma o tempo sozinho e recomeça (a vida nova nasce pausada de novo, esperando os adjetivos, e o Dia 1 dela começa sempre às 3h da manhã quando a Guardiã clicar em começar). Só chamar após confirmação no popup, e só a partir do Dia 6 do relógio dele (antes disso o botão fica desabilitado) — ou quando a história concluir, com ele descansando em paz na covinha, ou quando ele desmaiar por falta de cuidados (todas as necessidades em 0%), forçando o recomeço em qualquer dia, ou numa vida que ainda nem começou (aguardando os adjetivos).",
    request: z.object({}),
    response: worldResponse,
    async handler(ctx): Promise<WorldResponse> {
      // Nova alma com o tempo pausado (Rafa, 24/12/2026): pausado não
      // pode travar o recomeço — clicar em Nova alma retoma o tempo
      // sozinho (deslocando os instantes pela pausa, como no botão
      // Retomar) e o jogo começa de novo. A vida nova já nasce
      // pausada outra vez, esperando a caixa dos 3 adjetivos.
      // O portão do Dia 6 é conferido ANTES de despausar, com o
      // relógio lido no instante da pausa: Nova alma recusada não
      // despausa o jogo como efeito colateral.
      const db = ctx.db<typeof schema>();
      const [antes] = await db
        .select({
          bornAt: schema.ghostState.bornAt,
          tempoPausadoEm: schema.ghostState.tempoPausadoEm,
          finalEstado: schema.ghostState.finalEstado,
          desmaiadoEm: schema.ghostState.desmaiadoEm,
          aguardandoAdjetivos: schema.ghostState.aguardandoAdjetivos,
        })
        .from(schema.ghostState)
        .where(eq(schema.ghostState.id, 1));
      if (antes) {
        const instanteEfetivo = antes.tempoPausadoEm ?? Date.now();
        if (
          ghostClockOf(antes.bornAt, instanteEfetivo).day < 6 &&
          antes.finalEstado !== "concluido" &&
          antes.desmaiadoEm == null &&
          !antes.aguardandoAdjetivos
        ) {
          throw new Error("Nova alma libera a partir do Dia 6.");
        }
      }
      if (antes?.tempoPausadoEm != null) {
        await alternarPausaTempo(ctx, false, Date.now());
      }
      const now = Date.now();
      await advanceWorld(ctx, now);
      await resetWorld(ctx, now);
      ctx.invalidateQueries();
      return loadWorld(ctx, Date.now());
    },
  }),

  listarBancoConteudo: defineAction({
    description:
      "Mostra o banco inativo de respostas e histórias: as runs guardadas (últimas 20; na 21ª a 1ª sai), quantas conversas, respostas e histórias cada uma tem e as entradas mais recentes. O banco só é alimentado — nada no jogo lê dele ainda; é a memória para o motor próprio futuro.",
    request: z.object({
      limite: z.number().int().min(1).max(200).optional(),
    }),
    response: z.object({
      maxRuns: z.number(),
      runs: z.array(z.object({
        runKey: z.string(),
        nome: z.string().nullable(),
        ativa: z.boolean(),
        conversas: z.number(),
        respostas: z.number(),
        historias: z.number(),
        total: z.number(),
      })),
      entradas: z.array(z.object({
        id: z.number(),
        runKey: z.string(),
        tipo: z.enum(["conversa", "resposta", "historia"]),
        autor: z.string(),
        texto: z.string(),
        fonte: z.string(),
        ghostDay: z.number().nullable(),
        createdAt: z.number(),
      })),
    }),
    async handler(ctx, args) {
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      if (!state.aguardandoAdjetivos) {
        await sincronizarBanco(ctx, state, now);
      }
      const db = ctx.db<typeof schema>();
      const runs = await db
        .select()
        .from(schema.bancoRuns)
        .orderBy(desc(schema.bancoRuns.id));
      const conteudo = await db
        .select()
        .from(schema.bancoConteudo)
        .orderBy(desc(schema.bancoConteudo.id));
      return {
        maxRuns: BANCO_MAX_RUNS,
        runs: runs.map((run) => {
          const daRun = conteudo.filter((e) => e.runKey === run.runKey);
          return {
            runKey: run.runKey,
            nome: run.nome,
            ativa: run.ativa === 1,
            conversas: daRun.filter((e) => e.tipo === "conversa").length,
            respostas: daRun.filter((e) => e.tipo === "resposta").length,
            historias: daRun.filter((e) => e.tipo === "historia").length,
            total: daRun.length,
          };
        }),
        entradas: conteudo.slice(0, args.limite ?? 50).map((e) => ({
          id: e.id,
          runKey: e.runKey,
          tipo: e.tipo,
          autor: e.autor,
          texto: e.texto,
          fonte: e.fonte,
          ghostDay: e.ghostDay,
          createdAt: e.createdAt,
        })),
      };
    },
  }),

  registrarConversaNoBanco: defineAction({
    description:
      "Alimenta o banco inativo de respostas e histórias com uma conversa, resposta ou história de fora do jogo (por exemplo, as simulações e conversas da Rafa com a Lua), guardada na run atual. O banco continua inativo: nada no jogo lê dele ainda.",
    request: z.object({
      tipo: z.enum(["conversa", "resposta", "historia"]),
      autor: z.string().trim().min(1).max(120),
      texto: z.string().trim().min(1).max(20000),
    }),
    response: z.object({
      ok: z.boolean(),
      runKey: z.string(),
      totalNaRun: z.number(),
    }),
    async handler(ctx, args) {
      const now = Date.now();
      const { state } = await advanceWorld(ctx, now);
      const run = await bancoRunAtiva(ctx, state, now);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.bancoConteudo).values({
        runKey: run.runKey,
        tipo: args.tipo,
        autor: args.autor,
        texto: args.texto,
        fonte: "conversa-externa",
        fonteId: `externa-${now}-${Math.random().toString(36).slice(2, 10)}`,
        ghostDay: ghostClockOf(state.bornAt, now).day,
        createdAt: now,
      });
      const daRun = await db
        .select()
        .from(schema.bancoConteudo)
        .where(eq(schema.bancoConteudo.runKey, run.runKey));
      return { ok: true, runKey: run.runKey, totalNaRun: daRun.length };
    },
  }),
} satisfies ActionsModule;
