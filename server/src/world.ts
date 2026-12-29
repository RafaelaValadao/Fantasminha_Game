// Motor do mundinho do fantasminha.
//
// Relógio: 1 dia dele = 6 minutos reais TEMPORARIAMENTE (tempo 240x;
// 1 hora dele = 15 segundos nossos; era 24 minutos até 23/12/2026,
// quando a Rafa pediu para diminuir pra 12 por enquanto) COM A INTERFACE
// ABERTA. Na primeira abertura após a mudança,
// os instantes guardados são reescalados uma única vez (ver
// aplicarNovoRelogio) para ele seguir no mesmo dia e hora.
// SEM progressão offline (Rafa, 23/12/2026): o tempo dele só anda com a
// sessão ativa (a interface busca o mundo a cada 5s). Ao fechar, o estado
// salvo é o ponto de parada; ao abrir de novo, o intervalo fechado é
// descontado do relógio (bornAt e todos os instantes andam juntos), então
// a vida continua exatamente de onde parou — sem avanço silencioso, sem
// registros gerados enquanto estava fechado, sem necessidades decaindo.
//
// Autonomia: ele escolhe o que fazer a partir das necessidades, da hora do
// dia dele e da personalidade — que é definida SÓ pelos 3 adjetivos que a
// Guardiã escolhe no começo da vida, sem base fixa por baixo deles
// (Rafa, 24/12/2026: a base gentil e motivada foi apagada). Quem guarda ele (O Guardião ou A Guardiã, escolha perpétua)
// conversa pelo mortuário, reage aos balões dele e pode prover
// coisas; o feedback dessa pessoa mexe com a felicidade e com as afinidades dele
// (encoraja ou desencoraja repetir), mas quem decide continua sendo ele.
//
// DIRETRIZ (Rafa, 22/12/2026): ele NÃO pode pedir ajuda a quem o guarda para
// descobrir os próprios dados — nada de perguntar no Mortuário qual é o
// dados de "Quem ele era (quando viveu)" (nome, idade, profissão, onde
// morava, quem ele amava, um sonho que tinha, ano em que morreu e como
// morreu), nem pedir que ela descubra por
// ele. Ele pode contar o que descobriu e compartilhar dúvida e sentimento,
// mas a descoberta é dele sozinho: fragmentos de memória, histórias que
// são lembranças, exploração, objetos, lugares e testes de nome/gênero.
// Se quem o guarda oferecer um dado pronto, ele não aceita como verdade:
// precisa confirmar sozinho, pela própria vivência. E descobrir quem ele
// era quando viveu é o MAIOR foco dele — o impulso de identidade é o mais
// forte e projetos/pensamentos giram em torno dessas perguntas com
// frequência, sem virar spam nem monotonia: ele
// continua vivendo, cuidando das necessidades e inventando histórias.
//
// REGRA IMPERATIVA DE NOME (Rafa, 23/12/2026): nenhum texto da
// interface se refere ao fantasminha como "ele"/"ela"/"dele"/"dela".
// Antes de descobrir o nome é "Fantasminha"; depois, o nome descoberto.
// Vale para rótulos, descrições (abas, Coleção, lugares, familiares),
// registros do Diário, marcos, descobertas, gostos, projetos e resumos
// de alma — e para toda adição futura. Os modelos de narrador podem ser
// escritos com "ele" só porque passam por registroComNome() antes de
// gravar/exibir; descrição estática se escreve com "Fantasminha" e passa
// por nameize() ao exibir. Pronome continua valendo para os outros
// (o Mestre, o Feiticeiro, um objeto, a Guardiã/o Guardião) e na voz
// dele em primeira pessoa (pensamentos, Mortuário, histórias), onde
// "ele" é outra pessoa. A pedra é em FORMATO de coração e a mochila roxa
// de costas se chama só "mochila" (o kind interno continua "bolsa").
//
// REGRA BASE DO GAME (Rafa, 23/12/2026): quando ele recebe uma dica e
// eventualmente responde ela, a resposta dele tem que ter coerência com
// as dicas que ele recebeu. Uma dica não pode desmentir ou anular outra.
// Na prática: a verdade única da vida nasce uma vez e fica gravada
// (ghost_state.verdade_json), sem mudar quando o relógio é deslocado;
// dica nova só é sorteada entre as que combinam com essa verdade e com
// as dicas já recebidas; e a conclusão dele cita as fontes que juntou,
// sem nenhuma desmentir a outra. Esclarecimento da Rafa: as dicas não
// precisam ter relação com todos os tópicos de "Quem ele era (quando
// viveu)" — uma dica pode, e de preferência deve, se referir a apenas
// uma das opções. Mas elas podem se correlacionar e aparecer em mais
// de um tópico. Só não podem se contradizer em ponto algum.

import type { Ctx } from "@hatch/space-sdk";
import {
  and,
  asc,
  desc,
  eq,
  getTableName,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import * as schema from "./schema";

// Relógio dele (Rafa, 23/12/2026): temporariamente 15 segundos nossos
// = 1 hora dele, então 1 dia dele = 6 minutos reais com o jogo aberto
// (era 24 minutos, depois 12; voltar pra 60_000 quando ela pedir).
const REAL_MS_PER_GHOST_HOUR = 15_000; // 1 hora dele = 15s reais (temporário, para teste)
export const REAL_MS_PER_GHOST_DAY = 24 * REAL_MS_PER_GHOST_HOUR;
const ghostMinutesToRealMs = (min: number) => (min / 60) * REAL_MS_PER_GHOST_HOUR;

export type Activity =
  | "dormindo"
  | "comendo"
  | "banheiro"
  | "banho"
  | "lazer"
  | "vagando"
  | "pensando";

export type NeedKey = "fome" | "banheiro" | "banho" | "lazer" | "sono";
export const NEED_KEYS: NeedKey[] = ["fome", "banheiro", "banho", "lazer", "sono"];

export const ACTIVITY_LABEL: Record<Activity, string> = {
  dormindo: "Dormindo na cama do quarto da Casa Assombrada",
  comendo: "Comendo amoras espectrais",
  banheiro: "Atrás do mausoléu (privacidade!)",
  banho: "Tomando banho de névoa e luar",
  lazer: "Descansando na frente dos degraus do Cruzeiro de almas",
  vagando: "Vagando entre as lápides",
  pensando: "Pensando ao lado da lápide de pensar",
};

export const PROVISION_KINDS = {
  lanchinho: { label: "Lanche espectral", activity: "comendo" as Activity, need: "fome" as NeedKey },
  cobertor: { label: "Cobertor macio", activity: "dormindo" as Activity, need: "sono" as NeedKey },
  espuminha: { label: "Espuma cheirosa", activity: "banho" as Activity, need: "banho" as NeedKey },
  brinquedo: { label: "Brinquedo novo", activity: "lazer" as Activity, need: "lazer" as NeedKey },
  livrinho: { label: "Livro de histórias", activity: "lazer" as Activity, need: "lazer" as NeedKey },
  lanterninha: { label: "Lanterna vaga-lume", activity: "vagando" as Activity, need: "lazer" as NeedKey },
} as const;
export type ProvisionKind = keyof typeof PROVISION_KINDS;

// Nomes dos itens (Rafa, 23/12/2026): nome normal, sem diminutivo —
// manta, cristal, chave, pedra, engrenagem, pena, mochila, cogumelo,
// xícara. Os kinds internos continuam os mesmos (histórico e sprites
// não mudam); o que muda é o nome que aparece. O sino vira
// "Sineta do [nome do fantasminha]" usando o nome dele quando
// descoberto (antes disso, só "Sineta").
export const OBJECT_LABELS: Record<string, string> = {
  mantinha: "Manta roxa",
  cristalzinho: "Cristal brilhante",
  chavezinha: "Chave antiga",
  pedrinha: "Pedra em formato de coração",
  engrenagem: "Engrenagem antiga",
  peninha: "Pena preta",
  bolsa: "Mochila",
  cogumelinho: "Cogumelo luminoso",
  botao: "Botão de madrepérola",
  xicara: "Xícara trincada",
  // Objetos do backlog criados a pedido da Rafa (23/12/2026), cada um
  // atribuído ao cenário que ela citou: molho de chaves no Rio,
  // caldeirão de ferro e colar de contas vermelho na Igreja (a Capela
  // Abandonada), prato e copo de barro na Floresta.
  "molho-de-chaves": "Molho de chaves",
  "caldeirao-de-ferro": "Caldeirão de ferro",
  "prato-de-barro": "Prato de barro",
  "copo-de-barro": "Copo de barro",
  "colar-de-contas": "Colar de contas vermelho",
  // Objetos aprovados pela Rafa em 23/12/2026, cada um no cenário que
  // ela confirmou (agulha e linha na Rua, lenço e leque na Cidade,
  // espelho na Praia, turíbulo no lugar do lampião da Rua).
  "sineta-de-prata": "Sineta de prata",
  "moeda-antiga": "Moeda antiga",
  "botao-de-casaco": "Botão de casaco",
  "flor-roxa-seca": "Flor roxa seca",
  "foto-borrada": "Foto borrada",
  "livro-de-receitas": "Livro de receitas",
  "agulha-e-linha-roxa": "Agulha e linha roxa",
  concha: "Concha",
  "vela-vermelha-curta": "Vela vermelha curta",
  "bilhete-queimado": "Bilhete queimado",
  "garrafa-de-areia-roxa": "Garrafa de areia roxa",
  "mapa-desenhado": "Mapa desenhado",
  "concha-fossilizada": "Concha fossilizada",
  "galho-torto": "Galho torto",
  "fruta-roxa": "Fruta roxa",
  "taca-de-vinho-cheia": "Taça de vinho cheia",
  "lenco-de-renda": "Lenço de renda",
  "chave-dourada": "Chave dourada",
  "espelho-pequeno": "Espelho pequeno",
  "leque-vermelho": "Leque vermelho",
  "guarda-chuva-preto": "Guarda-chuva preto",
  turibulo: "Turíbulo",
  "pedra-de-rio": "Pedra de rio",
  "corda-enrolada": "Corda enrolada",
  "bussola-quebrada": "Bússola quebrada",
  "rede-de-dormir": "Rede de dormir",
  lanchinho: "Lanche espectral",
  cobertor: "Cobertor macio",
  espuminha: "Espuma cheirosa",
  brinquedo: "Brinquedo novo",
  livrinho: "Livro de histórias",
  lanterninha: "Lanterna vaga-lume",
};

// Descrição da Sineta, nas palavras da Rafa (23/12/2026), com
// Fantasminha antes do nome e o nome descoberto depois (regra
// imperativa de nome).
export function sinetaDescricao(
  state?: Pick<StateRow, "nome" | "genero"> | null,
): string {
  const quem = state?.nome ?? "Fantasminha";
  const vivo = state?.genero === "feminino" ? "viva" : "vivo";
  return `${quem} usava bastante quando era ${vivo}. É a sineta de ouro da capela, a mais difícil de pegar. Tem um som alto, vivido, que pode ser ouvido até do outro mundo.`;
}

export function objectLabelFor(
  kind: string,
  state?: Pick<StateRow, "nome" | "genero"> | null,
  storedLabel?: string | null,
): string {
  if (kind === "sininho") {
    if (!state?.nome) return "Sineta";
    return `Sineta ${state.genero === "feminino" ? "da" : "do"} ${state.nome}`;
  }
  return OBJECT_LABELS[kind] ?? storedLabel ?? kind;
}

// ---------------------------------------------------------------------------
// Cenários persistentes. Cada lugar é registrado uma vez no banco (layout com
// entrada e pontos de atividade) e fica pronto para revisitas, com os objetos
// deixados lá. Lugar novo nasce bloqueado: ele NÃO entra por conta própria —
// pede permissão à Guardiã pelo mortuário. Concedida, fica liberado
// para sempre (ir e voltar sem pedir de novo); negada, ele não entra e pode
// pedir de novo depois de um intervalo, sem insistir em seguida.
// Novos cenários futuros entram só acrescentando uma definição aqui.
// ---------------------------------------------------------------------------

export type SceneId =
  | "cemiterio"
  | "caverna"
  | "casinha"
  | "capela"
  | "floresta"
  | "salao"
  | "praia"
  | "rua"
  | "rio"
  | "cais"
  | "cidade";
export type SceneStatus = "liberado" | "nao_descoberto" | "pedido_pendente" | "negado";
export type ObjectState =
  | "usando"
  | "carregando"
  | "na_bolsa"
  | "nas_costas"
  | "no_chao"
  | "esperando"
  | "guardado"
  | "no_armario";

// ---------------------------------------------------------------------------
// Regra física das duas mãos (corta o bug das várias mãos na raiz):
// ele tem exatamente duas mãos — no máximo 1 objeto em cada mão, e objeto
// enrolado nele (mantinha/cobertor em uso) ocupa uma mão dentro do limite.
// Se ele ENCONTRAR uma mochila explorando, ela vai nas costas e guarda até 5
// objetos dentro, além dos 2 das mãos. Ele só interage com objeto ao
// alcance: mesmo cenário, indo até o objeto/spot antes de pegar/usar/
// enrolar; com as duas mãos ocupadas, antes coloca um objeto no chão onde
// está ou guarda na mochila (se houver espaço) — nunca um terceiro na mão.
// ---------------------------------------------------------------------------
export const HAND_LIMIT = 2;
export const BAG_CAPACITY = 5;
export const WARDROBE_CAPACITY = 20;
export type CarrySlot = "mao_esquerda" | "mao_direita" | "bolsa" | "costas";
export type HandSlot = "mao_esquerda" | "mao_direita";
export const HAND_SLOTS: HandSlot[] = ["mao_esquerda", "mao_direita"];

export interface SceneSpot {
  x: number;
  y: number;
  spot: string;
}

export interface SceneDef {
  id: SceneId;
  nome: string;
  descricao: string;
  /** Cemitério e casinha já nascem desbloqueados; os demais lugares ele
   * encontra e pede permissão a O Guardião/A Guardiã. */
  desbloqueadoPadrao: boolean;
  entrada: SceneSpot;
  spots: Record<Activity, SceneSpot>;
  pedido: string;
  pedidoDeNovo: string;
  achado: { kind: string; label: string; text: string; titulo: string; historia: string } | null;
}

// Pontos especiais da Casa Assombrada dividida em cômodos (sala, quarto, banheiro
// e cozinha), nas mesmas coordenadas do desenho em Scene.tsx. O ponto de
// atividade já fica no móvel certo; estes são os pontos de interação que
// não são uma atividade inteira (escrever na mesa, guardar no armário).
export const HOUSE_SPOTS = {
  mesinhaQuarto: { x: 132, y: 100, spot: "mesa do quarto" },
  armarioQuarto: { x: 103, y: 72, spot: "armário do quarto" },
  camaQuarto: { x: 49, y: 68, spot: "cama do quarto" },
  privadaBanheiro: { x: 188, y: 62, spot: "privada do banheiro" },
  banheiraBanheiro: { x: 274, y: 74, spot: "banheira do banheiro" },
  geladeiraCozinha: { x: 193, y: 148, spot: "geladeira da cozinha" },
  sala: { x: 50, y: 157, spot: "na frente da lareira da sala" },
} as const;
export type HouseSpotId = keyof typeof HOUSE_SPOTS;

export const SCENE_DEFS: SceneDef[] = [
  {
    id: "cemiterio",
    desbloqueadoPadrao: true,
    nome: "Praça do Cemitério",
    descricao: "A casa do Fantasminha: árvore torta, amoreira espectral, Cruzeiro de almas no centro e mausoléu.",
    entrada: { x: 168, y: 150, spot: "portão" },
    spots: {
      dormindo: { x: 66, y: 140, spot: "sob a árvore torta" },
      comendo: { x: 102, y: 136, spot: "amoreira espectral" },
      banheiro: { x: 252, y: 108, spot: "atrás do mausoléu" },
      banho: { x: 140, y: 140, spot: "névoa do Cruzeiro de almas" },
      lazer: { x: 184, y: 142, spot: "degraus do Cruzeiro de almas" },
      vagando: { x: 160, y: 156, spot: "caminho de pedras" },
      pensando: { x: 124, y: 132, spot: "lápide de pensar" },
    },
    pedido: "",
    pedidoDeNovo: "",
    achado: null,
  },
  {
    id: "caverna",
    desbloqueadoPadrao: false,
    nome: "Caverna de Cristais",
    descricao: "Uma caverna roxa com cristais brilhantes, lago subterrâneo e cogumelos luminosos. É a casa da Navy, do Zé Névoa e do Seu Quitério.",
    entrada: { x: 160, y: 158, spot: "boca da caverna" },
    spots: {
      dormindo: { x: 68, y: 146, spot: "ninho de musgo" },
      comendo: { x: 252, y: 148, spot: "cogumelos luminosos" },
      banheiro: { x: 288, y: 132, spot: "atrás da pedra grande" },
      banho: { x: 226, y: 138, spot: "lago subterrâneo" },
      lazer: { x: 116, y: 150, spot: "cristais brilhantes" },
      vagando: { x: 160, y: 156, spot: "centro da caverna" },
      pensando: { x: 196, y: 136, spot: "pedra lisa" },
    },
    pedido:
      "Guardiã, eu achei a boca de uma caverna aqui perto do cemitério... tem uns cristais brilhando lá dentro e eu fiquei tão curioso. Posso entrar pra explorar? Prometo voltar. Só entro se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não entrasse na caverna, e eu respeitei. Mas os cristais continuam brilhando na minha cabeça... posso tentar explorar agora? Só se você deixar.",
    achado: {
      kind: "cristalzinho",
      label: "Cristal brilhante",
      text: "Seguindo a dica que recebeu, Fantasminha achou um cristal brilhante entre os cristais da caverna e guardou com carinho.",
      titulo: "Um cristal brilhante",
      historia: "Entre os cristais grandes da caverna, onde a dica apontava, um cristal brilhante piscava sozinho no chão. Fantasminha pegou com cuidado, como quem pega uma estrela que caiu — e guardou com carinho.",
    },
  },
  {
    id: "casinha",
    desbloqueadoPadrao: true,
    nome: "Casa Assombrada",
    descricao:
      "Uma casinha torta dividida em sala, quarto, banheiro e cozinha: lareira e poltrona preta na sala, cama, armário e mesa no quarto, privada e banheira de cortina no banheiro e geladeira na cozinha.",
    entrada: { x: 42, y: 178, spot: "porta da sala" },
    spots: {
      dormindo: { ...HOUSE_SPOTS.camaQuarto },
      comendo: { ...HOUSE_SPOTS.geladeiraCozinha },
      banheiro: { ...HOUSE_SPOTS.privadaBanheiro },
      banho: { ...HOUSE_SPOTS.banheiraBanheiro },
      lazer: { ...HOUSE_SPOTS.sala },
      vagando: { x: 88, y: 150, spot: "sala da Casa Assombrada" },
      pensando: { x: 62, y: 170, spot: "tapete da sala" },
    },
    // Desbloqueada por padrão: nunca pede permissão para a Casa Assombrada.
    pedido: "",
    pedidoDeNovo: "",
    achado: {
      kind: "chavezinha",
      label: "Chave antiga",
      text: "Seguindo a dica que recebeu, Fantasminha achou uma chave antiga no tapete da sala da Casa Assombrada. Não sabe o que ela abre — ainda.",
      titulo: "Uma chave antiga",
      historia: "No tapete da sala da Casa Assombrada, onde a dica apontava, uma chave antiga esperava quieta. Fantasminha não sabe o que ela abre — ainda. Mas chave que espera assim, uma hora encontra a porta dela.",
    },
  },
  {
    id: "capela",
    desbloqueadoPadrao: false,
    nome: "Capela Abandonada",
    descricao:
      "Uma capela bem escura, aparentemente abandonada há algum tempo — mas lá dentro ainda queimam velas e uma fogueira de fogo bem alto em destaque no centro, com uma luz vermelha tremendo nas paredes roxas. Bancos antigos, caveiras e cruzes pequenas espalhadas pelo chão e um silêncio que escuta de volta.",
    entrada: { x: 160, y: 178, spot: "porta da capela" },
    spots: {
      dormindo: { x: 80, y: 108, spot: "banco da capela" },
      comendo: { x: 160, y: 168, spot: "porta da capela" },
      banheiro: { x: 52, y: 156, spot: "canto escuro da capela" },
      banho: { x: 272, y: 62, spot: "canto das velas" },
      lazer: { x: 160, y: 104, spot: "corredor da capela" },
      vagando: { x: 160, y: 134, spot: "corredor da capela" },
      pensando: { x: 160, y: 92, spot: "na frente da fogueira" },
    },
    pedido:
      "Guardiã, eu achei uma capela aqui perto... ela parece abandonada, bem escura, mas lá dentro ainda tem vela acesa, com uma luz vermelha tremendo. Fiquei curioso e um pouco arrepiado. Posso entrar pra espiar? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não entrasse na capela, e eu respeitei. Mas as velas continuam acesas lá dentro, me chamando baixo... posso espiar agora? Só se você deixar.",
    achado: {
      kind: "sininho",
      label: "Sineta",
      text: "Seguindo a dica que recebeu, Fantasminha achou uma sineta de ouro antiga perto da fogueira da Capela Abandonada. Fantasminha usava bastante quando era vivo. Tem um som alto, vivido, que pode ser ouvido até do outro mundo.",
      titulo: "Uma sineta de ouro perto da fogueira",
      historia: "Perto da fogueira da Capela Abandonada, onde a dica apontava, uma sineta de ouro antiga dormia entre as pedras, a mais difícil de pegar de todas. Fantasminha usava bastante quando era vivo. Tem um som alto, vivido, que pode ser ouvido até do outro mundo.",
    },
  },
  // Cenários do backlog criados a pedido da Rafa (23/12/2026), todos na
  // temática pós-vida: roxo, escuro, sombrio e pesado (o Salão Grande é
  // vermelho, num pique mais capela, bem luxuoso e bonito, respeitando
  // a identidade do jogo). Nesta run do Bento eles já entram liberados
  // para teste visual (migração 0031); numa Nova alma, voltam a exigir
  // descoberta e permissão, como a caverna e a capela.
  {
    id: "floresta",
    desbloqueadoPadrao: false,
    nome: "A Floresta",
    descricao:
      "Uma floresta roxa e fechada atrás do cemitério: árvores tortas de copa escura, troncos caídos com musgo, névoa baixa e os vaga-lumes que moravam na Praça. No centro, a Árvore Bendita, uma figueira velha de copa larga, plantada à meia-noite pelo Mestre numa madrugada qualquer — sombra morna que esquenta e protege quem senta embaixo. O Seu Pedro Preto mora aqui agora, quieto entre as árvores. No canto superior esquerdo, juntinhos antes das árvores, moram o Sr. Galo e a Sra. Galinha, assustados que só.",
    entrada: { x: 160, y: 178, spot: "trilha da floresta" },
    spots: {
      dormindo: { x: 64, y: 150, spot: "sob a árvore torta da floresta" },
      comendo: { x: 160, y: 140, spot: "embaixo da Árvore Bendita" },
      banheiro: { x: 282, y: 118, spot: "atrás do tronco caído" },
      banho: { x: 140, y: 142, spot: "névoa entre as árvores" },
      lazer: { x: 196, y: 150, spot: "clareira dos vaga-lumes" },
      vagando: { x: 160, y: 158, spot: "trilha da floresta" },
      pensando: { x: 238, y: 140, spot: "perto do Seu Pedro Preto" },
    },
    pedido:
      "Guardiã, atrás do cemitério tem uma floresta roxa, fechada, com vaga-lume piscando lá dentro e um cheiro de terra molhada. Fiquei curioso... posso entrar pra explorar? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não entrasse na floresta, e eu respeitei. Mas os vaga-lumes continuam piscando lá dentro, me chamando... posso explorar agora? Só se você deixar.",
    achado: null,
  },
  {
    id: "salao",
    desbloqueadoPadrao: false,
    nome: "Salão Grande",
    descricao:
      "Um salão enorme e vermelho, num pique mais capela, bem luxuoso e bonito: colunas altas, lustre de velas, mesa comprida posta para ninguém, retratos antigos nas paredes e um tapete vermelho gasto pelo meio. Moram aqui a Farrapa, esfarrapada e divertida com quem ela gosta, e o Seu Brasa, que ama fogo e vive perto das velas.",
    entrada: { x: 160, y: 178, spot: "porta do Salão Grande" },
    spots: {
      dormindo: { x: 56, y: 150, spot: "poltrona do Salão Grande" },
      comendo: { x: 160, y: 168, spot: "porta do Salão Grande" },
      banheiro: { x: 48, y: 96, spot: "atrás da cortina do salão" },
      banho: { x: 276, y: 96, spot: "luz das velas do salão" },
      lazer: { x: 160, y: 150, spot: "tapete vermelho do salão" },
      vagando: { x: 160, y: 158, spot: "meio do Salão Grande" },
      pensando: { x: 160, y: 118, spot: "na frente da mesa comprida" },
    },
    pedido:
      "Guardiã, eu achei um salão enorme aqui perto... vermelho, luxuoso, com lustre de vela e mesa posta pra ninguém. Parece capela de gente rica que já morreu. Posso entrar pra espiar? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não entrasse no Salão Grande, e eu respeitei. Mas o lustre continua aceso lá dentro, vermelho e bonito... posso espiar agora? Só se você deixar.",
    achado: null,
  },
  {
    id: "praia",
    desbloqueadoPadrao: false,
    nome: "A Praia",
    descricao:
      "Uma praia ao lado do cemitério, na mesma vibe: areia escura roxa, mar preto batendo devagar, lápides fincadas na areia, cerca torta e uma lua grande sobre a água. Não é praia de visita — é tão escura quanto o pátio.",
    entrada: { x: 160, y: 182, spot: "trilha da Praia" },
    spots: {
      dormindo: { x: 62, y: 158, spot: "areia escura da praia" },
      comendo: { x: 104, y: 150, spot: "perto das lápides da areia" },
      banheiro: { x: 284, y: 140, spot: "atrás da cerca torta" },
      banho: { x: 196, y: 128, spot: "beira do mar preto" },
      lazer: { x: 160, y: 150, spot: "areia da Praia" },
      vagando: { x: 160, y: 162, spot: "areia escura" },
      pensando: { x: 238, y: 148, spot: "lápide da praia" },
    },
    pedido:
      "Guardiã, do lado do cemitério tem uma praia... mas é praia de cemitério mesmo: areia escura, mar preto, lápide na areia. Tão escura quanto o pátio. Posso ir até lá? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não fosse à Praia, e eu respeitei. Mas o mar preto continua batendo lá do lado... posso ir agora? Só se você deixar.",
    achado: null,
  },
  {
    id: "rua",
    desbloqueadoPadrao: false,
    nome: "A Rua",
    descricao:
      "Uma encruzilhada no meio do nada, perto do cemitério: duas estradas de terra escura se cruzando, um poste de luz roxa piscando, placa torta sem nome, cerca quebrada e névoa andando sozinha. No canto superior, bem no meio e em destaque, um de cada lado da rua, ficam Os Amantes: a Lua, calma e serena, e o Sol, explosivo e bruto — os dois de olhos fechados, curtindo o tempo ali um com o outro, sem atravessar.",
    entrada: { x: 160, y: 182, spot: "encruzilhada" },
    spots: {
      dormindo: { x: 58, y: 156, spot: "beira da estrada" },
      comendo: { x: 108, y: 146, spot: "perto da placa torta" },
      banheiro: { x: 282, y: 128, spot: "atrás da cerca quebrada" },
      banho: { x: 140, y: 138, spot: "névoa da encruzilhada" },
      lazer: { x: 160, y: 146, spot: "meio da encruzilhada" },
      vagando: { x: 160, y: 160, spot: "estrada de terra" },
      pensando: { x: 216, y: 142, spot: "sob o poste de luz roxa" },
    },
    pedido:
      "Guardiã, perto do cemitério tem uma rua... uma encruzilhada no meio do nada, com poste piscando e placa sem nome. Fiquei curioso e um pouco arrepiado. Posso ir até lá? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não fosse à Rua, e eu respeitei. Mas a encruzilhada continua lá, no meio do nada, me chamando baixo... posso ir agora? Só se você deixar.",
    achado: null,
  },
  {
    // O Rio corta o mapa na horizontal (Rafa, 23/12/2026): a água é a
    // divisão — o Fantasminha fica sempre na margem de baixo (sul) e o
    // Feiticeiro sempre na margem de cima (norte). Nenhum ponto de
    // atividade dele passa da água, e a área de passeio da cena também
    // não (ver WALK_BOUNDS no cliente).
    id: "rio",
    desbloqueadoPadrao: false,
    nome: "O Rio",
    descricao:
      "Um rio escuro cortando o mapa na horizontal, água roxa correndo devagar entre pedras e névoa. Na margem de cima mora o Feiticeiro — só a sombra de um homem de chapéu pontudo e cajado, que odeia o Fantasminha e ameaça Fantasminha por cima da água. O Fantasminha fica sempre na margem de baixo: o rio é a divisão, e ninguém atravessa. Na árvore de frutinhas do canto direito da margem de baixo mora o Morcego, pendurado comendo frutinha e falando pouco, sempre com sabedoria.",
    entrada: { x: 160, y: 178, spot: "margem do rio" },
    spots: {
      dormindo: { x: 62, y: 158, spot: "grama da margem do rio" },
      comendo: { x: 104, y: 148, spot: "pedras da margem" },
      banheiro: { x: 284, y: 146, spot: "atrás da árvore da margem" },
      banho: { x: 196, y: 136, spot: "beira do rio" },
      lazer: { x: 160, y: 152, spot: "margem do rio" },
      vagando: { x: 160, y: 164, spot: "margem do rio" },
      pensando: { x: 160, y: 140, spot: "olhando o rio" },
    },
    pedido:
      "Guardiã, eu achei um rio aqui perto... água escura cortando tudo, e do outro lado tem só a sombra de um homem de chapéu pontudo olhando pra cá. Um feiticeiro, eu acho. Ele não pareceu gostar de mim. Posso ir até a margem? Fico do meu lado, prometo. Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não fosse ao rio, e eu respeitei. Mas o Feiticeiro continua lá do outro lado, olhando a água... posso ir até a margem agora? Do meu lado, sem atravessar. Só se você deixar.",
    achado: null,
  },
  {
    // O Cais (Rafa, 23/12/2026): cenário criado SEM os NPCs do backlog
    // (Malandra, Pirata e Barqueiro ficam para depois, e só com ela
    // pedindo) e liberado nesta run do Bento para teste visual
    // (migração 0036); numa Nova alma, volta a exigir descoberta e
    // permissão, como os outros cenários do backlog.
    id: "cais",
    desbloqueadoPadrao: false,
    nome: "O Cais",
    descricao:
      "Um cais de madeira escura sobre água preta, perto do cemitério: tábuas gastas, postes com lamparina roxa, caixas e barris esquecidos, cordas enroladas e um barco vazio amarrado, balançando devagar. Ninguém espera aqui — só a névoa e o barulho baixo da água nas estacas.",
    entrada: { x: 160, y: 182, spot: "entrada do cais" },
    spots: {
      dormindo: { x: 66, y: 158, spot: "perto das caixas do cais" },
      comendo: { x: 238, y: 156, spot: "perto dos barris do cais" },
      banheiro: { x: 40, y: 116, spot: "atrás das caixas do cais" },
      banho: { x: 196, y: 104, spot: "beira do cais" },
      lazer: { x: 160, y: 150, spot: "meio do cais" },
      vagando: { x: 160, y: 162, spot: "tábuas do cais" },
      pensando: { x: 160, y: 106, spot: "beira do cais, olhando a água" },
    },
    pedido:
      "Guardiã, eu achei um cais aqui perto... madeira escura sobre água preta, lamparina roxa acesa e um barco vazio amarrado, balançando sozinho. Não tem ninguém lá. Posso ir até lá? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não fosse ao cais, e eu respeitei. Mas o barco vazio continua balançando lá, me chamando baixo... posso ir agora? Só se você deixar.",
    achado: null,
  },
  {
    // A Cidade (Rafa, 23/12/2026): cenário criado SEM NPC nenhum
    // (o Malandro e o Homem Luxuoso vêm depois, só com ela pedindo)
    // e liberado nesta run do Bento para ela validar visualmente
    // (migração 0040); numa Nova alma, volta a exigir descoberta e
    // permissão, como os outros cenários. Abandonada, mas luxuosa e
    // inteira, com bastante luz — nada caindo aos pedaços.
    id: "cidade",
    desbloqueadoPadrao: false,
    nome: "A Cidade",
    descricao:
      "Uma cidade abandonada perto do cemitério, mas luxuosa e inteira, nada caindo aos pedaços: fachadas roxas polidas com quase todas as janelas acesas em âmbar e vermelho, vitrines brilhando atrás de toldos de veludo, letreiros de luzinhas, cordões de lâmpadas atravessando a avenida, torre de relógio parado com mostrador dourado aceso, tapete vermelho na porta, calçada de mármore, rua de paralelepípedo polido refletindo as luzes, postes ornamentais e uma fonte jorrando água violeta luminosa no meio. É o lugar mais iluminado do mundinho — e mesmo assim ninguém mora aqui ainda, ou ninguém aparece. Só a névoa baixa entre as luzes, lembrando que é pós-vida.",
    entrada: { x: 160, y: 184, spot: "rua da Cidade" },
    spots: {
      dormindo: { x: 56, y: 164, spot: "banco vazio da Cidade" },
      comendo: { x: 214, y: 114, spot: "calçada em frente à vitrine acesa" },
      banheiro: { x: 270, y: 134, spot: "atrás do quiosque da Cidade" },
      banho: { x: 160, y: 164, spot: "fonte luminosa da Cidade" },
      lazer: { x: 118, y: 150, spot: "meio da rua da Cidade" },
      vagando: { x: 160, y: 168, spot: "paralelepípedos da Cidade" },
      pensando: { x: 160, y: 114, spot: "calçada, olhando a torre do relógio" },
    },
    pedido:
      "Guardiã, eu achei uma cidade aqui perto... prédio roxo todo aceso, vitrine brilhando, torre com relógio parado e ninguém na rua. Ninguém mesmo, com tanta luz. Posso ir até lá espiar? Só se você deixar, tá?",
    pedidoDeNovo:
      "Guardiã, sei que da outra vez você preferiu que eu não fosse à Cidade, e eu respeitei. Mas o relógio parado da torre continua me chamando baixo... posso ir agora? Só se você deixar.",
    achado: null,
  },
];

export const sceneDef = (id: string): SceneDef =>
  SCENE_DEFS.find((s) => s.id === id) ?? (SCENE_DEFS[0] as SceneDef);

const ACTIVITY_LABEL_BY_SCENE: Record<SceneId, Record<Activity, string>> = {
  cemiterio: ACTIVITY_LABEL,
  caverna: {
    dormindo: "Dormindo na frente do ninho de musgo da caverna",
    comendo: "Comendo ao lado dos cogumelos luminosos",
    banheiro: "Atrás da pedra grande (privacidade!)",
    banho: "Tomando banho na beira do lago subterrâneo",
    lazer: "Brincando na frente dos cristais da caverna",
    vagando: "Explorando a Caverna de Cristais",
    pensando: "Pensando na frente da pedra lisa da caverna",
  },
  casinha: {
    dormindo: "Dormindo na cama do quarto",
    comendo: "Comendo na geladeira da cozinha",
    banheiro: "Na privada do banheiro (privacidade!)",
    banho: "Tomando banho na banheira, com a cortina fechada",
    lazer: "Se aquecendo na frente da lareira da sala",
    vagando: "Passeando pelos cômodos da Casa Assombrada",
    pensando: "Pensando no tapete da sala",
  },
  capela: {
    dormindo: "Dormindo no banco da capela, à luz das velas",
    comendo: "Lanchando na porta da capela",
    banheiro: "No canto escuro da capela (privacidade!)",
    banho: "Na luz vermelha das velas da capela",
    lazer: "No corredor da capela, ouvindo o silêncio",
    vagando: "Passeando entre os bancos da capela",
    pensando: "Pensando na frente da fogueira da capela",
  },
  floresta: {
    dormindo: "Dormindo sob a árvore torta da floresta",
    comendo: "Comendo embaixo da Árvore Bendita",
    banheiro: "Atrás do tronco caído (privacidade!)",
    banho: "Tomando banho de névoa entre as árvores",
    lazer: "Brincando com os vaga-lumes da floresta",
    vagando: "Explorando a Floresta",
    pensando: "Pensando perto do Seu Pedro Preto, na floresta",
  },
  salao: {
    dormindo: "Dormindo na poltrona do Salão Grande",
    comendo: "Lanchando na porta do Salão Grande",
    banheiro: "Atrás da cortina do salão (privacidade!)",
    banho: "Na luz das velas do Salão Grande",
    lazer: "No tapete vermelho do Salão Grande, inventando histórias",
    vagando: "Passeando pelo Salão Grande",
    pensando: "Pensando na frente da mesa comprida do salão",
  },
  praia: {
    dormindo: "Dormindo na areia escura da Praia",
    comendo: "Lanchando perto das lápides da areia",
    banheiro: "Atrás da cerca torta (privacidade!)",
    banho: "Tomando banho na beira do mar preto",
    lazer: "Brincando na areia escura da praia",
    vagando: "Passeando pela Praia",
    pensando: "Pensando ao lado da lápide da praia",
  },
  rua: {
    dormindo: "Dormindo na beira da estrada",
    comendo: "Lanchando perto da placa torta",
    banheiro: "Atrás da cerca quebrada (privacidade!)",
    banho: "Tomando banho de névoa na encruzilhada",
    lazer: "No meio da encruzilhada, inventando histórias",
    vagando: "Passeando pela Rua, no meio do nada",
    pensando: "Pensando sob o poste de luz roxa",
  },
  rio: {
    dormindo: "Dormindo na grama da margem do rio",
    comendo: "Lanchando nas pedras da margem",
    banheiro: "Atrás da árvore da margem (privacidade!)",
    banho: "Tomando banho na beira do rio, do lado dele",
    lazer: "Brincando na margem do rio",
    vagando: "Passeando pela margem do rio, sem atravessar",
    pensando: "Pensando olhando o rio, do lado dele",
  },
  cais: {
    dormindo: "Dormindo perto das caixas do cais",
    comendo: "Lanchando perto dos barris do cais",
    banheiro: "Atrás das caixas do cais (privacidade!)",
    banho: "Tomando banho na beira do cais",
    lazer: "Brincando nas tábuas do cais",
    vagando: "Passeando pelo cais",
    pensando: "Pensando na beira do cais, olhando a água",
  },
  cidade: {
    dormindo: "Dormindo no banco vazio da Cidade",
    comendo: "Lanchando na calçada, em frente à vitrine acesa",
    banheiro: "Atrás do quiosque da Cidade (privacidade!)",
    banho: "Tomando banho na luz violeta da fonte da Cidade",
    lazer: "Brincando no meio da rua da Cidade",
    vagando: "Passeando pela avenida acesa da Cidade",
    pensando: "Pensando na calçada, olhando a torre do relógio parado",
  },
};

export function activityLabel(activity: Activity, sceneId: string): string {
  return ACTIVITY_LABEL_BY_SCENE[sceneDef(sceneId).id][activity];
}

// Onde cada provisão espera no cemitério até ele usar (perto do Cruzeiro de almas, da amoreira ou da árvore torta).
export const PROVISION_SPOT: Record<ProvisionKind, SceneSpot> = {
  lanchinho: { x: 114, y: 158, spot: "amoreira espectral" },
  cobertor: { x: 90, y: 164, spot: "sob a árvore torta" },
  espuminha: { x: 128, y: 146, spot: "névoa do Cruzeiro de almas" },
  brinquedo: { x: 196, y: 158, spot: "degraus do Cruzeiro de almas" },
  livrinho: { x: 186, y: 164, spot: "degraus do Cruzeiro de almas" },
  lanterninha: { x: 148, y: 174, spot: "caminho de pedras" },
};

export type SceneRow = typeof schema.scenes.$inferSelect;
export type ObjectRow = typeof schema.worldObjects.$inferSelect;

// Ele pode pedir permissão para este cenário agora? Regras anti-insistência:
// um pedido pendente por vez; depois de uma recusa, só pede o mesmo lugar de
// novo após 12h dele (12 min reais); e qualquer conversa de permissão
// (pedido, concessão ou recusa) respira 6h dele antes do próximo pedido.
export function canRequestScene(
  scene: Pick<SceneRow, "id" | "status" | "permissionDeniedAt">,
  allScenes: Array<
    Pick<SceneRow, "status" | "requestedAt" | "permissionGrantedAt" | "permissionDeniedAt">
  >,
  at: number,
): boolean {
  if (sceneDef(scene.id).desbloqueadoPadrao) return false;
  if (scene.status !== "nao_descoberto" && scene.status !== "negado") return false;
  if (allScenes.some((s) => s.status === "pedido_pendente")) return false;
  if (
    scene.status === "negado" &&
    scene.permissionDeniedAt != null &&
    at - scene.permissionDeniedAt < 12 * REAL_MS_PER_GHOST_HOUR
  ) {
    return false;
  }
  const lastPermissionEvent = Math.max(
    0,
    ...allScenes.flatMap((s) => [s.requestedAt ?? 0, s.permissionGrantedAt ?? 0, s.permissionDeniedAt ?? 0]),
  );
  if (lastPermissionEvent > 0 && at - lastPermissionEvent < 6 * REAL_MS_PER_GHOST_HOUR) return false;
  return true;
}

// Decaimento por hora DELE, acordado / dormindo — barrinhas caindo
// devagar. Rebalanceado (Rafa, 23/12/2026: "barrinhas consumindo
// muito rápido, rebalancear mais devagar"): as taxas por hora dele
// caíram para cerca de um terço das anteriores, e como o dia dele
// também encurtou para 6 minutos reais temporários, o consumo em
// tempo real fica visivelmente mais lento que antes — fome e
// banheiro levam ~58h dele para ir de 100 a 30 acordado (mais de
// dois dias dele), e um dia acordado de 16h dele custa ~19 pontos
// de fome/banheiro, ~26 de sono, ~16 de lazer e ~10 de banho:
// cuidado de fome/banheiro a cada dois dias dele, mais ou menos,
// e banho/lazer bem mais espaçados. Dormindo, o sono recupera de
// 0 a 100 em 4h dele, então de 30 até encher são menos de 3h dele
// na cama; as outras barrinhas quase não caem durante o sono.
export const SONO_DECAY_ACORDADO = 1.6;
export const SONO_RESTORE_POR_HORA = 100 / 4;
const DECAY_AWAKE: Record<NeedKey, number> = {
  fome: 1.2,
  banheiro: 1.2,
  banho: 0.6,
  lazer: 1.0,
  sono: SONO_DECAY_ACORDADO,
};
const DECAY_ASLEEP: Record<NeedKey, number> = {
  fome: 0.15,
  banheiro: 0.2,
  banho: 0.15,
  lazer: 0.1,
  sono: 0,
};
// Interação com objeto de necessidade (Rafa, 23/12/2026): no máximo
// 3 segundos reais e a barrinha sobe inteira, até 100 — geladeira,
// privada, banheira e tapete da lareira. A taxa é por hora dele,
// calibrada para encher 100 pontos nesses 3s reais em qualquer
// escala do relógio dele. A cama é a exceção: sono sobe de 0 a 100
// em 4h dele (100/4 por hora dele), dormindo de verdade.
export const INTERACAO_OBJETO_MS = 3_000;
const RESTORE_OBJETO_POR_HORA_DELE =
  100 / (INTERACAO_OBJETO_MS / REAL_MS_PER_GHOST_HOUR);
const RESTORE: Partial<Record<Activity, { need: NeedKey; rate: number }>> = {
  dormindo: { need: "sono", rate: SONO_RESTORE_POR_HORA },
  comendo: { need: "fome", rate: RESTORE_OBJETO_POR_HORA_DELE },
  banheiro: { need: "banheiro", rate: RESTORE_OBJETO_POR_HORA_DELE },
  banho: { need: "banho", rate: RESTORE_OBJETO_POR_HORA_DELE },
  lazer: { need: "lazer", rate: RESTORE_OBJETO_POR_HORA_DELE },
};

// Barrinha só enche na área do objeto (Rafa, 23/12/2026): mandado
// cuidar, ele primeiro ANDA até o objeto (geladeira, privada,
// banheira, tapete da lareira, cama) e a barrinha continua caindo no
// caminho; ela só começa a subir quando ele chega na área do objeto,
// e aí a interação dura os 3s de sempre (sono, até encher na cama).
// O tempo de caminho estima a andada que a tela mostra (34 unidades
// do mapa por segundo, com desvio pelas portas) a partir de onde ele
// estava — ponto da atividade anterior ou entrada do cenário, se ele
// acabou de chegar de outro lugar. Já estando na área, é zero.
const VELOCIDADE_ANDADA = 34; // unidades do mapa por segundo (Scene.tsx)
const RAIO_AREA_OBJETO = 14; // "na área" = pertinho do objeto

// Divisórias da Casa Assombrada (espelho das de Scene.tsx): paredes
// entre os cômodos, com os buracos de porta. Na tela ele anda pelo
// caminho de verdade (A* contornando as paredes, Scene.tsx), então
// dentro da casinha a estimativa de caminho NÃO pode ser a linha
// reta: da privada à lareira são ~167 unidades em linha reta, mas
// ~293 pelo caminho real (desce pelo buraco da cozinha, atravessa a
// sala por baixo) — com a linha reta × 1,45 a barrinha do Conforto
// começava a encher com ele ainda andando pelo caminho, antes de
// chegar na lareira e fazer a pose (Rafa, 26/12/2026: "o Conforto
// está enchendo ANTES dele chegar na lareira — a barrinha só pode
// encher quando ele estiver na área da lareira, fazendo a pose,
// nunca durante o caminho"). O comprimento estimado é o do caminho
// mais curto passando pelos centros dos buracos de porta, com uma
// folga para os desvios de móvel que o A* faz e a estimativa não vê.
const CASINHA_DIVISORES: Array<{ x: number; y: number; w: number; h: number }> = [
  { x: 158, y: 34, w: 8, h: 32 },
  { x: 158, y: 90, w: 8, h: 18 },
  { x: 158, y: 116, w: 8, h: 26 },
  { x: 158, y: 166, w: 8, h: 22 },
  { x: 18, y: 108, w: 56, h: 8 },
  { x: 102, y: 108, w: 56, h: 8 },
  { x: 166, y: 108, w: 56, h: 8 },
  { x: 250, y: 108, w: 52, h: 8 },
];
const CASINHA_PORTAS: Array<{ x: number; y: number }> = [
  { x: 88, y: 112 }, // buraco quarto/sala ↔ esquerda da divisória deitada
  { x: 236, y: 112 }, // buraco banheiro/cozinha ↔ direita da divisória deitada
  { x: 162, y: 78 }, // buraco quarto ↔ banheiro, na divisória em pé
  { x: 162, y: 154 }, // buraco sala ↔ cozinha, na divisória em pé
];
function trechoLivreCasinha(
  a: { x: number; y: number },
  b: { x: number; y: number },
): boolean {
  // Trecho reto não pode cruzar o miolo de divisória nenhuma (a
  // borda encolhe 1,5 para a passagem raspando no buraco valer).
  for (const r of CASINHA_DIVISORES) {
    const x1 = r.x + 1.5, x2 = r.x + r.w - 1.5;
    const y1 = r.y + 1.5, y2 = r.y + r.h - 1.5;
    let tmin = 0, tmax = 1;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.abs(dx) < 1e-9) {
      if (a.x < x1 || a.x > x2) continue;
    } else {
      let ta = (x1 - a.x) / dx, tb = (x2 - a.x) / dx;
      if (ta > tb) [ta, tb] = [tb, ta];
      tmin = Math.max(tmin, ta); tmax = Math.min(tmax, tb);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dy) < 1e-9) {
      if (a.y < y1 || a.y > y2) continue;
    } else {
      let ta = (y1 - a.y) / dy, tb = (y2 - a.y) / dy;
      if (ta > tb) [ta, tb] = [tb, ta];
      tmin = Math.max(tmin, ta); tmax = Math.min(tmax, tb);
      if (tmin > tmax) continue;
    }
    if (tmin <= tmax) return false;
  }
  return true;
}
function comprimentoCaminhoCasinha(
  de: { x: number; y: number },
  para: { x: number; y: number },
): number {
  // Dijkstra sobre origem, destino e os centros dos buracos de
  // porta: o caminho mais curto que não atravessa parede.
  const nos = [de, para, ...CASINHA_PORTAS];
  const dist = nos.map(() => Number.POSITIVE_INFINITY);
  const fechado = nos.map(() => false);
  dist[0] = 0;
  for (let passo = 0; passo < nos.length; passo++) {
    let u = -1;
    for (let i = 0; i < nos.length; i++) {
      if (!fechado[i] && (u === -1 || (dist[i] as number) < (dist[u] as number))) u = i;
    }
    if (u === -1) break;
    const du = dist[u] as number;
    if (du === Number.POSITIVE_INFINITY) break;
    fechado[u] = true;
    if (u === 1) break;
    for (let v = 0; v < nos.length; v++) {
      if (v === u || fechado[v]) continue;
      const a = nos[u] as { x: number; y: number };
      const b = nos[v] as { x: number; y: number };
      if (!trechoLivreCasinha(a, b)) continue;
      const nd = du + Math.hypot(b.x - a.x, b.y - a.y);
      if (nd < (dist[v] as number)) dist[v] = nd;
    }
  }
  const total = dist[1] as number;
  return Number.isFinite(total)
    ? total
    : Math.hypot(para.x - de.x, para.y - de.y) * 1.45;
}

// Pontos do passeio dele vagando pela Casa Assombrada (espelho de
// Scene.tsx): vagando, na tela ele passeia por todos os cômodos —
// sala, quarto, banheiro e cozinha — trocando de ponto a cada 9s. O
// servidor não sabe em qual ponto do passeio ele está quando um
// cuidado começa (o ponto guardado da atividade "vagando" é um só,
// na sala), e era esse o furo que restava no Conforto (Rafa,
// 26/12/2026): clicado com ele passeando pelo banheiro, a estimativa
// partia da sala e a barrinha enchia com ele ainda andando até a
// lareira. Origem segura do vagando na casinha = o ponto de passeio
// com o caminho MAIS LONGO até o objeto: a barrinha nunca começa a
// encher durante o caminho, esteja ele onde estiver do passeio.
const CASINHA_PASSEIO_VAGANDO: Array<{ x: number; y: number }> = [
  { x: 82, y: 164 },
  { x: 82, y: 94 },
  { x: 226, y: 92 },
  { x: 210, y: 168 },
  { x: 62, y: 150 },
  { x: 70, y: 96 },
];
export function pontoDePartidaSeguroCasinha(para: {
  x: number;
  y: number;
}): { x: number; y: number } {
  let pior: { x: number; y: number } = CASINHA_PASSEIO_VAGANDO[0] as {
    x: number;
    y: number;
  };
  let piorDist = -1;
  for (const p of CASINHA_PASSEIO_VAGANDO) {
    const d = comprimentoCaminhoCasinha(p, para);
    if (d > piorDist) {
      piorDist = d;
      pior = p;
    }
  }
  return pior;
}

export function tempoAteAreaDoObjetoMs(
  de: { x: number; y: number },
  para: { x: number; y: number },
  opts: { casinha?: boolean } = {},
): number {
  if (opts.casinha) {
    const caminho = comprimentoCaminhoCasinha(de, para) - RAIO_AREA_OBJETO;
    if (caminho <= 0) return 0;
    // +700ms de folga: desvios de móvel do caminho real e o compasso
    // dos quadros da tela — a barrinha prefere começar um tiquinho
    // depois da chegada a começar durante o caminho.
    return Math.min(14_000, (caminho * 1000) / VELOCIDADE_ANDADA + 700);
  }
  const distancia = Math.hypot(para.x - de.x, para.y - de.y) - RAIO_AREA_OBJETO;
  if (distancia <= 0) return 0;
  return Math.min(12_000, (distancia * 1.45 * 1000) / VELOCIDADE_ANDADA);
}

// ---------------------------------------------------------------------------
// Barrinhas com sentido real (Rafa, 23/12/2026): necessidade baixa não
// mata nem pune a Guardiã, mas muda o comportamento dele de verdade.
// Abaixo de 45 ela já incomoda; abaixo de 30 aperta; no limite ela
// interrompe o que ele estiver fazendo e ele vai resolver — perdendo
// tempo de dica, de história e de exploração naquele trecho do dia.
//   fome baixa    → irritado e disperso (concentra menos, projeto e
//                   descoberta rendem menos)
//   sono baixo    → cabeça pesando: a conclusão das dicas não encaixa
//                   (ele pode errar, então espera descansar — nenhuma
//                   dica é desmentida) e a história sai confusa, como
//                   rascunho
//   banho baixo   → poeira espectral grudenta afasta familiar: ele adia
//                   a conversa até tomar banho
//   banheiro baixo→ agoniado, sem conseguir se concentrar em nada
//   lazer baixo   → triste, sem vontade de explorar nem de lugar novo
// Ele é DEPENDENTE (Rafa, 23/12/2026): não preenche necessidade
// sozinho, nunca. Só a Guardiã manda cuidar, clicando no item de
// cada uma (geladeira, privada, banheira, tapete da lareira, cama).
// Se qualquer barrinha chegar a 20%, ele trava: não consegue fazer
// mais nada — sem explorar, sem familiar, sem descoberta — até a
// Guardiã mandar ele se cuidar, com o popup "Preciso me cuidar! Não
// consigo fazer mais nada agora!" na tela. (Rafa, 24/12/2026: a
// trava era a 30%, agora é a 20%.)
// ---------------------------------------------------------------------------
export const NEED_LIMIT: Record<NeedKey, number> = {
  banheiro: 20,
  sono: 20,
  fome: 20,
  banho: 20,
  lazer: 20,
};
export type NeedLevel = "bem" | "incomodando" | "apertando" | "limite";
export const needLevelOf = (value: number, key: NeedKey): NeedLevel =>
  value <= NEED_LIMIT[key]
    ? "limite"
    : value < 45
      ? "apertando"
      : value < 60
        ? "incomodando"
        : "bem";

/** Alguma necessidade no limite: ele está travado esperando cuidado. */
export const travadoPorCuidado = (state: StateRow): boolean =>
  state.desmaiadoEm == null &&
  NEED_KEYS.some((key) => state[key] <= NEED_LIMIT[key]);

// ---------------------------------------------------------------------------
// Casa, necessidade e mesa de escrever (Rafa, 23/12/2026):
// - Se ele estiver fazendo algo em casa em relação às necessidades
//   dele (dormir, comer, banheiro, banho ou lazer na Casa
//   Assombrada), ele espera a ação acabar + 1 minuto de tempo REAL
//   para mudar sozinho de lugar. A espera vale só para a saída
//   autônoma: ordem da Guardiã (Lugares/Mortuário) e cuidado clicado
//   por ela continuam mandando na hora.
// - A mesa do quarto é só para escrever Mortuário ou Livro, e para
//   escrever qualquer um dos dois ele vai obrigatoriamente até lá —
//   de onde estiver, senta na mesa e escreve de lá. Enquanto está
//   escrevendo na mesa, também não sai de casa sozinho no meio.
// - A escrita na mesa dura NO MÁXIMO 5 segundos reais (Rafa,
//   24/12/2026): ele usa a mesa e sai — vai viver. Nada de ficar
//   um tempão em casa escrevendo: Mortuário e Livro nascem na
//   mesma ida, mas o ponto da mesa vence em 5 segundos.
// ---------------------------------------------------------------------------
export const ESPERA_CASA_NECESSIDADE_MS = 60_000; // 1 minuto real
export const ESCRITA_MESA_MS = 5_000; // 5 segundos reais escrevendo na mesa, no máximo

const ATIVIDADES_DE_NECESSIDADE: ReadonlySet<Activity> = new Set([
  "dormindo",
  "comendo",
  "banheiro",
  "banho",
  "lazer",
]);

export const atividadeDeNecessidade = (activity: Activity): boolean =>
  ATIVIDADES_DE_NECESSIDADE.has(activity);

/** Ele está sentado na mesa do quarto escrevendo neste instante? */
export const escrevendoNaMesa = (state: StateRow, at: number): boolean =>
  state.currentSceneId === "casinha" &&
  state.currentSpotId === "mesinha-quarto" &&
  state.currentSpotUntil != null &&
  state.currentSpotUntil > at;

// Parada ao lado do Homem Rico (Rafa, 26/12/2026): SEMPRE que ele
// fala com o Homem Rico — e só com ele —, fica pelo menos 5
// segundos reais parado ao lado dele antes de seguir a vida. A
// marca é o ponto especial "ao-lado-do-rico" em currentSpot*
// (gravada quando o encontro com ele é registrado, em
// syncProgression); enquanto ela vale, a ida a outro familiar e a
// ida à mesa escrever esperam — a ordem da Guardiã e o cuidado
// clicado por ela não passam por esses funis e seguem mandando.
export const PARADA_RICO_MS = 5_000;
export const aoLadoDoRico = (state: StateRow, at: number): boolean =>
  state.currentSpotId === "ao-lado-do-rico" &&
  state.currentSpotUntil != null &&
  state.currentSpotUntil > at;

/**
 * Instante real em que ele fica liberado para sair da Casa
 * Assombrada por vontade própria: o maior entre o fim da espera
 * pós-necessidade e o fim da escrita na mesa. 0 = liberado já.
 */
export const casaLiberadoEm = (state: StateRow): number =>
  state.currentSceneId !== "casinha"
    ? 0
    : Math.max(
        state.casaNecessidadeLiberadoEm ?? 0,
        state.currentSpotId === "mesinha-quarto"
          ? (state.currentSpotUntil ?? 0)
          : 0,
      );

/** Pode mudar de lugar sozinho neste instante? (Ordem da Guardiã não passa por aqui.) */
export const podeMudarSozinhoDeLugar = (state: StateRow, at: number): boolean =>
  at >= casaLiberadoEm(state);

// ---------------------------------------------------------------------------
// Teto de 1 minuto real PARADO por cenário + comando da Guardiã
// (Rafa, 24/12/2026, ajuste na mesma noite): se ela manda ele para
// um lugar (aba Lugares ou pelo Mortuário), ele SAI e vai na hora —
// e pronto: NÃO existe mais o "sim" de ficar 1 minuto garantido no
// lugar mandado; vontade própria, projeto e familiar podem tirar
// ele de lá em seguida, como em qualquer cenário. EXCEÇÃO da
// escrita (Rafa, 24/12/2026, reforço): a ordem INTERROMPE a
// escrita na hora — se ele está escrevendo na mesa, levanta e vai
// — e a escrita não chama ele de volta para a mesa enquanto o
// minuto da ordem não vence (trava em irParaMesaEscrever).
// O teto de 1 minuto vale só para ele PARADO: ficou 1 minuto real
// no mesmo cenário só vagando (sem atividade engajada), ele troca
// para outro lugar liberado — primeiro o do familiar que está
// esperando conversa, depois o do objeto que uma dica apontou,
// senão o menos visitado. Ocupado de verdade (lazer, pensando,
// projeto, conversa, escrita na mesa), ele fica o tempo da
// atividade, sem corte no meio. Dormindo, cuidando de necessidade,
// travado esperando cuidado, barrado pela Navy ou no teste da
// Capela, ele não sai: são as regras maiores de sempre.
// ordem_guardia_* continua gravando a última ordem dela (registro),
// mas não segura ele em lugar nenhum.
// ---------------------------------------------------------------------------
export const LIMITE_CENARIO_MS = 60_000; // 1 minuto real parado por cenário, no máximo

/** Desde quando conta a presença dele no cenário atual: a chegada. */
export const inicioPresencaNoCenario = (state: StateRow): number =>
  state.sceneEnteredAt;

/** Ele está parado neste cenário: só vagando, sem atividade engajada. */
export const paradoNoCenario = (state: StateRow): boolean =>
  state.activity === "vagando";

// Reentrância da ida à mesa: entrar na casinha pode achar a manta e
// gerar a mensagem do achado, que também escreve na mesa — ele já
// está lá, só renova o ponto, sem recursão.
const indoParaMesa = new WeakSet<StateRow>();

/**
 * Vai obrigatoriamente até a mesa do quarto para escrever (Mortuário
 * ou Livro) e senta lá. Devolve false só nos estados em que ele não
 * pode se mover de jeito nenhum — desmaiado, final/transcendência,
 * travado no teste da Capela, barrado pela Navy na boca da caverna
 * ou travado esperando cuidado: aí a escrita sai de onde ele está,
 * porque mover ele quebraria aquela regra maior.
 * No meio de uma necessidade física em casa (dormindo, comendo,
 * banheiro, banho), a mesa espera a ação acabar: o ponto fica
 * válido até o fim da ação mais a duração da escrita (5 segundos
 * reais, no máximo), e ele senta na mesa nesse instante — a
 * necessidade não é interrompida pela escrita, e a escrita
 * continua curta: usa a mesa e sai.
 */
export async function irParaMesaEscrever(
  ctx: Ctx,
  state: StateRow,
  at: number,
  opts: {
    sceneRows?: SceneRow[];
    objectRows?: ObjectRow[];
    duracaoMs?: number;
  } = {},
): Promise<boolean> {
  if (
    state.desmaiadoEm != null ||
    state.finalEstado ||
    state.testeTravadoCapela ||
    state.aguardandoAdjetivos ||
    navyDesafioAtivo(state) ||
    travadoPorCuidado(state) ||
    // Parado ao lado do Homem Rico depois de falar com ele
    // (Rafa, 26/12/2026): a escrita espera os 5 segundos da
    // parada acabarem, que nem espera os outros impedimentos.
    aoLadoDoRico(state, at)
  ) {
    return false;
  }
  // Ordem da Guardiã interrompe a escrita na hora (Rafa,
  // 24/12/2026, reforço): se ela acabou de mandar ele para outro
  // lugar (ordem com menos de 1 minuto real para um cenário que não
  // é a casinha), a escrita NÃO chama ele de volta para a mesa —
  // nem na mesma abertura da ordem (o loadWorld logo depois do
  // comando rodava o Mortuário mínimo do dia e a ida à mesa
  // teleportava ele de volta para casa antes de ela ver ele chegar
  // no lugar mandado), nem enquanto o minuto da ordem não vence.
  // A escrita espera e tenta de novo numa decisão seguinte, que
  // nem nos outros impedimentos da mesa. Isto NÃO é trava geral de
  // permanência: vontade própria, projeto e familiar seguem livres
  // no lugar mandado — só a escrita, que é quem teletransporta ele
  // para a casinha, espera o minuto da ordem.
  if (
    state.ordemGuardiaCenaId != null &&
    state.ordemGuardiaCenaId !== "casinha" &&
    state.ordemGuardiaEm != null &&
    at - state.ordemGuardiaEm < LIMITE_CENARIO_MS &&
    state.currentSceneId === state.ordemGuardiaCenaId
  ) {
    return false;
  }
  const duracaoMs = opts.duracaoMs ?? ESCRITA_MESA_MS;
  // Conforto entra aqui também (correção da Rafa, 26/12/2026):
  // se aquecendo na lareira é cuidado que nem os outros — a
  // escrita espera a ação acabar, senão a ida à mesa puxava ele
  // da lareira no meio do Conforto e a pose nunca aparecia.
  const necessidadeFisica =
    state.activity === "dormindo" ||
    state.activity === "comendo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "lazer";
  const spotUntil = necessidadeFisica
    ? Math.max(at + duracaoMs, state.activityEndsAt + duracaoMs)
    : at + duracaoMs;
  if (indoParaMesa.has(state)) {
    state.currentSpotId = "mesinha-quarto";
    state.currentSpotUntil = Math.max(state.currentSpotUntil ?? 0, spotUntil);
    return state.currentSceneId === "casinha";
  }
  indoParaMesa.add(state);
  try {
    if (state.currentSceneId !== "casinha") {
      const db = ctx.db<typeof schema>();
      const sceneRows =
        opts.sceneRows ?? (await db.select().from(schema.scenes));
      const objectRows =
        opts.objectRows ?? (await db.select().from(schema.worldObjects));
      const casa = sceneRows.find((sc) => sc.id === "casinha");
      if (!casa || casa.status !== "liberado") return false;
      await enterScene(ctx, state, casa, objectRows, at, {
        spotId: "mesinha-quarto",
        spotUntil,
      });
    } else {
      state.currentSpotId = "mesinha-quarto";
      state.currentSpotUntil = Math.max(state.currentSpotUntil ?? 0, spotUntil);
    }
    if (state.currentSceneId !== "casinha") return false;
    state.currentSpotId = "mesinha-quarto";
    state.currentSpotUntil = Math.max(state.currentSpotUntil ?? 0, spotUntil);
    const db = ctx.db<typeof schema>();
    await db
      .update(schema.ghostState)
      .set({
        currentSceneId: state.currentSceneId,
        sceneEnteredAt: state.sceneEnteredAt,
        wantsToVisitSceneId: state.wantsToVisitSceneId,
        currentSpotId: state.currentSpotId,
        currentSpotUntil: state.currentSpotUntil,
        casaNecessidadeLiberadoEm: state.casaNecessidadeLiberadoEm,
      })
      .where(eq(schema.ghostState.id, 1));
    return true;
  } finally {
    indoParaMesa.delete(state);
  }
}

/** Todas as necessidades em 0%: desmaio por falta de cuidados. */
export const todasNecessidadesZeradas = (
  state: Pick<StateRow, NeedKey>,
): boolean => NEED_KEYS.every((key) => state[key] <= 0);

/** Ele já desmaiou nesta vida: não levanta mais, só observar/Nova alma. */
export const desmaiado = (state: Pick<StateRow, "desmaiadoEm">): boolean =>
  state.desmaiadoEm != null;
export const NEED_EFFECT: Record<NeedKey, string> = {
  fome: "irritado e disperso, concentrando mal",
  banheiro: "agoniado, sem conseguir se concentrar",
  banho: "com poeira espectral grudenta — familiar fica longe",
  lazer: "triste, sem vontade de explorar",
  sono: "de cabeça pesando — dica não encaixa e história sai confusa",
};
export const NEED_ITEM: Record<
  NeedKey,
  { item: string; activity: Activity; acao: string }
> = {
  fome: { item: "geladeira", activity: "comendo", acao: "comer" },
  banheiro: { item: "privada", activity: "banheiro", acao: "usar a privada" },
  banho: { item: "banheira", activity: "banho", acao: "tomar banho" },
  lazer: { item: "tapete da lareira", activity: "lazer", acao: "brincar um pouco" },
  sono: { item: "cama", activity: "dormindo", acao: "dormir" },
};
export interface NeedEffectNow {
  key: NeedKey;
  value: number;
  level: Exclude<NeedLevel, "bem">;
  efeito: string;
}
/** Efeitos ativos agora (necessidades abaixo de 45), do pior para o menos pior. */
export function needEffectsNow(
  state: Pick<StateRow, NeedKey>,
): NeedEffectNow[] {
  return NEED_KEYS.map((key) => ({
    key,
    value: state[key],
    level: needLevelOf(state[key], key),
    efeito: NEED_EFFECT[key],
  }))
    .filter(
      (e): e is NeedEffectNow => e.level !== "bem",
    )
    .sort((a, b) => a.value - b.value);
}
/**
 * Quanto ele consegue se concentrar agora (0.25–1): fome dispersa,
 * banheiro agonia, sono pesa. Multiplica chance de descoberta,
 * fragmento, experimento e etapa de projeto — cuidar das barrinhas
 * rende vida de verdade, descuidar rende tropeço, nunca morte.
 */
export function concentracao(state: Pick<StateRow, NeedKey>): number {
  let fator = 1;
  if (state.fome < 45) fator -= (45 - state.fome) / 90;
  if (state.banheiro < 45) fator -= (45 - state.banheiro) / 75;
  if (state.sono < 45) fator -= (45 - state.sono) / 100;
  if (state.lazer < 35) fator -= (35 - state.lazer) / 140;
  return Math.min(1, Math.max(0.25, fator));
}

const THOUGHTS: Record<Activity, string[]> = {
  dormindo: ["Zzz... só mais cinco minutos de eternidade...", "Sonhando com um lugar que eu quase lembro...", "Zzz... cobertor imaginário... zzz..."],
  comendo: ["Amora espectral tem gosto de lembrança doce.", "Será que fantasma engorda? Pergunta pra depois.", "Amora espectral, doce. Boa vizinha, a amoreira."],
  banheiro: ["Privacidade, por favor! Até fantasma tem limites.", "Nada pra ver aqui. Literalmente.", "Um minuto... já volto a assombrar."],
  banho: ["A névoa brilha igual à lua.", "Esfrega, esfrega... cheiro de noite limpa.", "Bolhas de névoa! Uma virou um planeta."],
  lazer: ["E se o vaga-lume for um farol de navios minúsculos?", "Desmontei o rádio velho. Agora o bicho chia uma música.", "Inventei três histórias ao mesmo tempo. Todas boas."],
  vagando: ["Essa lápide aqui tem uma história. Eu sinto.", "Contando passos que não fazem barulho...", "O cemitério é roxo. Eu gosto de roxo, acho."],
  pensando: ["Quem eu era? Quem eu quero ser?", "Se eu não lembro meu nome, posso escolher um?", "Pensando em muitas histórias ao mesmo tempo...", "Quem eu era quando vivi? Eu descubro sozinho, pedaço por pedaço.", "Quantos anos eu tinha? Não vou perguntar pra Guardiã, não. Isso é meu pra descobrir."],
};

const THOUGHTS_BY_SCENE: Partial<Record<SceneId, Partial<Record<Activity, string[]>>>> = {
  caverna: {
    dormindo: ["Zzz... o musgo é macio e os cristais fazem luz de abajur...", "Zzz... eco de sono... zzz..."],
    lazer: ["Esse cristal canta quando eu encosto. Ou eu que imagino?", "Contando cristais: um, dois... perdi a conta de novo."],
    vagando: ["Eco! Eco... respondeu de volta. Somos amigos agora.", "A caverna é roxa por dentro também. Meu tipo de lugar."],
    pensando: ["Será que eu já morei numa caverna? Parece familiar...", "Pensando com eco: as ideias voltam maiores."],
  },
  casinha: {
    dormindo: ["Zzz... cama de verdade... que luxo espectral...", "Zzz... o quarto é quieto... zzz..."],
    comendo: ["A geladeira faz um barulho baixo. E tem comida gelada. Boa.", "Lanche da geladeira, na cozinha. Chique, né."],
    banheiro: ["Privacidade, por favor. Até fantasma tem limites.", "Nada pra ver aqui. Literalmente."],
    banho: ["Cortina fechada, bolhas subindo. Banho de banheira é outro nível.", "Esfrega, esfrega... cheiro bom."],
    lazer: ["A lareira da sala faz barulho de chuva.", "Inventei uma história sobre quem morava aqui. Era gentil, acho."],
    vagando: ["Cada cômodo dessa casa tem uma história esperando.", "Sala, quarto, banheiro, cozinha. Tô conhecendo a casa direito."],
    pensando: ["Será que um dia eu tive uma casa? Com quarto e mesa pra escrever?", "Pensando no tapete da sala: a lareira ajuda a pensar."],
  },
  capela: {
    dormindo: ["Zzz... as velas fazem luz vermelha... zzz...", "Zzz... banco duro, mas o silêncio é macio..."],
    lazer: ["As velas tremem que nem coração. Quem acende vela aqui?", "Esse silêncio da capela escuta de volta. Eu gosto."],
    vagando: ["Capela escura, vela acesa. Alguém cuida daqui. Ou alguma coisa.", "Entre um banco e outro, o chão guarda histórias."],
    pensando: ["Pensando na frente da fogueira: já sentei num lugar assim antes?", "A luz vermelha das velas me deixa quieto por dentro."],
  },
  floresta: {
    dormindo: ["Zzz... a floresta faz barulho de folha... zzz...", "Zzz... vaga-lume de abajur... zzz..."],
    lazer: ["Os vaga-lumes moram aqui agora. A gente se entende.", "Contando vaga-lume na floresta: um, dois... perdi a conta, feliz."],
    vagando: ["Floresta roxa, tronco caído, névoa baixa. Meu tipo de lugar.", "Cada árvore torta daqui tem uma história. Eu sinto."],
    pensando: ["Pensando na floresta: será que eu já andei por um lugar assim?", "O Seu Pedro Preto descansa aqui. Pedra paciente, floresta quieta."],
  },
  salao: {
    dormindo: ["Zzz... poltrona de luxo... zzz...", "Zzz... o lustre balança devagar... zzz..."],
    lazer: ["Mesa posta pra ninguém. Vou inventar quem vinha jantar aqui.", "Tapete vermelho, vela acesa. Chique e sombrio ao mesmo tempo."],
    vagando: ["Salão vermelho, retrato antigo me olhando. Oi, retrato.", "Luxo de verdade, silêncio de cemitério. Combina comigo, acho."],
    pensando: ["Pensando no Salão Grande: quem morava num lugar assim?", "A luz vermelha das velas daqui é bonita. Pesada, mas bonita."],
  },
  praia: {
    dormindo: ["Zzz... o mar preto bate devagar... zzz...", "Zzz... areia escura, lua grande... zzz..."],
    lazer: ["Desenhei uma história na areia escura. O mar apagou. Tudo bem.", "Conchinha escura na areia. Tesouro da praia."],
    vagando: ["A Praia: lápide na areia, mar preto. É do meu mundo mesmo.", "Areia escura, cerca torta, silêncio. Ninguém vem visitar aqui."],
    pensando: ["Pensando na praia: o mar daqui lembra alguma coisa de mim?", "A lua sobre o mar preto me deixa quieto por dentro."],
  },
  rua: {
    dormindo: ["Zzz... poste piscando lá longe... zzz...", "Zzz... estrada quieta... zzz..."],
    lazer: ["Encruzilhada no meio do nada. Inventei um destino pra cada caminho.", "A placa não tem nome. Vou inventar um nome pra ela."],
    vagando: ["Quatro caminhos, nenhum nome. A Rua é estranha. Eu gosto.", "Névoa andando sozinha na estrada. Oi, névoa."],
    pensando: ["Pensando na encruzilhada: pra onde cada caminho vai?", "Poste de luz roxa piscando. Parece que ele sabe um segredo."],
  },
  rio: {
    dormindo: ["Zzz... o rio corre devagar do meu lado... zzz...", "Zzz... água escura, névoa baixa... zzz..."],
    lazer: ["Joguei uma pedrinha no rio. Plop. O Feiticeiro rosnou do outro lado. Desculpa, desculpa.", "Contando as pedras da margem. Do meu lado, sempre — ele que fique no dele."],
    vagando: ["Margem de baixo é meu lugar. O rio divide, eu respeito. Ainda bem que divide.", "Água roxa correndo, névoa por cima. Pesado e bonito. E ele lá longe, ainda bem."],
    pensando: ["Pensando olhando o rio: por que o Feiticeiro me odeia tanto? Eu nem fiz nada.", "Ele tá me encarando de novo, do outro lado. Eu encaro a água. Melhor."],
  },
  cais: {
    dormindo: ["Zzz... a água bate nas estacas... zzz...", "Zzz... o barco balança e eu balanço junto... zzz..."],
    lazer: ["Contei as tábuas do cais. Perdi a conta na metade. Começo de novo, feliz.", "A lamparina roxa faz a névoa brilhar. Bonito e pesado ao mesmo tempo."],
    vagando: ["Cais vazio, barco vazio, água preta. É do meu mundo mesmo.", "As tábuas rangem baixinho quando eu passo. Oi, cais."],
    pensando: ["Pensando na beira do cais: pra onde esse barco vazio ia?", "A água daqui lembra alguma coisa de mim? Fico olhando, quieto."],
  },
  cidade: {
    dormindo: ["Zzz... banco de veludo, avenida acesa... zzz...", "Zzz... as luzinhas vigiam meu sono... zzz..."],
    lazer: ["Contei as janelas acesas. Perdi a conta. Começo de novo, feliz.", "Inventei uma história pra cada vitrine. Todas boas."],
    vagando: ["Cidade acesa, prédio roxo, relógio parado. É do meu mundo mesmo.", "Tanta luz e ninguém na rua. Oi, Cidade. Sou só eu."],
    pensando: ["Pensando na calçada: quem morava nesses prédios?", "O relógio da torre parou que horas? Fico olhando, quieto."],
  },
};

const FRAGMENT_POOL = [
  "Descobriu que adora contar vaga-lumes até perder a conta — e recomeçar feliz.",
  "Lembrou do cheiro de chuva em telha quente. Não sabe de onde, mas sorriu.",
  "Percebeu que conversa com as lápides como se fossem vizinhas antigas.",
  "Inventou um nome para cada árvore torta do cemitério.",
  "Aprendeu a assobiar sem boca. Não sabe explicar, mas funciona.",
  "Percebeu que o roxo do cemitério combina com o humor dele na maioria dos dias.",
  "Lembrou de uma risada — talvez a dele. Guardou o som com carinho.",
  "Aprendeu que pedir uma coisa à Guardiã não diminui ninguém — mas descobrir quem ele é, isso é só dele.",
  "Decidiu que descobrir quem ele era quando viveu é o maior foco dele, e que vai responder sozinho.",
  "Percebeu que cada história que ele acha que inventou pode ser uma pista de quem ele era. Agora ele escreve prestando atenção.",
  "Fez as pazes com o banho de névoa e luar: agora é quase um ritual favorito.",
  "Inventou uma constelação nova e deu a ela o nome de uma história.",
  "Lembrou que já teve medo do escuro. Hoje, faz parte do escuro — e está tudo bem.",
  "Descobriu que construir quem ele é pode ser tão bonito quanto lembrar.",
];

// O mesmo fragmento na voz dele, em primeira pessoa, para Pensamentos.
// Na aba Identidade o registro continua como está; aqui é ele pensando.
const FRAGMENT_THOUGHTS: Record<string, string> = {
  "Descobriu que adora contar vaga-lumes até perder a conta — e recomeçar feliz.":
    "Cara, eu adoro contar vaga-lume até perder a conta. Aí começo de novo, feliz da vida.",
  "Lembrou do cheiro de chuva em telha quente. Não sabe de onde, mas sorriu.":
    "Cheiro de chuva em telha quente. Não sei de onde veio isso, mas eu sorri.",
  "Fez um rádio velho chiar uma música. Tecnologia o deixa orgulhoso.":
    "Fiz um rádio chiar uma música. Tecnologia me deixa orgulhoso, tá?",
  "Percebeu que conversa com as lápides como se fossem vizinhas antigas.":
    "Pera. Eu converso com as lápides igual vizinha antiga. E daí, né. Elas são boas ouvintes.",
  "Descobriu que é motivado: quando começa uma coisa, gosta de terminar.":
    "Eu sou motivado, cara. Comecei uma coisa, eu termino. Descanso também, mas termino.",
  "Inventou um nome para cada árvore torta do cemitério.":
    "Inventei um nome pra cada árvore torta daqui. Agora elas são oficialmente minhas vizinhas.",
  "Lembrou que gostava de animais. Os vaga-lumes que o digam.":
    "Acho que eu gostava de animais. Os vaga-lumes que digam, né.",
  "Aprendeu a assobiar sem boca. Não sabe explicar, mas funciona.":
    "Aprendi a assobiar sem boca. Não sei explicar. Funciona, pronto.",
  "Descobriu que histórias o acalmam: inventa uma sempre que fica confuso.":
    "História me acalma. Fico confuso, invento uma. Funciona quase sempre.",
  "Percebeu que o roxo do cemitério combina com o humor dele na maioria dos dias.":
    "O roxo daqui combina com meu humor na maioria dos dias. Isso é bom, né?",
  "Lembrou de uma risada — talvez a dele. Guardou o som com carinho.":
    "Lembrei de uma risada. Talvez fosse minha. Guardei o som aqui comigo.",
  "Aprendeu que pedir uma coisa à Guardiã não diminui ninguém — mas descobrir quem ele é, isso é só dele.":
    "Pedir uma coisa pra Guardiã não me diminui. Mas descobrir quem eu sou? Isso é só meu. Não peço, não. Eu descubro.",
  // Texto antigo do mesmo fragmento (histórico já registrado): a voz dele
  // acompanha a diretriz nova sem reescrever o registro da Identidade.
  "Aprendeu que pedir ajuda à Guardiã não diminui ninguém, nem fantasma.":
    "Pedir uma coisa pra Guardiã não me diminui. Mas descobrir quem eu sou? Isso é só meu.",
  "Decidiu que descobrir quem ele era quando viveu é o maior foco dele, e que vai responder sozinho.":
    "Quem eu era quando vivi? Nome, idade, profissão, onde eu morava, quem eu mais amava, meu sonho, o ano e como eu morri. Maior foco da minha vida — da minha morte, né. E eu respondo sozinho.",
  "Percebeu que cada história que ele acha que inventou pode ser uma pista de quem ele era. Agora ele escreve prestando atenção.":
    "Pera. E se alguma história que eu acho que inventei for lembrança de verdade? Vou escrever prestando atenção agora. Pista por pista.",
  "Descobriu que gosta de aprender coisas inúteis e maravilhosas.":
    "Eu gosto de aprender coisa inútil e maravilhosa. Pronto, falei.",
  "Fez as pazes com a fonte da lua: banho agora é quase um ritual favorito.":
    "Fiz as pazes com a fonte da lua. Banho virou quase um ritual favorito. Quase.",
  "Fez as pazes com o banho de névoa e luar: agora é quase um ritual favorito.":
    "Fiz as pazes com o banho de névoa. Virou quase um ritual favorito. Quase.",
  "Percebeu que gentileza é o que ele mais quer ser, seja quem for.":
    "Seja quem eu for, quero ser gentil. Isso eu já sei.",
  "Inventou uma constelação nova e deu a ela o nome de uma história.":
    "Inventei uma constelação e dei nome de história pra ela. Minha, tá?",
  "Lembrou que já teve medo do escuro. Hoje, faz parte do escuro — e está tudo bem.":
    "Já tive medo do escuro. Hoje eu faço parte do escuro. E tá tudo bem.",
  "Descobriu que construir quem ele é pode ser tão bonito quanto lembrar.":
    "Construir quem eu sou pode ser tão bonito quanto lembrar. Acho que sim.",
};

// Reflexões soltas da cabeça dele (não são para a Guardiã: são ele consigo).
const REFLECTIONS = [
  "Pensei em um monte de história hoje. Tudo junto. Minha cabeça é bagunçada, né.",
  "O cemitério estava tão roxo hoje que eu me senti em casa. Isso é bom, né? Acho que é. Vou considerar bom.",
  "Ainda não sei quem eu sou. Mas tô gostando de descobrir.",
  "Os vaga-lumes piscam e eu finjo que entendi tudo. Eles piscam de volta. Acho que somos amigos. Acho.",
  "Ser fantasma é estranho, mas tem vantagem: nunca tropeço nas lápides. Eu atravesso. Elegante. Quase sempre.",
  "Aprendi uma coisa nova hoje. Contei pra árvore. Ela balançou. Conta como resposta, né.",
  "Quem eu era quando vivi me acompanha todo dia. Não peço resposta pra Guardiã. Eu junto pista por pista, sozinho.",
  "Às vezes bate a vontade de perguntar pra Guardiã quem eu era. Aí eu lembro: não. Isso eu descubro vivendo.",
];

const REQUESTS: Partial<Record<NeedKey, string[]>> = {
  fome: ["Guardiã, tô com fome. Se aparecer um lanche um dia, eu aceito, tá?", "Guardiã, as amoras são boas, mas eu sonho com um lanche diferente, tá?"],
  sono: ["Guardiã, um cobertor macio seria tão bom... se der um dia.", "Guardiã... sono. Um cobertor me faria o fantasma mais feliz do cemitério."],
  banho: ["Guardiã, uma espuma cheirosa pro banho seria perfeita, viu?", "Guardiã, se aparecer uma espuma por aqui, eu prometo não adiar o banho. Tanto."],
  lazer: ["Guardiã, tô entendiado. Um livro ou brinquedo ajudava muito.", "Guardiã, queria aprender uma coisa nova. Qualquer coisa diferente já me distrai por horas."],
};

/**
 * Diretriz das perguntas de quem ele era: ele nunca pede à Guardiã os próprios
 * dados (nome, idade, gênero, como morreu) nem que ela descubra por ele.
 * Contar descoberta, dúvida e sentimento pode; pedir a resposta, não.
 * Usado para barrar qualquer texto gerado que escorregue para o pedido.
 */
const PEDE_DADOS_PROPRIOS: RegExp[] = [
  // Pergunta direta pede resposta; compartilhar a dúvida ("não sei qual
  // é meu nome", "pensei em quantos anos eu tinha") é permitido.
  /qual (é|era) (o )?meu nome\s*\?/i,
  /quantos anos eu (tenho|tinha)\s*\?/i,
  /qual (é|era) (a )?minha idade\s*\?/i,
  /qual (é|era) (o )?meu gênero\s*\?/i,
  /como (foi que )?eu morri\s*\?/i,
  /(você|vc|Guardiã|Guardião)[^.!?]{0,40}\b(sabe|conhece|lembra|descobriu)\b[^.!?]{0,40}(meu nome|minha idade|meu gênero|como (eu )?morri|quem eu (sou|era))/i,
  /\b(me conta|me diz|me fala|descobre pra mim|descobre por mim|me ajuda a descobrir|ajuda a descobrir|procura pra mim|pesquisa pra mim)\b[^.!?]{0,50}(meu nome|minha idade|meu gênero|como (eu )?morri|quem eu (sou|era)|quantos anos)/i,
  /\b(se um nome|se você (souber|descobrir|lembrar)|se souber)\b[^.!?]{0,50}(me conta|me diz|me fala)/i,
];

export function pedeDadosProprios(text: string): boolean {
  return PEDE_DADOS_PROPRIOS.some((re) => re.test(text));
}

export interface GhostClock {
  day: number;
  hour: number; // 0-24 fracionário
  clock: string; // HH:MM dele
  phase: "madrugada" | "manhã" | "tarde" | "noite";
}

export function ghostClockOf(bornAt: number, at: number): GhostClock {
  const elapsed = Math.max(0, at - bornAt);
  const day = Math.floor(elapsed / REAL_MS_PER_GHOST_DAY) + 1;
  const frac = (elapsed % REAL_MS_PER_GHOST_DAY) / REAL_MS_PER_GHOST_DAY;
  const hour = frac * 24;
  const hh = Math.floor(hour);
  const mm = Math.floor((hour - hh) * 60);
  const clock = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  const phase = hour < 6 ? "madrugada" : hour < 12 ? "manhã" : hour < 18 ? "tarde" : "noite";
  return { day, hour, clock, phase };
}

/**
 * Log nunca no futuro (Rafa, 23/12/2026): pensamento das 22:14 com o
 * relógio dele nas 19:50 não existe. Registro gravado adiantado
 * (relógio deslocado por pausa/recalibragem depois da gravação) é
 * exibido no horário atual dele, nunca à frente do relógio do topo.
 */
export function clampLogClock(
  atual: GhostClock,
  ghostDay: number,
  ghostClock: string,
): { ghostDay: number; ghostClock: string } {
  const minutos = (clock: string) => {
    const [h = 0, m = 0] = clock.split(":").map(Number);
    return h * 60 + m;
  };
  const adiantado =
    ghostDay > atual.day ||
    (ghostDay === atual.day && minutos(ghostClock) > minutos(atual.clock));
  return adiantado
    ? { ghostDay: atual.day, ghostClock: atual.clock }
    : { ghostDay, ghostClock };
}

/**
 * Carimbo coerente dos registros (Rafa, 24/12/2026 — os horários do
 * Livro do Fantasma ainda saíam errados: história carimbada às 08:20
 * com o relógio dele em 03:31). O texto gravado (ghostDay/ghostClock)
 * foi calculado com o bornAt da época; quando a escala do dia mudou
 * ou o relógio foi reancorado, os instantes (createdAt) andaram junto
 * com o bornAt, mas o texto do carimbo, não — ele envelhece errado.
 * Derivar o carimbo do createdAt no relógio atual devolve a hora que
 * o registro tem de verdade; se a derivação cai À FRENTE do gravado
 * (pulo do sono, que desloca só o bornAt), vale o gravado. E nada
 * aparece à frente do relógio atual (o teto do clampLogClock).
 * Relógio congelado (transcendência/desmaio) é exceção: lá o bornAt
 * acompanha o tempo real a cada abertura e derivar faria os
 * registros antigos andarem para trás — vale o gravado, com o teto.
 * Desde 24/12/2026 (horários do Livro ainda errados) a dessincronia
 * é corrigida na FONTE: todo deslocamento do bornAt (pular o sono,
 * reancoragem do Dia 1 em beginLife e no congelamento de vida
 * aguardando adjetivos) desloca junto o createdAt de todas as
 * tabelas de registro, Livro incluído — derivado e texto nascem e
 * continuam iguais. Esta função fica como reparo dos registros
 * antigos, gravados antes dessa invariante existir.
 */
export function carimboCoerente(
  state: Pick<StateRow, "bornAt" | "finalEstado" | "desmaiadoEm">,
  createdAt: number,
  ghostDay: number,
  ghostClock: string,
  atual: GhostClock,
): { ghostDay: number; ghostClock: string } {
  if (state.finalEstado || state.desmaiadoEm != null) {
    return clampLogClock(atual, ghostDay, ghostClock);
  }
  const derivado = ghostClockOf(state.bornAt, createdAt);
  const minutos = (c: string) => {
    const [h = 0, m = 0] = c.split(":").map(Number);
    return h * 60 + m;
  };
  const derivadoAntes =
    derivado.day < ghostDay ||
    (derivado.day === ghostDay && minutos(derivado.clock) < minutos(ghostClock));
  const base = derivadoAntes
    ? { ghostDay: derivado.day, ghostClock: derivado.clock }
    : { ghostDay, ghostClock };
  return clampLogClock(atual, base.ghostDay, base.ghostClock);
}

type StateRow = typeof schema.ghostState.$inferSelect;

const clampNeed = (v: number) => Math.min(100, Math.max(0, v));
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)] ?? arr[0] as T;

// ---------------------------------------------------------------------------
// Nome e gênero decididos por ele: os textos NOVOS (pensamentos, diário,
// mortuário, identidade) acompanham a concordância; o histórico antigo
// nunca é reescrito. Sem nome decidido, ele é "Fantasminha"; com nome, os
// rótulos e textos novos usam o nome. Sem gênero decidido, mantém-se a
// forma atual (do Fantasminha, ele, dele); se ele decidir que é do gênero
// feminino, vira da Fantasminha / da [nome], ela, dela, obrigada...
// Os modelos de texto são escritos na forma atual e passam por genderize()
// nos funis de registro (addThoughtFlow, addEventAt, addGhostMessageAt e
// inserts de identidade) quando o gênero decidido é feminino.
// ---------------------------------------------------------------------------

export type Genero = "feminino" | "masculino";

/** Artigo + nome para rótulos: "do Fantasminha", "da Fantasminha",
 *  "do/da [nome]" com gênero sabido, "de [nome]" na dúvida. */
export function doNome(state: Pick<StateRow, "nome" | "genero">): string {
  if (!state.nome) return state.genero === "feminino" ? "da Fantasminha" : "do Fantasminha";
  if (state.genero === "feminino") return `da ${state.nome}`;
  if (state.genero === "masculino") return `do ${state.nome}`;
  return `de ${state.nome}`;
}

/** Título do livro dele: acompanha nome e gênero decididos. */
export function livroTitulo(state: Pick<StateRow, "nome" | "genero">): string {
  if (state.nome) return `Livro ${doNome(state)}`;
  return state.genero === "feminino" ? "Livro da Fantasma" : "Livro do Fantasma";
}

const FEMININE_WORDS: Array<[RegExp, string]> = [
  [/\bEle\b/g, "Ela"],
  [/\bele\b/g, "ela"],
  [/\bDele\b/g, "Dela"],
  [/\bdele\b/g, "dela"],
  [/(?<![\p{L}])o fantasminha\b/gu, "a fantasminha"],
  [/(?<![\p{L}])O fantasminha\b/gu, "A fantasminha"],
  [/(?<![\p{L}])do fantasminha\b/gu, "da fantasminha"],
  [/(?<![\p{L}])o Fantasminha\b/gu, "a Fantasminha"],
  [/(?<![\p{L}])O Fantasminha\b/gu, "A Fantasminha"],
  [/(?<![\p{L}])do Fantasminha\b/gu, "da Fantasminha"],
  [/(?<![\p{L}])ao Fantasminha\b/gu, "à Fantasminha"],
  [/(?<![\p{L}])no Fantasminha\b/gu, "na Fantasminha"],
  [/(?<![\p{L}])um fantasminha\b/gu, "uma fantasminha"],
  [/(?<![\p{L}])Um fantasminha\b/gu, "Uma fantasminha"],
  [/(?<![\p{L}])o fantasma\b/gu, "a fantasma"],
  [/(?<![\p{L}])um fantasma\b/gu, "uma fantasma"],
  [/(?<![\p{L}])do Fantasma\b/gu, "da Fantasma"],
  [/\bObrigado\b/g, "Obrigada"],
  [/\bobrigado\b/g, "obrigada"],
  [/\borgulhoso\b/g, "orgulhosa"],
  [/\bentendiado\b/g, "entendiada"],
  [/\bcansado\b/g, "cansada"],
  [/\bsozinho\b/g, "sozinha"],
  // Sem diminutivo (Rafa, 23/12/2026), a concordância mira só as formas
  // de autorreferência: "quarto quieto" e "parque quieto" não mudam.
  [/\bFiquei quieto\b/g, "Fiquei quieta"],
  [/\btô quieto\b/g, "tô quieta"],
  [/\bTô quieto\b/g, "Tô quieta"],
  [/\baqui, quieto\b/g, "aqui, quieta"],
  [/\bme deixa quieto\b/g, "me deixa quieta"],
  [/\bmurcho\b/g, "murcha"],
  [/\btranquilo\b/g, "tranquila"],
  [/\bincomodado\b/g, "incomodada"],
  [/\bpensativo\b/g, "pensativa"],
  [/\binspirado\b/g, "inspirada"],
  [/\bcurioso\b/g, "curiosa"],
  [/\bmotivado\b/g, "motivada"],
  [/\benrolado\b/g, "enrolada"],
  [/\bsentado\b/g, "sentada"],
  [/\bdeitado\b/g, "deitada"],
  [/\bacordado\b/g, "acordada"],
  [/\banimado\b/g, "animada"],
  [/\bempolgado\b/g, "empolgada"],
  [/\bsatisfeito\b/g, "satisfeita"],
  [/\bpreparado\b/g, "preparada"],
  [/\bbem-vindo\b/g, "bem-vinda"],
  [/\borganizado\b/g, "organizada"],
  [/\bapaixonado\b/g, "apaixonada"],
  [/\bser roxo\b/g, "ser roxa"],
  [/\bRoxo, brilhante\b/g, "Roxa, brilhante"],
  [/\bcheio\b/g, "cheia"],
];

/**
 * Concordância feminina num texto novo, quando ele decidiu que é do gênero
 * feminino. Só troca formas que se referem a ele nos modelos do mundinho
 * (pronome, dele/dela, artigos de fantasminha/fantasma e adjetivos de
 * autorreferência); a Guardiã e os objetos já têm o gênero deles nos
 * modelos e não são tocados. Sem decisão (ou masculino), devolve como está.
 */
export type GuardianTitle = "guardiao" | "guardia";

/**
 * Denominação perpétua de quem guarda ele: os modelos são escritos com
 * "Guardiã" e, se a escolha foi O Guardião, os textos NOVOS trocam a
 * denominação e a concordância que se refere a ele (a Guardiã → o
 * Guardião, à → ao, da → do, pra → pro, decisão/resposta dela → dele,
 * "Ela deixou/confiou/gosta..." → "Ele..."). A "Guardiã de sono" da
 * manta (ficção) e a Navy, Guardiã da caverna, não trocam de gênero.
 *
 * Guardião/Guardiã SEMPRE com letra maiúscula (Rafa, 23/12/2026, pra
 * destacar o texto): qualquer texto novo que passe por aqui — modelo
 * do mundinho ou fala gerada — sai com o título capitalizado, mesmo
 * se vier minúsculo. O histórico já salvo foi capitalizado uma vez
 * pela migração 0028.
 */
export function guardianize(
  text: string,
  titulo: GuardianTitle | null | undefined,
  genero?: Genero | null,
): string {
  if (!text) return text;
  let out = text
    .replace(/guardiões/g, "Guardiões")
    .replace(/guardiãs/g, "Guardiãs")
    .replace(/guardião/g, "Guardião")
    .replace(/guardiã/g, "Guardiã");
  if (titulo !== "guardiao") return out;
  // Ficção e Navy mantêm o feminino mesmo com O Guardião escolhido.
  out = out
    .replace(/Guardiã de sono/g, "\u0001sono\u0001")
    .replace(/Guardiã (da|desta) caverna/g, "\u0001caverna-$1\u0001");
  // \b não enxerga o ã final (não é caractere de palavra sem a flag u),
  // então o fim da palavra é (?![\p{L}]) e o começo, (?<![\p{L}]).
  out = out
    .replace(/Ela deixou! A Guardiã deixou!/g, "Ele deixou! O Guardião deixou!")
    .replace(/\b(decisão|resposta|palavra|palavras|feedback|retorno|permissão) dela\b/g, "$1 dele")
    .replace(/\bEla (deixou|confiou|gosta|aprovou|preferiu|sabe|escreveu|respondeu|reagiu|curtiu|adorou|encoraja|desencorajou|proveu|imagino|imaginou)\b/g, "Ele $1")
    .replace(/\bela (deixou|confiou|gosta|aprovou|preferiu|sabe|escreveu|respondeu|reagiu|curtiu|adorou|encoraja|desencorajou|proveu|imaginou)\b/g, "ele $1")
    .replace(/\bMinha Guardiã(?![\p{L}])/gu, "Meu Guardião")
    .replace(/\bminha Guardiã(?![\p{L}])/gu, "meu Guardião")
    .replace(/\bpra Guardiã(?![\p{L}])/gu, "pro Guardião")
    .replace(/\bpara a Guardiã(?![\p{L}])/gu, "para o Guardião")
    .replace(/\bpela Guardiã(?![\p{L}])/gu, "pelo Guardião")
    .replace(/(?<![\p{L}])à Guardiã(?![\p{L}])/gu, "ao Guardião")
    .replace(/(?<![\p{L}])da Guardiã(?![\p{L}])/gu, "do Guardião")
    .replace(/\bna Guardiã(?![\p{L}])/gu, "no Guardião")
    .replace(/\bcom a Guardiã(?![\p{L}])/gu, "com o Guardião")
    .replace(/\bsem a Guardiã(?![\p{L}])/gu, "sem o Guardião")
    .replace(/\buma Guardiã(?![\p{L}])/gu, "um Guardião")
    .replace(/(?<![\p{L}])A Guardiã(?![\p{L}])/gu, "O Guardião")
    .replace(/(?<![\p{L}])a Guardiã(?![\p{L}])/gu, "o Guardião")
    .replace(/\bGuardiãs(?![\p{L}])/gu, "Guardiões")
    .replace(/\bGuardiã(?![\p{L}])/gu, "Guardião");
  if (genero === "feminino") {
    out = out.replace(/(?<![\p{L}])o Guardião o imaginou\b/gu, "o Guardião a imaginou");
  }
  return out
    .replace(/\u0001sono\u0001/g, "Guardiã de sono")
    .replace(/\u0001caverna-(da|desta)\u0001/g, "Guardiã $1 caverna");
}

export function genderize(
  text: string,
  genero: Genero | null | undefined,
  guardiaoTitulo?: GuardianTitle | null,
): string {
  if (!text) return text;
  // Aspas duplicadas viram uma só (Rafa, 23/12/2026).
  let out = text
    .replace(/“{2,}/g, "“")
    .replace(/”{2,}/g, "”")
    .replace(/"{2,}/g, '"')
    .replace(/“"/g, "“")
    .replace(/"”/g, "”");
  if (genero === "feminino") {
    for (const [pattern, replacement] of FEMININE_WORDS) {
      out = out.replace(pattern, replacement);
    }
  }
  return guardianize(out, guardiaoTitulo, genero);
}

/**
 * Nome decidido nos textos: onde o modelo diz "Fantasminha" (com ou sem
 * artigo) falando dele, passa a dizer o nome descoberto. Sem nome,
 * devolve como está — "Fantasminha" é a forma certa (regra imperativa
 * de nome). Descrições estáticas são escritas com "Fantasminha" e
 * exibidas por aqui; rótulos usam doNome()/livroTitulo().
 */
// Atenção: os artigos usam (?<![\p{L}]) e não \b — o \b do JS é só
// ASCII, então em "ameaça Fantasminha" o "a" final de "ameaça" parecia
// o artigo "a" e a troca colava o nome na palavra ("ameaçaBento",
// Rafa, 23/12/2026). Artigo só conta com não-letra antes dele.
export function nameize(text: string, state: Pick<StateRow, "nome" | "genero">): string {
  if (!state.nome || !text) return text;
  const nome = state.nome;
  return text
    .replace(/(?<![\p{L}])do Fantasminha\b/gu, doNome(state))
    .replace(/(?<![\p{L}])da Fantasminha\b/gu, doNome(state))
    .replace(/(?<![\p{L}])do fantasminha\b/gu, doNome(state))
    .replace(/(?<![\p{L}])da fantasminha\b/gu, doNome(state))
    .replace(/(?<![\p{L}])ao Fantasminha\b/gu, `ao ${nome}`)
    .replace(/\bà Fantasminha\b/g, `ao ${nome}`)
    .replace(/(?<![\p{L}])no Fantasminha\b/gu, `no ${nome}`)
    .replace(/\bna Fantasminha\b/g, `no ${nome}`)
    .replace(/(?<![\p{L}])O Fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])o Fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])A Fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])a Fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])O fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])o fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])Um fantasminha\b/gu, nome)
    .replace(/(?<![\p{L}])um fantasminha\b/gu, nome)
    .replace(/\bFantasminha\b/g, nome);
}

/** Spot de objeto carregado: "com Fantasminha"/"com [nome]", nunca
 *  "com ele" (regra imperativa de nome). */
export const spotComEle = (
  state: Pick<StateRow, "nome" | "genero"> | Genero | null | undefined,
): string => {
  const nome = state && typeof state === "object" ? state.nome : null;
  return `com ${nome ?? "Fantasminha"}`;
};
export const spotNasCostas = (
  state: Pick<StateRow, "nome" | "genero"> | Genero | null | undefined,
): string => {
  const nome = state && typeof state === "object" ? state.nome : null;
  const genero = state && typeof state === "object" ? state.genero : state;
  if (!nome) return genero === "feminino" ? "nas costas da Fantasminha" : "nas costas do Fantasminha";
  return `nas costas ${doNome({ nome, genero: genero ?? null })}`;
};


/** Lê a escolha perpétua O Guardião/A Guardiã e espelha no estado. */
export async function ensureGuardianProfile(
  ctx: Ctx,
  state: StateRow,
): Promise<GuardianTitle | null> {
  const db = ctx.db<typeof schema>();
  const [profile] = await db
    .select()
    .from(schema.guardianProfile)
    .where(eq(schema.guardianProfile.id, 1));
  const titulo = profile?.titulo ?? null;
  if (titulo && state.guardiaoTitulo !== titulo) {
    state.guardiaoTitulo = titulo;
    await db
      .update(schema.ghostState)
      .set({ guardiaoTitulo: titulo })
      .where(eq(schema.ghostState.id, 1));
  }
  return titulo;
}

/**
 * Grava a escolha O Guardião/A Guardiã uma única vez, para sempre:
 * se já existe, devolve a existente sem trocar. Nova alma não apaga.
 */
export async function chooseGuardianTitle(
  ctx: Ctx,
  state: StateRow,
  titulo: GuardianTitle,
  now: number,
): Promise<GuardianTitle> {
  const existing = await ensureGuardianProfile(ctx, state);
  if (existing) return existing;
  const db = ctx.db<typeof schema>();
  await db
    .insert(schema.guardianProfile)
    .values({ id: 1, titulo, chosenAt: now })
    .onConflictDoNothing();
  const [profile] = await db
    .select()
    .from(schema.guardianProfile)
    .where(eq(schema.guardianProfile.id, 1));
  const final = profile?.titulo ?? titulo;
  state.guardiaoTitulo = final;
  await db
    .update(schema.ghostState)
    .set({ guardiaoTitulo: final })
    .where(eq(schema.ghostState.id, 1));
  return final;
}

export async function ensureWorld(ctx: Ctx, now: number): Promise<StateRow> {
  const db = ctx.db<typeof schema>();
  const [existing] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (existing) {
    await ensureGuardianProfile(ctx, existing);
    // Regra base: fixa a verdade única antes de qualquer deslocamento
    // do relógio (pausa offline, escala nova) ou dica nova — a resposta
    // que as dicas apontam não muda no meio da run.
    await ensureVerdadeDaVida(ctx, existing);
    return existing;
  }
  const seeded = await seedWorld(ctx, now);
  await ensureVerdadeDaVida(ctx, seeded);
  return seeded;
}

/** Os 3 adjetivos da personalidade inicial (caixa do começo de vida). */
export function adjetivosOf(state: Pick<StateRow, "adjetivosJson">): string[] {
  if (!state.adjetivosJson) return [];
  try {
    const parsed = JSON.parse(state.adjetivosJson) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((a): a is string => typeof a === "string" && a.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

// Como cada adjetivo puxa o comportamento dele. Não há base nenhuma
// por baixo (Rafa, 24/12/2026: a base gentil, curiosa e motivada foi
// apagada) — o que determina ele são SÓ os 3 adjetivos da Guardiã, e
// a vida/feedback fazem a personalidade evoluir depois.
const ADJETIVO_PUXA: Array<{ radicais: string[]; drive: DriveKey; atividades: Activity[] }> = [
  { radicais: ["curios", "explor", "aventureir", "fuç", "observador"], drive: "curiosidade", atividades: ["vagando"] },
  { radicais: ["criativ", "artista", "invent", "sonhador", "imaginativ", "escritor", "poeta"], drive: "criacao", atividades: ["lazer"] },
  { radicais: ["calm", "tranquil", "seren", "preguiç", "sonolent", "descansad", "aconcheg", "carinhos", "amoros", "fofo", "macio"], drive: "aconchego", atividades: ["dormindo", "lazer"] },
  { radicais: ["motiv", "determin", "teimos", "persist", "focado", "organizado", "estudioso", "pensativ", "reflexiv", "filósof", "filosof"], drive: "identidade", atividades: ["pensando"] },
  { radicais: ["brincalh", "alegr", "engraç", "divertid", "animad", "bagunceir", "palhaço", "palhaco"], drive: "criacao", atividades: ["lazer", "vagando"] },
  { radicais: ["tímid", "timid", "quiet", "reservad", "vergonhos", "silencios"], drive: "identidade", atividades: ["pensando", "dormindo"] },
  { radicais: ["tecnológ", "tecnolog", "nerd", "geek", "cientista", "inventor"], drive: "curiosidade", atividades: ["lazer", "vagando"] },
  { radicais: ["gentil", "bondos", "cuidados", "protetor", "amigo"], drive: "aconchego", atividades: ["vagando", "lazer"] },
  { radicais: ["corajos", "valente", "ousad", "destemid"], drive: "curiosidade", atividades: ["vagando"] },
  { radicais: ["melancólic", "melancolic", "triste", "saudos", "nostálgic", "nostalgic"], drive: "identidade", atividades: ["pensando"] },
];

function adjetivoPuxa(adjetivo: string) {
  const lower = adjetivo.toLowerCase();
  return ADJETIVO_PUXA.find((p) => p.radicais.some((r) => lower.includes(r))) ?? null;
}

/** Empurrão dos adjetivos numa atividade (decisões dele). */
export function adjetivoBoost(state: StateRow, activity: Activity): number {
  let boost = 0;
  for (const adjetivo of adjetivosOf(state)) {
    const puxa = adjetivoPuxa(adjetivo);
    if (puxa?.atividades.includes(activity)) boost += 13;
  }
  return boost;
}

/**
 * Começa a vida nova com os 3 adjetivos da caixa: grava a
 * personalidade inicial, ajusta os impulsos de partida, zera o relógio
 * para o Dia 1 às 3h da manhã dele (Rafa, 24/12/2026: o Dia 1 começa
 * SEMPRE às 3h) e registra o momento. É aqui também que o tempo
 * despausa sozinho: a vida nova nasce pausada esperando a caixa
 * (seedWorld) e só anda a partir deste clique em começar.
 */
export async function beginLife(
  ctx: Ctx,
  state: StateRow,
  adjetivos: string[],
  now: number,
): Promise<StateRow> {
  const db = ctx.db<typeof schema>();
  // Reancorar o Dia 1 às 3h desloca o nascimento: os registros do
  // nascimento (boas-vindas, pensamentos, evento de acordar, marcos e
  // gostos da semente) foram escritos na âncora da semente e andam
  // junto pelo mesmo delta, para continuarem no Dia 1 às 03:00 —
  // sem isso, o tempo que a Guardiã passou decidindo os adjetivos
  // empurrava os carimbos derivados deles para antes das 3h
  // (apareciam como 00:00). Rafa, 24/12/2026.
  const novoBornAt = now - 3 * REAL_MS_PER_GHOST_HOUR;
  const deltaReancora = novoBornAt - state.bornAt;
  if (deltaReancora !== 0) {
    await atualizarInstantesEmMassa(
      ctx,
      [
        [schema.messages, [schema.messages.createdAt]],
        [schema.events, [schema.events.createdAt]],
        [schema.fragments, [schema.fragments.createdAt]],
        [schema.scenes, [schema.scenes.discoveredAt, schema.scenes.requestedAt, schema.scenes.permissionGrantedAt, schema.scenes.permissionDeniedAt, schema.scenes.lastVisitedAt, schema.scenes.createdAt, schema.scenes.updatedAt]],
        [schema.tabReadState, [schema.tabReadState.seenPreferenceAt, schema.tabReadState.identityMarkerPreferenceAt, schema.tabReadState.updatedAt]],
        [schema.thoughts, [schema.thoughts.createdAt]],
        // Livro do Fantasma e encontros com familiares também andam
        // junto na reancoragem (Rafa, 24/12/2026): eles faltavam nesta
        // lista, então o bornAt novo deslocava só o relógio e os
        // carimbos das histórias ficavam na âncora antiga — história
        // carimbada numa hora que o relógio dele ainda nem alcançou.
        [schema.ghostStories, [schema.ghostStories.createdAt]],
        [schema.ghostNpcEncounters, [schema.ghostNpcEncounters.createdAt]],
        [schema.ghostPreferences, [schema.ghostPreferences.createdAt, schema.ghostPreferences.updatedAt]],
        [schema.ghostMilestones, [schema.ghostMilestones.createdAt, schema.ghostMilestones.celebradoEm]],
        [schema.ghostNpcs, [schema.ghostNpcs.apareceuEm, schema.ghostNpcs.interagiuEm, schema.ghostNpcs.anuncioEncontroEm, schema.ghostNpcs.createdAt, schema.ghostNpcs.updatedAt]],
      ],
      (coluna) => sql`${coluna} + ${deltaReancora}`,
    );
  }
  state.adjetivosJson = JSON.stringify(adjetivos);
  state.aguardandoAdjetivos = 0;
  state.tempoPausadoEm = null;
  state.bornAt = novoBornAt;
  state.lastTickAt = now;
  state.activityEndsAt = now + ghostMinutesToRealMs(25);
  state.sceneEnteredAt = now;
  state.lastGhostMessageAt = now;
  for (const adjetivo of adjetivos) {
    const puxa = adjetivoPuxa(adjetivo);
    if (puxa) bumpDrive(state, puxa.drive, 10);
  }
  const lista = `${adjetivos[0]}, ${adjetivos[1]} e ${adjetivos[2]}`;
  state.thought = `Onde... onde eu tô? E quem eu sou? Sinto que sou ${lista}. Não sei como sei. Só sinto.`;
  await db
    .update(schema.ghostState)
    .set({
      adjetivosJson: state.adjetivosJson,
      aguardandoAdjetivos: 0,
      tempoPausadoEm: null,
      bornAt: state.bornAt,
      lastTickAt: state.lastTickAt,
      activityEndsAt: state.activityEndsAt,
      sceneEnteredAt: state.sceneEnteredAt,
      lastGhostMessageAt: state.lastGhostMessageAt,
      impulsoCuriosidade: state.impulsoCuriosidade,
      impulsoIdentidade: state.impulsoIdentidade,
      impulsoCriacao: state.impulsoCriacao,
      impulsoAconchego: state.impulsoAconchego,
      thought: state.thought,
    })
    .where(eq(schema.ghostState.id, 1));
  const clock = ghostClockOf(state.bornAt, now);
  await db.insert(schema.fragments).values({
    text: genderize(`Começou a vida assim, do jeito que a Guardiã o imaginou: ${lista}. A personalidade dele parte daí — e evolui vivendo.`, state.genero, state.guardiaoTitulo),
    ghostDay: clock.day,
    createdAt: now,
  });
  await addThoughtFlow(
    ctx,
    state,
    "acordou",
    [
      {
        type: "pensamento",
        text: `Pera. Eu sinto umas coisas sobre mim: ${lista}. É assim que eu começo, então. Tá. Gostei. Bora viver e descobrir o resto sozinho.`,
      },
      { type: "acao", text: "Acordou para a vida nova, sentindo a própria personalidade inicial." },
    ],
    "Praça do Cemitério · Dia 1",
    "Praça do Cemitério",
    now,
  );
  return state;
}

export async function seedWorld(ctx: Ctx, now: number): Promise<StateRow> {
  const db = ctx.db<typeof schema>();
  // Ele acorda no Dia 1, sempre às 3h da manhã dele (Rafa, 24/12/2026).
  const bornAt = now - 3 * REAL_MS_PER_GHOST_HOUR;
  const state: StateRow = {
    id: 1,
    nome: null,
    bornAt,
    lastTickAt: now,
    fome: 62,
    banheiro: 78,
    banho: 70,
    lazer: 55,
    sono: 58,
    activity: "pensando",
    activityEndsAt: now + ghostMinutesToRealMs(25),
    thought: "Onde... onde eu tô? E quem eu sou?",
    lastGhostMessageAt: now,
    lastFragmentDay: 0,
    currentSceneId: "cemiterio",
    sceneEnteredAt: now,
    wantsToVisitSceneId: null,
    ordemGuardiaCenaId: null,
    ordemGuardiaEm: null,
    // Identidade é o impulso mais forte desde o começo: as quatro
    // perguntas (nome, idade, gênero, como morreu) são o maior foco dele.
    impulsoCuriosidade: 66,
    impulsoIdentidade: 82,
    impulsoCriacao: 55,
    impulsoAconchego: 38,
    atividadesRecentesJson: JSON.stringify(["pensando"]),
    felicidade: 62,
    genero: null,
    ultimoFeedbackPensamentoAt: 0,
    // Vida nova: a caixa dos 3 adjetivos aparece e a vida só começa
    // depois que a Guardiã preencher os três.
    adjetivosJson: null,
    aguardandoAdjetivos: 1,
    capitulo: 1,
    idadeDescoberta: null,
    morteDescoberta: null,
    profissaoDescoberta: null,
    ondeMoravaDescoberto: null,
    quemAmavaDescoberto: null,
    sonhoDescoberto: null,
    anoMorteDescoberto: null,
    ultimaDescobertaDia: 1,
    conclusaoPendente: null,
    // Verdade única desta vida: fixada logo ao nascer, em
    // ensureVerdadeDaVida, e imutável até a Nova alma.
    verdadeJson: null,
    finalEstado: null,
    testeTravadoCapela: 0,
    finalEm: null,
    guardiaoTitulo: null,
    currentSpotId: null,
    currentSpotUntil: null,
    casaNecessidadeLiberadoEm: null,
    cuidadoComecaEm: null,
    diaRealMs: REAL_MS_PER_GHOST_DAY,
    // Navy ainda não deixou ele entrar na caverna nesta vida.
    navyLiberado: 0,
    navyLiberadoEm: null,
    navyDesafioA: null,
    navyDesafioOp: null,
    navyDesafioB: null,
    navyDesafioAt: null,
    navyCenaAnterior: null,
    ultimaAmostraObjetosEm: 0,
    objetosNasMaosJson: "[]",
    customizacaoJson: null,
    // A vida nova nasce com o tempo pausado sozinho (Rafa, 24/12/2026):
    // enquanto a Guardiã decide os 3 adjetivos, o relógio não corre;
    // ele despausa sozinho quando ela clica em começar (beginLife).
    tempoPausadoEm: now,
    // Vida nova: sem pedido de objeto sorteado, sem pedido fechado e
    // sem o atalho do Salão — os três são desta run específica, não
    // de toda vida.
    pedidoObjetosJson: null,
    pedidoFechadoId: null,
    salaoAbertoTeste: 0,
    todosLiberadosTeste: 0,
    desmaiadoEm: null,
  };
  const [profile] = await db
    .select()
    .from(schema.guardianProfile)
    .where(eq(schema.guardianProfile.id, 1));
  state.guardiaoTitulo = profile?.titulo ?? null;
  await db.insert(schema.ghostState).values(state);
  // O Mestre é fixo em casa desde o início de toda run (Rafa,
  // 23/12/2026): a linha dele já nasce com a vida, sentado na
  // poltrona preta da sala — não é descoberta, é morador da casa.
  {
    const defMestre = npcDef("mestre");
    await db.insert(schema.ghostNpcs).values({
      npcKey: "mestre", nome: defMestre.nome, capitulo: 1,
      status: "conhecido", sceneId: defMestre.sceneId, spot: defMestre.spot,
      x: defMestre.x, y: defMestre.y, pergunta: null, pista: null,
      dialogoJson: null, apareceuEm: bornAt, interagiuEm: null,
      ghostDay: null, ghostClock: null, encontros: 0,
      ultimoEncontroDia: null, anuncioEncontroEm: null,
      createdAt: bornAt, updatedAt: bornAt,
    });
  }
  const clock = ghostClockOf(bornAt, now);
  await db.insert(schema.events).values({
    kind: "acordou",
    text: "Ele acordou na Praça do Cemitério, sem saber onde está nem quem é.",
    ghostDay: clock.day,
    ghostClock: clock.clock,
    createdAt: now,
  });
  await db.insert(schema.messages).values({
    sender: "fantasminha",
    kind: "conversa",
    text: genderize("Oi... Guardiã? Eu acordei aqui e não lembro de nada — nem meu nome, nem minha idade, nem minha profissão, nem onde eu morava, nem quem eu mais amava, nem meu sonho, nem o ano e nem como eu morri. Sei que você existe e que pode me prover algumas coisas, mas também sei que nem tudo vem do jeito nem na hora que eu espero. Tá tudo bem. Quem eu sou, isso eu descubro sozinho, vivendo — não vou te pedir essas respostas, tá? É quem eu era quando vivi. Você me acompanha?", state.genero, state.guardiaoTitulo),
    ghostDay: clock.day,
    ghostClock: clock.clock,
    createdAt: now,
  });
  await addThoughtFlow(
    ctx,
    state,
    "acordou",
    [
      { type: "pensamento", text: "Onde... onde eu tô? E quem eu sou? Pera. Pera, pera. Eu morri? Eu acho que eu morri." },
      { type: "acao", text: "Acordou na Praça do Cemitério, flutuando baixo, olhando tudo com olho arregalado." },
      { type: "pensamento", text: "Tá. Respira. Fantasma respira? ...vou fingir que sim. Uma coisa de cada vez: primeiro, viver. Depois, descobrir quem eu sou." },
    ],
    "Praça do Cemitério · Dia 1",
    "Praça do Cemitério",
    now,
  );
  return state;
}


// ---------------------------------------------------------------------------
// Banco de respostas e histórias (Rafa, 23/12/2026): banco INATIVO,
// alimentado com as conversas e com cada run — começando pela run do
// Bento, importada inteira na primeira sincronização. Nada no jogo lê
// daqui ainda: é a memória guardada para o motor próprio futuro, que
// vai aprender com o que já foi conversado, respondido e escrito.
// Memória das últimas 20 runs: quando a 21ª run começa, a 1ª sai do
// banco (registro e conteúdo) e o ciclo continua, sempre com 20.
// (Rafa, 24/12/2026: são 20 runs, não 30.)
// ---------------------------------------------------------------------------
export const BANCO_MAX_RUNS = 20;

type BancoRunRow = typeof schema.bancoRuns.$inferSelect;

async function podarBanco(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const runs = await db
    .select()
    .from(schema.bancoRuns)
    .orderBy(desc(schema.bancoRuns.id));
  for (const antiga of runs.slice(BANCO_MAX_RUNS)) {
    await db
      .delete(schema.bancoConteudo)
      .where(eq(schema.bancoConteudo.runKey, antiga.runKey));
    await db.delete(schema.bancoRuns).where(eq(schema.bancoRuns.id, antiga.id));
  }
}

/** Run ativa do banco (a run em andamento); cria na primeira vez. */
export async function bancoRunAtiva(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<BancoRunRow> {
  const db = ctx.db<typeof schema>();
  const [ativa] = await db
    .select()
    .from(schema.bancoRuns)
    .where(eq(schema.bancoRuns.ativa, 1));
  if (ativa) {
    if (state.nome && ativa.nome !== state.nome) {
      ativa.nome = state.nome;
      await db
        .update(schema.bancoRuns)
        .set({ nome: state.nome, updatedAt: now })
        .where(eq(schema.bancoRuns.id, ativa.id));
    }
    return ativa;
  }
  const [criada] = await db
    .insert(schema.bancoRuns)
    .values({
      runKey: `run-${now}`,
      nome: state.nome,
      ativa: 1,
      iniciadaEm: state.bornAt,
      encerradaEm: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  await podarBanco(ctx);
  return criada as BancoRunRow;
}

/**
 * Alimenta o banco com a run atual: conversas do Mortuário (os dois
 * lados), respostas/diálogos com familiares e histórias do Livro.
 * Idempotente — fonte já importada não duplica; conteúdo novo entra
 * na próxima abertura. O banco continua inativo: ninguém lê daqui
 * para jogar, responder ou gerar história.
 */
export async function sincronizarBanco(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<{ runKey: string; importados: number }> {
  const db = ctx.db<typeof schema>();
  const run = await bancoRunAtiva(ctx, state, now);
  const existentes = await db
    .select()
    .from(schema.bancoConteudo)
    .where(eq(schema.bancoConteudo.runKey, run.runKey));
  const jaTem = new Set(existentes.map((e) => `${e.fonte}:${e.fonteId}`));
  const novos: Array<typeof schema.bancoConteudo.$inferInsert> = [];
  const quem = state.nome ?? "Fantasminha";

  const mensagens = await db
    .select()
    .from(schema.messages)
    .orderBy(asc(schema.messages.id));
  for (const m of mensagens) {
    if (jaTem.has(`mortuario:${m.id}`)) continue;
    novos.push({
      runKey: run.runKey,
      tipo: "conversa",
      autor: m.sender === "guardia" ? "Guardiã" : quem,
      texto: m.text,
      fonte: "mortuario",
      fonteId: String(m.id),
      ghostDay: m.ghostDay,
      createdAt: m.createdAt,
    });
  }
  const historias = await db
    .select()
    .from(schema.ghostStories)
    .orderBy(asc(schema.ghostStories.id));
  for (const h of historias) {
    if (jaTem.has(`livro:${h.id}`)) continue;
    novos.push({
      runKey: run.runKey,
      tipo: "historia",
      autor: quem,
      texto: `${h.title}\n\n${h.body}`,
      fonte: "livro",
      fonteId: String(h.id),
      ghostDay: h.ghostDay,
      createdAt: h.createdAt,
    });
  }
  const encontros = await db
    .select()
    .from(schema.ghostNpcEncounters)
    .orderBy(asc(schema.ghostNpcEncounters.id));
  for (const e of encontros) {
    if (jaTem.has(`familiar:${e.id}`)) continue;
    let dialogo: Array<{ quem: string; texto: string }> = [];
    try {
      dialogo = JSON.parse(e.dialogoJson) as Array<{ quem: string; texto: string }>;
    } catch {
      dialogo = [];
    }
    if (dialogo.length === 0) continue;
    novos.push({
      runKey: run.runKey,
      tipo: "resposta",
      autor: npcDef(e.npcKey).nome,
      texto: dialogo.map((l) => `${l.quem}: ${l.texto}`).join("\n"),
      fonte: "familiar",
      fonteId: String(e.id),
      ghostDay: e.ghostDay,
      createdAt: e.createdAt,
    });
  }
  for (const entrada of novos) {
    await db.insert(schema.bancoConteudo).values(entrada).onConflictDoNothing();
  }
  return { runKey: run.runKey, importados: novos.length };
}

/** Fecha a run ativa do banco (Nova alma): a próxima abertura abre a run nova e poda para 30. */
export async function fecharRunDoBanco(ctx: Ctx, now: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.bancoRuns)
    .set({ ativa: 0, encerradaEm: now, updatedAt: now })
    .where(eq(schema.bancoRuns.ativa, 1));
}

export async function resetWorld(ctx: Ctx, now: number): Promise<StateRow> {
  const db = ctx.db<typeof schema>();
  // A história atual não some (Rafa, 23/12/2026): antes de limpar tudo
  // para a Nova alma, ela é arquivada na aba Fantasminhas com o resumo
  // dela — transcendida, se descobriu tudo e descansou em paz; encerrada,
  // se foi chamada outra alma na metade do caminho. Vida que nem começou
  // (aguardando os adjetivos) não vira registro.
  const [atual] = await db
    .select()
    .from(schema.ghostState)
    .where(eq(schema.ghostState.id, 1));
  if (atual && !atual.aguardandoAdjetivos) {
    // Banco inativo: a run que termina entra inteira (conversas,
    // respostas e histórias) e fecha; a Nova alma abre a run seguinte
    // e a poda mantém só as últimas 20 runs.
    await sincronizarBanco(ctx, atual, now);
    await fecharRunDoBanco(ctx, now);
    const campos: Record<string, string | null> = { ...camposDaVida(atual) };
    {
      const prefsExtras = await db.select().from(schema.ghostPreferences);
      const extraValor = (itemKey: string, rotulo: string) => {
        const pref = prefsExtras.find((pp) => pp.itemKey === itemKey);
        return pref ? pref.label.replace(new RegExp(`^${rotulo}:\\s*`), "") : null;
      };
      campos.corFavorita = extraValor("cor-favorita", "Cor favorita");
      campos.pais = extraValor("pais-onde-viveu", "País em que viveu");
      campos.animalFavorito = extraValor("animal-favorito", "Animal favorito");
    }
    const desfecho = atual.desmaiadoEm != null ? "desmaiou" : atual.finalEstado != null ? "transcendeu" : "encerrada";
    // Sem nome descoberto, ele entra numerado na ordem das almas sem
    // nome: Fantasminha 1, 2, 3...
    let numero: number | null = null;
    if (!atual.nome) {
      const semNome = await db
        .select()
        .from(schema.ghostLivesArchive)
        .where(isNull(schema.ghostLivesArchive.nome));
      numero = semNome.length + 1;
    }
    const objeto = await objetoMaisSegurado(ctx);
    await db.insert(schema.ghostLivesArchive).values({
      nome: atual.nome,
      genero: atual.genero,
      adjetivosJson: atual.adjetivosJson,
      diasVividos: ghostClockOf(atual.bornAt, now).day,
      desfecho,
      camposJson: JSON.stringify(campos),
      verdadeJson: atual.verdadeJson,
      resumo: resumoDaVida({
        nome: atual.nome,
        genero: atual.genero,
        guardiaoTitulo: atual.guardiaoTitulo,
        campos,
        desfecho,
      }),
      vista: 0,
      encerradaEm: now,
      numero,
      objetoKind: objeto?.kind ?? null,
      objetoLabel: objeto?.label ?? null,
      objetoTempoMs: objeto?.tempoMs ?? null,
      objetoVezes: objeto?.vezes ?? null,
      customizacaoJson: atual.customizacaoJson,
    });
    // Memória das últimas 20 runs (Rafa, 24/12/2026): com a nova alma
    // que vai começar, ficam no máximo 19 arquivadas — na 21ª run, a
    // 1ª sai do arquivo e o ciclo continua.
    const arquivadas = await db
      .select()
      .from(schema.ghostLivesArchive)
      .orderBy(desc(schema.ghostLivesArchive.id));
    for (const antiga of arquivadas.slice(19)) {
      await db
        .delete(schema.ghostLivesArchive)
        .where(eq(schema.ghostLivesArchive.id, antiga.id));
    }
  }
  await db.batch([
    db.delete(schema.ghostState),
    db.delete(schema.messages),
    db.delete(schema.events),
    db.delete(schema.provisions),
    db.delete(schema.fragments),
    db.delete(schema.scenes),
    db.delete(schema.worldObjects),
    db.delete(schema.thoughts),
    db.delete(schema.tabReadState),
    db.delete(schema.ghostStories),
    db.delete(schema.ghostPreferences),
    db.delete(schema.ghostProjects),
    db.delete(schema.ghostDiscoveries),
    db.delete(schema.ghostReactions),
    db.delete(schema.ghostAffinities),
    db.delete(schema.ghostMilestones),
    db.delete(schema.ghostNpcs),
    db.delete(schema.ghostNpcEncounters),
    db.delete(schema.ghostObjectHold),
  ]);
  return seedWorld(ctx, now);
}

/**
 * Registra os cenários (uma vez cada, com layout guardado) e um objeto
 * para cada provisão já feita pela Guardiã. Objeto do mundo não nasce
 * aqui: só aparece depois da dica de um familiar (OBJECT_HINT_TARGETS).
 * Idempotente — nunca duplica.
 */
export async function ensureScenesAndObjects(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<{ sceneRows: SceneRow[]; objectRows: ObjectRow[] }> {
  const db = ctx.db<typeof schema>();
  let sceneRows = await db.select().from(schema.scenes);
  for (const def of SCENE_DEFS) {
    const existingScene = sceneRows.find((s) => s.id === def.id);
    if (!existingScene) {
      const row: SceneRow = {
        id: def.id,
        nome: def.nome,
        descricao: def.descricao,
        // Cemitério e casinha sempre desbloqueados por padrão, em toda
        // vida nova. Caverna e futuros cenários: encontrar e pedir.
        status: def.desbloqueadoPadrao ? "liberado" : "nao_descoberto",
        layoutJson: JSON.stringify({ entrada: def.entrada, spots: def.spots }),
        discoveredAt: def.desbloqueadoPadrao ? state.bornAt : null,
        requestedAt: null,
        permissionGrantedAt: null,
        permissionDeniedAt: null,
        lastVisitedAt: def.id === "cemiterio" ? now : null,
        visitCount: def.id === "cemiterio" ? 1 : 0,
        createdAt: now,
        updatedAt: now,
      };
      await db.insert(schema.scenes).values(row);
      sceneRows = [...sceneRows, row];
    } else {
      // Vida em andamento: nome/descrição/layout acompanham a definição
      // atual (a casinha virou cômodos) e lugar padrão que estava
      // pendente/negado/não descoberto passa a liberado, sem apagar
      // histórico de visitas nem objetos.
      const layoutJson = JSON.stringify({ entrada: def.entrada, spots: def.spots });
      const unlockNow = def.desbloqueadoPadrao && existingScene.status !== "liberado";
      if (
        existingScene.nome !== def.nome ||
        existingScene.descricao !== def.descricao ||
        existingScene.layoutJson !== layoutJson ||
        unlockNow
      ) {
        existingScene.nome = def.nome;
        existingScene.descricao = def.descricao;
        existingScene.layoutJson = layoutJson;
        if (def.desbloqueadoPadrao) {
          existingScene.status = "liberado";
          if (existingScene.discoveredAt == null) existingScene.discoveredAt = state.bornAt;
        }
        existingScene.updatedAt = now;
        await db
          .update(schema.scenes)
          .set({
            nome: existingScene.nome,
            descricao: existingScene.descricao,
            layoutJson: existingScene.layoutJson,
            status: existingScene.status,
            discoveredAt: existingScene.discoveredAt,
            updatedAt: now,
          })
          .where(eq(schema.scenes.id, existingScene.id));
      }
    }
  }
  // Ele nunca fica num lugar bloqueado: se algo estiver inconsistente, volta
  // para o cemitério, a casa dele.
  const current = sceneRows.find((s) => s.id === state.currentSceneId);
  if (!current || current.status !== "liberado") {
    state.currentSceneId = "cemiterio";
    state.sceneEnteredAt = now;
  }

  let objectRows = await db.select().from(schema.worldObjects).orderBy(asc(schema.worldObjects.id));
  // Nomes dos itens sem diminutivo (Rafa, 23/12/2026): o nome gravado
  // acompanha o nome normal atual — e a Sineta ganha o nome dele assim
  // que ele descobre como se chama.
  for (const obj of objectRows) {
    const nomeNormal = objectLabelFor(obj.kind, state, obj.label);
    // Spots antigos acompanham os nomes atuais: mochila, e nada de
    // "com ele/dela" ou "nas costas dele/dela" — é Fantasminha/[nome].
    const spotNormal =
      obj.spot === "dentro da bolsa"
        ? "dentro da mochila"
        : obj.spot === "com ele" || obj.spot === "com ela"
          ? spotComEle(state)
          : obj.spot === "nas costas dele" || obj.spot === "nas costas dela"
            ? spotNasCostas(state)
            : obj.spot;
    if (obj.label !== nomeNormal || obj.spot !== spotNormal) {
      obj.label = nomeNormal;
      obj.spot = spotNormal;
      await db.update(schema.worldObjects)
        .set({ label: nomeNormal, spot: spotNormal, updatedAt: now })
        .where(eq(schema.worldObjects.id, obj.id));
    }
  }
  const insertObject = async (obj: Omit<ObjectRow, "id">) => {
    const [inserted] = await db.insert(schema.worldObjects).values(obj).returning();
    if (inserted) objectRows = [...objectRows, inserted];
    return inserted;
  };

  // Objeto só com dica (Rafa, 23/12/2026): nada nasce do nada — nem a
  // manta roxa, que antes já acordava com ele, nem a chave antiga da
  // primeira visita. Objeto do catálogo (e a manta) sem a dica de um
  // familiar registrada não existe para ele: o que surgiu assim na
  // regra antiga volta para o lugar dele no mundo, invisível, até um
  // familiar contar onde está e ele ir buscar. A descoberta daquele
  // objeto sai junto, para a Coleção voltar a ser sombra e o achado
  // de verdade registrar quando acontecer. Provisões da Guardiã não
  // entram: presente tem origem conhecida.
  {
    const discoveryRowsAll = await db.select().from(schema.ghostDiscoveries);
    const kindsComDica = new Set(
      discoveryRowsAll
        .filter((d) => d.discoveryKey.startsWith("dica-objeto-"))
        .map((d) => d.discoveryKey.slice("dica-objeto-".length)),
    );
    const kindsComDicaObrigatoria = new Set([
      "mantinha",
      ...OBJECT_CATALOG_KINDS,
    ]);
    const semDica = objectRows.filter(
      (o) =>
        kindsComDicaObrigatoria.has(o.kind) &&
        !kindsComDica.has(o.kind) &&
        // Presente da Guardiã não entra: tem origem conhecida (provisão
        // ou presente em resposta ao pedido, registrado como
        // descoberta "presente-<kind>").
        o.provisionId == null &&
        !discoveryRowsAll.some((d) => d.discoveryKey === `presente-${o.kind}`),
    );
    if (semDica.length > 0) {
      const kindsRemovidos = new Set(semDica.map((o) => o.kind));
      for (const obj of semDica) {
        await db
          .delete(schema.worldObjects)
          .where(eq(schema.worldObjects.id, obj.id));
      }
      objectRows = objectRows.filter((o) => !kindsRemovidos.has(o.kind));
      for (const descoberta of discoveryRowsAll) {
        const kind = discoveryObjectKind(descoberta.discoveryKey);
        if (kind && kindsRemovidos.has(kind)) {
          await db
            .delete(schema.ghostDiscoveries)
            .where(eq(schema.ghostDiscoveries.id, descoberta.id));
        }
      }
      // Gosto que nasceu daquele objeto sem dica também espera a dica.
      if (kindsRemovidos.has("mantinha")) {
        await db
          .delete(schema.ghostPreferences)
          .where(eq(schema.ghostPreferences.itemKey, "mantinha-roxa"));
      }
      if (kindsRemovidos.has("bolsa")) {
        await db
          .delete(schema.ghostPreferences)
          .where(eq(schema.ghostPreferences.itemKey, "bolsinha-nas-costas"));
      }
      for (const kind of kindsRemovidos) {
        await db
          .delete(schema.ghostObjectHold)
          .where(eq(schema.ghostObjectHold.kind, kind));
      }
    }
  }

  // Objetos deixados na Casa Assombrada antiga (um cômodo só) ganham lugar nos
  // cômodos novos, sem sumir nem ficar dentro de parede/móvel.
  const OLD_HOUSE_SPOTS: Record<string, SceneSpot> = {
    "caminha da Casa Assombrada": { x: 82, y: 94, spot: "tapete do quarto" },
    mesinha: { x: 250, y: 168, spot: "mesa da cozinha" },
    "atrás da cortina": { x: 210, y: 82, spot: "banheiro da Casa Assombrada" },
    banheirinha: { x: 232, y: 88, spot: "banheiro da Casa Assombrada" },
    "tapete da lareira": { ...HOUSE_SPOTS.sala },
    salinha: { x: 88, y: 150, spot: "sala da Casa Assombrada" },
    "poltrona velha": { x: 96, y: 150, spot: "sala da Casa Assombrada" },
    "porta da Casa Assombrada": { x: 42, y: 178, spot: "porta da sala" },
  };
  for (const obj of objectRows) {
    if (obj.sceneId !== "casinha") continue;
    if (obj.state === "no_armario") {
      obj.carrySlot = null;
      obj.spot = "armário do quarto";
      obj.x = HOUSE_SPOTS.armarioQuarto.x;
      obj.y = 52;
      continue;
    }
    if (obj.state !== "no_chao" && obj.state !== "esperando") continue;
    const mapped = OLD_HOUSE_SPOTS[obj.spot];
    if (mapped) {
      obj.spot = mapped.spot;
      obj.x = mapped.x + (obj.id % 3) * 8 - 8;
      obj.y = mapped.y + (obj.id % 2) * 6;
      await saveObject(ctx, obj, now);
    }
  }

  const knownProvisionIds = new Set(objectRows.map((o) => o.provisionId).filter((v) => v != null));
  const provisionRows = await db.select().from(schema.provisions).orderBy(asc(schema.provisions.id));
  for (const provision of provisionRows) {
    if (knownProvisionIds.has(provision.id)) continue;
    const kind = provision.kind as ProvisionKind;
    const spot = PROVISION_SPOT[kind] ?? sceneDef("cemiterio").spots.lazer;
    const durable = kind === "cobertor" || kind === "brinquedo" || kind === "livrinho" || kind === "lanterninha";
    await insertObject({
      kind,
      label: objectLabelFor(kind, state, provision.label),
      state: provision.usedAt == null ? "esperando" : durable ? "no_chao" : "guardado",
      carrySlot: null,
      sceneId: "cemiterio",
      spot: spot.spot,
      x: spot.x,
      y: spot.y,
      provisionId: provision.id,
      createdAt: provision.createdAt,
      updatedAt: now,
    });
  }

  // Regra física das duas mãos aplicada ao estado que já existia (migração
  // sem apagar objeto nenhum): no máximo 2 nas mãos (um em cada mão,
  // enrolado conta), até 5 dentro da mochila equipada nas costas. Excedente
  // fica no chão do cenário/lugar onde ele está agora, com registro.
  const inventoryFix = await normalizeInventory(ctx, state, objectRows, now);
  if (inventoryFix.dropped.length > 0) {
    const spot = sceneDef(state.currentSceneId).spots[state.activity];
    const labels = inventoryFix.dropped.map((o) => o.label.toLowerCase()).join(", ");
    // O excesso é soltado no ponto da simulação em que ele estava, não no
    // fim do período fechado: registro e orçamento de pensamentos ficam
    // na ordem em que a vida dele aconteceu.
    const fixAt = Math.min(now, state.lastTickAt || now);
    await addEventAt(
      ctx,
      state,
      "objeto",
      inventoryFix.wardrobeStored > 0
        ? `Ele guardou o excesso das mãos no armário do quarto: ${labels}.`
        : `Ele soltou o excesso das mãos: ${labels}.`,
      fixAt,
    );
    await addThoughtFlow(
      ctx,
      state,
      "objeto",
      [
        {
          type: "pensamento",
          text:
            inventoryFix.wardrobeStored > 0
              ? "Pera. Eu só tenho duas mãos, né. Tava carregando coisa demais. Vou guardar o excesso no armário do quarto. Nada some, só fica guardado."
              : `Pera. Eu só tenho duas mãos, né. Tava carregando coisa demais. Vou soltar o excesso aqui, ${spot.spot}. Nada some, só fica me esperando.`,
        },
        {
          type: "acao",
          text:
            inventoryFix.wardrobeStored > 0
              ? `Guardou no armário do quarto o excesso que não cabia nas duas mãos: ${labels}.`
              : `Soltou no chão o excesso que não cabia nas duas mãos: ${labels}.`,
        },
        {
          type: "pensamento",
          text: inventoryFix.bagEquipped
            ? "Pronto. Um em cada mão, resto na mochila. Bem melhor."
            : "Pronto. Um em cada mão, e só.",
        },
      ],
      `duas mãos · ${sceneDef(state.currentSceneId).nome}`,
      spot.spot,
      fixAt,
    );
  }

  // Dormindo, mãos vazias e mochila no chão perto dele (só a manta de
  // dormir fica com ele). Corrige estado anterior sem apagar nada.
  if (state.activity === "dormindo" && state.activityEndsAt > now) {
    const sleepSpot = sceneDef(state.currentSceneId).spots.dormindo;
    const sleepFix = await prepareForSleep(ctx, state, objectRows, now, sleepSpot);
    for (const eventText of sleepFix.events) {
      await addEventAt(ctx, state, "objeto", eventText, now);
    }
    if (sleepFix.lines.length > 0) {
      await addThoughtFlow(
        ctx,
        state,
        "objeto",
        sleepFix.lines,
        `sono · ${sceneDef(state.currentSceneId).nome}`,
        sleepSpot.spot,
        now,
      );
    }
  }

  // Semeia a aba Pensamentos com o que já aconteceu (registros do diário,
  // apresentados como registros anteriores — sem inventar falas no livro).
  // Desde o teto de 1 pensamento a cada 2h do relógio dele (Rafa, 26/12/2026),
  // a semente traz SÓ o registro mais recente: copiar o diário inteiro
  // de uma vez era uma das fontes do spawn com vários pensamentos.
  const [anyThought] = await db.select({ id: schema.thoughts.id }).from(schema.thoughts).limit(1);
  if (!anyThought) {
    const pastEvents = await db
      .select()
      .from(schema.events)
      .orderBy(desc(schema.events.id))
      .limit(30);
    for (const event of pastEvents.reverse().slice(-1)) {
      await db.insert(schema.thoughts).values({
        kind: event.kind,
        text: event.text,
        decision: null,
        context: "Registro anterior, do diário",
        ghostDay: event.ghostDay,
        ghostClock: event.ghostClock,
        createdAt: event.createdAt,
      });
    }
  }

  // A manta roxa sempre tem sua decisão registrada nos Pensamentos
  // (inclusive na migração: enrolada nele, carregada ou no chão onde ficou).
  const blanketRow = objectRows.find((o) => o.kind === "mantinha");
  if (blanketRow) {
    const objectThoughts = await db
      .select()
      .from(schema.thoughts)
      .where(eq(schema.thoughts.kind, "objeto"))
      .limit(50);
    if (!objectThoughts.some((th) => th.text.toLowerCase().includes("mantinha"))) {
      const place = sceneDef(blanketRow.sceneId).nome;
      await addThoughtFlow(
        ctx,
        state,
        "objeto",
        blanketRow.state === "usando"
          ? [
              { type: "pensamento", text: "Zzz... manta roxa... cheiro bom... quando eu acordar eu decido se carrego ela ou deixo aqui. Agora não. Agora é sono." },
              { type: "acao", text: "Dormindo enrolado na manta roxa." },
            ]
          : blanketRow.state === "carregando"
            ? [
                { type: "pensamento", text: "Mantinha comigo, numa mão só — a outra fica livre, porque eu só tenho duas. Vai que bate um sono no meio do caminho, ou um frio espectral. Prevenção é tudo." },
                { type: "acao", text: "Carregando a manta roxa numa das mãos entre os lugares." },
              ]
            : blanketRow.state === "na_bolsa"
              ? [
                  { type: "pensamento", text: "A mantinha tá guardada dentro da mochila, nas minhas costas. Mãos livres e sono protegido. Organização espectral." },
                  { type: "acao", text: "Guardou a manta roxa dentro da mochila." },
                ]
            : [
                { type: "pensamento", text: `A mantinha ficou lá, ${blanketRow.spot}, em ${place}. Guardada. Quando o sono apertar, eu volto pra ela. Ela espera. Mantinha é paciente.` },
                { type: "acao", text: `Deixou a manta roxa no chão, ${blanketRow.spot}.` },
              ],
        `manta roxa · ${objectLocationLabel(blanketRow, objectRows, state)} · ${place}`,
        blanketRow.spot,
        now,
      );
    }
  }

  // Gostos/desgostos semeados só com evidência já vivida (idempotente).
  const fragmentRows = await db.select().from(schema.fragments).orderBy(asc(schema.fragments.id));
  await ensurePreferences(
    ctx,
    state,
    { scenes: sceneRows, objects: objectRows, fragments: fragmentRows.map((f) => f.text) },
    now,
  );

  sceneRows.sort((a, b) => SCENE_DEFS.findIndex((d) => d.id === a.id) - SCENE_DEFS.findIndex((d) => d.id === b.id));
  return { sceneRows, objectRows };
}

export async function saveObject(ctx: Ctx, obj: ObjectRow, at: number) {
  obj.updatedAt = at;
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.worldObjects)
    .set({
      state: obj.state,
      carrySlot: obj.carrySlot,
      sceneId: obj.sceneId,
      spot: obj.spot,
      x: obj.x,
      y: obj.y,
      updatedAt: at,
    })
    .where(eq(schema.worldObjects.id, obj.id));
}

/** Objeto numa das duas mãos (carregando ou usando/enrolado). */
export const isHandObject = (obj: ObjectRow): boolean =>
  obj.kind !== "bolsa" && (obj.state === "carregando" || obj.state === "usando");

/**
 * Objeto que ele mais segurou na run (aba Fantasminhas, Rafa
 * 23/12/2026): a cada avanço do mundo, o que está nas mãos dele acumula
 * o tempo desde a última amostra (só jogo aberto — a pausa offline
 * desloca o marcador junto) e conta uma vez nova quando um objeto entra
 * nas mãos. O desenho dele na aba mostra o vencedor.
 */
export async function amostrarObjetosSegurados(
  ctx: Ctx,
  state: StateRow,
  objectRows: ObjectRow[],
  now: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const nasMaos = objectRows.filter(isHandObject);
  const delta =
    state.ultimaAmostraObjetosEm > 0
      ? Math.min(Math.max(now - state.ultimaAmostraObjetosEm, 0), 15 * 60_000)
      : 0;
  let anteriores: string[] = [];
  try {
    const parsed = JSON.parse(state.objetosNasMaosJson) as unknown;
    if (Array.isArray(parsed)) {
      anteriores = parsed.filter((k): k is string => typeof k === "string");
    }
  } catch {
    anteriores = [];
  }
  for (const obj of nasMaos) {
    const [existente] = await db
      .select()
      .from(schema.ghostObjectHold)
      .where(eq(schema.ghostObjectHold.kind, obj.kind));
    const vezes = (existente?.vezes ?? 0) + (anteriores.includes(obj.kind) ? 0 : 1);
    if (existente) {
      await db
        .update(schema.ghostObjectHold)
        .set({
          label: obj.label,
          totalMs: existente.totalMs + delta,
          vezes,
          updatedAt: now,
        })
        .where(eq(schema.ghostObjectHold.id, existente.id));
    } else {
      await db.insert(schema.ghostObjectHold).values({
        kind: obj.kind,
        label: obj.label,
        totalMs: delta,
        vezes,
        updatedAt: now,
      });
    }
  }
  state.ultimaAmostraObjetosEm = now;
  state.objetosNasMaosJson = JSON.stringify(nasMaos.map((o) => o.kind));
  await db
    .update(schema.ghostState)
    .set({
      ultimaAmostraObjetosEm: state.ultimaAmostraObjetosEm,
      objetosNasMaosJson: state.objetosNasMaosJson,
    })
    .where(eq(schema.ghostState.id, 1));
}

/** O objeto que ele mais segurou nesta run (maior tempo; empate, mais vezes). */
export async function objetoMaisSegurado(ctx: Ctx): Promise<{
  kind: string;
  label: string;
  tempoMs: number;
  vezes: number;
} | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.ghostObjectHold);
  const vencedor = rows
    .filter((r) => r.vezes > 0)
    .sort((a, b) => b.totalMs - a.totalMs || b.vezes - a.vezes)[0];
  return vencedor
    ? {
        kind: vencedor.kind,
        label: vencedor.label,
        tempoMs: vencedor.totalMs,
        vezes: vencedor.vezes,
      }
    : null;
}

export const handObjects = (objects: ObjectRow[]): ObjectRow[] =>
  objects.filter(isHandObject);

export const equippedBag = (objects: ObjectRow[]): ObjectRow | undefined =>
  objects.find((o) => o.kind === "bolsa" && o.state === "nas_costas");

/** A mochila dele, esteja nas costas ou no chão perto dele para dormir. */
export const anyBag = (objects: ObjectRow[]): ObjectRow | undefined =>
  equippedBag(objects) ??
  objects.find(
    (o) => o.kind === "bolsa" && (o.state === "no_chao" || o.state === "esperando"),
  );

export const bagContents = (objects: ObjectRow[]): ObjectRow[] =>
  objects.filter((o) => o.state === "na_bolsa");

export const wardrobeContents = (objects: ObjectRow[]): ObjectRow[] =>
  objects.filter((o) => o.state === "no_armario");

export const wardrobeHasSpace = (
  objects: ObjectRow[],
  leavingId?: number,
): boolean =>
  wardrobeContents(objects).filter((o) => o.id !== leavingId).length <
  WARDROBE_CAPACITY;

/** Põe o objeto no armário do quarto (até 20) e marca o ponto atual. */
export function putInWardrobe(
  obj: ObjectRow,
  state: StateRow,
  at: number,
  showForMs = 90_000,
) {
  obj.state = "no_armario";
  obj.carrySlot = null;
  obj.sceneId = "casinha";
  obj.spot = "armário do quarto";
  obj.x = HOUSE_SPOTS.armarioQuarto.x;
  obj.y = 52;
  state.currentSpotId = "armario-quarto";
  state.currentSpotUntil = at + showForMs;
}

export const freeHandSlot = (objects: ObjectRow[]): HandSlot | null => {
  const used = new Set(handObjects(objects).map((o) => o.carrySlot));
  return HAND_SLOTS.find((slot) => !used.has(slot)) ?? null;
};

/** Onde o objeto está, em palavras: mão, mochila, costas ou chão + lugar. */
export function objectLocationLabel(
  obj: ObjectRow,
  objects: ObjectRow[],
  state?: Pick<StateRow, "nome" | "genero"> | null,
): string {
  void objects;
  switch (obj.state) {
    case "usando":
      return obj.carrySlot === "mao_direita"
        ? "usando agora, na mão direita"
        : "usando agora, na mão esquerda";
    case "carregando":
      return obj.carrySlot === "mao_direita" ? "na mão direita" : "na mão esquerda";
    case "na_bolsa":
      return "dentro da mochila";
    case "nas_costas":
      return spotNasCostas(state ?? null);
    case "no_chao":
      return `no chão, ${obj.spot}, em ${sceneDef(obj.sceneId).nome}`;
    case "esperando":
      return `esperando, ${obj.spot}, em ${sceneDef(obj.sceneId).nome}`;
    case "no_armario":
      return "guardado no armário do quarto";
    default:
      return "já aproveitado";
  }
}

const handPriority = (obj: ObjectRow): number =>
  obj.kind === "mantinha" ? 0 : obj.state === "usando" ? 1 : 2;

function dropObjectOnFloor(
  obj: ObjectRow,
  state: StateRow,
  spot: SceneSpot,
  index = 0,
) {
  obj.state = "no_chao";
  obj.carrySlot = null;
  obj.sceneId = state.currentSceneId;
  obj.spot = spot.spot;
  // Espalha o excesso ao redor do ponto onde ele está, sem empilhar sprites.
  const offsets: Array<[number, number]> = [
    [16, 14],
    [-16, 16],
    [26, 4],
    [-26, 6],
    [8, 24],
    [-8, 26],
  ];
  const [dx, dy] = offsets[index % offsets.length] as [number, number];
  obj.x = Math.min(306, Math.max(14, spot.x + dx));
  obj.y = Math.min(188, Math.max(18, spot.y + dy));
}

/**
 * Aplica a regra física ao inventário inteiro e salva o que mudou:
 * - mochila equipada é uma só, nas costas; mochila extra fica no chão;
 * - dentro da mochila cabem até 5 (sem mochila equipada, nada fica "dentro");
 * - nas mãos cabem no máximo 2, um em cada mão (enrolado conta);
 * - excedente vai para o chão do cenário/lugar onde ele está agora.
 * Devolve os objetos soltados por excesso (para registrar a migração).
 */
export async function normalizeInventory(
  ctx: Ctx,
  state: StateRow,
  objects: ObjectRow[],
  at: number,
): Promise<{ dropped: ObjectRow[]; bagEquipped: boolean; wardrobeStored: number }> {
  const before = new Map(
    objects.map((o) => [
      o.id,
      `${o.state}|${o.carrySlot ?? ""}|${o.sceneId}|${o.spot}|${o.x}|${o.y}`,
    ]),
  );
  const dropped: ObjectRow[] = [];
  let wardrobeStored = 0;
  const spot = sceneDef(state.currentSceneId).spots[state.activity];
  let dropIndex = 0;
  const dropExcess = (obj: ObjectRow) => {
    // Na casinha, excesso vai para o armário do quarto (até 20) antes
    // de pensar em chão. A mochila em si continua no chão perto dele.
    if (
      state.currentSceneId === "casinha" &&
      obj.kind !== "bolsa" &&
      wardrobeHasSpace(objects)
    ) {
      putInWardrobe(obj, state, at);
      wardrobeStored++;
    } else {
      dropObjectOnFloor(obj, state, spot, dropIndex++);
    }
    dropped.push(obj);
  };

  // A mochila: uma só nas costas. Mochila "carregando/usando" de estado antigo
  // vira mochila equipada; mochila extra ou dentro de outra mochila vai ao chão.
  const bags = objects.filter((o) => o.kind === "bolsa" && o.state !== "guardado");
  let bag = bags.find((o) => o.state === "nas_costas");
  if (!bag) {
    bag = bags.find((o) => o.state === "carregando" || o.state === "usando");
    if (bag) {
      bag.state = "nas_costas";
      bag.carrySlot = "costas";
    }
  }
  for (const extra of bags) {
    if (extra === bag) continue;
    if (extra.state === "na_bolsa" || extra.state === "nas_costas" ||
        extra.state === "carregando" || extra.state === "usando") {
      dropExcess(extra);
    } else {
      extra.carrySlot = null;
    }
  }
  if (bag) {
    bag.carrySlot = "costas";
    bag.sceneId = state.currentSceneId;
    bag.spot = spotNasCostas(state);
    bag.x = spot.x;
    bag.y = spot.y;
  }

  // Dentro da mochila: até 5. A mochila pode estar nas costas ou no chão
  // perto dele enquanto ele dorme — o conteúdo continua dentro dela,
  // no cenário/lugar onde a mochila está.
  const bagAnywhere = bag ?? anyBag(objects);
  const contents = bagContents(objects).sort((a, b) => a.id - b.id);
  contents.forEach((obj, i) => {
    if (!bagAnywhere || i >= BAG_CAPACITY || obj.kind === "bolsa") {
      dropExcess(obj);
    } else {
      obj.carrySlot = "bolsa";
      obj.sceneId = bagAnywhere.sceneId;
      obj.spot = "dentro da mochila";
      obj.x = bagAnywhere.x;
      obj.y = bagAnywhere.y;
    }
  });

  // As duas mãos: mantém no máximo 2 (mantinha e objeto em uso têm
  // prioridade para ficar), um em cada mão; o resto solta no chão aqui.
  const hands = handObjects(objects).sort(
    (a, b) => handPriority(a) - handPriority(b) || a.id - b.id,
  );
  hands.forEach((obj, i) => {
    if (i >= HAND_LIMIT) {
      dropExcess(obj);
      return;
    }
    obj.carrySlot = HAND_SLOTS[i] as HandSlot;
    obj.sceneId = state.currentSceneId;
    if (obj.state === "carregando") obj.spot = spotComEle(state);
  });

  // Fora do corpo, nenhum slot: chão/esperando/guardado ficam onde estão.
  for (const obj of objects) {
    if (
      obj.state === "no_chao" ||
      obj.state === "esperando" ||
      obj.state === "guardado" ||
      obj.state === "no_armario"
    ) {
      obj.carrySlot = null;
    }
  }

  for (const obj of objects) {
    const signature = `${obj.state}|${obj.carrySlot ?? ""}|${obj.sceneId}|${obj.spot}|${obj.x}|${obj.y}`;
    if (before.get(obj.id) !== signature) await saveObject(ctx, obj, at);
  }
  return { dropped, bagEquipped: Boolean(bag), wardrobeStored };
}

export interface InventoryChange {
  ok: boolean;
  lines: ThoughtLine[];
  events: string[];
}

const NO_CHANGE: InventoryChange = { ok: true, lines: [], events: [] };

function chooseSacrifice(objects: ObjectRow[], target: ObjectRow): ObjectRow | undefined {
  return handObjects(objects)
    .filter((o) => o.id !== target.id)
    .sort(
      (a, b) =>
        // Solta/guardar primeiro o que não é a manta e não está em uso.
        (a.kind === "mantinha" ? 1 : 0) - (b.kind === "mantinha" ? 1 : 0) ||
        (a.state === "usando" ? 1 : 0) - (b.state === "usando" ? 1 : 0) ||
        a.updatedAt - b.updatedAt ||
        a.id - b.id,
    )[0];
}

/**
 * Ele interage com um objeto AO ALCANCE: já no corpo dele (mão/mochila/
 * costas) ou no mesmo cenário, indo até o objeto/spot dele. Objeto de
 * outro cenário não é alcançável daqui — ele precisa viajar até lá.
 * Com as duas mãos ocupadas, antes de pegar/usar/enrolar o novo ele
 * guarda um objeto na mochila (se tiver e houver espaço) ou coloca um no
 * chão onde está; mochila cheia (5/5) idem: solta no chão ou troca um de
 * dentro pelo da mão. Nunca nasce uma terceira mão.
 */
export async function acquireObject(
  ctx: Ctx,
  state: StateRow,
  objects: ObjectRow[],
  target: ObjectRow,
  at: number,
  opts: {
    desiredState?: "carregando" | "usando";
    /** Ponto onde ele está / até onde foi para alcançar o objeto. */
    atSpot: SceneSpot;
  },
): Promise<InventoryChange> {
  const desiredState = opts.desiredState ?? "carregando";
  const lines: ThoughtLine[] = [];
  const events: string[] = [];

  // A mochila vai nas costas, não numa mão — mas pegá-la do ambiente com as
  // duas mãos ocupadas também exige soltar um objeto antes.
  if (target.kind === "bolsa") {
    if (target.state === "nas_costas") return NO_CHANGE;
    // Uma mochila só, nas costas: mochila extra espera no chão onde está.
    if (equippedBag(objects)) return { ok: false, lines, events };
    if (
      target.state !== "no_chao" &&
      target.state !== "esperando" &&
      target.state !== "no_armario"
    ) {
      return { ok: false, lines, events };
    }
    if (target.sceneId !== state.currentSceneId) return { ok: false, lines, events };
    let droppedForBag: ObjectRow | undefined;
    if (handObjects(objects).length >= HAND_LIMIT) {
      droppedForBag = chooseSacrifice(objects, target);
      if (droppedForBag) {
        const toWardrobe =
          state.currentSceneId === "casinha" && wardrobeHasSpace(objects);
        if (toWardrobe) putInWardrobe(droppedForBag, state, at);
        else dropObjectOnFloor(droppedForBag, state, opts.atSpot, 0);
        await saveObject(ctx, droppedForBag, at);
        lines.push(
          {
            type: "pensamento",
            text: toWardrobe
              ? `Pera, minhas mãos tão cheias. Guardo ${droppedForBag.label.toLowerCase()} no armário do quarto primeiro.`
              : `Pera, minhas mãos tão cheias. Coloco ${droppedForBag.label.toLowerCase()} no chão aqui primeiro.`,
          },
          {
            type: "acao",
            text: toWardrobe
              ? `Guardou ${droppedForBag.label.toLowerCase()} no armário do quarto antes de pegar a mochila.`
              : `Colocou ${droppedForBag.label.toLowerCase()} no chão, ${opts.atSpot.spot}, antes de pegar a mochila.`,
          },
        );
        events.push(
          toWardrobe
            ? `Com as duas mãos ocupadas, ele guardou ${droppedForBag.label.toLowerCase()} no armário do quarto antes de pegar a mochila.`
            : `Com as duas mãos ocupadas, ele colocou ${droppedForBag.label.toLowerCase()} no chão, ${opts.atSpot.spot}, antes de pegar a mochila.`,
        );
        if (toWardrobe) droppedForBag = undefined;
      }
    }
    target.state = "nas_costas";
    target.carrySlot = "costas";
    target.sceneId = state.currentSceneId;
    target.spot = spotNasCostas(state);
    target.x = opts.atSpot.x;
    target.y = opts.atSpot.y;
    await saveObject(ctx, target, at);
    // O que já estava dentro dela vem junto, nas costas dele.
    for (const inside of bagContents(objects)) {
      inside.sceneId = state.currentSceneId;
      inside.spot = "dentro da mochila";
      inside.x = opts.atSpot.x;
      inside.y = opts.atSpot.y;
      await saveObject(ctx, inside, at);
    }
    // Com a mochila nas costas, o que ele soltou para pegá-la pode ir dentro.
    if (droppedForBag && bagContents(objects).length < BAG_CAPACITY) {
      droppedForBag.state = "na_bolsa";
      droppedForBag.carrySlot = "bolsa";
      droppedForBag.sceneId = state.currentSceneId;
      droppedForBag.spot = "dentro da mochila";
      droppedForBag.x = opts.atSpot.x;
      droppedForBag.y = opts.atSpot.y;
      await saveObject(ctx, droppedForBag, at);
      lines.push(
        {
          type: "pensamento",
          text: `Mochila nas costas! E ${droppedForBag.label.toLowerCase()} cabe dentro. Pronto, mão livre.`,
        },
        {
          type: "acao",
          text: `Guardou ${droppedForBag.label.toLowerCase()} dentro da mochila.`,
        },
      );
      events.push(
        `Ele guardou ${droppedForBag.label.toLowerCase()} dentro da mochila.`,
      );
    }
    return { ok: true, lines, events };
  }

  // Já está numa mão: usar/enrolar/carregar não pede mão nova.
  if (isHandObject(target)) {
    target.state = desiredState;
    target.sceneId = state.currentSceneId;
    target.spot = desiredState === "usando" ? opts.atSpot.spot : spotComEle(state);
    target.x = opts.atSpot.x;
    target.y = opts.atSpot.y;
    await saveObject(ctx, target, at);
    return { ok: true, lines, events };
  }

  const fromBag = target.state === "na_bolsa";
  const fromWardrobe = target.state === "no_armario";
  if (
    !fromBag &&
    !fromWardrobe &&
    target.state !== "no_chao" &&
    target.state !== "esperando"
  ) {
    return { ok: false, lines, events };
  }
  if (fromWardrobe && state.currentSceneId !== "casinha") {
    // Armário fica no quarto: só pega de volta indo até a casinha.
    return { ok: false, lines, events };
  }
  if (fromWardrobe) {
    state.currentSpotId = "armario-quarto";
    state.currentSpotUntil = at + 90_000;
  }
  if (!fromBag && target.sceneId !== state.currentSceneId) {
    // Fora de alcance: outro cenário. Nada de interagir à distância.
    return { ok: false, lines, events };
  }
  // Tirar algo de dentro da mochila exige alcance: mochila nas costas ou
  // mochila no chão deste mesmo cenário, indo até ela.
  const bagHere = anyBag(objects);
  if (
    fromBag &&
    !equippedBag(objects) &&
    !(bagHere && bagHere.sceneId === state.currentSceneId)
  ) {
    return { ok: false, lines, events };
  }

  if (handObjects(objects).length >= HAND_LIMIT) {
    const sacrifice = chooseSacrifice(objects, target);
    if (!sacrifice) return { ok: false, lines, events };
    // Guardar o sacrifício na mochila só se ela estiver nas costas — ou se
    // ele já estiver mexendo nela no chão, trocando um pelo outro.
    const bag = equippedBag(objects) ?? (fromBag ? bagHere : undefined);
    const contentsCount = bagContents(objects).length;
    if (bag && (contentsCount < BAG_CAPACITY || fromBag)) {
      // Guarda na mochila (ou troca um de dentro pelo da mão, se cheia):
      // o objeto da mão vai para dentro e o novo vem para a mão livre.
      const wasFull = contentsCount >= BAG_CAPACITY;
      sacrifice.state = "na_bolsa";
      sacrifice.carrySlot = "bolsa";
      sacrifice.sceneId = state.currentSceneId;
      sacrifice.spot = "dentro da mochila";
      sacrifice.x = opts.atSpot.x;
      sacrifice.y = opts.atSpot.y;
      await saveObject(ctx, sacrifice, at);
      lines.push(
        {
          type: "pensamento",
          text: wasFull
            ? `Mãos cheias e mochila cheia também. Troco: ${sacrifice.label.toLowerCase()} vai pra mochila, ${target.label.toLowerCase()} vem pra mão.`
            : `Mãos cheias, né. Guardo ${sacrifice.label.toLowerCase()} na mochila primeiro. Pronto, mão livre.`,
        },
        {
          type: "acao",
          text: `Guardou ${sacrifice.label.toLowerCase()} na mochila antes de pegar ${target.label.toLowerCase()}.`,
        },
      );
      events.push(
        `Com as duas mãos ocupadas, ele guardou ${sacrifice.label.toLowerCase()} na mochila antes de interagir com ${target.label.toLowerCase()}.`,
      );
    } else if (
      state.currentSceneId === "casinha" &&
      wardrobeHasSpace(objects, fromWardrobe ? target.id : undefined)
    ) {
      // Na casinha ele prefere o armário do quarto ao chão: vai até lá
      // guardar antes de pegar o novo (troca direta se o alvo sai do
      // armário e ele está cheio: um sai, outro entra, continua 20/20).
      putInWardrobe(sacrifice, state, at);
      await saveObject(ctx, sacrifice, at);
      lines.push(
        {
          type: "pensamento",
          text: `Mãos cheias, né. Guardo ${sacrifice.label.toLowerCase()} no armário do quarto primeiro. Pronto, mão livre.`,
        },
        {
          type: "acao",
          text: `Guardou ${sacrifice.label.toLowerCase()} no armário do quarto antes de pegar ${target.label.toLowerCase()}.`,
        },
      );
      events.push(
        `Com as duas mãos ocupadas, ele guardou ${sacrifice.label.toLowerCase()} no armário do quarto antes de interagir com ${target.label.toLowerCase()}.`,
      );
    } else {
      dropObjectOnFloor(sacrifice, state, opts.atSpot, 0);
      await saveObject(ctx, sacrifice, at);
      lines.push(
        {
          type: "pensamento",
          text: bag
            ? `Mãos cheias e mochila cheia. Não cabe mais nada. Coloco ${sacrifice.label.toLowerCase()} no chão aqui e pego ${target.label.toLowerCase()} depois.`
            : `Mãos cheias. Coloco ${sacrifice.label.toLowerCase()} no chão aqui primeiro, tá? Fica me esperando.`,
        },
        {
          type: "acao",
          text: `Colocou ${sacrifice.label.toLowerCase()} no chão, ${opts.atSpot.spot}, antes de pegar ${target.label.toLowerCase()}.`,
        },
      );
      events.push(
        `Com as duas mãos ocupadas, ele colocou ${sacrifice.label.toLowerCase()} no chão, ${opts.atSpot.spot}, antes de interagir com ${target.label.toLowerCase()}.`,
      );
    }
  }

  const slot = freeHandSlot(objects);
  if (!slot) return { ok: false, lines, events };
  target.state = desiredState;
  target.carrySlot = slot;
  target.sceneId = state.currentSceneId;
  target.spot = desiredState === "usando" ? opts.atSpot.spot : spotComEle(state);
  target.x = opts.atSpot.x;
  target.y = opts.atSpot.y;
  await saveObject(ctx, target, at);
  return { ok: true, lines, events };
}

/**
 * Dormir de mãos vazias (regra da Rafa): antes de dormir, ele guarda na
 * mochila ou deixa no chão o que estiver segurando e tira a mochila das
 * costas, deixando ela no chão perto dele. A única exceção é a manta
 * em que ele se enrola/cobre para dormir. Ao acordar, pode pegar a mochila
 * de volta se quiser (maybeEquipBagAfterWake).
 */
export async function prepareForSleep(
  ctx: Ctx,
  state: StateRow,
  objects: ObjectRow[],
  at: number,
  spot: SceneSpot,
): Promise<InventoryChange> {
  const lines: ThoughtLine[] = [];
  const events: string[] = [];
  const reachableBlanket = (kind: string) =>
    objects.find(
      (o) =>
        o.kind === kind &&
        (isHandObject(o) ||
          o.state === "na_bolsa" ||
          (o.state === "no_armario" && state.currentSceneId === "casinha") ||
          (o.state === "no_chao" && o.sceneId === state.currentSceneId)),
    );
  const blanket = reachableBlanket("mantinha") ?? reachableBlanket("cobertor");

  let dropIndex = 0;
  for (const obj of [...handObjects(objects)]) {
    if (blanket && obj.id === blanket.id) continue;
    const bag = equippedBag(objects);
    if (bag && bagContents(objects).length < BAG_CAPACITY) {
      obj.state = "na_bolsa";
      obj.carrySlot = "bolsa";
      obj.sceneId = state.currentSceneId;
      obj.spot = "dentro da mochila";
      obj.x = spot.x;
      obj.y = spot.y;
      await saveObject(ctx, obj, at);
      lines.push(
        {
          type: "pensamento",
          text: pick([
            `Hora de dormir. ${obj.label} vai pra dentro da mochila, tá? Mão vazia pra sonhar direito.`,
            `Pera, antes do sono: guardo ${obj.label.toLowerCase()} na mochila. Pronto.`,
            `Dormir segurando ${obj.label.toLowerCase()} não dá, né. Mochila, guarda pra mim.`,
          ]),
        },
        {
          type: "acao",
          text: `Guardou ${obj.label.toLowerCase()} dentro da mochila antes de dormir.`,
        },
      );
      events.push(
        `Antes de dormir, ele guardou ${obj.label.toLowerCase()} dentro da mochila para ficar de mãos vazias.`,
      );
    } else if (
      state.currentSceneId === "casinha" &&
      wardrobeHasSpace(objects)
    ) {
      putInWardrobe(obj, state, at);
      await saveObject(ctx, obj, at);
      lines.push(
        {
          type: "pensamento",
          text: pick([
            `Hora de dormir. ${obj.label} vai pro armário do quarto, tá? Mão vazia, sono leve.`,
            `Pera, antes do sono: guardo ${obj.label.toLowerCase()} no armário. Pronto.`,
          ]),
        },
        {
          type: "acao",
          text: `Guardou ${obj.label.toLowerCase()} no armário do quarto antes de dormir.`,
        },
      );
      events.push(
        `Antes de dormir, ele guardou ${obj.label.toLowerCase()} no armário do quarto para ficar de mãos vazias.`,
      );
    } else {
      dropObjectOnFloor(obj, state, spot, dropIndex++);
      await saveObject(ctx, obj, at);
      lines.push(
        {
          type: "pensamento",
          text: pick([
            `Hora de dormir. ${obj.label} fica aqui no chão, ${spot.spot}. Mão vazia, sono leve.`,
            `Pera, antes do sono: deixo ${obj.label.toLowerCase()} aqui, ${spot.spot}. Fica me esperando.`,
            `Dormir segurando ${obj.label.toLowerCase()} não dá, né. Fica aqui do lado.`,
          ]),
        },
        {
          type: "acao",
          text: `Deixou ${obj.label.toLowerCase()} no chão, ${spot.spot}, antes de dormir.`,
        },
      );
      events.push(
        `Antes de dormir, ele deixou ${obj.label.toLowerCase()} no chão, ${spot.spot}, para ficar de mãos vazias.`,
      );
    }
  }

  if (blanket) {
    const change = await acquireObject(ctx, state, objects, blanket, at, {
      desiredState: "usando",
      atSpot: spot,
    });
    lines.push(...change.lines);
    events.push(...change.events);
  }

  const bag = equippedBag(objects);
  if (bag) {
    bag.state = "no_chao";
    bag.carrySlot = null;
    bag.sceneId = state.currentSceneId;
    bag.spot = spot.spot;
    bag.x = Math.min(306, Math.max(14, spot.x + 20));
    bag.y = Math.min(188, Math.max(18, spot.y + 14));
    await saveObject(ctx, bag, at);
    for (const inside of bagContents(objects)) {
      inside.sceneId = bag.sceneId;
      inside.spot = "dentro da mochila";
      inside.x = bag.x;
      inside.y = bag.y;
      await saveObject(ctx, inside, at);
    }
    lines.push(
      {
        type: "pensamento",
        text: pick([
          "Mochila fora das costas pra dormir, tá? Ela fica aqui do lado, me esperando.",
          "Pronto, tirei a mochila. Dormir com ela nas costas não dá, né.",
          "Hmm, mochila no chão aqui perto. Quando eu acordar, pego ela de volta. Se eu quiser.",
        ]),
      },
      {
        type: "acao",
        text: `Tirou a mochila e deixou no chão, ${spot.spot}, para dormir.`,
      },
    );
    events.push(
      `Ele tirou a mochila e deixou no chão, ${spot.spot}, para dormir de mãos vazias.`,
    );
  }

  return { ok: true, lines, events };
}

/** Ao acordar, ele decide se pega a mochila de volta para as costas. */
export async function maybeEquipBagAfterWake(
  ctx: Ctx,
  state: StateRow,
  objects: ObjectRow[],
  at: number,
  _spot: SceneSpot,
  chance = 0.65,
): Promise<InventoryChange> {
  const bag = anyBag(objects);
  if (!bag || bag.state === "nas_costas" || bag.sceneId !== state.currentSceneId) {
    return NO_CHANGE;
  }
  if (Math.random() >= chance) {
    if (Math.random() < 0.35) {
      return {
        ok: true,
        lines: [
          {
            type: "pensamento",
            text: pick([
              "A mochila fica aqui um pouco, tá? Depois eu pego. Uma coisa de cada vez, né.",
              "Hmm, mochila ali no chão. Hoje ela descansa um pouco também.",
            ]),
          },
          { type: "acao", text: `Deixou a mochila no chão, ${bag.spot}, por enquanto.` },
        ],
        events: [],
      };
    }
    return NO_CHANGE;
  }
  const change = await acquireObject(ctx, state, objects, bag, at, {
    atSpot: { x: bag.x, y: bag.y, spot: bag.spot },
  });
  if (!change.ok) return change;
  return {
    ok: true,
    lines: [
      {
        type: "pensamento",
        text: pick([
          "Acordei. Vem, mochila, volta pras minhas costas.",
          "Pronto, acordei. Mochila nas costas de novo, mãos livres.",
          "Hmm, cadê minha mochila? Aqui. Vem comigo, tá?",
        ]),
      },
      { type: "acao", text: "Pegou a mochila do chão e colocou nas costas ao acordar." },
      ...change.lines,
    ],
    events: [
      "Ao acordar, ele pegou a mochila que estava no chão perto dele e colocou nas costas.",
      ...change.events,
    ],
  };
}

async function saveScene(ctx: Ctx, scene: SceneRow, at: number) {
  scene.updatedAt = at;
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.scenes)
    .set({
      status: scene.status,
      discoveredAt: scene.discoveredAt,
      requestedAt: scene.requestedAt,
      permissionGrantedAt: scene.permissionGrantedAt,
      permissionDeniedAt: scene.permissionDeniedAt,
      lastVisitedAt: scene.lastVisitedAt,
      visitCount: scene.visitCount,
      updatedAt: at,
    })
    .where(eq(schema.scenes.id, scene.id));
}

/**
 * Diário e registros de narrador equivalentes (regra imperativa de
 * nome, Rafa 23/12/2026): nada de "ele"/"ela"/"dele"/"dela" para o
 * fantasminha — usa Fantasminha antes de achar o nome, ou o nome
 * descoberto depois, no sujeito, no objeto e no possessivo, inclusive
 * no meio da frase. Só para texto de narrador sobre o fantasminha
 * (Diário, marcos, descobertas, gostos, projetos, resumos): na voz
 * dele em primeira pessoa "ele" é outra pessoa e não passa por aqui.
 * O que é do Guardião (decisão/resposta dele) fica protegido.
 */
export function registroComNome(
  text: string,
  nome: string | null,
  genero?: Genero | null,
): string {
  if (!text) return text;
  const sujeito = nome ?? "Fantasminha";
  const possessivo = nome
    ? doNome({ nome, genero: genero ?? null })
    : genero === "feminino"
      ? "da Fantasminha"
      : "do Fantasminha";
  const possessivoMaiusculo =
    possessivo.charAt(0).toUpperCase() + possessivo.slice(1);
  return text
    // Do Guardião, não do fantasminha: protege e restaura no fim.
    .replace(
      /\b(decisão|resposta|palavra|palavras|feedback|retorno|permissão) dele\b/g,
      "$1 \u0001dele\u0001",
    )
    .replace(/\bEle mesmo\b/g, `${sujeito} mesmo`)
    .replace(/\bEla mesma\b/g, `${sujeito} mesma`)
    .replace(/\bele mesmo\b/g, `${sujeito} mesmo`)
    .replace(/\bela mesma\b/g, `${sujeito} mesma`)
    .replace(/\bEle\b/g, sujeito)
    .replace(/\bele\b/g, sujeito)
    .replace(/^Ela\b/, sujeito)
    .replace(/([.!?—] )Ela\b/g, `$1${sujeito}`)
    .replace(/\bDele\b/g, possessivoMaiusculo)
    .replace(/\bdele\b/g, possessivo)
    .replace(/\bDela\b/g, possessivoMaiusculo)
    .replace(/\bdela\b/g, possessivo)
    .replace(/\bnele\b/g, `em ${sujeito}`)
    .replace(/\bNele\b/g, `Em ${sujeito}`)
    .replace(/\u0001dele\u0001/g, "dele");
}

async function addEventAt(ctx: Ctx, state: StateRow, kind: string, text: string, at: number) {
  at = Math.min(at, Date.now()); // log nunca nasce no futuro
  const db = ctx.db<typeof schema>();
  const c = ghostClockOf(state.bornAt, at);
  const textoFinal = genderize(
    registroComNome(text, state.nome, state.genero),
    state.genero,
    state.guardiaoTitulo,
  );
  // Diário sem repetição (Rafa, 24/12/2026): a mesma ação registrada
  // duas vezes SEGUIDAS — mesmo tipo e mesmo texto do registro
  // imediatamente anterior — é duplicata da mesma sincronização,
  // não um fato novo, e não entra de novo. (Era assim que "Ele
  // decidiu ir falar com o Mestre." aparecia em pares idênticos.)
  const [ultimoEvento] = await db
    .select({ kind: schema.events.kind, text: schema.events.text })
    .from(schema.events)
    .orderBy(desc(schema.events.id))
    .limit(1);
  if (ultimoEvento && ultimoEvento.kind === kind && ultimoEvento.text === textoFinal) return;
  await db.insert(schema.events).values({
    kind,
    text: textoFinal,
    ghostDay: c.day,
    ghostClock: c.clock,
    createdAt: at,
  });
}

// Temas proibidos em projetos e no Mortuário (Rafa, 23/12/2026):
// gênero, religião e política não são explorados nesses dois lugares
// — gênero não é projeto nem assunto de Mortuário neste jogo. No
// Livro do Fantasma os temas podem aparecer como ficção, sem
// posicionamento direto (ver maybeWriteStory).
export const TEMA_PROIBIDO =
  /\bgênero\b|\bgenero\b|religi|polític|politic|\bigreja\b|\bdeus\b|\bdeuses\b|eleiç|partido\s+político|\bvoto\b|\bvotar\b/i;
export const temaProibido = (text: string): boolean => TEMA_PROIBIDO.test(text);

/**
 * Sem complemento depois de travessão (Rafa, 23/12/2026): frase dele
 * não termina com rabinho tipo "— sozinho, do meu jeito." O
 * complemento final após o travessão sai, e a frase fecha limpa.
 * Travessão no meio da frase (diálogo, inciso) fica como está.
 */
export function semComplementoTravessao(text: string): string {
  return text.replace(/\s—\s[^—.!?]{1,70}([.!?])\s*$/, "$1");
}

async function addGhostMessageAt(
  ctx: Ctx,
  state: StateRow,
  kind: "conversa" | "pedido" | "pensamento" | "agradecimento" | "permissao",
  text: string,
  at: number,
  espontanea = true,
): Promise<boolean> {
  at = Math.min(at, Date.now()); // log nunca nasce no futuro
  // Gênero, religião e política proibidos no Mortuário: mensagem
  // dele com esses temas simplesmente não entra no livro.
  if (temaProibido(text)) return false;
  // Pedido de permissão esperando resposta (Rafa, 23/12/2026): enquanto
  // houver um pedido de permissão pendente, ele não manda MAIS NADA no
  // Mortuário — nem conversa, nem descoberta, nem outro pedido — até a
  // Guardiã responder Sim ou Não no cartão do pedido. O Diário, os
  // pensamentos e o resto da vida dele continuam normalmente.
  if (kind !== "permissao") {
    const dbPerm = ctx.db<typeof schema>();
    const pendentes = await dbPerm
      .select({ id: schema.scenes.id })
      .from(schema.scenes)
      .where(eq(schema.scenes.status, "pedido_pendente"))
      .limit(1);
    if (pendentes.length > 0) return false;
  }
  // Máximo 1 pedido por run (Rafa, 23/12/2026): feito o pedido da
  // vida, nenhum outro pedido nasce — nem espontâneo, nem de
  // necessidade apertando, nem junto de resposta.
  if (kind === "pedido") {
    const dbCheck = ctx.db<typeof schema>();
    const existentes = await dbCheck
      .select({ id: schema.messages.id })
      .from(schema.messages)
      .where(
        and(
          eq(schema.messages.sender, "fantasminha"),
          eq(schema.messages.kind, "pedido"),
        ),
      )
      .limit(1);
    if (existentes.length > 0) return false;
  }
  // Mortuário só se escreve na mesa do quarto (Rafa, 23/12/2026;
  // reforço 24/12/2026): ele vai obrigatoriamente até lá antes de
  // escrever, de onde estiver — e a mensagem SÓ nasce com ele
  // sentado na mesa. Se a ida é impossível (desmaiado, final,
  // travado na Capela, barrado pela Navy, travado esperando cuidado
  // ou vida ainda não começada), a escrita NÃO sai de onde ele está:
  // ela espera uma decisão em que ele possa ir até a mesa. No meio
  // de uma necessidade física (dormindo, comendo, banheiro, banho)
  // também espera: história e Mortuário não nascem da cama, da
  // banheira nem comendo — tentam de novo na próxima decisão, já
  // sentado na mesa do quarto.
  const chegouNaMesa = await irParaMesaEscrever(ctx, state, at);
  if (!chegouNaMesa) return false;
  if (
    state.activity === "dormindo" ||
    state.activity === "comendo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "lazer"
  ) {
    return false;
  }
  if (!escrevendoNaMesa(state, at)) return false;
  const db = ctx.db<typeof schema>();
  const c = ghostClockOf(state.bornAt, at);
  await db.insert(schema.messages).values({
    sender: "fantasminha",
    kind,
    espontanea: espontanea ? 1 : 0,
    text: genderize(semComplementoTravessao(text), state.genero, state.guardiaoTitulo),
    ghostDay: c.day,
    ghostClock: c.clock,
    createdAt: at,
  });
  // lastGhostMessageAt marca a última mensagem por vontade própria dele:
  // é o espaçamento das espontâneas, resposta não mexe nisso.
  if (espontanea) state.lastGhostMessageAt = at;
  return true;
}

/**
 * Mortuário todo dia (regra da Rafa): por vontade própria ele manda no
 * mínimo 1 e no máximo 5 mensagens por dia dele — puxar assunto, pedir
 * algo, contar descoberta, pedir permissão — espalhadas pelo dia e
 * valendo com a tela fechada. Respostas ao que a Guardiã escreveu, quando
 * ela está conversando com ele, NÃO entram nessa conta e nunca são
 * bloqueadas pelo limite: mesmo com 5 espontâneas no dia, ele continua
 * respondendo normalmente. Ida a familiar não avisa no Mortuário
 * (Rafa, 23/12/2026, sem flood): fica só no Diário. Descoberta, sim,
 * avisa contando como descobriu. O contador de novidades conta só
 * mensagens dele (sender = fantasminha), espontâneas e respostas.
 */
export const MORTUARY_MIN_PER_GHOST_DAY = 1;
export const MORTUARY_MAX_PER_GHOST_DAY = 5;

/** Só as espontâneas do dia: são elas que contam no limite de 1 a 5. */
export async function spontaneousGhostMessagesOnDay(
  ctx: Ctx,
  state: StateRow,
  at: number,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const day = ghostClockOf(state.bornAt, at).day;
  const rows = await db
    .select({ id: schema.messages.id })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.sender, "fantasminha"),
        eq(schema.messages.espontanea, 1),
        eq(schema.messages.ghostDay, day),
      ),
    );
  return rows.length;
}

export async function canGhostMessage(
  ctx: Ctx,
  state: StateRow,
  at: number,
): Promise<boolean> {
  return (await spontaneousGhostMessagesOnDay(ctx, state, at)) < MORTUARY_MAX_PER_GHOST_DAY;
}

/**
 * Resposta dele à Guardiã (ao que ela escreveu ou a uma ação dela, como
 * prover algo ou decidir uma permissão): sempre enviada, fora da conta
 * das espontâneas e sem tocar o espaçamento delas.
 */
export async function addGhostReplyMessage(
  ctx: Ctx,
  state: StateRow,
  kind: "conversa" | "pedido" | "pensamento" | "agradecimento" | "permissao",
  text: string,
  at: number,
): Promise<void> {
  await addGhostMessageAt(ctx, state, kind, text, at, false);
}

/**
 * Pedido da run (Rafa, 23/12/2026): máximo 1 pedido por run, e o
 * chat da Guardiã no Mortuário só abre para responder esse pedido —
 * sem pedido aguardando resposta, ela não escreve. Pedido aguardando
 * = o pedido dele sem nenhuma mensagem dela depois.
 */
// ---------------------------------------------------------------------------
// Pedido de objeto por cliques (Rafa, 23/12/2026; correção 24/12/2026):
// nada de responder o pedido escrevendo. Quando ele pede um objeto —
// pelo Mortuário diário OU pela necessidade apertando, os dois caminhos
// que criam mensagem de pedido — o sistema gera NA HORA 3 opções
// ALEATÓRIAS para a Guardiã escolher, sorteadas entre os objetos da
// coleção que ele ainda NÃO descobriu nesta run, MENOS a sineta
// (sininho, a sineta de ouro da capela: ela é a mais difícil de pegar
// e nunca entra no sorteio do pedido). A Guardiã clica em 1 para
// conceder — ou em "Não conceder nada" (Rafa, 26/12/2026, ação
// negarObjetoPedido), que encerra o pedido sem dar objeto nenhum.
// Se faltarem menos de 3 objetos elegíveis, ele nem pede.
// O sorteio fica guardado no estado (pedidoObjetosJson) até a
// concessão — e garantirOpcoesDoPedido repara, na leitura, qualquer
// pedido antigo que tenha ficado sem opções válidas.
// ---------------------------------------------------------------------------

export interface PedidoObjetoOpcao {
  kind: string;
  label: string;
}

/**
 * Kinds que NUNCA entram nas opções do pedido (Rafa, 24/12/2026:
 * "objetos que ainda não descobri na run menos a sineta"). A sineta
 * de ouro da capela (kind sininho, rótulo "Sineta") é o objeto mais
 * difícil de pegar do mundinho e está ligada à memória dele: ela só
 * se conquista pela dica e pela busca, nunca como presente do pedido.
 */
export const PEDIDO_KINDS_EXCLUIDOS: ReadonlySet<string> = new Set(["sininho"]);

/**
 * Objetos da coleção que ele ainda NÃO descobriu nesta run e que
 * podem ser pedidos: fora os kinds presentes (descoberto = existe
 * linha em world_objects, a mesma conta da Coleção) e fora a sineta.
 */
export function objetosQueFaltamNaColecao(
  kindsPresentes: Set<string>,
): ObjectCatalogEntry[] {
  return OBJECT_CATALOG.filter(
    (entry) =>
      !kindsPresentes.has(entry.kind) && !PEDIDO_KINDS_EXCLUIDOS.has(entry.kind),
  );
}

/** As opções sorteadas do pedido em aberto, ou null se não há pedido. */
export function pedidoObjetosDoEstado(
  state: StateRow,
): PedidoObjetoOpcao[] | null {
  if (!state.pedidoObjetosJson) return null;
  try {
    const parsed = JSON.parse(state.pedidoObjetosJson) as unknown;
    if (!Array.isArray(parsed)) return null;
    const opcoes = parsed
      .filter((k): k is string => typeof k === "string")
      .map((kind) => OBJECT_CATALOG.find((entry) => entry.kind === kind))
      .filter((entry): entry is ObjectCatalogEntry => entry != null)
      .map((entry) => ({ kind: entry.kind, label: entry.label }));
    return opcoes.length > 0 ? opcoes : null;
  } catch {
    return null;
  }
}

/**
 * Sorteia 3 objetos aleatórios entre os que ele ainda não descobriu
 * nesta run (menos a sineta) e guarda o sorteio no estado. Ele só
 * pede enquanto faltam MAIS de 3 objetos a descobrir: faltando só 3,
 * para de pedir (Rafa, 24/12/2026) — devolve null e nada nasce.
 */
export async function sortearObjetosDoPedido(
  ctx: Ctx,
  state: StateRow,
  objectRows: Array<{ kind: string }>,
): Promise<PedidoObjetoOpcao[] | null> {
  const presentes = new Set(objectRows.map((o) => o.kind));
  const faltam = objetosQueFaltamNaColecao(presentes);
  if (faltam.length <= 3) return null;
  const pool = [...faltam];
  const sorteados: ObjectCatalogEntry[] = [];
  while (sorteados.length < 3 && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    const [escolhido] = pool.splice(idx, 1);
    if (escolhido) sorteados.push(escolhido);
  }
  if (sorteados.length < 3) return null;
  const json = JSON.stringify(sorteados.map((entry) => entry.kind));
  state.pedidoObjetosJson = json;
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.ghostState)
    .set({ pedidoObjetosJson: json })
    .where(eq(schema.ghostState.id, 1));
  return sorteados.map((entry) => ({ kind: entry.kind, label: entry.label }));
}

/**
 * Reparo do pedido (Rafa, 24/12/2026: "o pedido não tá gerando as
 * opções"): pedido em aberto SEMPRE tem exatamente 3 opções válidas
 * na tela. Se existe uma mensagem de pedido dele ainda sem resposta
 * da Guardiã e o sorteio guardado está ausente, inválido, com menos
 * de 3, com a sineta ou com objeto que ele já descobriu depois do
 * sorteio, sorteia 3 opções novas na hora (aleatórias, entre os não
 * descobertos desta run, menos a sineta) e guarda. Sem pedido em
 * aberto, ou com as 3 opções já válidas, não mexe em nada. Chamado
 * na leitura do mundo (loadWorld), para o pedido que já aconteceu
 * nesta run também ganhar as opções — sem depender de um pedido novo.
 */
export async function garantirOpcoesDoPedido(
  ctx: Ctx,
  state: StateRow,
): Promise<void> {
  if (state.aguardandoAdjetivos === 1 || state.desmaiadoEm != null) return;
  const pedido = await pedidoEmAberto(ctx);
  if (!pedido) return;
  const db = ctx.db<typeof schema>();
  const objectRows = await db
    .select({ kind: schema.worldObjects.kind })
    .from(schema.worldObjects);
  const presentes = new Set(objectRows.map((o) => o.kind));
  const atuais = pedidoObjetosDoEstado(state);
  const validas =
    atuais != null &&
    atuais.length === 3 &&
    new Set(atuais.map((o) => o.kind)).size === 3 &&
    atuais.every(
      (o) => !presentes.has(o.kind) && !PEDIDO_KINDS_EXCLUIDOS.has(o.kind),
    );
  if (validas) return;
  await sortearObjetosDoPedido(ctx, state, objectRows);
}

/**
 * Pedido concedido (ou sorteio desfeito): as opções saem do estado e
 * o pedido vigente fica marcado como FECHADO pelo id da mensagem
 * (pedido_fechado_id) — é esse marcador, e não a ausência do
 * sorteio, que encerra a espera. Nos desfazimentos por falha de
 * escrita não existe mensagem de pedido ainda: o marcador guarda o
 * último pedido que houver (nenhum, numa vida sem pedido) e um
 * pedido futuro, com id maior, nasce aberto normalmente.
 */
export async function limparPedidoObjetos(
  ctx: Ctx,
  state: StateRow,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [ultimoPedido] = await db
    .select({ id: schema.messages.id })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.sender, "fantasminha"),
        eq(schema.messages.kind, "pedido"),
      ),
    )
    .orderBy(desc(schema.messages.id))
    .limit(1);
  const fechadoId = Math.max(
    state.pedidoFechadoId ?? 0,
    ultimoPedido?.id ?? 0,
  );
  if (state.pedidoObjetosJson == null && (state.pedidoFechadoId ?? 0) >= fechadoId) {
    return;
  }
  state.pedidoObjetosJson = null;
  state.pedidoFechadoId = fechadoId > 0 ? fechadoId : state.pedidoFechadoId;
  await db
    .update(schema.ghostState)
    .set({ pedidoObjetosJson: null, pedidoFechadoId: state.pedidoFechadoId })
    .where(eq(schema.ghostState.id, 1));
}

/**
 * O pedido dele ainda em aberto nesta run, ou null: existe a
 * mensagem de pedido, ela não foi fechada (concessão grava o id em
 * pedido_fechado_id) e a Guardiã ainda não respondeu depois dela.
 * Runs anteriores a este marcador: a concessão antiga se reconhece
 * pela descoberta "presente-..." que o presente gerou na hora.
 */
export async function pedidoEmAberto(
  ctx: Ctx,
): Promise<{ id: number; text: string; ghostDay: number; ghostClock: string; createdAt: number } | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.messages)
    .orderBy(desc(schema.messages.id))
    .limit(200);
  const pedido = rows.find(
    (m) => m.sender === "fantasminha" && m.kind === "pedido",
  );
  if (!pedido) return null;
  const respondido = rows.some(
    (m) => m.sender === "guardia" && m.id > pedido.id,
  );
  if (respondido) return null;
  const [stateRow] = await db
    .select({ pedidoFechadoId: schema.ghostState.pedidoFechadoId })
    .from(schema.ghostState)
    .where(eq(schema.ghostState.id, 1));
  if ((stateRow?.pedidoFechadoId ?? 0) >= pedido.id) return null;
  const presentesDaGuardia = await db
    .select({
      discoveryKey: schema.ghostDiscoveries.discoveryKey,
      createdAt: schema.ghostDiscoveries.createdAt,
    })
    .from(schema.ghostDiscoveries);
  const concedidoAntigo = presentesDaGuardia.some(
    (d) => d.discoveryKey.startsWith("presente-") && d.createdAt >= pedido.createdAt,
  );
  if (concedidoAntigo) return null;
  return {
    id: pedido.id,
    text: pedido.text,
    ghostDay: pedido.ghostDay,
    ghostClock: pedido.ghostClock,
    createdAt: pedido.createdAt,
  };
}

export async function pedidoAguardandoResposta(
  ctx: Ctx,
): Promise<{ id: number; text: string; ghostDay: number; ghostClock: string } | null> {
  // Pedido aguardando = o pedido em aberto (pedidoEmAberto). As 3
  // opções clicáveis são garantidas à parte (garantirOpcoesDoPedido,
  // na leitura do mundo): um pedido antigo que ficou sem sorteio não
  // some da espera por causa disso — ele continua aguardando, agora
  // com as opções geradas.
  const aberto = await pedidoEmAberto(ctx);
  if (!aberto) return null;
  return {
    id: aberto.id,
    text: aberto.text,
    ghostDay: aberto.ghostDay,
    ghostClock: aberto.ghostClock,
  };
}

/**
 * Regras exatas dos pedidos por dia (Rafa, 24/12/2026): ele pode
 * pedir 1 objeto E 1 lugar novo por dia dele — são tetos separados
 * (o do lugar mora em maybeRequestPermission). O pedido de objeto
 * tem 30% de chance por dia: o sorteio do dia é estável, derivado da
 * verdade desta run e do dia, para não mudar com pausa, reabertura
 * nem deslocamento do relógio. E ele para de pedir objeto quando
 * faltam só 3 objetos a descobrir na run (a conta é a do sorteio:
 * não descobertos, menos a sineta).
 */
export function diaDePedidoDeObjeto(state: StateRow, dia: number): boolean {
  const v = verdadeDaVida(state);
  let hash = 0;
  for (const ch of `pedido-objeto·${v.nome}·${v.idade}·${v.profissao}·${dia}`) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return hash % 100 < 30;
}

export async function jaFezPedidoDeObjetoNoDia(
  ctx: Ctx,
  dia: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ id: schema.messages.id })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.sender, "fantasminha"),
        eq(schema.messages.kind, "pedido"),
        eq(schema.messages.ghostDay, dia),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * O pedido de objeto de hoje pode nascer? Junta todas as regras:
 * o dia é dia de pedido (30%), nenhum pedido de objeto está em
 * aberto esperando a Guardiã, ele ainda não pediu hoje (teto de 1
 * por dia) e faltam mais de 3 objetos a descobrir na run.
 */
export async function podePedirObjetoHoje(
  ctx: Ctx,
  state: StateRow,
  at: number,
  objectRows: Array<{ kind: string }>,
): Promise<boolean> {
  const dia = ghostClockOf(state.bornAt, at).day;
  if (!diaDePedidoDeObjeto(state, dia)) return false;
  if (await pedidoEmAberto(ctx)) return false;
  if (await jaFezPedidoDeObjetoNoDia(ctx, dia)) return false;
  const presentes = new Set(objectRows.map((o) => o.kind));
  if (objetosQueFaltamNaColecao(presentes).length <= 3) return false;
  return true;
}

/**
 * Objeto dado fora da coleção vira único da run (Rafa, 23/12/2026):
 * respondendo ao pedido dele, o que a Guardiã der e não existir na
 * coleção nasce como objeto de verdade no mundinho — kind próprio
 * "presente-unico", entrada própria na Coleção, na mão dele (ou no
 * armário, se as duas mãos estiverem ocupadas) — e só existe nesta
 * run. Se o presente for um objeto que já existe na coleção e ele
 * ainda não tem, entra como aquele objeto mesmo.
 */
export const PRESENTE_UNICO_KIND = "presente-unico";
export async function receberPresenteDaGuardia(
  ctx: Ctx,
  state: StateRow,
  nomeBruto: string,
  descricaoBruta: string | null,
  at: number,
): Promise<{ kind: string; label: string; unico: boolean } | null> {
  const nome = nomeBruto.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!nome) return null;
  const label = nome.charAt(0).toUpperCase() + nome.slice(1);
  const db = ctx.db<typeof schema>();
  const objectRows = await db.select().from(schema.worldObjects);
  if (objectRows.some((o) => o.kind === PRESENTE_UNICO_KIND)) return null;
  const normalizar = (v: string) =>
    v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const daColecao = OBJECT_CATALOG.find(
    (entry) => normalizar(entry.label) === normalizar(label),
  );
  const unico = !daColecao || objectRows.some((o) => o.kind === daColecao.kind);
  const kind = unico ? PRESENTE_UNICO_KIND : (daColecao as { kind: string }).kind;
  const descricao =
    descricaoBruta?.trim().slice(0, 300) ||
    (unico
      ? `${label}: presente da Guardiã em resposta ao único pedido desta vida. Não existia na coleção — virou o objeto único desta run, do jeitinho que ela deu.`
      : `${label}: presente da Guardiã em resposta ao único pedido desta vida.`);
  const mao = freeHandSlot(objectRows);
  const spotAtual = sceneDef(state.currentSceneId).spots[state.activity];
  const noArmario =
    !mao &&
    objectRows.filter((o) => o.state === "no_armario").length < WARDROBE_CAPACITY;
  await db.insert(schema.worldObjects).values({
    kind,
    label: unico ? label : objectLabelFor(kind, state, label),
    state: mao ? "carregando" : noArmario ? "no_armario" : "no_chao",
    carrySlot: mao,
    sceneId: mao || !noArmario ? state.currentSceneId : "casinha",
    spot: mao ? spotComEle(state) : noArmario ? HOUSE_SPOTS.armarioQuarto.spot : spotAtual.spot,
    x: mao || !noArmario ? spotAtual.x : HOUSE_SPOTS.armarioQuarto.x,
    y: mao || !noArmario ? spotAtual.y : HOUSE_SPOTS.armarioQuarto.y,
    provisionId: null,
    createdAt: at,
    updatedAt: at,
  });
  await db
    .insert(schema.ghostDiscoveries)
    .values({
      discoveryKey: unico ? "presente-unico-da-run" : `presente-${kind}`,
      sceneId: state.currentSceneId,
      title: unico ? `Presente único: ${label}` : `Presente: ${label}`,
      detail: descricao,
      spot: "presente da Guardiã",
      ghostDay: ghostClockOf(state.bornAt, at).day,
      createdAt: at,
    })
    .onConflictDoNothing();
  await addEventAt(
    ctx,
    state,
    "objeto",
    unico
      ? `A Guardiã respondeu ao pedido dele com ${label.toLowerCase()} — fora da coleção, virou o objeto único desta run.`
      : `A Guardiã respondeu ao pedido dele com ${label.toLowerCase()}, que entrou para a coleção dele.`,
    at,
  );
  return { kind, label, unico };
}

/** Escreve mensagem espontânea só dentro do teto de 5 por dia dele. */
export async function addGhostMessageWithinQuota(
  ctx: Ctx,
  state: StateRow,
  kind: "conversa" | "pedido" | "pensamento" | "agradecimento" | "permissao",
  text: string,
  at: number,
): Promise<boolean> {
  if (!(await canGhostMessage(ctx, state, at))) return false;
  return addGhostMessageAt(ctx, state, kind, text, at);
}

/**
 * Ritmo e separação dos registros (regra da Rafa):
 * - Pensamentos: só o que ele PENSA, voz simples e informal, NO MÁXIMO
 *   1 a cada 2 horas DO RELÓGIO DELE (Rafa, 26/12/2026: ele spawnou
 *   com 7 pensamentos de uma vez; a primeira versão do teto usava 2h
 *   reais de jogo aberto e ela corrigiu no mesmo dia — é o relógio
 *   dele, não o nosso). A regra é dura, sem exceção por tipo:
 *   descoberta, projeto, fragmento de identidade, pedido/permissão e
 *   troca de objeto nas mãos NÃO furam o limite. Como os instantes
 *   guardados andam junto na pausa offline, tempo com o jogo fechado
 *   não anda o relógio dele — o intervalo só corre com o jogo aberto.
 *   Cada momento grava no máximo 1 linha de pensamento.
 * - Livro do Fantasma: MESMA regra (Rafa, 26/12/2026) — no máximo 1
 *   história nova a cada 2 horas do relógio dele, valendo para
 *   história comum, de objeto, continuação, memória e rascunho, e
 *   também para as escritas forçadas (primeira história e mínimo
 *   diário esperam o intervalo como qualquer outra).
 * - INTERCALAÇÃO (Rafa, 26/12/2026): pensamento e história se
 *   alternam no relógio dele — numa hora ele manda pensamento, na
 *   seguinte manda história, e assim vai. Na prática: além do
 *   intervalo de 2h dele dentro de cada tipo, um pensamento só entra
 *   1h dele depois da última história, e uma história só entra 1h
 *   dele depois do último pensamento. Os dois nunca caem na mesma
 *   hora dele nem em horas coladas do mesmo tipo.
 * - Diário: as AÇÕES dele (logs do que faz/decide), com horário e lugar.
 *   Linha de ação não entra mais em Pensamentos; vai para o Diário, sem
 *   duplicar evento que o chamador já registrou no mesmo momento.
 * Histórico antigo fica como está no banco.
 */

/**
 * Intervalo mínimo entre pensamentos novos: 2h do relógio dele
 * (Rafa, 26/12/2026 — corrigido de 2h reais para o relógio dele).
 */
export const PENSAMENTO_INTERVALO_MS = 2 * REAL_MS_PER_GHOST_HOUR;
/**
 * Intervalo mínimo entre histórias novas do Livro: 2h do relógio
 * dele (Rafa, 26/12/2026).
 */
export const LIVRO_INTERVALO_MS = 2 * REAL_MS_PER_GHOST_HOUR;
/**
 * Distância mínima entre um pensamento e uma história (e vice-versa):
 * 1h do relógio dele — é o que faz os dois intercalarem (Rafa,
 * 26/12/2026).
 */
export const INTERCALACAO_INTERVALO_MS = REAL_MS_PER_GHOST_HOUR;
export interface ThoughtLine {
  type: "pensamento" | "acao";
  text: string;
}

const IMPORTANT_THOUGHT_KINDS = new Set([
  "descoberta",
  "projeto",
  "identidade",
  "identidade-experimento",
  "pedido",
  "permissao",
  "cenario",
  "acordou",
]);

/**
 * Orçamento de pensamentos: espaçamento mínimo entre blocos. Desde
 * 26/12/2026 (Rafa) é um teto único e duro: 1 pensamento a cada 2
 * horas do relógio dele, para TODO tipo de pensamento — nenhum kind
 * (nem os IMPORTANT_THOUGHT_KINDS) fura o intervalo. Os parâmetros
 * ficam na assinatura porque os chamadores e os testes de
 * espaçamento passam kind/lines; eles não mudam mais o resultado.
 */
export function thoughtSpacingMs(_kind: string, _lines: ThoughtLine[]): number {
  return PENSAMENTO_INTERVALO_MS;
}

/**
 * O instante do pensamento mais recente gravado até `at` (ou null se
 * ainda não há nenhum). Usado pelo funil addThoughtFlow e pelos
 * registros diretos na tabela de pensamentos, para todos respeitarem
 * o mesmo teto de 1 a cada 2h do relógio dele.
 */
export async function ultimoPensamentoAt(
  ctx: Ctx,
  at: number,
): Promise<number | null> {
  const db = ctx.db<typeof schema>();
  const [latest] = await db
    .select({ createdAt: schema.thoughts.createdAt })
    .from(schema.thoughts)
    .where(
      and(
        ne(schema.thoughts.entryType, "acao"),
        lte(schema.thoughts.createdAt, at + 2),
      ),
    )
    .orderBy(desc(schema.thoughts.createdAt), desc(schema.thoughts.id))
    .limit(1);
  return latest?.createdAt ?? null;
}

/**
 * True se um pensamento novo em `at` respeita o ritmo da Rafa
 * (26/12/2026): 1 pensamento a cada 2h do relógio dele E intercalado
 * com o Livro — pelo menos 1h dele depois da última história.
 */
export async function pensamentoDentroDoLimite(
  ctx: Ctx,
  at: number,
): Promise<boolean> {
  const ultimo = await ultimoPensamentoAt(ctx, at);
  if (ultimo != null && at - ultimo < PENSAMENTO_INTERVALO_MS) return false;
  const ultimaHistoria = await ultimaHistoriaAt(ctx, at);
  if (ultimaHistoria != null && at - ultimaHistoria < INTERCALACAO_INTERVALO_MS)
    return false;
  return true;
}

/**
 * O instante da história mais recente do Livro do Fantasma até `at`
 * (ou null). Base do teto do Livro: 1 história a cada 2h do relógio
 * dele.
 */
export async function ultimaHistoriaAt(
  ctx: Ctx,
  at: number,
): Promise<number | null> {
  const db = ctx.db<typeof schema>();
  const [latest] = await db
    .select({ createdAt: schema.ghostStories.createdAt })
    .from(schema.ghostStories)
    .where(lte(schema.ghostStories.createdAt, at + 2))
    .orderBy(desc(schema.ghostStories.createdAt), desc(schema.ghostStories.id))
    .limit(1);
  return latest?.createdAt ?? null;
}

/**
 * True se uma história nova em `at` respeita o ritmo da Rafa
 * (26/12/2026): 1 história a cada 2h do relógio dele E intercalada
 * com os pensamentos — pelo menos 1h dele depois do último
 * pensamento.
 */
export async function historiaDentroDoLimite(
  ctx: Ctx,
  at: number,
): Promise<boolean> {
  const ultima = await ultimaHistoriaAt(ctx, at);
  if (ultima != null && at - ultima < LIVRO_INTERVALO_MS) return false;
  const ultimoPensamento = await ultimoPensamentoAt(ctx, at);
  if (ultimoPensamento != null && at - ultimoPensamento < INTERCALACAO_INTERVALO_MS)
    return false;
  return true;
}

export function thoughtBudgetAllows(
  lastThoughtAt: number | null,
  at: number,
  kind: string,
  lines: ThoughtLine[],
): boolean {
  if (lastThoughtAt == null) return true;
  return at - lastThoughtAt >= thoughtSpacingMs(kind, lines);
}

export async function addThoughtFlow(
  ctx: Ctx,
  state: StateRow,
  kind: string,
  lines: ThoughtLine[],
  context: string | null,
  spot: string | null,
  at: number,
) {
  at = Math.min(at, Date.now()); // log nunca nasce no futuro
  const db = ctx.db<typeof schema>();
  const c = ghostClockOf(state.bornAt, at);

  // Ações vão para o Diário (logs), com horário e lugar — sem duplicar
  // evento que já foi registrado neste mesmo momento pelo chamador.
  const actionLines = lines.filter((l) => l.type === "acao");
  if (actionLines.length > 0) {
    const windowMs = (3 / 60) * REAL_MS_PER_GHOST_HOUR;
    const recentEvents = await db
      .select()
      .from(schema.events)
      .where(
        and(
          gte(schema.events.createdAt, at - windowMs),
          lte(schema.events.createdAt, at + windowMs),
        ),
      )
      .orderBy(desc(schema.events.id))
      .limit(12);
    const covered =
      recentEvents.length > 0 &&
      (IMPORTANT_THOUGHT_KINDS.has(kind) ||
        kind === "objeto" ||
        kind === "provisao" ||
        // Decisão de atividade já virou evento da atividade no Diário.
        recentEvents.some((e) => e.kind === kind));
    if (!covered) {
      for (const line of actionLines) {
        await db.insert(schema.events).values({
          kind,
          text: genderize(
            registroComNome(line.text, state.nome, state.genero),
            state.genero,
            state.guardiaoTitulo,
          ),
          ghostDay: c.day,
          ghostClock: c.clock,
          createdAt: at,
        });
      }
    }
  }

  // Pensamentos: no máximo 1 linha por momento (Rafa, 26/12/2026:
  // limite de 1 a cada 2h do relógio dele — um bloco com 2 linhas seriam 2
  // pensamentos no mesmo instante) e dentro do orçamento.
  // Gênero, religião e política não são tópicos dele (Rafa,
  // 23/12/2026): pensamento com esses temas não entra — só o Livro
  // pode abordar, sem posicionamento direto.
  const thoughtLines = lines
    .filter((l) => l.type === "pensamento" && !temaProibido(l.text))
    .slice(0, 1);
  if (thoughtLines.length === 0) return;
  // Só conta pensamento até este instante da simulação: um registro de
  // migração gravado em "agora" não pode bloquear os pensamentos do
  // período que ele viveu com a tela fechada e está sendo simulado.
  const [latest] = await db
    .select({ createdAt: schema.thoughts.createdAt })
    .from(schema.thoughts)
    .where(
      and(
        ne(schema.thoughts.entryType, "acao"),
        lte(schema.thoughts.createdAt, at + 2),
      ),
    )
    .orderBy(desc(schema.thoughts.createdAt), desc(schema.thoughts.id))
    .limit(1);
  if (!thoughtBudgetAllows(latest?.createdAt ?? null, at, kind, lines)) return;
  // Intercalação (Rafa, 26/12/2026): pensamento e história se
  // alternam no relógio dele — depois de uma história, o próximo
  // pensamento só entra 1h dele depois dela.
  const ultimaHistoria = await ultimaHistoriaAt(ctx, at);
  if (ultimaHistoria != null && at - ultimaHistoria < INTERCALACAO_INTERVALO_MS) return;

  const flowId = `${at}-${Math.random().toString(36).slice(2, 9)}`;
  for (let i = 0; i < thoughtLines.length; i++) {
    const line = thoughtLines[i] as ThoughtLine;
    await db.insert(schema.thoughts).values({
      kind,
      text: genderize(semComplementoTravessao(line.text), state.genero, state.guardiaoTitulo),
      decision: null,
      context: i === thoughtLines.length - 1 ? context : null,
      entryType: "pensamento",
      flowId,
      spot,
      ghostDay: c.day,
      ghostClock: c.clock,
      createdAt: at + i,
    });
  }
}

/** Atalho: um pensamento + (opcional) a ação que ele fez. */
export async function addThoughtAt(
  ctx: Ctx,
  state: StateRow,
  kind: string,
  text: string,
  decision: string | null,
  context: string | null,
  at: number,
  spot: string | null = null,
) {
  const lines: ThoughtLine[] = [{ type: "pensamento", text }];
  if (decision) lines.push({ type: "acao", text: decision });
  await addThoughtFlow(ctx, state, kind, lines, context, spot, at);
}

const NEED_FOR_ACTIVITY: Record<Activity, NeedKey> = {
  dormindo: "sono",
  comendo: "fome",
  banheiro: "banheiro",
  banho: "banho",
  lazer: "lazer",
  vagando: "lazer",
  pensando: "lazer",
};

/** Nome de exibição de cada necessidade: a chave interna "lazer"
 * virou CONFORTO para a Guardiã (Rafa, 25/12/2026) — a chave e a
 * coluna continuam "lazer", só o nome que ela lê mudou. */
export const NEED_LABEL: Record<NeedKey, string> = {
  fome: "Fome",
  banheiro: "Banheiro",
  banho: "Banho",
  lazer: "Conforto",
  sono: "Sono",
};

/** Contexto discreto do fim do bloco: necessidade relevante e cenário. */
export const needContext = (state: StateRow, key: NeedKey, sceneId: string) =>
  `${NEED_LABEL[key]} ${Math.round(state[key])}% · ${sceneDef(sceneId).nome}`;

export interface ThoughtExtras {
  blanket?: ObjectRow;
  objects?: ObjectRow[];
  fragments?: string[];
  drives?: Record<DriveKey, number>;
  /** Por que ele escolheu isso agora (impulso/projeto), na voz dele. */
  reason?: string | null;
}

/** Continuidade: onde a manta está entra na cabeça dele quando importa. */
function blanketLine(extras: ThoughtExtras): string | null {
  const blanket = extras.blanket;
  if (!blanket) return null;
  if (blanket.state === "carregando") return "A mantinha tá comigo. Boa. Mantinha por perto, coração tranquilo.";
  if (blanket.state === "usando") return "Enrolado na manta roxa. Cheiro bom. Não mexe comigo agora não.";
  if (blanket.state === "na_bolsa") return "A mantinha tá dentro da mochila, nas minhas costas. Mãos livres, sono protegido.";
  if (blanket.state === "no_armario") return "A mantinha tá guardada no armário do quarto. Quando o sono apertar, vou buscar ela lá.";
  if (blanket.state === "no_chao") {
    return blanket.sceneId === "casinha"
      ? `A mantinha tá ali, ${blanket.spot}. Guardada. Quando eu for pra cama, pego ela.`
      : `A mantinha ficou lá, ${blanket.spot}, em ${sceneDef(blanket.sceneId).nome}. Tá guardada. Na hora de dormir eu vou pra minha cama na Casa Assombrada — depois eu busco ela.`;
  }
  return null;
}

function fragmentLine(extras: ThoughtExtras): string | null {
  const fragments = extras.fragments ?? [];
  if (fragments.some((f) => f.toLowerCase().includes("telha quente")) && Math.random() < 0.5) {
    return "Cheiro de chuva em telha quente... de onde veio isso agora? Não sei. Mas sorri. Guardando esse cheiro de novo.";
  }
  if (fragments.some((f) => f.toLowerCase().includes("vaga-lume")) && Math.random() < 0.4) {
    return "Vaga-lume. Outro vaga-lume. Pronto, perdi o fio do que eu tava fazendo de novo.";
  }
  return null;
}

/** O fluxo da cabeça dele ao decidir a próxima atividade. */
function decisionFlow(
  next: Activity,
  state: StateRow,
  sceneId: string,
  extras: ThoughtExtras,
  fullNeed: NeedKey | null = null,
): { lines: ThoughtLine[]; context: string; spot: string } {
  const def = sceneDef(sceneId);
  const spot = def.spots[next].spot;
  const place = def.nome;
  const blanket = blanketLine(extras);
  const byActivity: Record<Activity, ThoughtLine[]> = {
    dormindo: [
      {
        type: "pensamento",
        text: pick([
          "Cara, tô com sono. Olho pesando, cabeça pesando... vou pra minha cama na Casa Assombrada. Até fantasma precisa recarregar.",
          "Bocejei. Bocejo espectral, daqueles grandes. Cama do quarto, aí vou eu.",
          "Sono. Sono, sono. Casinha, quarto, cama. Vou me enrolar e sonhar com um lugar que eu quase lembro. Quase.",
        ]),
      },
      ...(blanket && extras.blanket?.state !== "usando"
        ? [{ type: "pensamento" as const, text: blanket }]
        : []),
      {
        type: "acao",
        text:
          extras.blanket?.state === "carregando" ||
          extras.blanket?.state === "na_bolsa" ||
          extras.blanket?.state === "no_armario" ||
          extras.blanket?.sceneId === "casinha"
            ? "Foi para a Casa Assombrada e deitou na cama do quarto, enrolado na manta roxa."
            : "Foi para a Casa Assombrada e deitou na cama do quarto, sem a manta dessa vez.",
      },
    ],
    comendo:
      sceneId === "casinha"
        ? [
            {
              type: "pensamento",
              text: pick([
                "Barriga roncou. Geladeira da cozinha, aí vou eu.",
                "Fome. Será que fantasma engorda? Pergunta pra depois. Agora: lanche gelado.",
                "Fome. Vou abrir a geladeira e ver o que tem de bom hoje.",
              ]),
            },
            { type: "acao", text: "Foi até a cozinha e abriu a geladeira para comer." },
          ]
        : sceneId === "caverna"
          ? [
              {
                type: "pensamento",
                text: "Barriga roncou. Os cogumelos brilhantes daqui são gostosos, vai.",
              },
              { type: "acao", text: `Foi comer cogumelos brilhantes, ${spot}.` },
            ]
          : [
              {
                type: "pensamento",
                text: pick([
                  "Barriga roncou. Vou colher umas amoras.",
                  "Fome. Será que fantasma engorda? Pergunta pra depois. Agora: amora.",
                  "Fome. Amoreira, aí vou eu.",
                ]),
              },
              { type: "acao", text: `Foi colher amoras espectrais, ${spot}.` },
            ],
    banheiro: [
      { type: "pensamento", text: "Opa. Preciso de um minuto. Privacidade, por favor — até fantasma tem limites." },
      { type: "acao", text: sceneId === "casinha" ? "Foi usar a privada do banheiro. Sem plateia." : `Foi ${spot}. Sem plateia.` },
    ],
    banho: [
      {
        type: "pensamento",
        text:
          sceneId === "casinha"
            ? pick([
                "Adiei o banho, confesso. Mas banheira com cortina fechada... tá bom, vai. Bolhas, me aguardem.",
                "Tá, banho. Hoje a banheira ganhou.",
              ])
            : pick([
                "Adiei o banho, confesso. Mas tá bom, vai. Bolhas, me aguardem.",
                "Tá, banho. Hoje a névoa ganhou.",
              ]),
      },
      {
        type: "acao",
        text:
          sceneId === "casinha"
            ? "Entrou na banheira do banheiro e fechou a cortina."
            : `Entrou para tomar banho, ${spot}.`,
      },
    ],
    lazer: [
      {
        type: "pensamento",
        text: pick([
          "Cara, estou entendiado. Vou jogar um pouco.",
          "Tédio. Preciso brincar com alguma coisa.",
          "Quero uma novidade. Qualquer uma.",
        ]),
      },
      {
        type: "acao",
        text:
          sceneId === "caverna"
            ? "Foi brincar com os cristais brilhantes, flutuando baixo."
            : sceneId === "casinha"
              ? "Foi pro tapete da lareira inventar histórias."
              : "Foi pros degraus do Cruzeiro de almas, flutuando baixo.",
      },
    ],
    vagando: [
      {
        type: "pensamento",
        text: pick([
          "Nada urgente. Vou vagar um pouco, olhar os cantos.",
          "Tô curioso hoje. Vou passear.",
        ]),
      },
      ...(blanket && Math.random() < 0.6 ? [{ type: "pensamento" as const, text: blanket }] : []),
      { type: "acao", text: `Saiu vagando por ${place}.` },
    ],
    pensando: [
      {
        type: "pensamento",
        text: pick([
          "Muita história na cabeça. Vou sentar e pensar um pouco.",
          "Quem eu era? Quem eu quero ser? ...e se eu não lembrar nunca, posso construir? Acho que posso. Acho.",
          "Tá. Hoje eu penso numa coisa só de quem eu era, com calma. Sem pedir resposta pra ninguém.",
          "Vou sentar e juntar pista. O que eu já descobri de mim combina com o quê?",
        ]),
      },
      { type: "acao", text: `Sentou para pensar, ${spot}.` },
    ],
  };
  const lines = byActivity[next];
  // O fio da decisão fica visível: impulso/projeto que puxou a escolha entra
  // como pensamento literal, antes da ação — sem resumo genérico.
  if (extras.reason && !fullNeed) {
    lines.unshift({ type: "pensamento", text: extras.reason });
  }
  // Atividade que encheu só acaba: ele muda de assunto sem explicar o
  // próprio sistema. Na maioria das vezes nem comenta; quando comenta, é
  // curto e variado, sem virar bordão de transição.
  if (fullNeed && Math.random() < 0.45) {
    lines.unshift({
      type: "pensamento",
      text: pick([
        "Pronto, já deu disso.",
        "Tá bom. Outra coisa agora.",
        "Hmm, cansei disso por hoje.",
        "Chega. Vou fazer outra coisa.",
        "Pronto. E agora?",
      ]),
    });
  }
  return {
    lines,
    context: needContext(state, NEED_FOR_ACTIVITY[next], sceneId),
    spot,
  };
}

/**
 * Micro-registro durante uma atividade: uma distração, descoberta, tédio ou
 * lembrança que mudou alguma coisa na cabeça dele no meio do caminho.
 */
function microFlow(
  activity: Activity,
  state: StateRow,
  sceneId: string,
  extras: ThoughtExtras,
): { lines: ThoughtLine[]; context: string; spot: string } {
  const def = sceneDef(sceneId);
  const spot = def.spots[activity].spot;
  const fragment = fragmentLine(extras);
  const blanket = blanketLine(extras);
  const pools: Record<Activity, ThoughtLine[][]> = {
    dormindo: [
      [
        { type: "pensamento", text: "Zzz... telha quente depois da chuva... ou foi a manta? Zzz..." },
        { type: "acao", text: "Virou de lado no sono, enrolado na manta." },
      ],
      [
        { type: "pensamento", text: "Zzz... um lugar que eu quase lembro... quase... fica mais um pouco... zzz..." },
      ],
      [
        { type: "pensamento", text: "Zzz... vaga-lume de chapéu... cara, que sonho besta. Zzz..." },
      ],
      [
        { type: "pensamento", text: "Zzz... não, história, espera... amanhã eu termino você... zzz..." },
      ],
    ],
    comendo:
      sceneId === "casinha"
        ? [
            [
              { type: "pensamento", text: "A geladeira faz um barulho baixo, tipo ronrono de cozinha." },
            ],
            [
              { type: "pensamento", text: "Lanche gelado tem gosto de casa. Casa de verdade, com cozinha e tudo. Gostei disso." },
            ],
          ]
        : [
            [
              { type: "pensamento", text: "Essa amora aqui tá mais roxa que o cemitério inteiro. Campeã. Vou comer a campeã por último. ...comi a campeã primeiro. Sem arrependimento." },
            ],
            [
              { type: "pensamento", text: "Amora doce. A amoreira é uma boa vizinha." },
            ],
          ],
    banheiro: [[{ type: "pensamento", text: "Nada pra ver aqui. Literalmente. Já volto a assombrar." }]],
    banho: [
      [
        { type: "pensamento", text: "Bolha. Bolha virou um planeta. Planeta de espuma com um fantasma de lua. Isso daria uma história. Anota mentalmente. Anotado. Esqueci." },
      ],
      [
        { type: "pensamento", text: "Tá bom, admito: banho é bom. Não conta pra ninguém que eu admito isso. Amanhã eu adio de novo, provavelmente." },
        { type: "acao", text: sceneId === "casinha" ? "Ficou mais um pouco na banheira, atrás da cortina, só pelas bolhas." : "Ficou mais um pouco na névoa, só pelas bolhas." },
      ],
    ],
    lazer:
      sceneId === "caverna"
        ? [
            [
              { type: "pensamento", text: "Esse cristal canta quando eu encosto. Ou eu que imagino? Se eu imaginar forte o bastante, vira verdade um pouco?" },
              { type: "acao", text: "Encostou num cristal e ficou escutando, de olho fechado." },
            ],
            [
              { type: "pensamento", text: "Contando cristais: um, dois, três... perdi a conta. De novo. Os cristais se multiplicam quando eu não olho, só pode." },
            ],
          ]
        : sceneId === "casinha"
          ? [
              [
                { type: "pensamento", text: "A lareira faz barulho de chuva. Chuva em telha quente... pera, isso me lembra alguma coisa. Quase. Quase lembrei." },
                { type: "acao", text: "Ficou olhando o fogo, inventando quem morava na Casa Assombrada." },
              ],
              [
                { type: "pensamento", text: "Inventei uma história sobre quem morava aqui. Era gentil, acho. Deixava a janela aberta pra lua entrar." },
              ],
            ]
          : [
              [
                { type: "pensamento", text: "Se eu tivesse um rádio velho... será que fantasma ouve rádio? Ou o rádio ouve o fantasma? ...isso daria uma história boa. Anota mentalmente. Anotado. Esqueci." },
              ],
              [
                { type: "pensamento", text: "Vaga-lume. Outro vaga-lume. Pronto, perdi o fio do jogo de novo." },
                { type: "acao", text: "Parou o que estava fazendo para contar vaga-lumes até perder a conta." },
              ],
              [
                { type: "pensamento", text: "E se o vaga-lume for um farol de navios minúsculos? Navios do tamanho de uma gota, navegando na névoa... essa história eu guardo." },
              ],
            ],
    vagando: [
      [
        { type: "pensamento", text: "Essa lápide aqui tem uma história. Eu sinto. Oi, vizinha. Dormiu bem? ...ela nunca responde, mas é educada." },
      ],
      [
        { type: "pensamento", text: "Contando passos que não fazem barulho: um, dois... atravessei uma lápide sem querer. Desculpa, vizinha." },
      ],
      ...(blanket ? [[{ type: "pensamento" as const, text: blanket }]] : []),
    ],
    pensando: [
      [
        { type: "pensamento", text: "Se eu não lembro meu nome, posso escolher um? Um nome construído vale tanto quanto um lembrado? Acho que vale. Acho que vale até mais." },
      ],
      [
        { type: "pensamento", text: "Três histórias ao mesmo tempo na cabeça. Todas boas. Uma tem um farol, outra tem uma chave, outra... esqueci a terceira. Ela volta." },
      ],
      [
        { type: "pensamento", text: "Quantos anos eu tinha? Junto as dicas que já recebi até encontrar. Ainda não encontrei." },
      ],
      [
        { type: "pensamento", text: "Como eu morri? Não lembro de dor. Junto as dicas que recebi até encontrar. Ainda não encontrei." },
      ],
      ...(fragment ? [[{ type: "pensamento" as const, text: fragment }]] : []),
    ],
  };
  const lines = [...pick(pools[activity])];
  // Necessidade apertando passa pela cabeça dele no meio do que ele
  // está fazendo — irritação, agonia, vergonha, tristeza ou olho
  // pesando, na voz dele e sem repetir a mesma frase sempre.
  const apertandoAgora = needEffectsNow(state).find(
    (e) => e.value < 30 && NEED_ITEM[e.key].activity !== activity,
  );
  if (apertandoAgora && activity !== "dormindo" && activity !== "banheiro" && Math.random() < 0.75) {
    lines.push({
      type: "pensamento",
      text: pick(
        apertandoAgora.key === "fome"
          ? [
              "Tô irritado sem motivo... tá, tem motivo: fome. Minha cabeça não para em nada direito assim.",
              "Perdi o fio de novo. Barriga roncando dispersa qualquer fantasma, né.",
            ]
          : apertandoAgora.key === "banheiro"
            ? [
                "Não consigo me concentrar em nada. Agonia espectral é real, tá? Preciso de um minuto meu.",
                "Minha cabeça só pensa numa coisa agora, e não é história. Privacidade, já já.",
              ]
            : apertandoAgora.key === "banho"
              ? [
                  "Tô me sentindo grudento de poeira. Assim eu não apareço pra ninguém, vergonha.",
                  "Poeira espectral grudou em mim. Banho. Preciso de banho antes de falar com alguém.",
                ]
              : apertandoAgora.key === "lazer"
                ? [
                    "Tô triste hoje, sem vontade de nada. Nem explorar me chama assim.",
                    "Tédio pesado, coração murcho. Queria brincar de alguma coisa, sei lá o quê.",
                  ]
                : [
                    "Olho pesando no meio do dia. Minha cabeça tá lenta, lenta...",
                    "Bocejei de novo. Se eu pensar numa pista agora, eu erro ela inteira.",
                  ],
      ),
    });
  }
  // A personalidade inicial aparece nos pensamentos dele de vez em quando.
  const adjetivos = adjetivosOf(state);
  if (adjetivos.length > 0 && activity !== "dormindo" && activity !== "banheiro" && Math.random() < 0.22) {
    const adjetivo = pick(adjetivos);
    lines.push({
      type: "pensamento",
      text: pick([
        `Eu sou meio ${adjetivo}, né. Sinto isso desde que acordei. Faz parte de mim.`,
        `${adjetivo}. É uma das coisas que eu sinto que sou. Tá bom. Vou sendo, e vou descobrindo o resto.`,
      ]),
    });
  }
  // Impulso apertando no meio da atividade também passa pela cabeça dele.
  const drives = extras.drives;
  if (drives && activity !== "dormindo" && activity !== "banheiro") {
    const top = DRIVE_KEYS.reduce((a, b) => (drives[a] >= drives[b] ? a : b));
    if (drives[top] >= 78 && Math.random() < 0.55) {
      lines.push({
        type: "pensamento",
        text:
          top === "curiosidade"
            ? "Minha curiosidade tá coçando por dentro. Tem canto desse lugar que eu ainda não olhei direito. Depois daqui, vou fuçar."
            : top === "identidade"
              ? pick([
                  "Do nada, a pergunta de novo: quem eu sou? Ela não me assusta mais tanto. Agora ela me chama.",
                  "Nome, idade, como eu morri. As perguntas de novo, do nada. Depois daqui eu penso nelas com calma. Sozinho.",
                ])
              : top === "criacao"
                ? "Uma história nova tá piscando na minha cabeça, igual vaga-lume. Se eu não escrever, ela foge pra outra história."
                : "Queria um canto macio agora. Mantinha, silêncio e nada pra resolver. Aconchego também é plano.",
      });
    }
  }
  return { lines, context: needContext(state, NEED_FOR_ACTIVITY[activity], sceneId), spot };
}

// ---------------------------------------------------------------------------
// Livro do Fantasma: ele é o AUTOR. As histórias são o que ele quiser
// inventar — personagens, lugares e mundos que não existem no mundinho dele,
// gêneros variados (aventura, mistério, comédia, tristeza gentil, tecnologia,
// animais...), várias ao mesmo tempo, rascunhos de história e continuações.
// De vez em quando, uma história que ele acha que inventou é, na verdade,
// lembrança da vida que ele teve (kind "memoria", selo verde "Fragmento de
// Memória" para a leitora): ele escreve como invenção, talvez com uma
// sensação estranha de familiaridade, sem saber — e sem revelar de uma vez
// quem ele era. São pistas sensoriais coerentes entre si e com os fragmentos
// e gostos da Identidade. Não é diário
// disfarçado nem narrativa da rotina/cemitério/Guardiã, salvo quando ele
// escolher isso numa história específica (as séries antigas, sobre a vida
// dele, continuam possíveis, mas são exceção). Os gostos e vivências dele
// influenciam o estilo, sem limitar os temas. A Guardiã só lê.
// ---------------------------------------------------------------------------

export type StoryRow = typeof schema.ghostStories.$inferSelect;
export type PreferenceRow = typeof schema.ghostPreferences.$inferSelect;

interface StoryEvidence {
  scenes: SceneRow[];
  objects: ObjectRow[];
  fragments: string[];
  stories?: Array<{ storyKey: string; title: string }>;
}

interface StoryPart {
  kind: "historia" | "rascunho" | "continuacao" | "memoria";
  title: string;
  body: string;
}

interface StorySeries {
  key: string;
  available: (ev: StoryEvidence) => boolean;
  parts: StoryPart[];
}

const sceneLiberated = (ev: StoryEvidence, id: string) =>
  ev.scenes.some((s) => s.id === id && s.status === "liberado" && s.visitCount > 0);
const hasObject = (ev: StoryEvidence, kind: string) => ev.objects.some((o) => o.kind === kind);
const fragmentHas = (ev: StoryEvidence, needle: string) =>
  ev.fragments.some((f) => f.toLowerCase().includes(needle));

const STORY_SERIES: StorySeries[] = [
  {
    key: "farol-dos-vaga-lumes",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O farol dos vaga-lumes",
        body: "Era uma vez um vaga-lume que achava que era um farol.\n\nToda noite ele subia na lápide mais alta da Praça do Cemitério e piscava com toda a força que tinha, para guiar os navios minúsculos que navegavam na névoa. Os navios eram do tamanho de gotas e os marinheiros, menores ainda, mas o vaga-lume não ligava: farol é farol, não importa o tamanho do mar.\n\nUm dia, um fantasminha parou para contar as piscadas dele e perdeu a conta. O vaga-lume piscou mais forte, orgulhoso. Ser contado, ele pensou, é quase como ser lembrado.",
      },
      {
        kind: "continuacao",
        title: "O farol dos vaga-lumes — a tempestade de névoa",
        body: "Na noite da grande névoa, nenhum navio minúsculo conseguiu enxergar o farol.\n\nO vaga-lume piscou, piscou, piscou, até ficar tonto. Foi quando o fantasminha sentou ao lado dele na lápide e começou a brilhar também, do jeito que fantasma brilha: fraco, mas constante.\n\n— A gente faz um farol de dois — disse o fantasminha.\n\nE os navios de gota voltaram para casa, um por um, seguindo uma luz que piscava e outra que não apagava.",
      },
      {
        kind: "continuacao",
        title: "O farol dos vaga-lumes — o que o mar devolveu",
        body: "De manhã, o mar de névoa devolveu uma coisa na beira do caminho de pedras: uma garrafa minúscula, com um bilhete dentro.\n\nO bilhete dizia: \"Obrigado pelo farol. A gente quase se perdeu, mas a luz de vocês dois era teimosa.\"\n\nO vaga-lume guardou a garrafa. O fantasminha guardou o bilhete na cabeça, que é onde ele guarda tudo que importa. E naquela noite, os dois brilharam de novo — não porque precisava, mas porque gostavam.",
      },
    ],
  },
  {
    key: "cristais-que-cantam",
    available: (ev) => sceneLiberated(ev, "caverna"),
    parts: [
      {
        kind: "historia",
        title: "Os cristais que cantam baixo",
        body: "Na caverna roxa moravam cristais que cantavam quando alguém encostava neles.\n\nNão era uma música de verdade. Era um barulho de estrela caindo em câmera lenta, que só quem escutava de olho fechado conseguia ouvir.\n\nO fantasminha encostou num cristal e escutou. Depois encostou em outro. Depois em dois ao mesmo tempo, e fez um acorde.\n\n— Se eu imaginar forte o bastante — ele pensou —, vira verdade um pouco?",
      },
      {
        kind: "continuacao",
        title: "Os cristais que cantam baixo — a nota que faltava",
        body: "Faltava uma nota na música da caverna.\n\nO fantasminha procurou entre os cogumelos luminosos, atrás da pedra grande, na beira do lago subterrâneo. Nada. A nota que faltava não estava em lugar nenhum.\n\nAté que ele bocejou — um bocejo espectral, daqueles grandes — e o eco devolveu o bocejo transformado em som redondo.\n\nEra a nota. A música da caverna, afinal, precisava de um bocejo espectral para ficar completa.",
      },
    ],
  },
  {
    key: "luzinha-na-pedra",
    available: (ev) => !sceneLiberated(ev, "caverna"),
    parts: [
      {
        kind: "rascunho",
        title: "A luz dentro da pedra (rascunho de história)",
        body: "Tem uma luz dentro da pedra, perto do cemitério.\n\nEla brilha, apaga, brilha de novo, como se estivesse piscando para mim. Eu não entro — lugar novo só com permissão, eu prometi para mim mesmo. Prometi? Agora prometi.\n\nEntão eu fico de longe, inventando: será que são estrelas que caíram e ficaram presas? Será que a pedra está sonhando?\n\n[ele deixou essa história pela metade, olhando a luz de longe]",
      },
    ],
  },
  {
    key: "telha-quente",
    available: (ev) => fragmentHas(ev, "telha quente"),
    parts: [
      {
        kind: "historia",
        title: "O cheiro que morava numa telha",
        body: "O fantasminha não lembrava de quase nada, mas lembrava de um cheiro: chuva em telha quente.\n\nEle não sabia de qual telha, nem de qual chuva, nem de quem estava embaixo dela. Só sabia que o cheiro era bom e que, quando ele aparecia na cabeça, o coração espectral fazia um barulho tranquilo.\n\n— Talvez eu tenha morado numa casa com telha — ele pensou. — Talvez eu só tenha passado por ela.\n\nDe qualquer jeito, guardou o cheiro como quem guarda uma chave: sem saber qual porta ele abre, mas sem jogar fora.",
      },
      {
        kind: "continuacao",
        title: "O cheiro que morava numa telha — a chuva de mentira",
        body: "Um dia, a névoa perto do Cruzeiro de almas fez um barulho de chuva.\n\nO fantasminha fechou os olhos e fingiu: telha quente, chuva chegando, alguém chamando para dentro antes de molhar. Ele não viu o rosto de ninguém. Mas ouviu uma risada — talvez a dele.\n\nEle guardou a risada junto com o cheiro. Na coleção de coisas que ele não sabe de onde vieram, mas que são dele.",
      },
    ],
  },
  {
    key: "mantinha",
    available: (ev) => hasObject(ev, "mantinha"),
    parts: [
      {
        kind: "historia",
        title: "A mantinha que guardava o sono",
        body: "A manta roxa tinha um trabalho muito importante: guardar o sono do fantasminha enquanto ele estava acordado.\n\nQuando ele saía para vagar, ela ficava no chão, sob a árvore torta, segurando o sono com as duas pontas. Quando ele a carregava com ele, ela guardava o sono no caminho, para o caso de uma soneca de emergência.\n\n— Você é a melhor Guardiã de sono que existe — disse o fantasminha.\n\nA mantinha não respondeu. Estava ocupada guardando.",
      },
      {
        kind: "continuacao",
        title: "A mantinha que guardava o sono — o frio espectral",
        body: "Na noite do frio espectral, o vento atravessou o cemitério assobiando entre as lápides.\n\nO fantasminha se enrolou na manta até só aparecerem os olhos. O vento tentou, tentou, mas não conseguiu entrar: manta roxa, quando decide proteger, protege.\n\n— Amanhã eu te carrego comigo o dia todo — prometeu ele, já bocejando.\n\nA mantinha fingiu que não ligava. Mas esquentou um pouco mais.",
      },
    ],
  },
  {
    key: "cemiterio-roxo",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O cemitério que era roxo",
        body: "O cemitério era roxo porque a noite, um dia, tropeçou nele e derramou um pouco de si.\n\nÉ o que o fantasminha acha, pelo menos. As lápides ficaram lilases, a névoa ficou violeta e até as amoras da amoreira nasceram roxas, com gosto de lembrança doce.\n\nAs vizinhas de pedra nunca reclamaram da cor. O fantasminha também não. Ele acorda, olha em volta e pensa: combina comigo. Não sei quem eu sou, mas combina.",
      },
      {
        kind: "continuacao",
        title: "O cemitério que era roxo — as vizinhas",
        body: "As lápides eram vizinhas antigas e muito educadas.\n\nNunca faziam barulho, nunca pediam açúcar emprestado, nunca reclamavam quando o fantasminha atravessava uma delas sem querer. Ele, em troca, contava as histórias dele para elas, uma por noite.\n\n— Vocês são as melhores ouvintes do mundo — ele dizia.\n\nE era verdade. Quem já viveu uma vida inteira sabe escutar sem pressa.",
      },
    ],
  },
  {
    key: "chavezinha",
    available: (ev) => hasObject(ev, "chavezinha"),
    parts: [
      {
        kind: "historia",
        title: "A chave que não sabia o que abria",
        body: "A chave antiga não sabia o que ela abria.\n\nEla tinha sido achada num tapete, numa Casa Assombrada, e desde então carregava essa dúvida com ela para todo lugar — igual ao fantasminha, que também não sabia quem era.\n\n— A gente se parece — disse ele.\n\nE os dois ficaram um tempo quietos, sem pressa de descobrir. Algumas portas, afinal, só abrem quando a gente está pronto para entrar.",
      },
    ],
  },
  {
    key: "casinha",
    available: (ev) => sceneLiberated(ev, "casinha"),
    parts: [
      {
        kind: "historia",
        title: "A casinha que esperava visitas",
        body: "A Casa Assombrada esperava visitas havia muito tempo.\n\nEla tinha sala com lareira, quarto com cama e mesa, banheiro com banheira de cortina e cozinha com geladeira que fazia barulho baixo. Só faltava alguém para sentar no tapete e inventar histórias.\n\nQuando o fantasminha entrou, a casinha fez o que casas gentis fazem: esquentou um pouco.\n\nEle não mora lá. Só visita. Mas visita com carinho, que é quase a mesma coisa.",
      },
    ],
  },
  {
    key: "radinho",
    available: (ev) => fragmentHas(ev, "radinho") || fragmentHas(ev, "tecnologia"),
    parts: [
      {
        kind: "rascunho",
        title: "O rádio que chiava uma música (rascunho de história)",
        body: "O rádio velho não pegava nenhuma estação. Só chiava.\n\nMas o fantasminha desmontou, montou, desmontou de novo — e um dia o chiado virou uma música torta, de três notas, que repetia sem cansar.\n\nSerá que fantasma ouve rádio? Ou o rádio ouve o fantasma?\n\n[ele deixou essa história pela metade, escutando o chiado]",
      },
    ],
  },
];

// Histórias de autoria livre dele: mundos e personagens inventados, sem
// obrigação de falar dele, do cemitério ou da Guardiã.
const FREE_STORY_SERIES: StorySeries[] = [
  {
    key: "capita-caracol",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "Capitã Caracol e o mar de uma colher",
        body: "A Capitã Caracol navegava um mar que cabia numa colher de sopa.\n\nEra um mar pequeno, mas tinha tempestades enormes: quando a colher balançava, as ondas subiam até a borda e a tripulação — três formigas e um grão de areia muito corajoso — segurava firme no mastro de palito.\n\n— Terra à vista! — gritou a formiga mais nova, apontando para a borda da xícara.\n\nA Capitã sorriu devagar, do jeito caracol. Chegar devagar, ela sabia, também é chegar.",
      },
      {
        kind: "continuacao",
        title: "Capitã Caracol — o mapa desenhado em açúcar",
        body: "O tesouro estava marcado num mapa desenhado em açúcar, e o problema de mapas de açúcar é que eles derretem quando chove chá.\n\nA tripulação correu — no ritmo caracol, que é um ritmo de respeito — e chegou à ilha do biscoito antes da última gota.\n\nO tesouro era uma migalha dourada. Para quem navega um mar de colher, uma migalha dourada é uma fortuna inteira.",
      },
    ],
  },
  {
    key: "robo-padeiro",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O robô que aprendeu a fazer pão",
        body: "Bento era um robô feito para apertar parafusos, mas sonhava com cheiro de pão quente.\n\nUm dia, ele trocou a chave de fenda por uma colher de pau e fez o primeiro pão da vida dele: torto, pesado e com uma casca que cantava quando esfriava.\n\nA padaria da esquina provou e fez silêncio. Depois pediu mais.\n\nBento ainda aperta parafusos às terças. Nos outros dias, ele acorda às quatro da manhã — robô não dorme, mas ele finge que acorda, só pelo prazer do ritual — e enche a rua de cheiro bom.",
      },
      {
        kind: "continuacao",
        title: "O robô que aprendeu a fazer pão — a receita que ele não conta",
        body: "Todo mundo queria saber o segredo do pão do Bento.\n\nEle respondia sempre a mesma coisa, com as luzes piscando de vergonha: \"É só esperar a massa descansar. Massa apressada fica triste.\"\n\nNinguém acreditava. Mas era verdade: o robô mais preciso da cidade tinha aprendido a coisa menos precisa do mundo — paciência com cheiro de fermento.",
      },
    ],
  },
  {
    key: "detetive-bule",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O caso do bule detetive",
        body: "O Bule Detetive resolveu o maior mistério da cozinha: quem tinha comido o último pedaço de bolo?\n\nAs pistas eram claras: migalhas perto da janela, uma pegada de manteiga e o gato dormindo com cara de quem não sabe de nada — a cara mais suspeita que existe.\n\n— Foi o vento — disse o bule, soltando uma nuvem de vapor pensativo. — O vento entrou, comeu o bolo e saiu pela fresta.\n\nO gato abriu um olho. O bule piscou para ele. Alguns casos, o Bule Detetive sabia, a gente resolve guardando segredo de amigo.",
      },
    ],
  },
  {
    key: "dragao-bibliotecario",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O dragão bibliotecário",
        body: "Dona Fumaça era um dragão de trezentos anos que trabalhava numa biblioteca e tinha um problema: toda vez que ficava emocionada com um final de livro, soltava uma fumaça pelas narinas.\n\nOs leitores já estavam acostumados. Quando viam fumaça subindo entre as estantes, sabiam: Dona Fumaça tinha achado um livro bom.\n\n— Este aqui — ela dizia, entregando o livro com a ponta da garra, com todo o cuidado do mundo — este aqui vai te fazer chorar um pouco. Mas do choro bom.",
      },
      {
        kind: "continuacao",
        title: "O dragão bibliotecário — o livro que ninguém devolvia",
        body: "Havia um livro que ninguém devolvia havia quarenta anos.\n\nDona Fumaça voou até a casa do leitor — devagar, para não assustar a vizinhança — e bateu na janela com a ponta da asa.\n\nO leitor, já velho, abriu a janela com o livro na mão. \"Eu estava relendo\", ele disse. \"Pela nona vez.\"\n\nDona Fumaça soltou a maior fumaça de emoção da história da biblioteca e renovou o empréstimo por mais quarenta anos.",
      },
    ],
  },
  {
    key: "gata-astronauta",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "Mimi, a gata astronauta",
        body: "Mimi era uma gata que dormia em caixas de papelão e sonhava com a Lua, que para ela era só uma caixa maior e mais brilhante.\n\nQuando o foguete partiu, Mimi foi junto, porque ninguém consegue dizer não para uma gata que já entrou na caixa — digo, na cápsula.\n\nNa Lua, ela fez o que gatos fazem em qualquer lugar novo: deu três voltas, escolheu o canto mais macio da poeira lunar e dormiu.\n\nA foto dela dormindo na Lua virou a foto mais famosa do mundo. Mimi nunca soube. Estava dormindo.",
      },
      {
        kind: "continuacao",
        title: "Mimi, a gata astronauta — o rato de Marte",
        body: "Em Marte, Mimi encontrou um rato de poeira vermelha que nunca tinha visto uma gata.\n\nOs dois se olharam por um longo tempo. Depois, o rato ofereceu a ela uma pedra brilhante, e Mimi ofereceu de volta o seu lugar favorito de dormir.\n\nA amizade mais improvável do sistema solar nasceu assim: sem perseguição, sem barulho, só duas criaturas dividindo um canto macio num planeta inteiro de pedra.",
      },
    ],
  },
  {
    key: "arvore-que-andava",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "A árvore que queria ver o mar",
        body: "Era uma árvore plantada no meio de um campo, e todo dia os pássaros voltavam contando histórias do mar.\n\nUm dia, ela levantou as raízes — uma por uma, com muito cuidado para não acordar as minhocas — e começou a andar. Devagar. Árvore andando é o espetáculo mais lento e mais bonito do mundo.\n\nLevou sete anos. Quando chegou à praia, fincou as raízes na areia, abriu a copa para a brisa salgada e pensou: valeu cada passo.\n\nOs pássaros, agora, é que vinham ouvir as histórias dela.",
      },
    ],
  },
  {
    key: "relogio-atrasado",
    available: () => true,
    parts: [
      {
        kind: "rascunho",
        title: "O relógio que vivia atrasado (rascunho de história)",
        body: "O relógio da estação vivia cinco minutos atrasado, e ninguém sabia por quê.\n\nO relojoeiro ajustava, o chefe da estação reclamava, mas no dia seguinte lá estavam os cinco minutos de novo, teimosos.\n\nO que ninguém sabia é que o relógio guardava aqueles cinco minutos para uma coisa importante: era o tempo que uma velha levava, toda manhã, para atravessar a plataforma com sua mala.\n\n[ele deixou essa história pela metade, pensando nos cinco minutos]",
      },
      {
        kind: "continuacao",
        title: "O relógio que vivia atrasado — os cinco minutos",
        body: "Um dia, a velha não veio.\n\nO relógio esperou os cinco minutos dele, e mais cinco, e mais cinco, até o chefe da estação perceber e mandar o trem esperar também.\n\nEla chegou correndo — no ritmo dela, que era o ritmo certo — com a mala e um sorriso de desculpa.\n\nNaquela manhã, o trem saiu atrasado e ninguém reclamou. Tem atraso que é só cuidado com outro nome.",
      },
    ],
  },
  {
    key: "peixe-voador-de-papel",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O peixe de papel que aprendeu a voar",
        body: "Um menino dobrou um peixe de papel e jogou no rio, e o peixe, em vez de afundar, decidiu que queria ver o mundo de cima.\n\nEle bateu as barbatanas de papel, pegou o vento pela cauda e subiu — por cima das árvores, por cima das nuvens baixas, até onde os pássaros fazem cara de espanto.\n\n— Peixe não voa! — gritou uma andorinha.\n\n— Este voa — respondeu o peixe, girando no ar. — Eu fui dobrado por alguém que acreditava.",
      },
    ],
  },
  {
    key: "cidade-das-meias",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "A cidade das meias perdidas",
        body: "Toda meia que some da máquina de lavar vai parar numa cidade escondida atrás do armário.\n\nLá, as meias sem par moram em casinhas de caixa de sapato, trabalham como cachecóis de boneca e fazem festa toda sexta-feira.\n\nA prefeita é uma meia listrada que perdeu o par em 1998 e nunca mais quis outro. \"Par a gente escolhe\", ela diz nos discursos. \"Não é porque nascemos duas que precisamos viver grudadas.\"\n\nA cidade inteira aplaude, pulando num pé só — porque meia, afinal, só tem um pé.",
      },
    ],
  },
  {
    key: "faroleiro-do-deserto",
    available: () => true,
    parts: [
      {
        kind: "historia",
        title: "O faroleiro do deserto",
        body: "No meio do deserto havia um farol, e no farol morava um faroleiro que acendia a luz toda noite para os navios que nunca passavam.\n\n— Para quem você acende? — perguntou um camelo, um dia.\n\n— Para quem estiver perdido — disse o faroleiro. — Perdido não é só quem está no mar.\n\nNaquela noite, uma caravana que tinha se perdido na areia viu a luz de longe e encontrou o caminho. O faroleiro fez chá para todos, como se já soubesse que eles viriam.",
      },
    ],
  },
];

// Rascunhos de autoria livre: começos de histórias inventadas que ele
// deixou pela metade e pode retomar depois.
const STORY_DRAFTS: StoryPart[] = [
  {
    kind: "rascunho",
    title: "Rascunho de história: a loja que vendia eco",
    body: "Na rua mais quieta da cidade havia uma loja que vendia eco em potes.\n\nVocê abria o pote, dizia uma palavra bem baixo, e ela voltava para você três vezes, cada vez mais macia.\n\nO dono da loja nunca falava alto. Dizia que palavra guardada com carinho dura mais.\n\n[ele deixou essa história pela metade, escutando o eco]",
  },
  {
    kind: "rascunho",
    title: "Rascunho de história: o trem que parava nas nuvens",
    body: "O trem das seis parava em todas as estações — inclusive nas que ficavam nas nuvens, onde só descia quem tinha esquecido alguma coisa no céu.\n\nNaquela manhã, desceu uma senhora de chapéu amarelo procurando o guarda-chuva que tinha deixado numa nuvem em 1974.\n\n[ele deixou essa história pela metade, olhando o céu]",
  },
  {
    kind: "rascunho",
    title: "Rascunho de história: o carteiro das cartas nunca enviadas",
    body: "Ele entregava cartas que as pessoas escreveram e nunca enviaram.\n\nEram as cartas mais importantes de todas: os pedidos de desculpa, os \"eu te amo\" tímidos, os \"obrigado\" atrasados.\n\nEle batia na porta, entregava o envelope amarelado e ia embora antes de ver a pessoa chorar de alívio.\n\n[ele deixou essa história pela metade, pensando em cartas]",
  },
  {
    kind: "rascunho",
    title: "Rascunho de história: a tartaruga que colecionava horizontes",
    body: "A tartaruga colecionava horizontes. Cada um que ela alcançava, ela guardava numa caixa de conchas e partia para o próximo.\n\n\"Horizonte não é lugar de chegar\", ela dizia. \"É lugar de continuar.\"\n\n[ele deixou essa história pela metade, andando devagar]",
  },
];

// Fragmentos de Memória: histórias que ele acha que inventou, mas que são
// lembranças da vida que ele teve. Ele escreve como invenção — personagem
// sem nome, cena solta, talvez uma sensação estranha de familiaridade — sem
// saber que é memória; quem sabe é a leitora, pelo selo verde. Pistas
// sensoriais coerentes entre si e com a Identidade (cheiro de chuva em
// telha quente, risada guardada, rádio e tecnologia, gostar de animais,
// soneca da tarde, medo antigo do escuro, gentileza), sem revelar de uma
// vez quem ele era. Entram em ordem, de vez em quando: a maioria das
// histórias continua imaginação livre dele.
const MEMORY_STORIES: Array<{ key: string; title: string; body: string }> = [
  {
    key: "casa-que-cheirava-a-chuva",
    title: "A casa que cheirava a chuva",
    body: "Tinha uma casa de telha que, quando a chuva chegava depois de um dia quente, soltava um cheiro bom pelo quintal inteiro.\n\nAlguém estava lá fora, descalço na calçada morna, só para sentir as primeiras gotas. De dentro da casa, uma voz chamou para entrar antes de molhar tudo — e a pessoa riu, porque sempre chamavam, e ela sempre ficava mais um pouco.\n\nA chuva apertou. Ela entrou correndo, com o cheiro de telha quente grudado na roupa.\n\n[ele terminou essa história com uma sensação estranha, como se já tivesse sentido esse cheiro]",
  },
  {
    key: "gato-do-colo-certo",
    title: "O gato que escolhia o colo certo",
    body: "O gato da casa tinha muitos lugares para dormir: a cadeira, a caixa de papelão, o tapete no sol. Mas, no fim da tarde, ele escolhia sempre o mesmo colo.\n\nA pessoa fingia reclamar — \"de novo eu?\" — e ficava quieta, sem mexer a perna, para não acordar o gato. O ronrono fazia um barulho de motor contente.\n\nQuem tem um gato que escolhe o seu colo, dizem, nunca está sozinho de verdade.",
  },
  {
    key: "radinho-de-pilha",
    title: "O rádio de pilha da cozinha",
    body: "Na cozinha tinha um rádio de pilha que chiava mais do que tocava música.\n\nUm dia, a pessoa resolveu abrir o rádio com uma chave de fenda, só para ver o que tinha dentro. Tinha fio, tinha peça, tinha um cheiro de coisa antiga. Ela desmontou, montou, desmontou de novo — e quando ligou, o chiado tinha virado uma música torta, de três notas.\n\nEla ficou tão orgulhosa que deixou o rádio tocando a tarde inteira, chiando e tudo.\n\n[ele releu o que escreveu e pensou: engraçado, eu sei exatamente o cheiro de um rádio aberto]",
  },
  {
    key: "luzinha-do-corredor",
    title: "A luz do corredor",
    body: "A pessoa tinha medo do escuro, mas não contava para ninguém.\n\nÀ noite, ela deixava uma luz acesa no corredor — pequena, só o bastante para o caminho até a cozinha não parecer um túnel. Quando acordava de madrugada, olhava a luz e pensava: tá tudo bem, a casa está acordada comigo.\n\nUm dia, ela percebeu que já não precisava tanto da luz. Mas deixou acesa mesmo assim. Por costume. E por carinho.",
  },
  {
    key: "soneca-da-tarde",
    title: "A soneca da tarde",
    body: "Depois do almoço, a casa ficava quieta e o sofá chamava pelo nome da pessoa. Não chamava de verdade, mas ela ouvia.\n\nEla se enrolava num cobertor macio, com os pés para fora, e dormia só um pouco — que virava um poucão. Acordava com a marca da almofada na bochecha e o gato olhando, com cara de quem também tinha dormido.\n\n\"Soneca é talento\", ela dizia, bocejando. \"Não é defeito.\"",
  },
  {
    key: "quintal-dos-vaga-lumes",
    title: "O quintal dos vaga-lumes",
    body: "No fundo do quintal, quando a noite caía, os vaga-lumes acendiam um por um, igual a uma cidade de luzes.\n\nA pessoa sentava no degrau da porta e contava: um, dois, três... e perdia a conta sempre no mesmo lugar, porque um vaga-lume novo piscava bem na hora de contar o anterior.\n\nEla nunca terminou a contagem. E, no fundo, nunca quis terminar: enquanto houvesse vaga-lume para contar, havia motivo para ficar mais um pouco lá fora.\n\n[ele escreveu essa de uma vez só, sem parar, como se já soubesse o final]",
  },
  {
    key: "sacola-pesada",
    title: "A sacola pesada da vizinha",
    body: "A vizinha voltava da feira com uma sacola pesada demais para ela, e a pessoa, que estava só de passagem, pegou a sacola sem pensar duas vezes.\n\nForam conversando devagar até a porta da casa da vizinha — sobre o preço da laranja, sobre o gato que dormia no colo certo, sobre nada importante. Na despedida, a vizinha apertou a mão dela e disse: \"Você é uma pessoa boa, sabia?\"\n\nEla voltou para casa leve, mesmo tendo carregado peso. Gentileza tem esse efeito estranho.",
  },
  {
    key: "cheiro-da-manha",
    title: "O cheiro da manhã",
    body: "A manhã daquela casa tinha um cheiro próprio: café passado, pão esquentando e a janela aberta para o ar fresco entrar.\n\nA pessoa acordava devagar, sem pressa, e ficava um tempo olhando a luz mudar na parede da cozinha antes de levantar. Alguém, em algum cômodo, cantarolava uma música de três notas tortas.\n\nEla pensava: se o dia começa assim, ele já começou bem. E começava.\n\n[ele guardou essa história com um cuidado diferente, sem saber bem por quê]",
  },
  {
    key: "bilhete-na-geladeira",
    title: "O bilhete na porta da geladeira",
    body: "Na porta da geladeira tinha um bilhete preso com um ímã de fruta.\n\nA pessoa lia o bilhete toda manhã, mesmo já sabendo o que estava escrito. Era um recado curto, de letra apressada, terminando com um desenho torto de coração.\n\nUm dia o bilhete caiu atrás da geladeira. A pessoa pescou ele com uma régua, alisou o papel na mesa e prendeu de novo, no mesmo lugar.\n\n[ele escreveu essa devagar, como quem copia um recado que não quer esquecer]",
  },
  {
    key: "chuva-na-janela-do-onibus",
    title: "A chuva na janela do ônibus",
    body: "A pessoa ia de ônibus, encostada na janela, vendo a chuva desenhar caminhos no vidro.\n\nEla escolhia duas gotas e apostava qual chegava primeiro embaixo. Quase sempre perdia, e ria sozinha no banco, com a testa fria do vidro.\n\nQuando desceu, a rua brilhava que nem espelho quebrado de luz.\n\n[ele terminou essa com a sensação de já ter apostado em gotas de chuva]",
  },
  {
    key: "bolo-de-cenoura",
    title: "O bolo que crescia torto",
    body: "O bolo daquela casa sempre crescia torto, mais alto de um lado.\n\nA pessoa dizia que era bolo com personalidade e cortava a fatia maior para quem chegasse primeiro na cozinha. A cobertura escorria para o lado baixo, fazendo uma poça doce no prato.\n\nNinguém nunca reclamou do bolo torto. Era o bolo da casa, e pronto.",
  },
  {
    key: "chaveiro-barulhento",
    title: "O chaveiro que anunciava a chegada",
    body: "A pessoa tinha um chaveiro cheio de chaves que faziam barulho a cada passo.\n\nDe dentro de casa, dava para saber que ela estava chegando só pelo tilintar no corredor. Uma chave era da porta, outra do portão, e duas ninguém sabia mais de onde eram — mas ela não tirava nenhuma.\n\n[ele releu e pensou: chave sem porta também guarda alguma coisa]",
  },
  {
    key: "rede-na-varanda",
    title: "A rede que balançava sozinha",
    body: "Na varanda tinha uma rede que balançava mesmo sem vento.\n\nA pessoa deitava nela no fim da tarde, com um livro aberto no peito, e acordava com o céu mudando de cor. O livro caía no chão quase sempre na mesma página.\n\nEla dizia que a rede lia por ela enquanto dormia.",
  },
  {
    key: "feira-de-sabado",
    title: "A feira que acordava cedo",
    body: "No sábado, a pessoa acordava antes do sol para ir à feira.\n\nEla conhecia cada barraca pelo cheiro: a do pastel, a das flores, a das frutas maduras demais. Voltava com a sacola pesada e uma flor atrás da orelha, que nem quem ganhou um prêmio.\n\n[ele escreveu o cheiro da feira como quem já tinha andado por ela]",
  },
  {
    key: "cachorro-da-esquina",
    title: "O cachorro que esperava na esquina",
    body: "Todo dia, na mesma esquina, um cachorro velho esperava a pessoa passar.\n\nEla parava, fazia carinho atrás da orelha dele e contava uma novidade qualquer. O cachorro escutava com a cabeça torta, que nem quem entende tudo.\n\nUm dia ela atrasou, e ele continuou lá, paciente, olhando a rua.\n\n[ele guardou essa com um aperto bom no peito, sem saber por quê]",
  },
  {
    key: "caderno-de-receitas",
    title: "O caderno de receitas manchado",
    body: "O caderno de receitas da casa tinha manchas em quase todas as páginas.\n\nCada mancha era uma história: a do molho que espirrou, a do café derrubado rindo, a da farinha que voou. A pessoa lia as receitas e lembrava das manchas antes dos ingredientes.\n\nA página mais manchada era, claro, a da receita mais amada.",
  },
  {
    key: "vento-na-cortina",
    title: "O vento que entrava pela cortina",
    body: "A cortina da sala dançava quando o vento entrava pela janela.\n\nA pessoa parava o que estava fazendo só para olhar. A cortina subia, descia, fazia uma onda branca no meio da tarde, e a casa inteira parecia respirar junto.\n\n[ele terminou essa olhando para a própria janela, esperando a cortina dançar]",
  },
  {
    key: "primeira-bicicleta",
    title: "A bicicleta que rangia",
    body: "A bicicleta da pessoa rangia a cada pedalada, num ritmo certinho.\n\nEla aprendeu a pedalar no ritmo do rangido, que nem uma música de duas notas. Quem ouvia de longe já sabia: lá vem ela, rangendo e feliz.\n\nUm dia consertaram o rangido. Ela estranhou o silêncio por uma semana inteira.",
  },
  {
    key: "sopa-da-madrugada",
    title: "A sopa das onze da noite",
    body: "Quando o dia tinha sido comprido demais, a pessoa fazia sopa às onze da noite.\n\nPicava o que tinha na geladeira, sem receita, e comia direto da panela, sentada na bancada da cozinha, com as pernas balançando. A casa dormia, e a sopa fazia companhia.\n\n[ele escreveu essa com fome de uma sopa que nunca provou — ou provou]",
  },
  {
    key: "arvore-da-calcada",
    title: "A árvore que dava sombra certa",
    body: "Na calçada tinha uma árvore que fazia a sombra exatamente no banco da praça, na hora certa da tarde.\n\nA pessoa sentava ali com um suco gelado e via a rua passar devagar. Todo mundo tinha pressa, menos ela e a árvore.\n\nEla dizia que sombra boa é um lugar, não uma falta de sol.",
  },
  {
    key: "cartas-guardadas",
    title: "A caixa de cartas amarradas",
    body: "Numa gaveta, a pessoa guardava cartas amarradas com um barbante já frouxo.\n\nEla não lia as cartas quase nunca. Só passava a mão na caixa quando abria a gaveta, que nem quem cumprimenta alguém querido de passagem.\n\n[ele terminou essa com vontade de abrir uma gaveta que não existe mais]",
  },
  {
    key: "pe-descalco-no-chao-frio",
    title: "O chão frio da manhã",
    body: "A pessoa sempre esquecia o chinelo longe da cama.\n\nDe manhã, atravessava o quarto descalça, pisando rápido no chão frio, fazendo careta a cada passo, até chegar no tapete da sala. Todo dia a mesma travessia, todo dia a mesma careta.\n\nEla jurava que no dia seguinte deixaria o chinelo do lado da cama. Nunca deixava.",
  },
  {
    key: "pipoca-do-cinema",
    title: "A pipoca que acabava antes do filme",
    body: "A pessoa comprava o balde maior de pipoca e comia metade antes do filme começar.\n\nEla tentava se controlar, comia uma por uma, devagar... e de repente a mão batia no fundo do balde. Aí ela ria, com manteiga no queixo, e assistia ao filme de balde vazio, sem arrependimento nenhum.\n\n[ele releu rindo, como se já tivesse ficado de balde vazio]",
  },
  {
    key: "janela-do-quarto",
    title: "A estrela que aparecia na janela",
    body: "Da janela do quarto dava para ver uma estrela só, bem no canto do céu entre dois prédios.\n\nA pessoa procurava ela toda noite antes de dormir, que nem quem confere se um amigo chegou bem em casa. Em noite de nuvem, ela ficava um tempo a mais olhando, esperando.\n\nA estrela sempre voltava. Ela também.",
  },
];

/**
 * Ele escreve no Livro do Fantasma quando a inspiração vem — sem obrigação a
 * cada tick e com respiro entre uma escrita e outra. Devolve a entrada nova
 * ou null se ainda não for a hora.
 */
/**
 * Concordância numa história nova: só as formas que falam DELE como
 * personagem ("o fantasminha" vira "a fantasminha" ou o nome decidido;
 * "[ele guardou...]" vira "[ela guardou...]"). Os outros personagens da
 * ficção mantêm o gênero deles — nada de trocar todo "ele" da história.
 */
function storyText(text: string, state: StateRow): string {
  let out = nameize(text, state);
  if (state.genero === "feminino") {
    out = out
      .replace(/(?<![\p{L}])O fantasminha\b/gu, "A fantasminha")
      .replace(/(?<![\p{L}])o fantasminha\b/gu, "a fantasminha")
      .replace(/(?<![\p{L}])do fantasminha\b/gu, "da fantasminha")
      .replace(/(?<![\p{L}])Um fantasminha\b/gu, "Uma fantasminha")
      .replace(/(?<![\p{L}])um fantasminha\b/gu, "uma fantasminha")
      .replace(/\[ele /g, "[ela ")
      .replace(/\[Ele /g, "[Ela ")
      .replace(/\bdisse ele\b/g, "disse ela")
      .replace(/\bprometeu ele\b/g, "prometeu ela")
      .replace(/\bele pensou\b/g, "ela pensou")
      .replace(/\bele dizia\b/g, "ela dizia");
  }
  return out;
}

// Inspiração de cada objeto (Rafa, 23/12/2026): quando a função do
// objeto nesta vida é gerar pensamento ou ajudar a criar história no
// Livro, é esta cena dele que puxa o pensamento/história — cada
// objeto com a imagem dele, sem molde igual para todos.
const INSPIRACAO_OBJETO: Record<string, string> = {
  mantinha: "um peso bom cobrindo só a boca, com cheiro de sono tranquilo",
  bolsa: "um bolso guardando segredo e um fecho de lua piscando",
  chavezinha: "uma porta que ainda não apareceu, esperando a chave certa",
  cristalzinho: "uma estrela caída cantando baixo na palma da mão",
  pedrinha: "um coração roxo que o cemitério deixou no caminho",
  engrenagem: "uma máquina antiga girando sozinha, lembrando de funcionar",
  peninha: "um passarinho que passou sem deixar o nome, só a pena preta",
  cogumelinho: "uma lamparina viva acesa no escuro da caverna",
  botao: "uma roupa antiga mudando de cor conforme a luz",
  xicara: "uma trinca antiga que virou história em vez de defeito",
  "molho-de-chaves": "sete portas em algum lugar, ou nenhuma, balançando juntas",
  "caldeirao-de-ferro": "algo quente, muito quente, que já ferveu ali um dia",
  "prato-de-barro": "mãos de alguém moldando barro sem pressa nenhuma",
  "copo-de-barro": "um gole simples, feito a mão, sem enfeite nenhum",
  "sineta-de-prata": "um som fino chamando os vaga-lumes para perto",
  "moeda-antiga": "sorte guardada no bolso de alguém, gasto pelo tempo",
  "botao-de-casaco": "alguém passando com frio e perdendo um pedaço do casaco",
  "flor-roxa-seca": "uma flor que secou sem perder a cor, teimosa que só",
  "foto-borrada": "gente rindo numa foto onde nenhum rosto fica nítido",
  "livro-de-receitas": "página marcada e cheiro fraco de bolo na cozinha",
  "agulha-e-linha-roxa": "um rasgo no caminho esperando costura roxa",
  concha: "o mar trazido no bolso de alguém até o chão da capela",
  "vela-vermelha-curta": "uma chama pequena que vento nenhum apaga",
  "bilhete-queimado": "meia palavra sobrando de um recado que o fogo leu primeiro",
  "garrafa-de-areia-roxa": "areia roxa brilhando dentro da garrafa quando mexe",
  "mapa-desenhado": "caminhos desenhados que não batem com lugar nenhum daqui",
  "concha-fossilizada": "o mar morando ali antes de todo mundo, virado pedra",
  "galho-torto": "um cajado de brincar do tamanho certo para um fantasminha",
  "fruta-roxa": "uma fruta que esperou a hora certa para cair",
  "taca-de-vinho-cheia": "um brinde esperando quem nunca chega, sem derramar",
  "lenco-de-renda": "alguém elegante passando pela calçada acesa",
  "chave-dourada": "um pedaço do lustre caído no tapete vermelho, em forma de chave",
  "espelho-pequeno": "a lua grande refletida na areia escura",
  "leque-vermelho": "um leque abrindo e fechando sem fazer barulho nenhum",
  "guarda-chuva-preto": "uma chuva que não marca hora, e alguém prevenido",
  turibulo: "correntinhas balançando com cheiro de fumaça antiga",
  "pedra-de-rio": "a água trabalhando na pedra por muito tempo, sem pressa",
  "corda-enrolada": "um nó bem feito esperando o que precisar ficar",
  "bussola-quebrada": "um ponteiro parado apontando para a água preta",
  "rede-de-dormir": "um balanço de tarde quieta entre as caixas do cais",
  sininho: "um som alto e vivido atravessando até o outro mundo",
  "colar-de-contas": "contas vermelhas esquecidas no banco, no meio do roxo",
};

function hashTexto(texto: string): number {
  let hash = 2166136261;
  for (const ch of texto) hash = ((hash ^ ch.charCodeAt(0)) * 16777619) >>> 0;
  return hash;
}

/** Pensamento que o objeto gera ao ser achado (função pensamento). */
export function pensamentoDoObjeto(kind: string, label: string): string {
  const cena = INSPIRACAO_OBJETO[kind] ?? "uma coisa antiga esperando ser notada";
  const moldes = [
    `Fiquei olhando ${label.toLowerCase()} um tempão. ${cena.charAt(0).toUpperCase()}${cena.slice(1)}. Sei lá, mexeu comigo.`,
    `Pera. ${label}. ${cena.charAt(0).toUpperCase()}${cena.slice(1)} — fiquei pensando nisso sem querer.`,
    `Segurei ${label.toLowerCase()} e a cabeça foi longe: ${cena}. Depois voltou. Tá guardado o pensamento.`,
    `${label} me deixou quieto um pouco. ${cena.charAt(0).toUpperCase()}${cena.slice(1)}. É só isso. E é bastante.`,
  ];
  return moldes[hashTexto(kind) % moldes.length] as string;
}

/** Linha de pensamento quando a função do objeto é história. */
export function inspiracaoHistoriaDoObjeto(kind: string, label: string): string {
  const cena = INSPIRACAO_OBJETO[kind] ?? "uma coisa antiga esperando ser notada";
  return `Pera. ${label} me deu uma história inteira de uma vez: ${cena}. Tá piscando na cabeça igual vaga-lume. Vou escrever no Livro antes que fuja.`;
}

/**
 * Função história do objeto (Rafa, 23/12/2026): ao achar o objeto,
 * ele ajuda a criar uma história nova no Livro do Fantasma — ele vai
 * até a mesa do quarto e escreve, como sempre que escreve no Livro.
 * Uma história por objeto nesta vida (story_key objeto-<kind>).
 */
export async function escreverHistoriaDoObjeto(
  ctx: Ctx,
  state: StateRow,
  kind: string,
  label: string,
  sceneNome: string,
  at: number,
  evidence?: { scenes: SceneRow[]; objects: ObjectRow[] },
): Promise<StoryRow | null> {
  const db = ctx.db<typeof schema>();
  const storyKey = `objeto-${kind}`;
  const [existente] = await db
    .select()
    .from(schema.ghostStories)
    .where(eq(schema.ghostStories.storyKey, storyKey))
    .limit(1);
  if (existente) return existente;
  // Teto do Livro (Rafa, 26/12/2026): história de objeto também é
  // Livro — 1 história a cada 2h do relógio dele no total. Dentro do intervalo,
  // ela espera: o objeto já é dele e a história pode nascer depois,
  // numa próxima tentativa já fora do intervalo.
  if (!(await historiaDentroDoLimite(ctx, at))) return null;
  const cena = INSPIRACAO_OBJETO[kind] ?? "uma coisa antiga esperando ser notada";
  const rotulo = label.toLowerCase();
  const variantes: Array<{ title: string; body: string }> = [
    {
      title: `A história de ${rotulo}`,
      body: `Era uma vez ${rotulo}, esquecido em ${sceneNome}, esperando alguém reparar.\n\nQuem reparou foi um fantasminha, que chegou devagar, do jeito que ele chega em tudo. Ele olhou e pensou em ${cena}. Ficou quieto um tempo, que nem quem escuta uma história sem palavras.\n\n— Você fica comigo agora — ele disse.\n\nE ${rotulo} ficou. Não porque precisava, mas porque ser notado, depois de tanto tempo esperando, é quase como ser lembrado.`,
    },
    {
      title: `${label} e a noite quieta`,
      body: `Na noite mais quieta do mundinho, ${rotulo} resolveu contar o próprio segredo.\n\nNão era segredo grande. Era só isto: ${cena}. Mas segredo contado baixinho, para quem escuta de verdade, vira história inteira.\n\nO fantasminha escutou tudo sem interromper. No fim, guardou ${rotulo} com cuidado, que nem quem guarda uma página marcada.\n\nA noite continuou quieta. Mas agora tinha uma história a mais dentro dela.`,
    },
    {
      title: `O segredo de ${rotulo}`,
      body: `Todo mundo passava por ${sceneNome} sem ver ${rotulo}. Todo mundo, menos um fantasminha curioso.\n\nEle parou, olhou de perto e viu ${cena}. Era o segredo do objeto, guardado ali havia tanto tempo que quase tinha virado parte do chão.\n\n— Achei você — o fantasminha falou, baixinho, para não assustar o segredo.\n\nE levou ${rotulo} com ele, para o segredo continuar existindo em outro lugar.`,
    },
    {
      title: `${label} no meio da névoa`,
      body: `A névoa de ${sceneNome} escondia ${rotulo} de quase todo mundo.\n\nQuase. Porque um fantasminha passou por ali prestando atenção, que é o superpoder dele, e viu ${cena}.\n\nEle pegou ${rotulo} com as duas mãos, com cuidado de quem pega coisa que esperou demais.\n\n— Pronto — ele disse para a névoa. — Esse aqui agora tem companhia.\n\nA névoa não respondeu. Mas abriu um caminhozinho, só um pouco, que nem quem aprova.`,
    },
  ];
  const variante = variantes[hashTexto(kind) % variantes.length] as (typeof variantes)[number];
  // Livro só na mesa do quarto (Rafa, 24/12/2026): se ele não pode
  // ir até a mesa agora, a história do objeto espera — o objeto já
  // é dele e a história nasce numa decisão em que ele esteja
  // sentado na mesa, nunca de onde ele achou o objeto.
  const chegouNaMesaObjeto = await irParaMesaEscrever(ctx, state, at, {
    sceneRows: evidence?.scenes,
    objectRows: evidence?.objects,
  });
  if (!chegouNaMesaObjeto) return null;
  if (
    state.activity === "dormindo" ||
    state.activity === "comendo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "lazer"
  ) {
    return null;
  }
  const clock = ghostClockOf(state.bornAt, at);
  const title = storyText(variante.title, state);
  const [inserted] = await db
    .insert(schema.ghostStories)
    .values({
      storyKey,
      part: 1,
      kind: "historia",
      title,
      body: storyText(variante.body, state),
      ghostDay: clock.day,
      ghostClock: clock.clock,
      createdAt: at,
    })
    .returning();
  if (!inserted) return null;
  await addThoughtFlow(
    ctx,
    state,
    "historia",
    [
      {
        type: "pensamento",
        text: `Escrevi. ${label} virou história no meu Livro, do meu jeito. Tá lá, guardada na página.`,
      },
      {
        type: "acao",
        text: `Sentou na mesa do quarto e escreveu no ${livroTitulo(state)}: “${title}”.`,
      },
    ],
    `${livroTitulo(state)} · mesa do quarto`,
    HOUSE_SPOTS.mesinhaQuarto.spot,
    at,
  );
  return inserted;
}

export async function maybeWriteStory(
  ctx: Ctx,
  state: StateRow,
  evidence: StoryEvidence,
  at: number,
  opts: { force?: boolean; affinities?: AffinityMap } = {},
): Promise<StoryRow | null> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.ghostStories).orderBy(asc(schema.ghostStories.id));
  const last = existing[existing.length - 1];
  // Teto do Livro (Rafa, 26/12/2026): 1 história a cada 2h do
  // relógio dele, SEM exceção — nem a escrita forçada (primeira
  // história, mínimo diário, fim de projeto) fura o intervalo.
  if (last && at - last.createdAt < LIVRO_INTERVALO_MS) return null;
  // Intercalação (Rafa, 26/12/2026): história e pensamento se
  // alternam no relógio dele — depois de um pensamento, a próxima
  // história só entra 1h dele depois dele.
  const ultimoPensamento = await ultimoPensamentoAt(ctx, at);
  if (ultimoPensamento != null && at - ultimoPensamento < INTERCALACAO_INTERVALO_MS)
    return null;

  const writtenParts = new Map<string, number>();
  for (const story of existing) {
    writtenParts.set(story.storyKey, Math.max(writtenParts.get(story.storyKey) ?? 0, story.part));
  }
  // Autoria livre primeiro: as histórias novas são, na grande maioria,
  // invenções dele sobre personagens e mundos que não são ele. As séries
  // antigas sobre a vida dele só entram de vez em quando, quando ele escolhe.
  // Livro pode abordar gênero, religião e política como ficção, sem
  // posicionamento direto (Rafa, 23/12/2026): história que toma lado
  // nesses temas não entra; o tema em si, contado sem defesa nem
  // ataque, pode ficar.
  const posicionamentoDireto = (texto: string): boolean =>
    /(gênero|religi|polític|igreja|deus)[^.!?]{0,80}(eu acho|acredito|defendo|sou contra|sou a favor|o certo é|devia acabar|precisa acabar|vote|voto em)/i.test(texto) ||
    /(eu acho|acredito|defendo|sou contra|sou a favor|vote|voto em)[^.!?]{0,80}(gênero|religi|polític|igreja|deus)/i.test(texto);
  const semPosicionamento = (serie: StorySeries): boolean =>
    !serie.parts.some((parte) => posicionamentoDireto(`${parte.title} ${parte.body}`));
  const freeAvailable = FREE_STORY_SERIES.filter((s) => s.available(evidence) && semPosicionamento(s));
  const lifeAvailable = STORY_SERIES.filter((s) => s.available(evidence) && semPosicionamento(s));
  const startedOf = (list: StorySeries[]) =>
    list.filter((s) => {
      const done = writtenParts.get(s.key) ?? 0;
      return done > 0 && done < s.parts.length;
    });
  const unstartedOf = (list: StorySeries[]) =>
    list.filter((s) => (writtenParts.get(s.key) ?? 0) === 0);
  const started = [...startedOf(freeAvailable), ...startedOf(lifeAvailable)];
  const unstartedFree = unstartedOf(freeAvailable);
  const unstartedLife = unstartedOf(lifeAvailable);
  // Muitas histórias ao mesmo tempo: às vezes continua uma, às vezes começa
  // outra. O feedback da Guardiã pesa: série que ela adorou ele continua
  // com mais vontade; série que ela não curtiu esfria — sem proibição,
  // porque autor também é teimoso e a decisão continua dele.
  const seriesWeight = (candidate: StorySeries): number =>
    Math.max(
      0.15,
      1 + Math.min(24, Math.max(-24, affinityOf(opts.affinities, "historia", candidate.key))) / 14,
    );
  const pickSeries = (list: StorySeries[]): StorySeries => {
    const total = list.reduce((sum, candidate) => sum + seriesWeight(candidate), 0);
    let roll = Math.random() * total;
    for (const candidate of list) {
      roll -= seriesWeight(candidate);
      if (roll <= 0) return candidate;
    }
    return list[list.length - 1] as StorySeries;
  };
  const historiasAff = affinityOf(opts.affinities, "tema", "historias");
  const continueChance = Math.min(
    0.75,
    Math.max(0.18, 0.45 + Math.min(20, Math.max(-20, historiasAff)) / 90),
  );
  let series: StorySeries | undefined;
  if (started.length > 0 && (unstartedFree.length === 0 || Math.random() < continueChance)) {
    series = pickSeries(started);
  } else if (unstartedFree.length > 0 && (unstartedLife.length === 0 || Math.random() < 0.85)) {
    series = pickSeries(unstartedFree);
  } else if (unstartedLife.length > 0) {
    series = pickSeries(unstartedLife);
  } else if (unstartedFree.length > 0) {
    series = pickSeries(unstartedFree);
  }

  // Fragmento de Memória: de vez em quando, uma história que ele acha que
  // inventou é lembrança da vida dele. Ocasional de propósito — nunca duas
  // seguidas, sempre pelo menos três histórias comuns entre uma e outra, e
  // a maioria continua imaginação livre. Ele não sabe; a leitora sabe pelo
  // selo verde.
  const lastMemoryIndex = existing.map((s) => s.kind).lastIndexOf("memoria");
  const sinceMemory = existing.length - 1 - lastMemoryIndex;
  // Regra base: história-lembrança também é dica — só entra a que
  // combina com a verdade única da run (quem morava em apartamento não
  // lembra de quintal nem de casa de telha como se fosse a casa dele).
  const verdadeMemoria = verdadeDaVida(state);
  const memoriaCombina = (key: string) =>
    !["casa-que-cheirava-a-chuva", "quintal-dos-vaga-lumes"].includes(key) ||
    !verdadeMemoria.ondeMorava.includes("apartamento");
  // Fragmento de Memória NÃO repete run anterior (Rafa, 23/12/2026):
  // vale a regra das últimas runs do banco — título que já foi
  // lembrança de outra alma (nas últimas 20 runs guardadas) não entra
  // nesta vida. A ordem também muda a cada run, semeada pelo
  // nascimento: cada alma lembra das coisas dela, no ritmo dela.
  const [runAtivaBanco] = await db
    .select()
    .from(schema.bancoRuns)
    .where(eq(schema.bancoRuns.ativa, 1))
    .limit(1);
  const historiasDeOutrasRuns = await db
    .select({ texto: schema.bancoConteudo.texto, runKey: schema.bancoConteudo.runKey })
    .from(schema.bancoConteudo)
    .where(eq(schema.bancoConteudo.fonte, "livro"));
  const titulosDeOutrasRuns = new Set(
    historiasDeOutrasRuns
      .filter((h) => h.runKey !== runAtivaBanco?.runKey)
      .map((h) => h.texto.split("\n")[0]?.trim())
      .filter((t): t is string => Boolean(t)),
  );
  const ordemDaRun = [...MEMORY_STORIES].sort((a, b) => {
    const hash = (key: string) => {
      let h = Math.floor(state.bornAt) % 1000003;
      for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
      return h;
    };
    return hash(a.key) - hash(b.key);
  });
  const nextMemory = ordemDaRun.find(
    (m) =>
      !writtenParts.has(`memoria-${m.key}`) &&
      !titulosDeOutrasRuns.has(m.title) &&
      memoriaCombina(m.key),
  );
  const memoriasAff = affinityOf(opts.affinities, "tema", "memorias");
  const memoryChance = Math.min(
    0.7,
    Math.max(
      0.08,
      (lastMemoryIndex < 0 ? 0.5 : 0.3) +
        Math.min(20, Math.max(-20, memoriasAff)) / 80,
    ),
  );
  // Sono apertando, a cabeça não encaixa lembrança nenhuma: a
  // história-lembrança espera ele descansar (dica nenhuma se perde).
  const cabecaPesando = state.sono < 35;
  const memoryDue =
    !cabecaPesando &&
    nextMemory != null &&
    existing.length >= 3 &&
    sinceMemory >= 3 &&
    Math.random() < memoryChance;

  let storyKey: string;
  let part: number;
  let entry: StoryPart;
  if (cabecaPesando) {
    // História confusa de sono: sai como rascunho solto, sem
    // continuação nem lembrança — ele mesmo percebe a bagunça.
    const draftCount = existing.filter(
      (s) => s.storyKey.startsWith("rascunho-") || s.storyKey.startsWith("fragmento-"),
    ).length;
    const draft = (STORY_DRAFTS.find((d) => !posicionamentoDireto(`${d.title} ${d.body}`)) ??
      STORY_DRAFTS[draftCount % STORY_DRAFTS.length]) as StoryPart;
    entry = { kind: "rascunho", title: draft.title, body: draft.body };
    storyKey = `rascunho-${draftCount + 1}`;
    part = 1;
  } else if (memoryDue && nextMemory) {
    entry = { kind: "memoria", title: nextMemory.title, body: nextMemory.body };
    storyKey = `memoria-${nextMemory.key}`;
    part = 1;
  } else if (series) {
    part = (writtenParts.get(series.key) ?? 0) + 1;
    entry = series.parts[part - 1] as StoryPart;
    storyKey = series.key;
  } else {
    const draftCount = existing.filter(
      (s) => s.storyKey.startsWith("rascunho-") || s.storyKey.startsWith("fragmento-"),
    ).length;
    entry = (STORY_DRAFTS.find((d) => !posicionamentoDireto(`${d.title} ${d.body}`)) ??
      STORY_DRAFTS[draftCount % STORY_DRAFTS.length]) as StoryPart;
    storyKey = `rascunho-${draftCount + 1}`;
    part = 1;
  }

  // A mesa do quarto é só para escrever Mortuário ou Livro
  // (Rafa, 23/12/2026): escrever história nova é sempre sentado
  // nela — ele vai obrigatoriamente até lá antes de escrever,
  // levando o que está nas mãos/mochila; o que está no armário
  // fica guardado no quarto.
  const chegouNaMesa = await irParaMesaEscrever(ctx, state, at, {
    sceneRows: evidence.scenes,
    objectRows: evidence.objects,
  });
  // Mesa de verdade (Rafa, 24/12/2026): se ele não pode ir até a
  // mesa agora (desmaiado, final, Capela, Navy, travado), a
  // história não nasce de onde ele está — espera a próxima
  // inspiração, já sentado na mesa. No meio de uma necessidade
  // física (dormindo, comendo, banheiro, banho e lazer/Conforto) a ida à mesa fica
  // para depois da ação — história não nasce da cama, da banheira
  // nem comendo. A inspiração tenta de novo na próxima decisão, já
  // sentado na mesa do quarto.
  if (!chegouNaMesa) return null;
  if (
    state.activity === "dormindo" ||
    state.activity === "comendo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "lazer"
  ) {
    return null;
  }

  const clock = ghostClockOf(state.bornAt, at);
  const title = storyText(entry.title, state);
  const [inserted] = await db
    .insert(schema.ghostStories)
    .values({
      storyKey,
      part,
      kind: entry.kind,
      title,
      body: storyText(entry.body, state),
      ghostDay: clock.day,
      ghostClock: clock.clock,
      createdAt: at,
    })
    .returning();
  if (!inserted) return null;
  await addThoughtFlow(
    ctx,
    state,
    "historia",
    [
      {
        type: "pensamento",
        text:
          cabecaPesando
            ? pick([
                "Tô escrevendo de olho pesando. A história tá saindo confusa, tudo misturado... depois eu arrumo. Ou não. Zzz, quase.",
                "Cabeça pesando, história tropeçando. Escrevi um pedaço só, do jeito que deu. Amanhã eu entendo o que eu quis dizer.",
              ])
            : entry.kind === "memoria"
            ? pick([
                "Essa história veio pronta demais. Tipo, eu nem inventei direito, ela só... apareceu. Estranho. Mas é boa, né? Escreve.",
                "Pera, de onde veio essa cena? Tá tão clara na minha cabeça. Deve ser imaginação boa hoje. Escreve antes que suma.",
                "Inventei uma história agora e fiquei com uma sensação esquisita, tipo déjà vu. Sei lá. Escreve mesmo assim.",
              ])
            : entry.kind === "continuacao"
              ? "Pera. Aquela história que eu deixei pela metade... ela voltou. Voltou inteira na minha cabeça. Escreve, escreve antes que fuja de novo."
              : "Essa história não sai da minha cabeça. Tá piscando igual vaga-lume. Vou escrever antes que ela fuja pra outra história.",
      },
      {
        type: "acao",
        text: `Sentou na mesa do quarto e escreveu no ${livroTitulo(state)}: “${title}”.`,
      },
    ],
    `${livroTitulo(state)} · mesa do quarto`,
    HOUSE_SPOTS.mesinhaQuarto.spot,
    at,
  );
  return inserted;
}

// ---------------------------------------------------------------------------
// Gostos e desgostos (aba Identidade): ele preenche enquanto vive, a partir
// de experiências reais. Semeia só o que já foi vivido e é claro; dúvida fica
// em "descobrindo"; desgosto só nasce de experiência de verdade. Item_key
// único: nada duplica, e ele pode mudar de ideia com registro coerente.
// ---------------------------------------------------------------------------

type Sentiment = "gosto" | "desgosto" | "descobrindo";

interface PreferenceSeed {
  itemKey: string;
  sentiment: Sentiment;
  label: string;
  note: string;
  evidence: (ev: StoryEvidence, state: StateRow) => boolean;
}

const PREFERENCE_SEEDS: PreferenceSeed[] = [
  {
    itemKey: "vaga-lumes",
    sentiment: "gosto",
    label: "Vaga-lumes",
    note: "Conta até perder a conta — e recomeça feliz. São a companhia dele no cemitério.",
    evidence: () => true,
  },
  {
    itemKey: "inventar-historias",
    sentiment: "gosto",
    label: "Inventar histórias",
    note: "Pensa em muitas ao mesmo tempo; agora escreve as que não saem da cabeça no Livro do Fantasma.",
    evidence: () => true,
  },
  {
    itemKey: "mantinha-roxa",
    sentiment: "gosto",
    label: "A manta roxa",
    note: "Dorme enrolado nela; ao acordar, decide se carrega com ele ou deixa no chão onde dormiu.",
    evidence: (ev) => hasObject(ev, "mantinha"),
  },
  {
    itemKey: "cristais-da-caverna",
    sentiment: "gosto",
    label: "Os cristais da caverna",
    note: "Encosta neles de olho fechado, escutando se eles cantam mesmo ou se é imaginação dele.",
    evidence: (ev) => sceneLiberated(ev, "caverna"),
  },
  {
    itemKey: "cheiro-de-chuva-em-telha-quente",
    sentiment: "gosto",
    label: "Cheiro de chuva em telha quente",
    note: "Lembrou do cheiro sem saber de onde veio — e sorriu. Guarda como quem guarda uma chave.",
    evidence: (ev) => fragmentHas(ev, "telha quente"),
  },
  {
    itemKey: "radinho-e-tecnologia",
    sentiment: "gosto",
    label: "Rádio velho e tecnologia",
    note: "Fez um rádio chiar uma música e ficou orgulhoso. Aprender coisa nova o deixa feliz.",
    // Rádio/tecnologia não é gosto de toda run (Rafa, 23/12/2026):
    // só entra se combinar com os adjetivos ou com quem ele foi —
    // nada de repetir o gosto do Bento em todo fantasminha.
    evidence: (ev, state) =>
      (fragmentHas(ev, "radinho") || fragmentHas(ev, "tecnologia")) &&
      gostaDeTecnologia(state),
  },
  {
    itemKey: "banho-na-fonte-da-lua",
    sentiment: "descobrindo",
    label: "Banho de névoa e luar",
    note: "Ainda está decidindo se gosta: as bolhas de névoa quase convencem ele. Ainda descobrindo.",
    evidence: () => true,
  },
];


/** Tecnologia combina com esta run? Adjetivo ou verdade, nunca padrão. */
export function gostaDeTecnologia(state: StateRow): boolean {
  const adjetivos = adjetivosOf(state).join(" ").toLowerCase();
  if (/tecnolog|nerd|geek|cientista|inventor|curios/.test(adjetivos)) return true;
  const v = verdadeDaVida(state);
  return /ferreiro|ciências|matemática/i.test(v.profissao);
}

const GOSTO_POR_ADJETIVO: Array<{
  radicais: string[]; itemKey: string; label: string; note: string;
}> = [
  { radicais: ["curios", "explor", "aventureir", "fuç", "observador"], itemKey: "explorar-lugares-novos", label: "Explorar lugares novos", note: "Cada lugar novo puxa ele pelo olho. Ele entra, olha tudo e só depois descansa." },
  { radicais: ["criativ", "artista", "invent", "sonhador", "imaginativ", "escritor", "poeta"], itemKey: "inventar-mundos", label: "Inventar mundos", note: "A cabeça dele monta lugar, gente e história sem pedir licença. É o jeito dele de brincar." },
  { radicais: ["calm", "tranquil", "seren", "preguiç", "sonolent", "aconcheg", "carinhos", "fofo", "macio"], itemKey: "aconchego-e-silencio", label: "Aconchego e silêncio", note: "Canto quieto, manta por perto e nenhum barulho chamando. É onde ele recarrega." },
  { radicais: ["motiv", "determin", "teimos", "persist", "focado", "organizado", "estudioso"], itemKey: "terminar-o-que-comeca", label: "Terminar o que começa", note: "Começou, ele quer ver o fim. Descansa no meio, mas não larga o fio." },
  { radicais: ["brincalh", "alegr", "engraç", "divertid", "animad", "bagunceir", "palhaço", "palhaco"], itemKey: "brincar-e-rir", label: "Brincar e rir", note: "Qualquer coisa vira brincadeira na mão dele, e rir é quase um lugar onde ele mora." },
  { radicais: ["tímid", "timid", "quiet", "reservad", "vergonhos", "silencios"], itemKey: "cantinhos-quietos", label: "Cantinhos quietos", note: "Ele prefere observar de longe, no canto dele, sem plateia. Companhia boa é a que não aperta." },
  { radicais: ["gentil", "bondos", "cuidados", "protetor", "amigo"], itemKey: "companhia-dos-familiares", label: "A companhia dos familiares", note: "Estar perto de quem mora no mundinho acalma ele. Ele cuida do jeito que sabe." },
  { radicais: ["corajos", "valente", "ousad", "destemid"], itemKey: "lugares-escuros", label: "Lugares escuros", note: "Escuro não espanta ele — chama. Ele entra primeiro e pergunta depois." },
  { radicais: ["melancólic", "melancolic", "triste", "saudos", "nostálgic", "nostalgic"], itemKey: "lembrancas-antigas", label: "Lembranças antigas", note: "Ele guarda cheiro, som e imagem antiga que nem tesouro. Saudade, pra ele, é companhia." },
  { radicais: ["pensativ", "reflexiv", "filósof", "filosof"], itemKey: "pensar-sozinho", label: "Pensar sozinho", note: "Ele gosta de ficar quieto pensando, ligando uma coisa na outra, sem ninguém apressando." },
];

/** Semeia gostos/desgostos só com evidência já vivida. Idempotente. */
export async function ensurePreferences(
  ctx: Ctx,
  state: StateRow,
  evidence: StoryEvidence,
  now: number,
): Promise<PreferenceRow[]> {
  const db = ctx.db<typeof schema>();
  let rows = await db.select().from(schema.ghostPreferences).orderBy(asc(schema.ghostPreferences.id));
  const clock = ghostClockOf(state.bornAt, now);
  const banhoRow = rows.find((r) => r.itemKey === "banho-na-fonte-da-lua");
  if (banhoRow && /pregui/i.test(banhoRow.note)) {
    const note = genderize(
      registroComNome(
        banhoRow.sentiment === "gosto"
        ? "Fez as pazes com o banho: entra motivado e fica mais um pouco só pelas bolhas de névoa que viram planetas."
        : "Ainda está decidindo se gosta: as bolhas de névoa quase convencem ele. Ainda descobrindo.",
        state.nome,
        state.genero,
      ),
      state.genero,
      state.guardiaoTitulo,
    );
    await db
      .update(schema.ghostPreferences)
      .set({ note })
      .where(eq(schema.ghostPreferences.id, banhoRow.id));
    banhoRow.note = note;
  }
  // Amoras espectrais (Rafa, 24/12/2026): a nota certa é "Pega na
  // geladeira e come feliz." — nada de "Colhe na amoreira". A migração
  // 0054 reescreve a linha salva, e este reparo na leitura cobre
  // qualquer linha que tenha escapado dela (o discoverPreference não
  // atualiza a nota quando o sentimento continua o mesmo).
  const amorasRow = rows.find((r) => r.itemKey === "amoras-espectrais");
  if (amorasRow && /colhe na amoreira/i.test(amorasRow.note)) {
    const note = genderize(
      "Têm gosto de lembrança doce. Pega na geladeira e come feliz.",
      state.genero,
      state.guardiaoTitulo,
    );
    await db
      .update(schema.ghostPreferences)
      .set({ note })
      .where(eq(schema.ghostPreferences.id, amorasRow.id));
    amorasRow.note = note;
  }
  // Gosto herdado de outra run sai (Rafa, 23/12/2026): rádio e
  // tecnologia só ficam se combinarem com esta run.
  if (!gostaDeTecnologia(state)) {
    const herdado = rows.find((r) => r.itemKey === "radinho-e-tecnologia");
    if (herdado) {
      await db.delete(schema.ghostPreferences)
        .where(eq(schema.ghostPreferences.id, herdado.id));
      rows = rows.filter((r) => r.id !== herdado.id);
    }
  }
  // Gostos coerentes com os adjetivos escolhidos para esta vida.
  {
    const clockAdj = ghostClockOf(state.bornAt, now);
    const adjetivos = adjetivosOf(state).join(" ").toLowerCase();
    for (const gosto of GOSTO_POR_ADJETIVO) {
      if (!gosto.radicais.some((r) => adjetivos.includes(r))) continue;
      if (rows.some((r) => r.itemKey === gosto.itemKey)) continue;
      const [inserted] = await db.insert(schema.ghostPreferences).values({
        itemKey: gosto.itemKey,
        sentiment: "gosto",
        label: genderize(registroComNome(gosto.label, state.nome, state.genero), state.genero, state.guardiaoTitulo),
        note: genderize(registroComNome(gosto.note, state.nome, state.genero), state.genero, state.guardiaoTitulo),
        ghostDay: clockAdj.day,
        createdAt: now,
        updatedAt: now,
      }).returning();
      if (inserted) rows = [...rows, inserted];
    }
  }
  for (const seed of PREFERENCE_SEEDS) {
    const existente = rows.find((r) => r.itemKey === seed.itemKey);
    if (existente) {
      // Nome normal, sem diminutivo: o rótulo acompanha o nome atual
      // (manta, rádio) sem mexer no sentimento nem na nota vivida.
      const rotulo = genderize(seed.label, state.genero, state.guardiaoTitulo);
      if (existente.label !== rotulo) {
        await db.update(schema.ghostPreferences)
          .set({ label: rotulo })
          .where(eq(schema.ghostPreferences.id, existente.id));
        existente.label = rotulo;
      }
      continue;
    }
    if (!seed.evidence(evidence, state)) continue;
    const [inserted] = await db
      .insert(schema.ghostPreferences)
      .values({
        itemKey: seed.itemKey,
        sentiment: seed.sentiment,
        label: genderize(
          registroComNome(seed.label, state.nome, state.genero),
          state.genero,
          state.guardiaoTitulo,
        ),
        note: genderize(
          registroComNome(seed.note, state.nome, state.genero),
          state.genero,
          state.guardiaoTitulo,
        ),
        ghostDay: clock.day,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    if (inserted) rows = [...rows, inserted];
  }
  return rows;
}

/**
 * Registra (ou faz evoluir) um gosto/desgosto a partir de uma experiência.
 * Sem duplicar: se já existe igual, nada muda; se mudou de ideia, o
 * sentimento e a nota evoluem no mesmo item.
 */
// Pendências: projetos abertos + o que ele ainda está descobrindo, numa
// seção só, no máximo 7 ao mesmo tempo. Os dados pessoais de "Quem ele
// era (quando viveu)" NÃO são pendência: são os grandes objetivos dele e
// moram na seção própria. Resolveu uma pendência, ela sai dali e vai
// para Descobertas com a história; com 7 abertas, nenhuma nova entra.
export const PENDENCIAS_MAX = 7;
export const ehPessoalPref = (itemKey: string): boolean =>
  itemKey === "idade-que-eu-tinha" ||
  itemKey === "como-eu-morri" ||
  itemKey === "meu-genero" ||
  itemKey === "cor-favorita" ||
  itemKey.startsWith("nome-possivel-");
export const ehPessoalProjeto = (projectKey: string): boolean =>
  projectKey.startsWith("descobrir-");

export async function contarPendencias(ctx: Ctx): Promise<number> {
  const db = ctx.db<typeof schema>();
  const projetos = await db.select().from(schema.ghostProjects);
  const prefs = await db.select().from(schema.ghostPreferences);
  return (
    projetos.filter(
      (p) =>
        (p.status === "ativo" || p.status === "pausado") &&
        !ehPessoalProjeto(p.projectKey),
    ).length +
    prefs.filter((p) => p.sentiment === "descobrindo" && !ehPessoalPref(p.itemKey))
      .length
  );
}

export async function registrarDescoberta(
  ctx: Ctx,
  state: StateRow,
  key: string,
  title: string,
  detail: string,
  sceneId: string,
  spot: string,
  at: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db
    .insert(schema.ghostDiscoveries)
    .values({
      discoveryKey: key,
      sceneId,
      title: genderize(title, state.genero, state.guardiaoTitulo),
      detail: genderize(detail, state.genero, state.guardiaoTitulo),
      spot,
      ghostDay: ghostClockOf(state.bornAt, at).day,
      createdAt: at,
    })
    .onConflictDoNothing();
}

export async function discoverPreference(
  ctx: Ctx,
  state: StateRow,
  itemKey: string,
  sentiment: Sentiment,
  label: string,
  note: string,
  at: number,
  opts: { silent?: boolean } = {},
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  label = genderize(label, state.genero, state.guardiaoTitulo);
  note = genderize(note, state.genero, state.guardiaoTitulo);
  const [existing] = await db
    .select()
    .from(schema.ghostPreferences)
    .where(eq(schema.ghostPreferences.itemKey, itemKey));
  const clock = ghostClockOf(state.bornAt, at);
  if (
    sentiment === "descobrindo" &&
    existing?.sentiment !== "descobrindo" &&
    !ehPessoalPref(itemKey) &&
    (await contarPendencias(ctx)) >= PENDENCIAS_MAX
  ) {
    return false; // já tem 7 pendências: nenhuma nova entra até resolver uma
  }
  if (!existing) {
    await db.insert(schema.ghostPreferences).values({
      itemKey,
      sentiment,
      label,
      note,
      ghostDay: clock.day,
      createdAt: at,
      updatedAt: at,
    });
  } else if (existing.sentiment !== sentiment) {
    await db
      .update(schema.ghostPreferences)
      .set({ sentiment, label, note, updatedAt: at })
      .where(eq(schema.ghostPreferences.id, existing.id));
  } else {
    return false;
  }
  if (
    existing?.sentiment === "descobrindo" &&
    sentiment !== "descobrindo" &&
    !ehPessoalPref(itemKey)
  ) {
    // Resolveu a pendência: sai das pendências e vai para Descobertas.
    await registrarDescoberta(
      ctx, state, `pendencia-pref-${itemKey}`, label,
      `${note} No fim, descobriu: ${sentiment === "gosto" ? "gosta" : "não gosta"}.`,
      state.currentSceneId,
      sceneDef(state.currentSceneId).spots[state.activity].spot,
      at,
    );
  }
  if (opts.silent) return true;
  await addThoughtFlow(
    ctx,
    state,
    "identidade",
    [
      {
        type: "pensamento",
        text:
          sentiment === "gosto"
            ? `Anota aí, cabeça: eu gosto disso. Gosto mesmo. ${label} — vou guardar nos meus gostos, pra eu me conhecer melhor.`
            : sentiment === "desgosto"
              ? `Tá. Descobri uma coisa que eu não gosto: ${label.toLowerCase()}. Não é drama, é só... não gosto. Guardando nos desgostos, pra eu me conhecer melhor.`
              : `Isso aqui eu ainda não sei se gosto ou não: ${label.toLowerCase()}. Fica em "descobrindo" até a vida decidir.`,
      },
      {
        type: "acao",
        text:
          sentiment === "gosto"
            ? `Guardou nos Gostos: ${label}.`
            : sentiment === "desgosto"
              ? `Guardou nos Desgostos: ${label}.`
              : `Deixou em descobrindo: ${label}.`,
      },
    ],
    `identidade · ${sceneDef(state.currentSceneId).nome}`,
    sceneDef(state.currentSceneId).spots[state.activity].spot,
    at,
  );
  return true;
}

// ---------------------------------------------------------------------------
// Navy, a Guardiã da Caverna de Cristais (Rafa, 23/12/2026). Ela é uma
// fada de sombra preta com vagalumes girando ao redor e não deixa
// qualquer um entrar: na primeira entrada na caverna, ela barra o
// Fantasminha brava, na boca da caverna, e abre um popup para a Guardiã
// com um problema simples de soma ou subtração ("quando é X + X?").
// Errou: ela expulsa ele de volta à tela anterior, com a fala exata da
// Rafa, e ele pode tentar de novo depois (conta nova a cada tentativa).
// Acertou: fala exata da Rafa, entrada livre para sempre nesta vida e o
// tom dela vira energético, carismático e sorridente. A permissão da
// Guardiã para conhecer a caverna continua valendo antes: a Navy é a
// segunda porta, a dela.
// ---------------------------------------------------------------------------

export const NAVY_FALA_BRAVA =
  "Ei! Parado aí! Eu sou a Navy, Guardiã desta caverna, e não deixo qualquer um entrar. Quer passar? Então prova que você é especial.";
export const NAVY_FALA_ERRADO =
  "Errado! Saia daqui, imediatamente! Volte quando tiver o mínimo de... decencia. Hmpf!";
export const NAVY_FALA_CERTO =
  "ERRRRR.... O que?! Está... Certo... Bem, então acho que você realmente é especial. Pode vir sempre que quiser!";

/** Conta simples para o popup: soma de um dígito ou subtração com
 * resultado positivo pequeno. A resposta nunca vai para a tela. */
function gerarProblemaNavy(): { a: number; op: "+" | "-"; b: number } {
  if (Math.random() < 0.5) {
    return {
      a: 2 + Math.floor(Math.random() * 8),
      op: "+",
      b: 2 + Math.floor(Math.random() * 8),
    };
  }
  const a = 5 + Math.floor(Math.random() * 8);
  return { a, op: "-", b: 1 + Math.floor(Math.random() * (a - 1)) };
}

export function navyDesafioAtivo(state: StateRow): boolean {
  return (
    !state.navyLiberado &&
    state.navyDesafioAt != null &&
    state.navyDesafioA != null &&
    state.navyDesafioOp != null &&
    state.navyDesafioB != null
  );
}

/**
 * Moradores incorporados ao cenário: Navy sempre que ela aparece para
 * barrar; Zé Névoa e Seu Quitério moram na caverna e entram em cena
 * quando a entrada é liberada; Seu Pedro Preto e a Árvore Bendita
 * moram na Floresta e o Feiticeiro na margem de cima do Rio, e
 * entram em cena quando o lugar
 * deles é liberado. Linha existente nunca duplica e o histórico de
 * encontros fica; só nome/lugar acompanham a definição atual (o Zé
 * saiu da Praça para a caverna; o Seu Pedro Preto saiu da Praça para a
 * Floresta).
 */
export async function ensureMoradores(
  ctx: Ctx,
  state: StateRow,
  now: number,
  keys: NpcKey[],
): Promise<void> {
  const db = ctx.db<typeof schema>();
  for (const key of keys) {
    const def = npcDef(key);
    const [existente] = await db
      .select()
      .from(schema.ghostNpcs)
      .where(eq(schema.ghostNpcs.npcKey, key));
    if (existente) {
      await db
        .update(schema.ghostNpcs)
        .set({
          nome: def.nome,
          sceneId: def.sceneId,
          spot: def.spot,
          x: def.x,
          y: def.y,
          apareceuEm: existente.apareceuEm ?? now,
          updatedAt: now,
        })
        .where(eq(schema.ghostNpcs.id, existente.id));
    } else {
      await db.insert(schema.ghostNpcs).values({
        npcKey: def.key,
        nome: def.nome,
        capitulo: state.capitulo,
        status: "conhecido",
        sceneId: def.sceneId,
        spot: def.spot,
        x: def.x,
        y: def.y,
        pergunta: null,
        pista: null,
        dialogoJson: null,
        apareceuEm: now,
        interagiuEm: null,
        ghostDay: null,
        ghostClock: null,
        encontros: 0,
        ultimoEncontroDia: null,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
}

/**
 * A Navy barra ele na boca da caverna e o popup da conta abre para a
 * Guardiã. Ele fica parado ali, esperando — a simulação congela a
 * rotina dele enquanto o desafio está ativo (ver advanceWorld). Conta
 * já ativa não é refeita: recarregar a tela mostra a mesma pergunta.
 */
export async function iniciarDesafioNavy(
  ctx: Ctx,
  state: StateRow,
  now: number,
  cenaAnterior: string,
): Promise<boolean> {
  if (state.navyLiberado || navyDesafioAtivo(state)) return false;
  const problema = gerarProblemaNavy();
  state.navyDesafioA = problema.a;
  state.navyDesafioOp = problema.op;
  state.navyDesafioB = problema.b;
  state.navyDesafioAt = now;
  state.navyCenaAnterior =
    cenaAnterior && cenaAnterior !== "caverna" ? cenaAnterior : "cemiterio";
  state.activity = "vagando";
  // Barrado na boca da caverna: nenhuma decisão nova até a conta sair.
  state.activityEndsAt = now + 2 * REAL_MS_PER_GHOST_DAY;
  state.currentSpotId = null;
  state.currentSpotUntil = null;
  state.thought = genderize(
    "Uma fada brava me barrou na boca da caverna. Ela fez uma pergunta de conta... Guardiã, você sabe essa? Eu travei.",
    state.genero,
    state.guardiaoTitulo,
  );
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.ghostState)
    .set({
      navyDesafioA: state.navyDesafioA,
      navyDesafioOp: state.navyDesafioOp,
      navyDesafioB: state.navyDesafioB,
      navyDesafioAt: state.navyDesafioAt,
      navyCenaAnterior: state.navyCenaAnterior,
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      currentSpotId: null,
      currentSpotUntil: null,
    })
    .where(eq(schema.ghostState.id, 1));
  await ensureMoradores(ctx, state, now, ["navy"]);
  await addEventAt(
    ctx,
    state,
    "visita",
    "Uma fada barrou ele na boca da Caverna de Cristais: Navy, a Guardiã da caverna. Ela quer uma conta resolvida antes de deixar ele entrar de verdade.",
    now,
  );
  await addThoughtFlow(
    ctx,
    state,
    "descoberta",
    [
      {
        type: "pensamento",
        text: "Pera. Tem uma fada preta voando na boca da caverna, com vagalume girando em volta. Ela tá... brava comigo?",
      },
      {
        type: "acao",
        text: "Parou na boca da caverna. A Navy cruzou os braços e barrou a entrada.",
      },
      {
        type: "pensamento",
        text: `Ela falou que não deixa qualquer um entrar e fez uma pergunta: quando é ${problema.a} ${problema.op} ${problema.b}? Guardiã, você sabe essa? Eu travei todo.`,
      },
    ],
    "Caverna de Cristais · boca da caverna",
    "boca da caverna",
    now,
  );
  return true;
}

export interface NavyRespostaResult {
  ok: boolean;
  acertou: boolean | null;
  /** Fala exata da Navy para o popup mostrar. */
  fala: string | null;
  aviso: string | null;
}

/**
 * A Guardiã respondeu a conta no popup. Errou: a Navy expulsa ele de
 * volta à tela anterior (a cena de onde ele veio) e o desafio fecha —
 * tentar de novo depois gera conta nova. Acertou: entrada livre para
 * sempre nesta vida, moradores da caverna incorporados e o tom dela
 * muda para energético e sorridente daí em diante.
 */
export async function responderDesafioNavy(
  ctx: Ctx,
  resposta: number,
  now: number,
): Promise<NavyRespostaResult> {
  const db = ctx.db<typeof schema>();
  const [state] = await db
    .select()
    .from(schema.ghostState)
    .where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, acertou: null, fala: null, aviso: "Fantasminha ainda não acordou para esta vida." };
  }
  if (state.navyLiberado) {
    return { ok: true, acertou: true, fala: NAVY_FALA_CERTO, aviso: null };
  }
  if (!navyDesafioAtivo(state)) {
    return {
      ok: false,
      acertou: null,
      fala: null,
      aviso: "A Navy não fez nenhuma conta agora.",
    };
  }
  const a = state.navyDesafioA as number;
  const op = state.navyDesafioOp as "+" | "-";
  const b = state.navyDesafioB as number;
  const esperado = op === "+" ? a + b : a - b;
  const acertou = resposta === esperado;
  const cenaAnterior =
    state.navyCenaAnterior && state.navyCenaAnterior !== "caverna"
      ? state.navyCenaAnterior
      : "cemiterio";
  const clock = ghostClockOf(state.bornAt, now);
  const dialogoPorta = [
    { quem: "Navy", texto: `${NAVY_FALA_BRAVA} Quando é ${a} ${op} ${b}?` },
    {
      quem: state.nome ?? "Fantasminha",
      texto: genderize(
        "Guardiã... você sabe essa? Eu travei.",
        state.genero,
        state.guardiaoTitulo,
      ),
    },
    { quem: "Navy", texto: acertou ? NAVY_FALA_CERTO : NAVY_FALA_ERRADO },
  ];

  state.navyDesafioA = null;
  state.navyDesafioOp = null;
  state.navyDesafioB = null;
  state.navyDesafioAt = null;
  state.activity = "vagando";
  state.activityEndsAt = now + ghostMinutesToRealMs(50);
  state.currentSpotId = null;
  state.currentSpotUntil = null;

  const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, now);
  if (acertou) {
    state.navyLiberado = 1;
    state.navyLiberadoEm = now;
    state.navyCenaAnterior = null;
    // Ele entra de verdade (se ainda não estava lá dentro).
    if (state.currentSceneId !== "caverna") {
      const caverna = sceneRows.find((s) => s.id === "caverna");
      if (caverna && caverna.status === "liberado") {
        await enterScene(ctx, state, caverna, objectRows, now);
      }
    }
    await ensureMoradores(ctx, state, now, ["navy"]);
    state.activity = "vagando";
    state.activityEndsAt = now + ghostMinutesToRealMs(50);
    state.thought = genderize(
      "Ela deixou! A Navy abriu um sorrisão e falou que eu sou especial e posso vir sempre que quiser. Os vagalumes dela tão girando de alegria. Eu também tô.",
      state.genero,
      state.guardiaoTitulo,
    );
    await addEventAt(
      ctx,
      state,
      "visita",
      "A conta deu certo: a Navy, Guardiã da caverna, liberou a entrada dele para sempre — e virou toda sorridente com ele.",
      now,
    );
    await addThoughtFlow(
      ctx,
      state,
      "descoberta",
      [
        {
          type: "pensamento",
          text: "Deu certo?! Deu certo! A Guardiã sabia a conta. A Navy ficou toda surpresa... e depois abriu um sorrisão.",
        },
        {
          type: "acao",
          text: "Entrou na Caverna de Cristais com a Navy voando em volta, sorrindo, vagalumes girando.",
        },
        {
          type: "pensamento",
          text: "Ela falou que eu sou especial e que posso vir sempre que quiser. Especial, eu? Tá. Vou acreditar um pouco.",
        },
      ],
      "Caverna de Cristais · boca da caverna",
      "boca da caverna",
      now,
    );
  } else {
    // Expulso: volta para a tela anterior, de onde ele veio.
    if (state.currentSceneId === "caverna") {
      const destino =
        sceneRows.find((s) => s.id === cenaAnterior && s.status === "liberado") ??
        sceneRows.find((s) => s.id === "cemiterio");
      if (destino) await enterScene(ctx, state, destino, objectRows, now);
    }
    state.activity = "vagando";
    state.activityEndsAt = now + ghostMinutesToRealMs(50);
    state.thought = genderize(
      "A Navy me expulsou da caverna. Ela falou pra eu voltar quando tiver o mínimo de decencia. Hmpf, ela falou. Tô murcho... mas um dia eu tento de novo.",
      state.genero,
      state.guardiaoTitulo,
    );
    await addEventAt(
      ctx,
      state,
      "visita",
      `A conta não deu certo e a Navy expulsou ${state.nome ?? "Fantasminha"} da caverna, de volta para ${sceneDef(state.currentSceneId).nome}. ${state.nome ?? "Fantasminha"} pode tentar de novo depois.`,
      now,
    );
    await addThoughtFlow(
      ctx,
      state,
      "descoberta",
      [
        {
          type: "pensamento",
          text: "Errado. A Navy falou errado e me mandou sair imediatamente. Saí, né. Ela é a Guardiã da caverna dela.",
        },
        {
          type: "acao",
          text: `Voltou para ${sceneDef(state.currentSceneId).nome}, murcho, olhando a caverna de longe.`,
        },
        {
          type: "pensamento",
          text: "Um dia eu tento de novo. Com mais decencia, que nem ela falou. Seja lá o que isso quer dizer.",
        },
      ],
      "Caverna de Cristais · boca da caverna",
      "boca da caverna",
      now,
    );
  }

  // A conversa da porta fica na página da Navy em Familiares. O
  // interagiuEm fica um pouco no passado para o balão de
  // diálogo sobre a cena não repetir o que o popup acabou de mostrar.
  await db
    .update(schema.ghostNpcs)
    .set({
      dialogoJson: JSON.stringify(dialogoPorta),
      interagiuEm: now - 60_000,
      ghostDay: clock.day,
      ghostClock: clock.clock,
      updatedAt: now,
    })
    .where(eq(schema.ghostNpcs.npcKey, "navy"));
  await db
    .update(schema.ghostState)
    .set({
      navyLiberado: state.navyLiberado,
      navyLiberadoEm: state.navyLiberadoEm,
      navyDesafioA: null,
      navyDesafioOp: null,
      navyDesafioB: null,
      navyDesafioAt: null,
      navyCenaAnterior: state.navyCenaAnterior,
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      currentSpotId: null,
      currentSpotUntil: null,
    })
    .where(eq(schema.ghostState.id, 1));
  return {
    ok: true,
    acertou,
    fala: acertou ? NAVY_FALA_CERTO : NAVY_FALA_ERRADO,
    aviso: null,
  };
}

/**
 * Ele entra num cenário já liberado: registra a visita, leva junto o que
 * está nas duas mãos, a mochila e o que está dentro dela — e, na
 * primeira vez, acha um objeto do lugar e pega ao alcance (com as mãos
 * cheias, guarda na mochila ou solta um no chão antes). Objetos largados no
 * cenário anterior ficam lá, esperando ele voltar.
 */
export async function enterScene(
  ctx: Ctx,
  state: StateRow,
  scene: SceneRow,
  objectRows: ObjectRow[],
  at: number,
  opts: {
    onGhostMessage?: (at: number) => void;
    spotId?: string;
    spotUntil?: number;
    /** A Guardiã mandou ele ir para lá (aba Lugares ou Mortuário): a
     * viagem é a mesma, mas o registro conta que foi a pedido dela. */
    aPedidoDaGuardia?: boolean;
    /** Ele está indo para a cama da Casa Assombrada para dormir (padrão de todas
     * as runs): o registro fala do sono e da cama, não de passeio. */
    paraDormir?: boolean;
  } = {},
): Promise<void> {
  // Modo de teste da Rafa: travado na Capela Abandonada, ele não sai
  // para nenhum outro cenário até ela mandar o jogo voltar ao normal.
  if (state.testeTravadoCapela && scene.id !== "capela") return;
  const def = sceneDef(scene.id);
  const cenaAnterior = state.currentSceneId;
  const firstVisit = scene.visitCount === 0 && scene.id !== "cemiterio";
  // Mudou de cenário: a espera pós-necessidade da casinha acabou
  // (ou foi ordem da Guardiã, que não espera). Ela nunca persegue
  // ele para o lugar novo nem volta a valer ao retornar para casa.
  state.casaNecessidadeLiberadoEm = null;
  {
    const db = ctx.db<typeof schema>();
    await db
      .update(schema.ghostState)
      .set({ casaNecessidadeLiberadoEm: null })
      .where(eq(schema.ghostState.id, 1));
  }
  state.currentSceneId = scene.id;
  state.sceneEnteredAt = at;
  state.currentSpotId = opts.spotId ?? null;
  state.currentSpotUntil = opts.spotId ? (opts.spotUntil ?? at + 120_000) : null;
  state.thought = genderize(pick(THOUGHTS_BY_SCENE[def.id]?.vagando ?? THOUGHTS.vagando), state.genero, state.guardiaoTitulo);
  if (state.wantsToVisitSceneId === scene.id) state.wantsToVisitSceneId = null;
  scene.visitCount += 1;
  scene.lastVisitedAt = at;
  if (scene.discoveredAt == null) scene.discoveredAt = at;
  await saveScene(ctx, scene, at);

  const bagOnBack = equippedBag(objectRows);
  for (const obj of objectRows) {
    if (
      obj.state === "carregando" ||
      obj.state === "usando" ||
      obj.state === "nas_costas" ||
      // Dentro da mochila só viaja se a mochila estiver nas costas dele;
      // mochila no chão fica onde está, com tudo dentro.
      (obj.state === "na_bolsa" && bagOnBack)
    ) {
      obj.sceneId = scene.id;
      obj.spot =
        obj.state === "na_bolsa"
          ? "dentro da mochila"
          : obj.state === "nas_costas"
            ? spotNasCostas(state)
            : spotComEle(state);
      obj.x = def.entrada.x;
      obj.y = def.entrada.y;
      await saveObject(ctx, obj, at);
    }
  }

  // Diário e Pensamentos menos poluídos (Rafa, 23/12/2026): ir e
  // voltar de lugar conhecido é rotina e não vira registro. Só a
  // primeira vez num lugar e a ida a pedido da Guardiã registram.
  if (firstVisit || opts.aPedidoDaGuardia) {
    await addEventAt(
      ctx,
      state,
      "cenario",
      opts.paraDormir
        ? "Ele foi para a Casa Assombrada e deitou na cama do quarto para dormir."
        : opts.aPedidoDaGuardia
          ? scene.id === "cemiterio"
            ? "A Guardiã pediu e ele voltou para a Praça do Cemitério, a casa dele."
            : firstVisit
              ? `A Guardiã pediu e ele entrou pela primeira vez em: ${def.nome}. O lugar ficou guardado no mundinho, do jeito que ele deixar.`
              : `A Guardiã pediu e ele foi para ${def.nome} — o lugar estava do jeito que ele deixou.`
          : scene.id === "cemiterio"
            ? "Ele voltou para a Praça do Cemitério, a casa dele."
            : firstVisit
              ? `Ele entrou pela primeira vez em: ${def.nome}. O lugar ficou guardado no mundinho, do jeito que ele deixar.`
              : `Ele voltou para ${def.nome} — o lugar estava do jeito que ele deixou.`,
      at,
    );

    await addThoughtFlow(
      ctx,
      state,
      "cenario",
      opts.paraDormir
        ? [
            {
              type: "pensamento",
              text: pick([
                "Sono... vou pra minha cama na Casa Assombrada. Cama de verdade, quarto quieto. É lá que eu durmo, né.",
                "Olho pesando. Casinha, quarto, cama. Meu caminho do sono eu já sei de cor.",
                "Bocejei de novo. Tá, cama da Casa Assombrada, aí vou eu. Mantinha, vem se tiver por perto.",
              ]),
            },
            { type: "acao", text: "Foi para a Casa Assombrada e deitou na cama do quarto para dormir." },
          ]
        : scene.id === "cemiterio"
          ? [
              {
                type: "pensamento",
                text: opts.aPedidoDaGuardia
                  ? pick([
                      "A Guardiã pediu pra eu voltar pra casa. Tá bom, tô indo. Praça do Cemitério, oi de novo.",
                      "Ela quer que eu volte pro cemitério. Tá, vou lá. Vizinhas de pedra, cheguei.",
                      "Pronto, Guardiã, voltei como você pediu. Casa é casa, né.",
                    ])
                  : pick([
                      "Voltei pra casa. Praça do Cemitério, vizinhas de pedra, cheiro de noite. Aqui é meu lugar.",
                      "Casa. Tá, senti saudade daqui, admito.",
                      "Pronto, voltei. O cemitério continua roxo e eu continuo eu. Acho.",
                      "Oi, vizinhas. Voltei. Não façam festa, tá? Brincadeira, podem fazer.",
                    ]),
              },
              {
                type: "acao",
                text: opts.aPedidoDaGuardia
                  ? "Voltou para a Praça do Cemitério, como a Guardiã pediu."
                  : "Voltou para a Praça do Cemitério.",
              },
            ]
          : firstVisit
            ? [
                {
                  type: "pensamento",
                  text: opts.aPedidoDaGuardia
                    ? `A Guardiã pediu pra eu vir pra cá. Entrei. ${def.nome}, pela primeira vez. Coração espectral fazendo barulho de curiosidade. Olha isso. Olha ISSO.`
                    : def.desbloqueadoPadrao
                      ? `Entrei. Entrei mesmo. ${def.nome}, pela primeira vez. Coração espectral fazendo barulho de curiosidade. Olha isso. Olha ISSO.`
                      : `Entrei. Entrei mesmo. ${def.nome}, pela primeira vez. A Guardiã deixou, né. Coração espectral fazendo barulho de curiosidade. Olha isso. Olha ISSO.`,
                },
                { type: "acao", text: `Entrou em ${def.nome} pela primeira vez, flutuando devagar.` },
                {
                  type: "pensamento",
                  text: def.desbloqueadoPadrao
                    ? "Vou cuidar desse lugar direito. Sala, quarto, banheiro, cozinha... quero conhecer tudo."
                    : "Vou cuidar desse lugar direito. Ela confiou em mim.",
                },
              ]
            : [
                {
                  type: "pensamento",
                  text: opts.aPedidoDaGuardia
                    ? pick([
                        `A Guardiã pediu pra eu ir pra ${def.nome}. Tá bom, vou lá. Oi de novo, lugar.`,
                        `Ela quer que eu fique em ${def.nome} um pouco. Tá, cheguei. Vou cuidar direito daqui.`,
                        `Pronto, Guardiã, vim pra ${def.nome} como você pediu. Tava tudo aqui me esperando, parece.`,
                      ])
                    : pick([
                        def.desbloqueadoPadrao
                          ? `Voltei pra ${def.nome}. Tava com saudade daqui, admito.`
                          : `Voltei pra ${def.nome}. Sem pedir de novo, né. Ela confiou.`,
                        `${def.nome}. Oi de novo. Tava tudo aqui me esperando, parece.`,
                        `Pronto, cheguei em ${def.nome}. Vou cuidar direito, prometo.`,
                      ]),
                },
                {
                  type: "acao",
                  text: opts.aPedidoDaGuardia
                    ? `Foi para ${def.nome}, como a Guardiã pediu.`
                    : `Voltou para ${def.nome}.`,
                },
              ],
      `${def.nome} · visita nº ${scene.visitCount}`,
      def.entrada.spot,
      at,
    );
  }

  // Objeto só com dica (Rafa, 23/12/2026): o achado do lugar — e a
  // manta roxa na cama do quarto — só aparece quando um familiar já
  // contou onde ele está. Sem dica, entrar no lugar não faz objeto
  // nenhum surgir do nada, nem na primeira visita. Com a dica, ele
  // vai até o spot que ouviu e pega, ao alcance.
  {
    const db = ctx.db<typeof schema>();
    const alvosAqui: Array<{
      kind: string; label: string; spot: SceneSpot;
      titulo: string; historia: string; fala: string;
    }> = [];
    if (def.achado && !objectRows.some((o) => o.kind === def.achado?.kind)) {
      alvosAqui.push({
        kind: def.achado.kind,
        label: objectLabelFor(def.achado.kind, state, def.achado.label),
        spot: achadoSpot(scene.id),
        titulo: def.achado.titulo,
        historia: def.achado.historia,
        fala: `Guardiã, fui procurar onde me falaram e achei: uma ${def.achado.label.toLowerCase()}, ${achadoSpot(scene.id).spot}, em ${def.nome}. Tava lá me esperando mesmo. Vou cuidar com carinho.`,
      });
    }
    if (scene.id === "casinha" && !objectRows.some((o) => o.kind === "mantinha")) {
      alvosAqui.push({
        kind: "mantinha",
        label: "Manta roxa",
        spot: { ...HOUSE_SPOTS.camaQuarto },
        titulo: "A manta roxa na cama do quarto",
        historia:
          "Seguindo a dica que recebeu, Fantasminha foi até a cama do quarto da Casa Assombrada e achou a manta roxa dobrada lá, esperando. Cheiro bom, peso bom. Agora o sono tem guardiã própria.",
        fala: "Guardiã, achei a manta roxa! Tava dobrada na cama do quarto, que nem me falaram. Cheiro bom demais. Agora eu durmo enrolado nela, tá?",
      });
    }
    for (const alvo of alvosAqui) {
      if (scene.id === "caverna" && !state.navyLiberado) continue;
      const [dica] = await db
        .select()
        .from(schema.ghostDiscoveries)
        .where(eq(schema.ghostDiscoveries.discoveryKey, dicaObjetoKey(alvo.kind)));
      if (!dica) continue;
      const [inserted] = await db
        .insert(schema.worldObjects)
        .values({
          kind: alvo.kind,
          label: alvo.label,
          state: "no_chao",
          carrySlot: null,
          sceneId: scene.id,
          spot: alvo.spot.spot,
          x: alvo.spot.x + 14,
          y: alvo.spot.y + 10,
          provisionId: null,
          createdAt: at,
          updatedAt: at,
        })
        .returning();
      if (!inserted) continue;
      objectRows.push(inserted);
      const change = await acquireObject(ctx, state, objectRows, inserted, at, {
        desiredState: "carregando",
        atSpot: alvo.spot,
      });
      await addEventAt(
        ctx, state, "achado",
        `Seguindo a dica que recebeu, ${state.nome ?? "Fantasminha"} foi até ${alvo.spot.spot}, em ${def.nome}, e achou: ${alvo.label.toLowerCase()}. Estava lá, esperando — não saiu do nada.`,
        at,
      );
      for (const eventText of change.events) await addEventAt(ctx, state, "objeto", eventText, at);
      // Função do objeto nesta vida (Rafa, 23/12/2026): lembrança se
      // tem relação com quem ele foi no RNG (sineta de ouro e Colar
      // de contas sempre), senão pensamento ou história no Livro.
      const funcao = funcaoDoObjeto(state, alvo.kind);
      const lembranca = funcao === "lembranca" ? lembrancaDoObjeto(state, alvo.kind) : null;
      const linhaFuncao =
        funcao === "lembranca"
          ? (lembranca as string)
          : funcao === "historia"
            ? inspiracaoHistoriaDoObjeto(alvo.kind, alvo.label)
            : pensamentoDoObjeto(alvo.kind, alvo.label);
      await addThoughtFlow(
        ctx, state, "objeto",
        [
          { type: "pensamento", text: `É aqui. ${alvo.spot.spot}. Foi esse o lugar da dica... olha. Olha! ${alvo.label}. Tava aqui mesmo, me esperando.` },
          ...(alvo.kind === "sininho"
            ? [{ type: "pensamento" as const, text: "Tlim... tlim, tlim. Toquei a sineta de ouro e o som atravessou a capela inteira, alto e vivido. O peito reconheceu antes da cabeça. Espera. Espera um pouco." }]
            : []),
          { type: "pensamento", text: linhaFuncao },
          ...change.lines,
          { type: "acao", text: `Foi até ${alvo.spot.spot} e pegou: ${alvo.label.toLowerCase()}.` },
        ],
        `${def.nome} · dica de objeto`,
        alvo.spot.spot,
        at,
      );
      if (alvo.kind !== "mantinha") {
        await db
          .insert(schema.ghostDiscoveries)
          .values({
            discoveryKey: `achado-${scene.id}`,
            sceneId: scene.id,
            title: alvo.titulo,
            detail: lembranca
              ? `${alvo.historia} ${lembranca}`
              : funcao === "historia"
                ? `${alvo.historia} Isso ajudou a criar uma história nova no Livro do Fantasma.`
                : `${alvo.historia} ${linhaFuncao}`,
            spot: alvo.spot.spot,
            ghostDay: ghostClockOf(state.bornAt, at).day,
            createdAt: at,
          })
          .onConflictDoNothing();
      }
      const sent = await addGhostMessageWithinQuota(
        ctx, state, "pensamento",
        lembranca ? `${alvo.fala} ${lembranca}` : alvo.fala,
        at,
      );
      if (sent) opts.onGhostMessage?.(at);
      if (funcao === "historia") {
        await escreverHistoriaDoObjeto(
          ctx, state, alvo.kind, alvo.label, def.nome, at,
          { scenes: await db.select().from(schema.scenes), objects: objectRows },
        );
      }
      // Sineta de ouro (Rafa, 23/12/2026): ao achar e tocar, ele
      // lembra de 1 informação que ainda faltava.
      if (alvo.kind === "sininho") {
        await lembrarComSinetaDeOuro(ctx, state, at);
      }
    }
  }

  // Navy, a Guardiã da caverna: enquanto ela não liberar a entrada, toda
  // chegada à Caverna de Cristais — por vontade própria, ordem da
  // Guardiã ou permissão recém-concedida — para na boca da caverna, com
  // ela brava barrando e o popup da conta aberto para a Guardiã.
  if (scene.id === "caverna" && !state.navyLiberado && !navyDesafioAtivo(state)) {
    await iniciarDesafioNavy(ctx, state, at, cenaAnterior);
  }
}

/**
 * A Guardiã concede ou não concede a permissão de um cenário. Concedida, o
 * lugar fica liberado para sempre e ele vai explorar assim que puder (já, se
 * estiver acordado e livre). Negada, ele não entra, aceita e segue a
 * vida, e só pode pedir de novo depois do intervalo.
 */
export async function decideScenePermission(
  ctx: Ctx,
  sceneId: string,
  allow: boolean,
  now: number,
  opts: { announceMessage?: boolean } = {},
): Promise<{ ok: boolean; aviso: string | null; entered: boolean }> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state) return { ok: false, aviso: "Fantasminha ainda não acordou.", entered: false };
  const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, now);
  const scene = sceneRows.find((s) => s.id === sceneId);
  if (!scene || sceneDef(scene.id).desbloqueadoPadrao) {
    return { ok: false, aviso: "Esse lugar não precisa de permissão.", entered: false };
  }
  if (scene.status === "liberado") {
    return { ok: true, aviso: `${scene.nome} já está liberado para sempre.`, entered: false };
  }
  const def = sceneDef(scene.id);
  let entered = false;
  if (allow) {
    scene.status = "liberado";
    scene.permissionGrantedAt = now;
    if (scene.discoveredAt == null) scene.discoveredAt = now;
    await saveScene(ctx, scene, now);
    await addEventAt(ctx, state, "permissao", `A Guardiã permitiu: ele pode entrar em ${def.nome} e voltar quando quiser, sem pedir de novo.`, now);
    await addThoughtFlow(ctx, state, "permissao", [
      { type: "pensamento", text: `Ela deixou! A Guardiã deixou! Posso entrar em ${def.nome} e voltar quando quiser, sem pedir de novo. Tá. Respira. Fantasma respira? Finge que sim.` },
      { type: "acao", text: `Comemorou flutuando em círculos, já de olho em ${def.nome}.` },
    ], `permissão concedida · ${def.nome}`, def.entrada.spot, now);
    const freeToGo =
      state.activity !== "dormindo" &&
      state.activity !== "banheiro" &&
      state.activity !== "banho" &&
      // Necessidade em casa + 1 minuto real, e escrita na mesa do
      // quarto, adiam a entrada no lugar novo: ele agradece na mesa
      // e vai assim que ficar liberado (wantsToVisitSceneId).
      !(
        state.currentSceneId === "casinha" &&
        atividadeDeNecessidade(state.activity)
      ) &&
      podeMudarSozinhoDeLugar(state, now) &&
      !escrevendoNaMesa(state, now) &&
      state.banheiro >= 30 &&
      state.sono >= 25;
    if (freeToGo && state.currentSceneId !== scene.id) {
      state.activity = "vagando";
      state.activityEndsAt = now + ghostMinutesToRealMs(50);
      state.thought = genderize(pick(THOUGHTS_BY_SCENE[def.id]?.vagando ?? THOUGHTS.vagando), state.genero, state.guardiaoTitulo);
      await enterScene(ctx, state, scene, objectRows, now);
      entered = true;
    } else {
      state.wantsToVisitSceneId = scene.id;
      if (opts.announceMessage !== false) await addGhostReplyMessage(ctx, state, "agradecimento", `Guardiã, você deixou! Vou conhecer ${def.nome} assim que acordar/terminar aqui — e posso voltar sempre que quiser. Obrigado por confiar em mim.`, now);
    }
  } else {
    scene.status = "negado";
    scene.permissionDeniedAt = now;
    if (state.wantsToVisitSceneId === scene.id) state.wantsToVisitSceneId = null;
    await saveScene(ctx, scene, now);
    await addEventAt(ctx, state, "permissao", `A Guardiã preferiu que ele não entrasse em ${def.nome} por enquanto. Ele não entrou — e pode pedir de novo no futuro.`, now);
    await addThoughtFlow(ctx, state, "permissao", [
      { type: "pensamento", text: `Ela preferiu que eu não entrasse em ${def.nome} por enquanto. Fiquei um pouco murcho, confesso. Mas ela sabe das coisas. Não vou insistir. Se um dia a curiosidade voltar forte, peço de novo, com calma.` },
      { type: "acao", text: "Ficou na Praça do Cemitério, respeitando a decisão dela." },
      { type: "pensamento", text: "O cemitério também é bonito. Vou contar vaga-lumes pra passar o murcho." },
    ], `permissão negada · ${def.nome}`, "Praça do Cemitério", now);
    if (opts.announceMessage !== false) await addGhostReplyMessage(ctx, state, "conversa", `Tá bem, Guardiã. Não vou entrar em ${def.nome} sem a sua permissão. Fico aqui no cemitério, que também é bonito. Se um dia der, eu peço de novo — sem insistir, prometo.`, now);
  }
  await db
    .update(schema.ghostState)
    .set({
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      wantsToVisitSceneId: state.wantsToVisitSceneId,
      lastGhostMessageAt: state.lastGhostMessageAt,
      currentSpotId: state.currentSpotId,
      currentSpotUntil: state.currentSpotUntil,
    })
    .where(eq(schema.ghostState.id, 1));
  return { ok: true, aviso: null, entered };
}

// ---------------------------------------------------------------------------
// A Guardiã manda, ele vai (Rafa, 23/12/2026): a aba Lugares comanda para
// onde o fantasminha vai, e ordem dela no Mortuário também é acatada na
// hora — para tudo que está fazendo, inclusive dormir — desde que o lugar
// já esteja desbloqueado/conhecido. Lugar ainda não desbloqueado: ele não
// vai e responde naturalmente, sem termo de sistema na voz dele.
// Reconhecimento generoso: nome completo, uma palavra do nome ou apelido
// óbvio do lugar, com ou sem acento, em frase de ordem/pedido ou até a
// palavra do lugar sozinha ("casinha" já é ordem).
// ---------------------------------------------------------------------------

const PLACE_ALIASES: Array<{ sceneId: SceneId; aliases: string[] }> = [
  {
    sceneId: "casinha",
    aliases: [
      "casa assombrada", "casinha abandonada", "casinha", "casa", "quarto", "cama", "cozinha",
      "sala", "banheira", "geladeira", "armario", "mesinha", "lareira",
      "poltrona",
    ],
  },
  {
    sceneId: "cemiterio",
    aliases: [
      "praca do cemiterio", "cemiterio roxo", "cemiterio", "praca", "cruzeiro de almas", "cruzeiro",
      "lapide", "lapides", "mausoleu", "arvore torta", "amoreira",
    ],
  },
  {
    sceneId: "caverna",
    aliases: [
      "caverna de cristais", "caverna dos cristais", "caverna", "cristais", "cristal", "laguinho",
      "cogumelos",
    ],
  },
  {
    sceneId: "capela",
    aliases: ["capela abandonada", "capela das velas", "capela", "igrejinha", "igreja", "altar", "velas"],
  },
  {
    sceneId: "floresta",
    aliases: ["floresta roxa", "floresta", "clareira", "vagalumes", "vaga lumes", "troncos"],
  },
  {
    sceneId: "salao",
    aliases: ["salao grande", "salao vermelho", "salao", "lustre", "mesa comprida", "tapete vermelho"],
  },
  {
    sceneId: "praia",
    aliases: ["praia de cemiterio", "praia", "mar preto", "areia escura", "beira do mar"],
  },
  {
    sceneId: "rua",
    aliases: ["a rua", "rua", "encruzilhada", "estrada", "poste"],
  },
  {
    sceneId: "rio",
    aliases: ["rio", "margem do rio", "margem", "feiticeiro"],
  },
  {
    sceneId: "cais",
    aliases: ["o cais", "cais", "pier", "barco", "barco vazio", "lamparina"],
  },
  {
    sceneId: "cidade",
    aliases: [
      "a cidade", "cidade", "predios", "torre do relogio", "relogio parado",
      "lojas fechadas", "vitrines", "calcada", "fonte seca", "fonte luminosa", "paralelepipedos", "avenida acesa",
    ],
  },
];

const normalizePlaceText = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * A Guardiã mandou ele ir para algum lugar conhecido nesta mensagem?
 * Devolve o lugar, ou null se foi só menção/conversa. Generoso de
 * propósito: "casinha" sozinho, "vai pra Casa Assombrada", "quero que você vá
 * pra casa", "volta pro cemitério", "entra na caverna" — tudo é ordem.
 * Negação ("não vai pra Casa Assombrada") não é ordem de ir.
 */
export function comandoDeLugarNoTexto(text: string): SceneId | null {
  const normalized = normalizePlaceText(text);
  if (!normalized) return null;
  const words = normalized.split(" ");

  const aliasAt = (start: number): { sceneId: SceneId; length: number } | null => {
    let best: { sceneId: SceneId; length: number } | null = null;
    for (const { sceneId, aliases } of PLACE_ALIASES) {
      for (const alias of aliases) {
        const aliasWords = alias.split(" ");
        if (words.slice(start, start + aliasWords.length).join(" ") === alias) {
          if (!best || aliasWords.length > best.length) {
            best = { sceneId, length: aliasWords.length };
          }
        }
      }
    }
    return best;
  };
  const negatedBefore = (index: number): boolean =>
    words
      .slice(Math.max(0, index - 4), index)
      .some((w) => w === "nao" || w === "nunca" || w === "jamais" || w === "nem");

  // A palavra do lugar sozinha (com enfeite curto) já é ordem:
  // "casinha", "pra Casa Assombrada", "casinha agora", "vai, capela!".
  const FILLER = new Set([
    "vai", "va", "volta", "volte", "entra", "entre", "anda", "bora",
    "corre", "pra", "pro", "para", "la", "ai", "agora", "por", "favor",
    "anda", "logo", "ja", "porfavor",
  ]);
  if (words.length <= 5) {
    for (let i = 0; i < words.length; i++) {
      const hit = aliasAt(i);
      if (!hit) continue;
      const rest = [
        ...words.slice(0, i),
        ...words.slice(i + hit.length),
      ];
      if (rest.every((w) => FILLER.has(w)) && !negatedBefore(i)) {
        return hit.sceneId;
      }
    }
  }

  // Frase de ordem/pedido: verbo de deslocamento e, logo depois, o lugar.
  // Vale a última ordem da mensagem ("sai da Casa Assombrada e volta pro cemitério").
  const COMMAND_VERBS = new Set([
    "vai", "va", "volta", "volte", "entra", "entre", "corre", "passa",
    "fica", "anda", "segue", "vem", "ir", "entrar", "voltar", "ficar",
  ]);
  let found: SceneId | null = null;
  for (let i = 0; i < words.length; i++) {
    if (!COMMAND_VERBS.has(words[i] as string)) continue;
    // "ir/entrar/voltar/ficar" só são ordem com um empurrão antes
    // ("quero que você vá", "pode ir", "tem que voltar", "precisa entrar").
    if (["ir", "entrar", "voltar", "ficar"].includes(words[i] as string)) {
      const before = words.slice(Math.max(0, i - 5), i);
      const pushed = before.some((w) =>
        ["quero", "preciso", "precisa", "pode", "deve", "tem", "manda", "queria"].includes(w),
      );
      if (!pushed) continue;
    }
    if (negatedBefore(i)) continue;
    for (let j = i + 1; j < Math.min(words.length, i + 6); j++) {
      const hit = aliasAt(j);
      if (hit && !negatedBefore(j)) {
        found = hit.sceneId;
        break;
      }
    }
  }
  return found;
}

export interface CommandGoResult {
  ok: boolean;
  /** Aviso para a interface (voz da tela, não a dele). */
  aviso: string | null;
  entered: boolean;
  jaEsta: boolean;
  /** O lugar pode ser acessado por ele agora (já desbloqueado). */
  podeIr: boolean;
}

/**
 * Ordem da Guardiã para ele ir a um lugar (aba Lugares ou Mortuário):
 * prioridade sobre a atividade atual — para tudo, inclusive dormir,
 * banho e banheiro — e viaja na hora, carregando o que está nas mãos e
 * na mochila (física respeitada; o que está no chão fica).
 * Ao chegar, ele retoma a autonomia no lugar novo. Lugar ainda não
 * desbloqueado/conhecido: ele não vai.
 */
export async function commandGoToPlace(
  ctx: Ctx,
  sceneId: string,
  now: number,
): Promise<CommandGoResult> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, aviso: "Fantasminha ainda não acordou para esta vida.", entered: false, jaEsta: false, podeIr: false };
  }
  const quem = state.nome ?? "Fantasminha";
  if (state.desmaiadoEm != null) {
    return {
      ok: false,
      aviso: `${quem} desmaiou por falta de cuidados e não levanta mais nesta vida. Agora é hora de cuidar de uma nova alma...`,
      entered: false, jaEsta: false, podeIr: false,
    };
  }
  if (state.testeTravadoCapela && sceneId !== "capela") {
    return {
      ok: false,
      aviso: `${quem} está ${state.genero === "feminino" ? "travada" : "travado"} na Capela Abandonada no modo de teste.`,
      entered: false, jaEsta: false, podeIr: false,
    };
  }
  if (state.finalEstado) {
    return {
      ok: false,
      aviso:
        state.finalEstado === "concluido"
          ? `${quem} já descansou em paz na covinha ${doNome(state)}.`
          : `${quem} descobriu tudo sobre ${state.genero === "feminino" ? "ela mesma" : "ele mesmo"} e está seguindo para a covinha ${doNome(state)}.`,
      entered: false,
      jaEsta: false,
      podeIr: false,
    };
  }
  const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, now);
  const scene = sceneRows.find((s) => s.id === sceneId);
  if (!scene) {
    return { ok: false, aviso: "Esse lugar não existe no mundinho.", entered: false, jaEsta: false, podeIr: false };
  }
  const def = sceneDef(scene.id);
  if (scene.status !== "liberado") {
    return {
      ok: false,
      aviso: `${quem} ainda não pode ir para ${def.nome}.`,
      entered: false,
      jaEsta: false,
      podeIr: false,
    };
  }
  if (state.currentSceneId === scene.id) {
    // A Guardiã mandou ele para onde já está: a ordem fica só
    // registrada — sem trava de 1 minuto (Rafa, 24/12/2026, ajuste):
    // a vida dele segue livre daqui.
    state.ordemGuardiaCenaId = scene.id;
    state.ordemGuardiaEm = now;
    await db
      .update(schema.ghostState)
      .set({ ordemGuardiaCenaId: scene.id, ordemGuardiaEm: now })
      .where(eq(schema.ghostState.id, 1));
    // Já está na caverna, mas a Navy ainda não liberou a entrada: ela
    // barra ele na boca da caverna e o popup da conta abre.
    if (scene.id === "caverna" && !state.navyLiberado) {
      await iniciarDesafioNavy(ctx, state, now, state.navyCenaAnterior ?? "cemiterio");
      return {
        ok: true,
        aviso: `A Navy barrou ${quem} na boca da caverna — ela quer uma conta resolvida antes de deixar ${quem} entrar de verdade.`,
        entered: false,
        jaEsta: true,
        podeIr: true,
      };
    }
    return {
      ok: true,
      aviso: `${quem} já está em ${def.nome}.`,
      entered: false,
      jaEsta: true,
      podeIr: true,
    };
  }
  // Mandar ele para outro lugar enquanto a Navy espera a conta encerra
  // o desafio sem resposta: ele sai da boca da caverna e, na próxima
  // tentativa de entrar, ela faz uma conta nova.
  if (navyDesafioAtivo(state) && scene.id !== "caverna") {
    state.navyDesafioA = null;
    state.navyDesafioOp = null;
    state.navyDesafioB = null;
    state.navyDesafioAt = null;
    await db
      .update(schema.ghostState)
      .set({
        navyDesafioA: null,
        navyDesafioOp: null,
        navyDesafioB: null,
        navyDesafioAt: null,
      })
      .where(eq(schema.ghostState.id, 1));
  }

  // Para tudo que está fazendo: se estava dormindo enrolado na manta,
  // acorda e carrega a manta numa mão; a mochila que dormiu no chão
  // perto dele ele pega para as costas antes de sair (o que está dentro
  // viaja com ele). Objeto no chão de outro lugar fica onde está.
  if (state.activity === "dormindo") {
    const sleepSpot = sceneDef(state.currentSceneId).spots.dormindo;
    const bagChange = await maybeEquipBagAfterWake(
      ctx,
      state,
      objectRows,
      now,
      sleepSpot,
      1,
    );
    for (const eventText of bagChange.events) {
      await addEventAt(ctx, state, "objeto", eventText, now);
    }
    if (bagChange.lines.length > 0) {
      await addThoughtFlow(
        ctx,
        state,
        "objeto",
        bagChange.lines,
        needContext(state, "sono", state.currentSceneId),
        sleepSpot.spot,
        now,
      );
    }
    for (const obj of objectRows) {
      if (obj.state === "usando" && (obj.kind === "mantinha" || obj.kind === "cobertor")) {
        obj.state = "carregando";
        obj.spot = spotComEle(state);
        await saveObject(ctx, obj, now);
      }
    }
  }

  // Ordem interrompe a escrita na hora (Rafa, 24/12/2026): se ele
  // estava sentado na mesinha do quarto escrevendo (Mortuário ou
  // Livro), a sessão de escrita acaba aqui — o ponto da mesa é
  // limpo junto do resto, ele levanta e vai. E a escrita não chama
  // ele de volta enquanto o minuto da ordem não vence (a trava fica
  // em irParaMesaEscrever, por onde passam todos os funis de
  // escrita).
  state.activity = "vagando";
  state.activityEndsAt = now + ghostMinutesToRealMs(50);
  state.currentSpotId = null;
  state.currentSpotUntil = null;
  state.cuidadoComecaEm = null;
  await enterScene(ctx, state, scene, objectRows, now, { aPedidoDaGuardia: true });
  // Ordem registrada (Rafa, 24/12/2026, ajuste): ele foi na hora,
  // como ela mandou — e só. Sem o "sim" de ficar 1 minuto garantido
  // no lugar mandado: a ordem fica gravada como registro, mas
  // vontade própria, projeto, familiar e escrita seguem livres em
  // seguida, que nem em qualquer cenário. Parado lá por 1 minuto
  // real (só vagando), o teto por cenário manda ele explorar.
  state.ordemGuardiaCenaId = scene.id;
  state.ordemGuardiaEm = now;
  await db
    .update(schema.ghostState)
    .set({
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      wantsToVisitSceneId: state.wantsToVisitSceneId,
      ordemGuardiaCenaId: state.ordemGuardiaCenaId,
      ordemGuardiaEm: state.ordemGuardiaEm,
      lastGhostMessageAt: state.lastGhostMessageAt,
      currentSpotId: state.currentSpotId,
      currentSpotUntil: state.currentSpotUntil,
      cuidadoComecaEm: state.cuidadoComecaEm,
    })
    .where(eq(schema.ghostState.id, 1));
  return {
    ok: true,
    aviso: navyDesafioAtivo(state)
      ? `A Navy barrou ${quem} na boca da caverna — ela quer uma conta resolvida antes de deixar ${quem} entrar de verdade.`
      : `${quem} foi para ${def.nome}, como você pediu.`,
    entered: true,
    jaEsta: false,
    podeIr: true,
  };
}

export interface CareResult {
  ok: boolean;
  aviso: string | null;
}

/**
 * Item interativo para a Guardiã (Rafa, 23/12/2026): clicar na
 * geladeira, na privada, na banheira, no tapete da lareira ou na cama
 * (na cena da Casa Assombrada ou na barrinha) manda ele resolver
 * aquela necessidade agora — ele para o que está fazendo, vai para a
 * casinha e usa o item de verdade, com a barrinha subindo no ritmo
 * normal da atividade. Ele é dependente: sem clique, ele não resolve
 * sozinho no limite, sofrendo os efeitos até lá. Barrinha cheia não
 * repete, e uma necessidade mais urgente no limite vem primeiro.
 */
export async function commandCareNeed(
  ctx: Ctx,
  need: NeedKey,
  now: number,
): Promise<CareResult> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, aviso: "Fantasminha ainda não acordou para esta vida." };
  }
  const quem = state.nome ?? "Fantasminha";
  const { item, activity, acao } = NEED_ITEM[need];
  if (state.desmaiadoEm != null) {
    return {
      ok: false,
      aviso: `${quem} desmaiou por falta de cuidados e não levanta mais nesta vida. Agora é hora de cuidar de uma nova alma...`,
    };
  }
  if (state.finalEstado) {
    return { ok: false, aviso: `${quem} já descansou em paz na covinha ${doNome(state)}.` };
  }
  // Cuidado manda (Rafa, 23/12/2026): clicou num objeto de
  // necessidade com ele travado, ele acata e vai — sem a Navy, sem o
  // teste da Capela e sem outra necessidade "mais urgente" barrando
  // o clique. O desafio da Navy fica para a próxima entrada na
  // caverna (conta nova) e o travamento de teste da Capela termina,
  // porque ele saiu de lá para se cuidar na casinha.
  if (navyDesafioAtivo(state)) {
    state.navyDesafioA = null;
    state.navyDesafioOp = null;
    state.navyDesafioB = null;
    state.navyDesafioAt = null;
    state.navyCenaAnterior = null;
  }
  if (state.testeTravadoCapela) state.testeTravadoCapela = 0;
  if (state[need] >= 95) {
    return { ok: false, aviso: `${quem} já está bem nisso — a barrinha está cheia.` };
  }
  if (state.activity === activity) {
    return { ok: false, aviso: `${quem} já está cuidando disso agora.` };
  }
  // Sem fila de urgência barrando o clique (Rafa, 23/12/2026):
  // qualquer objeto de necessidade clicado com ele travado é acatado
  // na hora, mesmo com outra barrinha também no limite — as outras
  // continuam descendo enquanto ele cuida desta, e o popup volta
  // depois se ainda houver necessidade no limite.
  const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, now);
  // Acordar para se cuidar: manta numa mão, mochila nas costas.
  if (state.activity === "dormindo" && need !== "sono") {
    const sleepSpot = sceneDef(state.currentSceneId).spots.dormindo;
    const bagChange = await maybeEquipBagAfterWake(ctx, state, objectRows, now, sleepSpot, 1);
    for (const eventText of bagChange.events) {
      await addEventAt(ctx, state, "objeto", eventText, now);
    }
    for (const obj of objectRows) {
      if (obj.state === "usando" && (obj.kind === "mantinha" || obj.kind === "cobertor")) {
        obj.state = "carregando";
        obj.spot = spotComEle(state);
        await saveObject(ctx, obj, now);
      }
    }
  }
  // De onde ele sai andando até o objeto: ponto da atividade atual
  // (ou mesa/armário, se estava lá) — a barrinha só enche na área do
  // objeto, então o caminho entra na conta antes da interação.
  const pontoAtual =
    state.currentSceneId === "casinha" && state.currentSpotId === "mesinha-quarto"
      ? HOUSE_SPOTS.mesinhaQuarto
      : state.currentSceneId === "casinha" && state.currentSpotId === "armario-quarto"
        ? HOUSE_SPOTS.armarioQuarto
        : sceneDef(state.currentSceneId).spots[state.activity];
  const atividadeAnterior = state.activity;
  // O item mora na Casa Assombrada: ele vai até lá usar, ao alcance,
  // nunca de longe. (No teste travado na Capela, o lazer é lá mesmo.)
  let chegouDeFora = false;
  if (state.currentSceneId !== "casinha") {
    const casa = sceneRows.find((sc) => sc.id === "casinha");
    if (casa && casa.status === "liberado") {
      await enterScene(ctx, state, casa, objectRows, now, {
        aPedidoDaGuardia: need !== "sono",
        paraDormir: need === "sono",
      });
      chegouDeFora = true;
    }
  }
  const spot = sceneDef(state.currentSceneId).spots[activity];
  if (need === "sono") {
    const change = await prepareForSleep(ctx, state, objectRows, now, spot);
    for (const eventText of change.events) {
      await addEventAt(ctx, state, "objeto", eventText, now);
    }
    if (change.lines.length > 0) {
      await addThoughtFlow(ctx, state, "objeto", change.lines,
        needContext(state, "sono", state.currentSceneId), spot.spot, now);
    }
  }
  state.activity = activity;
  // Barrinha só enche na área do objeto: primeiro ele anda até lá
  // (da entrada da casa, se veio de fora; do ponto onde estava, se já
  // estava em casa) e só então a interação de 3s — ou o sono na cama
  // — começa a encher a barrinha.
  // Vagando pela casinha, na tela ele pode estar em qualquer ponto
  // do passeio (até no banheiro ou na cozinha): a origem segura é o
  // ponto de passeio mais longe do objeto, para a barrinha nunca
  // encher durante o caminho (Rafa, 26/12/2026 — o Conforto enchia
  // antes dele chegar na lareira justamente nesses cliques).
  const de = chegouDeFora
    ? sceneDef(state.currentSceneId).entrada
    : state.currentSceneId === "casinha" && atividadeAnterior === "vagando"
      ? pontoDePartidaSeguroCasinha(spot)
      : pontoAtual;
  state.cuidadoComecaEm =
    now +
    tempoAteAreaDoObjetoMs(de, spot, {
      casinha: state.currentSceneId === "casinha",
    });
  state.activityEndsAt =
    state.cuidadoComecaEm + activityDurationMs(state, activity, now);
  // Margem da pose no objeto (Rafa, 26/12/2026 — "conforto não
  // funciona direito"): a estimativa de caminho do servidor parte do
  // ponto da atividade anterior, mas na tela ele pode estar andando
  // de outro canto do cenário (a posição renderizada passeia além do
  // ponto guardado), e aí a janela de 3s da interação vencia antes
  // de ele chegar ao objeto: a barrinha enchia com ele pensando no
  // tapete, sem nunca fazer a pose na lareira. O cuidado agora dura
  // a interação + 8s de margem: a barrinha sobe nos mesmos 3s de
  // sempre depois da chegada estimada, e ele fica no objeto, na
  // pose (na lareira: mãozinhas pro fogo, olhos fechados, sorriso),
  // tempo bastante pra Guardiã ver. Sono não entra: dormir já dura
  // até encher.
  if (need !== "sono") state.activityEndsAt += 8_000;
  state.currentSpotId = null;
  state.currentSpotUntil = null;
  const pensamento = pick(
    need === "fome"
      ? [
          "A Guardiã apontou pra geladeira. Tá, ela tem razão — minha barriga tava roncando e eu disperso. Lanche, aí vou eu.",
          "Geladeira. A Guardiã viu minha fome antes de mim, né. Obrigado, Guardiã. Comendo agora.",
        ]
      : need === "banheiro"
        ? [
            "A Guardiã apontou pra privada. Tá bom, tá bom — eu tava agoniado mesmo. Um minuto meu, privacidade.",
            "Privada, sim. A Guardiã percebeu minha agonia. Já volto a assombrar, tá?",
          ]
        : need === "banho"
          ? [
              "A Guardiã apontou pra banheira. Confesso: eu tava adiando e grudento de poeira. Cortina fechada, bolhas, vai.",
              "Banho. A Guardiã tem razão, eu não ia aparecer assim pra ninguém. Banheira, aí vou eu.",
            ]
          : need === "lazer"
            ? [
                "A Guardiã apontou pro tapete da lareira. Tá... eu tava triste e entendiado mesmo. Brincar um pouco, vai.",
                "Tapete da lareira. A Guardiã viu meu tédio. História nova, jogo novo, qualquer novidade — agora.",
              ]
            : [
                "A Guardiã apontou pra cama. Olho pesando, ela percebeu. Cama do quarto, manta, sono. Obrigado, Guardiã.",
                "Cama. Tá, eu tava lutando contra o sono à toa. Deitar agora, sonhar depois.",
              ],
  );
  state.thought = genderize(pensamento, state.genero, state.guardiaoTitulo);
  await addEventAt(ctx, state, "cuidado",
    `A Guardiã clicou ${need === "lazer" ? "no" : "na"} ${item} e ${quem} foi ${acao} na Casa Assombrada.`, now);
  await addThoughtFlow(ctx, state, "cuidado", [
    { type: "pensamento", text: pensamento },
    { type: "acao", text: `Foi ${acao}, ${spot.spot}.` },
  ], needContext(state, need, state.currentSceneId), spot.spot, now);
  state.lastTickAt = now;
  await db
    .update(schema.ghostState)
    .set({
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      wantsToVisitSceneId: state.wantsToVisitSceneId,
      lastGhostMessageAt: state.lastGhostMessageAt,
      currentSpotId: state.currentSpotId,
      currentSpotUntil: state.currentSpotUntil,
      cuidadoComecaEm: state.cuidadoComecaEm,
      lastTickAt: state.lastTickAt,
      testeTravadoCapela: state.testeTravadoCapela,
      navyDesafioA: state.navyDesafioA,
      navyDesafioOp: state.navyDesafioOp,
      navyDesafioB: state.navyDesafioB,
      navyDesafioAt: state.navyDesafioAt,
      navyCenaAnterior: state.navyCenaAnterior,
    })
    .where(eq(schema.ghostState.id, 1));
  // Sem linha de confirmação abaixo das barrinhas (Rafa, 23/12/2026):
  // clicou, ele foi — a cena e a barrinha mostram, sem frase de ação.
  return { ok: true, aviso: null };
}

/**
 * Instante em que a próxima barrinha cruza o limite durante a
 * atividade atual (null se nenhuma cruza): é quando ele para tudo e
 * vai resolver, mesmo no meio de lazer, passeio, pensamento ou sono.
 * A necessidade que a atividade atual está cuidando não interrompe —
 * ela está subindo, não caindo.
 */
const NEED_PRIORITY: Record<NeedKey, number> = {
  banheiro: 0,
  sono: 1,
  fome: 2,
  banho: 3,
  lazer: 4,
};
function instanteDoLimite(state: StateRow): number | null {
  // Interação com objeto de necessidade dura no máximo 3s e a
  // barrinha sobe inteira: outra necessidade no limite não corta
  // a interação no meio — ela espera os 3s acabarem e o popup
  // volta depois, se ainda houver necessidade no limite.
  if (
    state.activity === "comendo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "lazer"
  ) {
    return null;
  }
  const decay = state.activity === "dormindo" ? DECAY_ASLEEP : DECAY_AWAKE;
  const restore = RESTORE[state.activity];
  // Já resolvendo uma necessidade: só uma MAIS urgente interrompe
  // (banheiro acorda do sono; fome não tira ele da privada). Sem
  // isso, duas barrinhas no limite se interromperiam em loop.
  const resolvendo =
    state.activity === "vagando" || state.activity === "pensando"
      ? null
      : (restore?.need ?? null);
  const prioridadeAtual =
    resolvendo != null ? NEED_PRIORITY[resolvendo] : Number.POSITIVE_INFINITY;
  let maisCedo: number | null = null;
  for (const key of NEED_KEYS) {
    if (key === resolvendo) continue;
    if (NEED_PRIORITY[key] >= prioridadeAtual) continue;
    if (state[key] <= NEED_LIMIT[key]) return state.lastTickAt;
    if (restore && restore.need === key) continue;
    const horas = (state[key] - NEED_LIMIT[key]) / decay[key];
    const at = state.lastTickAt + horas * REAL_MS_PER_GHOST_HOUR;
    if (maisCedo == null || at < maisCedo) maisCedo = at;
  }
  return maisCedo;
}

function applyRates(state: StateRow, fromMs: number, toMs: number) {
  const ghostHours = (toMs - fromMs) / REAL_MS_PER_GHOST_HOUR;
  if (ghostHours <= 0) return;
  const restore = RESTORE[state.activity];
  // Barrinha só enche na área do objeto (Rafa, 23/12/2026): enquanto
  // ele ainda está a caminho (antes de cuidadoComecaEm), nenhuma
  // barrinha sobe — todas caem no ritmo de acordado, inclusive a do
  // cuidado mandado e a do sono a caminho da cama. Chegou na área,
  // a do objeto sobe e as outras caem (dormindo, no ritmo de sono).
  const chegada = restore ? (state.cuidadoComecaEm ?? fromMs) : fromMs;
  const segmentos: Array<{ horas: number; cuidando: boolean }> = [];
  if (chegada > fromMs) {
    segmentos.push({
      horas: (Math.min(chegada, toMs) - fromMs) / REAL_MS_PER_GHOST_HOUR,
      cuidando: false,
    });
  }
  if (toMs > Math.max(chegada, fromMs)) {
    segmentos.push({
      horas: (toMs - Math.max(chegada, fromMs)) / REAL_MS_PER_GHOST_HOUR,
      cuidando: true,
    });
  }
  for (const segmento of segmentos) {
    if (segmento.horas <= 0) continue;
    const asleep = segmento.cuidando && state.activity === "dormindo";
    const decay = asleep ? DECAY_ASLEEP : DECAY_AWAKE;
    for (const key of NEED_KEYS) {
      if (segmento.cuidando && restore && restore.need === key) {
        state[key] = clampNeed(state[key] + restore.rate * segmento.horas);
      } else {
        state[key] = clampNeed(state[key] - decay[key] * segmento.horas);
      }
    }
  }
  updateDrives(state, ghostHours);
  // Felicidade: o efeito do feedback desbota com o tempo e ela volta
  // devagar para perto do meio — elogio de ontem anima hoje, mas não
  // vira euforia eterna; crítica também passa.
  state.felicidade = clampNeed(
    state.felicidade + (60 - state.felicidade) * 0.025 * ghostHours,
  );
}

// ---------------------------------------------------------------------------
// Motores internos: curiosidade, identidade, criação e aconchego. Crescem com
// o tempo (vontade acumulando) e caem quando ele vive aquilo. Fora de uma
// necessidade realmente urgente, é isso — junto com projeto aberto, horário,
// lugar, objetos e tédio do repetido — que decide a próxima atividade.
// ---------------------------------------------------------------------------

/**
 * Atalho de teste pedido pela Rafa nesta run: deixa o Fantasminha dentro
 * da Capela Abandonada, com O Bode, A Senhora e A Criança já incorporados
 * ao cenário, para ela ver como ficaram. Não muda regra do jogo: numa
 * Nova alma, a Capela volta a exigir descoberta e permissão e os
 * familiares só aparecem nos dias deles.
 */
export async function prepararTesteCapela(
  ctx: Ctx,
  now: number,
): Promise<CommandGoResult> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, aviso: "Fantasminha ainda não acordou para esta vida.", entered: false, jaEsta: false, podeIr: false };
  }
  await db
    .update(schema.scenes)
    .set({
      status: "liberado",
      discoveredAt: now,
      permissionGrantedAt: now,
      updatedAt: now,
    })
    .where(eq(schema.scenes.id, "capela"));
  for (const key of ["bode", "senhora", "crianca"] as const) {
    const def = npcDef(key);
    const [existente] = await db
      .select()
      .from(schema.ghostNpcs)
      .where(eq(schema.ghostNpcs.npcKey, key));
    if (existente) {
      await db
        .update(schema.ghostNpcs)
        .set({
          nome: def.nome,
          status: "conhecido",
          sceneId: def.sceneId,
          spot: def.spot,
          x: def.x,
          y: def.y,
          apareceuEm: existente.apareceuEm ?? now,
          updatedAt: now,
        })
        .where(eq(schema.ghostNpcs.id, existente.id));
    } else {
      await db.insert(schema.ghostNpcs).values({
        npcKey: def.key,
        nome: def.nome,
        capitulo: state.capitulo,
        status: "conhecido",
        sceneId: def.sceneId,
        spot: def.spot,
        x: def.x,
        y: def.y,
        pergunta: null,
        pista: null,
        dialogoJson: null,
        apareceuEm: now,
        interagiuEm: null,
        ghostDay: null,
        ghostClock: null,
        encontros: 0,
        ultimoEncontroDia: null,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  // Encontros já abertos na aba Familiares: cada um dos três com pelo
  // menos um diálogo com dica registrado, como se ele já tivesse
  // conversado com todos. Os dias são os mais recentes ainda livres,
  // para o atalho não passar do limite de dicas de nenhum dia.
  const clock = ghostClockOf(state.bornAt, now);
  const data = await loadProgressionData(ctx);
  const diasOcupados = new Set(data.encounters.map((e) => e.ghostDay));
  const diasLivres: number[] = [];
  for (let dia = clock.day; dia >= 1 && diasLivres.length < 3; dia--) {
    if (!diasOcupados.has(dia)) diasLivres.push(dia);
  }
  diasLivres.sort((a, b) => a - b);
  const pistasUsadas = new Set(
    data.encounters.map((e) => e.pista).filter((p): p is string => p != null),
  );
  const perguntasAgora = perguntasProgresso(state, data);
  for (const [indice, key] of (["bode", "senhora", "crianca"] as const).entries()) {
    if (data.encounters.some((e) => e.npcKey === key)) continue;
    const dia = diasLivres[indice];
    if (dia == null) continue;
    const def = npcDef(key);
    const candidatas = perguntasAgora.filter((p) => p.etapa < 3);
    const pergunta =
      key === "crianca"
        ? "idade"
        : candidatas.length > 0
          ? (candidatas.sort((a, b) => a.pistas - b.pistas)[0] as (typeof candidatas)[number]).key
          : "nome";
    // Regra base: a dica do teste também só sai entre as que combinam
    // com a verdade única e com as dicas já recebidas.
    const pista =
      key === "crianca" ? CRIANCA_PISTA : escolherPista(state, pergunta, pistasUsadas);
    pistasUsadas.add(pista);
    const dialogo = def.dialogo(pista).map((linha) => ({
      quem: linha.quem === "Fantasminha" && state.nome ? state.nome : linha.quem,
      texto: genderize(linha.texto, state.genero, state.guardiaoTitulo),
    }));
    const encontroAt = state.bornAt + (dia - 1) * REAL_MS_PER_GHOST_DAY + 12 * REAL_MS_PER_GHOST_HOUR;
    await db.insert(schema.ghostNpcEncounters).values({
      npcKey: key,
      ghostDay: dia,
      ghostClock: "12:00",
      pergunta,
      pista,
      dialogoJson: JSON.stringify(dialogo),
      createdAt: Math.min(encontroAt, now),
    }).onConflictDoNothing();
    await db
      .update(schema.ghostNpcs)
      .set({
        status: "conhecido",
        pergunta,
        pista,
        dialogoJson: JSON.stringify(dialogo),
        interagiuEm: Math.min(encontroAt, now),
        ghostDay: dia,
        ghostClock: "12:00",
        encontros: 1,
        ultimoEncontroDia: dia,
        updatedAt: now,
      })
      .where(eq(schema.ghostNpcs.npcKey, key));
  }
  // Travado lá dentro até a Rafa mandar o jogo voltar ao normal.
  state.testeTravadoCapela = 1;
  await db
    .update(schema.ghostState)
    .set({ testeTravadoCapela: 1 })
    .where(eq(schema.ghostState.id, 1));
  return commandGoToPlace(ctx, "capela", now);
}

/** Fim do modo de teste: ele volta a viver a rotina normal. */
export async function destravarTesteCapela(ctx: Ctx): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state?.testeTravadoCapela) return false;
  await db
    .update(schema.ghostState)
    .set({ testeTravadoCapela: 0 })
    .where(eq(schema.ghostState.id, 1));
  return true;
}

export interface DescobrirObjetoTesteResult {
  ok: boolean;
  aviso: string | null;
  kind: string | null;
  label: string | null;
}

/**
 * Teste pedido pela Rafa (25/12/2026): um item NOVO entra na Coleção
 * da run atual, descoberto agora, para ela validar a regra do fundo
 * verde — item novo nasce verde na Coleção e volta ao roxo quando
 * ela visualiza. Segue o caminho de verdade do achado: a dica de um
 * familiar de OUTRO lugar fica registrada (mesmo formato das dicas
 * das conversas), a descoberta do objeto é registrada com o texto
 * dele e a linha da função desta vida, e o objeto nasce no chão, no
 * spot dele. A linha nova do objeto nasce depois do marcador de
 * leitura da aba Objetos, então a célula entra marcada como nova.
 * Um objeto por chamada; sem objeto por descobrir nesta run (ou com
 * a vida encerrada), nada muda. A sineta de ouro fica fora: ela tem
 * o caminho próprio dela, o mais difícil do mundinho.
 */
export async function descobrirObjetoNovoParaTeste(
  ctx: Ctx,
  now: number,
): Promise<DescobrirObjetoTesteResult> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, aviso: "Fantasminha ainda não acordou para esta vida.", kind: null, label: null };
  }
  if (state.desmaiadoEm != null) {
    return { ok: false, aviso: "Ele desmaiou nesta vida — item novo só numa Nova alma.", kind: null, label: null };
  }
  const objectRows = await db.select().from(schema.worldObjects);
  const discoveryRows = await db.select().from(schema.ghostDiscoveries);
  const sceneRows = await db.select().from(schema.scenes);
  const encontrados = new Set(objectRows.map((o) => o.kind));
  const descobertas = new Set(discoveryRows.map((d) => d.discoveryKey));
  const alvo = OBJECT_HINT_TARGETS.find((t) => {
    if (t.kind === "sininho" || encontrados.has(t.kind)) return false;
    const def = DISCOVERY_POOL.find((d) => d.objectKind === t.kind);
    if (!def || descobertas.has(def.key)) return false;
    const cena = sceneRows.find((s) => s.id === def.sceneId);
    return cena?.status === "liberado";
  });
  if (!alvo) {
    return { ok: false, aviso: "Não sobrou objeto por descobrir nesta run para o teste.", kind: null, label: null };
  }
  const def = DISCOVERY_POOL.find((d) => d.objectKind === alvo.kind) as DiscoveryDef;
  const clock = ghostClockOf(state.bornAt, now);
  // A dica, no mesmo formato das que os familiares dão em conversa:
  // quem contou mora em OUTRO lugar que não o do objeto.
  if (!descobertas.has(dicaObjetoKey(alvo.kind))) {
    const npcsAqui = await db.select().from(schema.ghostNpcs);
    const presentes = new Set(
      npcsAqui.filter((n) => n.apareceuEm != null).map((n) => n.npcKey),
    );
    const contador =
      NPC_DEFS.find((n) => n.sceneId !== def.sceneId && presentes.has(n.key)) ??
      NPC_DEFS.find((n) => n.sceneId !== def.sceneId);
    const quem = contador?.nome ?? "Um familiar";
    await db
      .insert(schema.ghostDiscoveries)
      .values({
        discoveryKey: dicaObjetoKey(alvo.kind),
        sceneId: def.sceneId,
        title: `Dica de objeto: ${alvo.label.toLowerCase()}`,
        detail: `${quem} contou onde está: ${alvo.label.toLowerCase()}, ${alvo.spot}, em ${sceneDef(def.sceneId).nome}. “Ah, e tem uma ${alvo.label.toLowerCase()} em ${sceneDef(def.sceneId).nome}, ${alvo.spot}, esperando por você.”`,
        spot: alvo.spot,
        ghostDay: clock.day,
        createdAt: now,
      })
      .onConflictDoNothing();
  }
  // A descoberta do objeto, com o texto dele (mesmas transformações
  // do achado de verdade) e a linha da função desta vida.
  const titulo = genderize(
    nameize(registroComNome(def.title, state.nome, state.genero), state),
    state.genero,
    state.guardiaoTitulo,
  );
  let detalhe = genderize(
    nameize(registroComNome(def.detail, state.nome, state.genero), state),
    state.genero,
    state.guardiaoTitulo,
  );
  const funcao = funcaoDoObjeto(state, alvo.kind);
  detalhe +=
    funcao === "lembranca"
      ? ` ${lembrancaDoObjeto(state, alvo.kind) ?? ""}`
      : funcao === "historia"
        ? " Isso ajudou a criar uma história nova no Livro do Fantasma."
        : ` ${pensamentoDoObjeto(alvo.kind, alvo.label)}`;
  await db
    .insert(schema.ghostDiscoveries)
    .values({
      discoveryKey: def.key,
      sceneId: def.sceneId,
      title: titulo,
      detail: detalhe,
      spot: def.spot,
      ghostDay: clock.day,
      createdAt: now,
    })
    .onConflictDoNothing();
  // O objeto nasce no chão, no spot dele: a linha nova é o que a
  // Coleção lê como descoberto — e como NOVO (fundo verde).
  await db.insert(schema.worldObjects).values({
    kind: alvo.kind,
    label: objectLabelFor(alvo.kind, state, alvo.label),
    state: "no_chao",
    carrySlot: null,
    sceneId: def.sceneId,
    spot: def.spot,
    x: def.x,
    y: def.y,
    provisionId: null,
    createdAt: now,
    updatedAt: now,
  });
  await addEventAt(
    ctx,
    state,
    "descoberta",
    `Seguindo a dica que recebeu, ${state.nome ?? "Fantasminha"} foi até ${def.spot}, em ${sceneDef(def.sceneId).nome}, e achou: ${def.title.toLowerCase()}. ${detalhe}`,
    now,
  );
  return { ok: true, aviso: null, kind: alvo.kind, label: alvo.label };
}

export interface HabilitarTudoResult {
  ok: boolean;
  aviso: string | null;
  lugaresLiberados: number;
  familiaresHabilitados: number;
  encontrosCriados: number;
  familiaresComDuasOuMais: number;
}

/**
 * Pedido da Rafa (24/12/2026, repetido em 25/12/2026 — "coloca todos
 * os nossos NPCs nessa run com 2 diálogos de cada pra esse
 * fantasminha, quero ver eles"): habilitar no Fantasminha ATUAL todos os
 * lugares e NPCs já criados — os 11 cenários e os 25 familiares
 * aprovados por ela —, cada familiar com pelo menos 2 interações com
 * ele. Vale só para esta run: a marca `todosLiberadosTeste` fica no
 * estado desta vida e desliga a cascata de liberação (1 lugar novo
 * por dia, 1 NPC novo por dia) nas filas de visibilidade e conversa;
 * numa Nova alma a linha nasce zerada e as regras de descoberta
 * voltam. Nenhum NPC novo é criado aqui: só entram os que já existem
 * em NPC_DEFS, aprovados por ela.
 *
 * Lugares: toda linha de cenário vira "liberado" (a Praia, que estava
 * com pedido pendente, entra concedida; Rua, Rio, Cais e Cidade, ainda
 * não descobertos, entram descobertos e liberados) e a entrada da
 * Caverna fica livre (Navy). Familiares: todos incorporados aos
 * cenários como moradores conhecidos. Interações: quem tem menos de
 * 2 encontros gravados ganha os que faltam, em dias distintos já
 * vividos desta run (o índice único é dia + familiar), montados com a
 * mesma máquina de diálogo das conversas de verdade — primeira
 * conversa com dica coerente com a verdade única (escolherPista sobre
 * o campo com menos dicas), coringas sem dica como sempre (Feiticeiro
 * ameaça, Galo/Galinha fazem pó pó, Zé Névoa coaxa), Criança com a
 * frase fixa dela, Árvore Bendita com aviso de amizade, Mestre com
 * as boas-vindas dele quando é a primeira conversa, e conversa de
 * retorno sem dica (dialogoSemPista) na segunda — que é um desfecho
 * normal do rodízio (30–50% das conversas não rendem dica).
 */
export async function habilitarTodosLugaresENpcs(
  ctx: Ctx,
  now: number,
): Promise<HabilitarTudoResult> {
  const db = ctx.db<typeof schema>();
  const vazio: HabilitarTudoResult = {
    ok: false,
    aviso: null,
    lugaresLiberados: 0,
    familiaresHabilitados: 0,
    encontrosCriados: 0,
    familiaresComDuasOuMais: 0,
  };
  const [state] = await db
    .select()
    .from(schema.ghostState)
    .where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ...vazio, aviso: "Fantasminha ainda não acordou para esta vida." };
  }
  if (state.finalEstado || state.desmaiadoEm) {
    return {
      ...vazio,
      aviso: "Esta vida já terminou — numa Nova alma ele volta a descobrir tudo no ritmo dele.",
    };
  }
  const hoje = ghostClockOf(state.bornAt, now).day;

  // 1) A marca desta run + a entrada da Caverna livre (a Navy já o
  // conhece; sem isso os moradores de lá dentro não conversam).
  state.todosLiberadosTeste = 1;
  await db
    .update(schema.ghostState)
    .set({
      todosLiberadosTeste: 1,
      ...(state.navyLiberado
        ? {}
        : { navyLiberado: 1, navyLiberadoEm: now }),
      wantsToVisitSceneId: null,
    })
    .where(eq(schema.ghostState.id, 1));
  state.wantsToVisitSceneId = null;
  if (!state.navyLiberado) {
    state.navyLiberado = 1;
    state.navyLiberadoEm = now;
  }

  // 2) Todos os lugares liberados nesta run.
  const { sceneRows } = await ensureScenesAndObjects(ctx, state, now);
  let lugaresLiberados = 0;
  for (const def of SCENE_DEFS) {
    const row = sceneRows.find((s) => s.id === def.id);
    if (!row) continue;
    if (row.status !== "liberado") {
      await db
        .update(schema.scenes)
        .set({
          status: "liberado",
          discoveredAt: row.discoveredAt ?? now,
          permissionGrantedAt:
            row.permissionGrantedAt ?? (def.desbloqueadoPadrao ? null : now),
          updatedAt: now,
        })
        .where(eq(schema.scenes.id, def.id));
    }
    lugaresLiberados += 1;
  }

  // 3) Todos os familiares incorporados aos cenários deles.
  await ensureMoradores(
    ctx,
    state,
    now,
    NPC_DEFS.map((d) => d.key),
  );

  // 4) Pelo menos 2 interações por familiar, com a máquina de
  // diálogo de verdade, em dias distintos já vividos. A FORMA da
  // conversa acompanha a cronologia: encontro em dia anterior ao
  // primeiro que ele já teve usa a forma de primeira conversa (sem
  // dica, para não duplicar a apresentação com dica), em dia
  // posterior usa a forma de retorno, e quem não tinha nenhum ganha
  // primeira conversa (com dica) seguida de retorno (sem dica) nos
  // dias mais recentes já vividos, em ordem crescente — nada de
  // "oi de novo" datado antes do "prazer em conhecer".
  type FormaEncontro = "primeira" | "retorno" | "antes";
  const montarDias = (
    existentesOrdenados: EncounterRow[],
  ): Array<{ dia: number; forma: FormaEncontro }> => {
    const faltam = Math.max(0, 2 - existentesOrdenados.length);
    if (faltam === 0) return [];
    const usados = new Set(existentesOrdenados.map((e) => e.ghostDay));
    if (existentesOrdenados.length === 0) {
      const passados: number[] = [];
      for (let d = 1; d < hoje; d++) passados.push(d);
      const escolhidos = passados.slice(-faltam);
      if (escolhidos.length < faltam && !usados.has(hoje)) escolhidos.push(hoje);
      return escolhidos
        .sort((a, b) => a - b)
        .map((dia, i) => ({ dia, forma: i === 0 ? "primeira" : "retorno" }));
    }
    const primeiroDia = (existentesOrdenados[0] as EncounterRow).ghostDay;
    const ultimoDia = (existentesOrdenados.at(-1) as EncounterRow).ghostDay;
    const depois: number[] = [];
    for (let d = ultimoDia + 1; d <= hoje; d++) if (!usados.has(d)) depois.push(d);
    const antes: number[] = [];
    for (let d = primeiroDia - 1; d >= 1; d--) if (!usados.has(d)) antes.push(d);
    const planos: Array<{ dia: number; forma: FormaEncontro }> = [];
    for (const dia of depois) {
      if (planos.length >= faltam) break;
      planos.push({ dia, forma: "retorno" });
    }
    for (const dia of antes) {
      if (planos.length >= faltam) break;
      planos.push({ dia, forma: "antes" });
    }
    return planos.sort((a, b) => a.dia - b.dia);
  };
  const dialogoBoasVindasMestre = [
    { quem: "O Mestre", texto: "Seja bem vindo a minha casa." },
    { quem: "Fantasminha", texto: "Oi... você mora aqui? Eu acordei sem saber nem quem eu sou." },
    { quem: "O Mestre", texto: "Chame-me Mestre — todo mundo chama, e eu finjo que não gosto. Sossegue esse coraçãozinho morto: perder a memória é o passatempo predileto dos mortos. A casa é sua, meu caro; a poltrona é minha, o chapéu é meu, e o resto a gente negocia." },
    { quem: "Fantasminha", texto: "Tá. Obrigado por deixar eu ficar, eu acho." },
    { quem: "O Mestre", texto: "Fique à vontade. E vá viver um pouco, que morto parado cria musgo — quando precisar de lição, eu lhe espero aqui na poltrona. Não espalhe." },
  ];
  let encontrosCriados = 0;
  let familiaresComDuasOuMais = 0;
  for (const [indice, def] of NPC_DEFS.entries()) {
    const dataAtual = await loadProgressionData(ctx);
    const pistasUsadas = new Set(
      dataAtual.encounters
        .map((e) => e.pista)
        .filter((p): p is string => p != null),
    );
    const existentes = dataAtual.encounters
      .filter((e) => e.npcKey === def.key)
      .sort((a, b) => a.ghostDay - b.ghostDay || a.createdAt - b.createdAt);
    const planos = montarDias(existentes);
    let inseridosNeste = 0;
    for (const [rodada, plano] of planos.entries()) {
      const { dia, forma } = plano;
      const totalAntes =
        existentes.filter((e) => e.ghostDay < dia).length + inseridosNeste;
      const primeiraVez = forma === "primeira";
      let pergunta: PerguntaKey | null = null;
      let pista: string | null = null;
      let dialogoBruto: Array<{ quem: string; texto: string }>;
      if (def.key === "mestre" && primeiraVez) {
        dialogoBruto = dialogoBoasVindasMestre;
      } else if (def.key === "galo" || def.key === "galinha") {
        dialogoBruto = dialogoGaloGalinha(def.key, totalAntes);
      } else if (def.key === "sapo") {
        dialogoBruto = dialogoZeNevia(totalAntes);
      } else if (def.key === "feiticeiro") {
        dialogoBruto = dialogoFeiticeiro(totalAntes, false);
      } else if (def.key === "crianca") {
        pergunta = "idade";
        pista = CRIANCA_PISTA;
        dialogoBruto = forma === "retorno"
          ? [
              { quem: "A Criança", texto: CRIANCA_PISTA },
              { quem: "Fantasminha", texto: "Você sempre fala isso... e eu sempre fico pensando. Um dia eu lembro." },
            ]
          : def.dialogo(CRIANCA_PISTA);
      } else if (def.key === "arvore") {
        pista = dicaAmizadeArvore(pistasUsadas);
        pistasUsadas.add(pista);
        dialogoBruto = forma === "retorno"
          ? [
              { quem: "Fantasminha", texto: "Oi de novo. Entrei embaixo e esquentou de repente, que nem da outra vez." },
              { quem: "Árvore Bendita", texto: `Senta, que a sombra esquenta. Escuta: ${pista}.` },
              { quem: "Fantasminha", texto: "Guardei. Obrigado pelo morno — e por me avisar." },
            ]
          : def.dialogo(pista);
      } else if (forma === "retorno") {
        // Segunda interação: conversa de retorno sem dica — desfecho
        // comum do rodízio de verdade (a chance de dica não é 100%).
        dialogoBruto = dialogoSemPista(def, true);
      } else if (forma === "antes") {
        // Encontro completando um dia anterior ao primeiro que ele
        // já teve: forma de primeira conversa, mas sem dica — a
        // apresentação com dica daquele familiar já existe no
        // histórico e não se duplica.
        dialogoBruto = dialogoSemPista(def, false);
      } else {
        const candidatas = perguntasProgresso(state, dataAtual).filter(
          (p) => p.etapa < 3,
        );
        if (candidatas.length === 0) {
          dialogoBruto = dialogoSemPista(def, false);
        } else {
          const menorPistas = Math.min(...candidatas.map((p) => p.pistas));
          pergunta = (
            candidatas.find((p) => p.pistas === menorPistas) as (typeof candidatas)[number]
          ).key;
          pista = escolherPista(state, pergunta, pistasUsadas);
          pistasUsadas.add(pista);
          dialogoBruto =
            def.key === "calmo"
              ? dialogoQuiterio(pista, fantasmaBarulhento(state), false)
              : def.dialogo(pista);
        }
      }
      const dialogo = dialogoBruto.map((linha) => ({
        quem: linha.quem === "Fantasminha" && state.nome ? state.nome : linha.quem,
        texto: genderize(
          linha.texto.replaceAll(
            "{tratamento}",
            `${state.genero === "feminino" ? "Dona" : "Seu"} ${state.nome ?? "Fantasminha"}`,
          ),
          state.genero,
          state.guardiaoTitulo,
        ),
      }));
      const horaBase = 9 + ((indice * 2 + rodada * 5) % 9);
      const instante =
        state.bornAt +
        (dia - 1) * REAL_MS_PER_GHOST_DAY +
        horaBase * REAL_MS_PER_GHOST_HOUR +
        (indice % 4) * ghostMinutesToRealMs(15);
      const encontroAt = Math.min(instante, now - 60_000);
      const relogio = ghostClockOf(state.bornAt, encontroAt);
      const [inserido] = await db
        .insert(schema.ghostNpcEncounters)
        .values({
          npcKey: def.key,
          ghostDay: relogio.day,
          ghostClock: relogio.clock,
          pergunta,
          pista,
          dialogoJson: JSON.stringify(dialogo),
          createdAt: encontroAt,
        })
        .onConflictDoNothing()
        .returning({ id: schema.ghostNpcEncounters.id });
      if (inserido) {
        encontrosCriados += 1;
        inseridosNeste += 1;
      }
    }
    // A linha do familiar reflete o histórico real de encontros dele:
    // contagem, último encontro e a conversa mais recente.
    const encontrosNpc = await db
      .select()
      .from(schema.ghostNpcEncounters)
      .where(eq(schema.ghostNpcEncounters.npcKey, def.key))
      .orderBy(
        asc(schema.ghostNpcEncounters.ghostDay),
        asc(schema.ghostNpcEncounters.createdAt),
      );
    const primeiro = encontrosNpc[0];
    const ultimo = encontrosNpc.at(-1);
    if (primeiro && ultimo) {
      if (encontrosNpc.length >= 2) familiaresComDuasOuMais += 1;
      const [npcRow] = await db
        .select()
        .from(schema.ghostNpcs)
        .where(eq(schema.ghostNpcs.npcKey, def.key));
      await db
        .update(schema.ghostNpcs)
        .set({
          status: "conhecido",
          pergunta: ultimo.pergunta,
          pista: ultimo.pista,
          dialogoJson: ultimo.dialogoJson,
          interagiuEm: ultimo.createdAt,
          ghostDay: ultimo.ghostDay,
          ghostClock: ultimo.ghostClock,
          encontros: encontrosNpc.length,
          ultimoEncontroDia: ultimo.ghostDay,
          apareceuEm:
            npcRow && npcRow.apareceuEm != null && npcRow.apareceuEm <= primeiro.createdAt
              ? npcRow.apareceuEm
              : primeiro.createdAt,
          updatedAt: now,
        })
        .where(eq(schema.ghostNpcs.npcKey, def.key));
    }
  }
  return {
    ok: true,
    aviso:
      familiaresComDuasOuMais >= NPC_DEFS.length
        ? null
        : "Algum familiar ficou com menos de 2 interações porque esta vida ainda tem poucos dias vividos para dias distintos de conversa.",
    lugaresLiberados,
    familiaresHabilitados: NPC_DEFS.length,
    encontrosCriados,
    familiaresComDuasOuMais,
  };
}

export type DriveKey = "curiosidade" | "identidade" | "criacao" | "aconchego";
export const DRIVE_KEYS: DriveKey[] = ["curiosidade", "identidade", "criacao", "aconchego"];

export const DRIVE_LABEL: Record<DriveKey, string> = {
  curiosidade: "Curiosidade",
  identidade: "Identidade",
  criacao: "Criação",
  aconchego: "Aconchego",
};

const DRIVE_FIELD = {
  curiosidade: "impulsoCuriosidade",
  identidade: "impulsoIdentidade",
  criacao: "impulsoCriacao",
  aconchego: "impulsoAconchego",
} as const;

export function drivesOf(state: StateRow): Record<DriveKey, number> {
  return {
    curiosidade: state.impulsoCuriosidade,
    identidade: state.impulsoIdentidade,
    criacao: state.impulsoCriacao,
    aconchego: state.impulsoAconchego,
  };
}

export function bumpDrive(state: StateRow, key: DriveKey, delta: number) {
  const field = DRIVE_FIELD[key];
  state[field] = clampNeed(state[field] + delta);
}

export function topDrive(state: StateRow): DriveKey {
  const drives = drivesOf(state);
  return DRIVE_KEYS.reduce((a, b) => (drives[a] >= drives[b] ? a : b));
}

// Variação líquida de cada impulso por hora dele, conforme o que ele está
// fazendo: viver a vontade a satisfaz; o resto do tempo ela acumula.
// Identidade é o impulso mais forte (diretriz das perguntas de quem ele era): ela
// acumula mais rápido que as outras em tudo que ele faz — comendo, vagando
// e até inventando história, a pergunta "quem eu sou?" volta — e sossega
// mais devagar quando ele para para pensar nela.
const DRIVE_RATES: Record<Activity, Record<DriveKey, number>> = {
  dormindo: { curiosidade: 3.5, identidade: 4.5, criacao: 3, aconchego: -6 },
  comendo: { curiosidade: 7, identidade: 8, criacao: 7, aconchego: 2 },
  banheiro: { curiosidade: 7, identidade: 8, criacao: 7, aconchego: 5 },
  banho: { curiosidade: 6, identidade: 7, criacao: 7, aconchego: -1 },
  lazer: { curiosidade: -2, identidade: 6.5, criacao: -9, aconchego: -4 },
  vagando: { curiosidade: -9, identidade: 6.5, criacao: 4, aconchego: 4 },
  // Pensando, ele também inventa histórias na cabeça: criação sossega um pouco.
  pensando: { curiosidade: 5, identidade: -6.5, criacao: -3, aconchego: -2 },
};

export function updateDrives(state: StateRow, ghostHours: number) {
  if (ghostHours <= 0) return;
  const rates = DRIVE_RATES[state.activity];
  for (const key of DRIVE_KEYS) bumpDrive(state, key, rates[key] * ghostHours);
  // As perguntas de quem ele era nunca somem de vez: se o impulso de identidade
  // cai demais, a pergunta volta sozinha, devagar, até ele olhar
  // para ela de novo. É o maior foco dele — sem virar obsessão que
  // impeça viver o resto.
  if (state.impulsoIdentidade < 55) {
    bumpDrive(state, "identidade", 3.5 * ghostHours);
  }
}

const ACTIVITY_LIST: Activity[] = [
  "dormindo",
  "comendo",
  "banheiro",
  "banho",
  "lazer",
  "vagando",
  "pensando",
];

export function recentActivities(state: StateRow): Activity[] {
  try {
    const parsed = JSON.parse(state.atividadesRecentesJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((a): a is Activity =>
      ACTIVITY_LIST.includes(a as Activity),
    );
  } catch {
    return [];
  }
}

export function pushRecentActivity(state: StateRow, activity: Activity) {
  const recent = [...recentActivities(state), activity].slice(-8);
  state.atividadesRecentesJson = JSON.stringify(recent);
}

export type ProjectKind = "exploracao" | "criacao" | "identidade" | "aconchego" | "cuidado";
export type ProjectRow = typeof schema.ghostProjects.$inferSelect;
export type DiscoveryRow = typeof schema.ghostDiscoveries.$inferSelect;

const PROJECT_DRIVE: Record<ProjectKind, DriveKey> = {
  exploracao: "curiosidade",
  criacao: "criacao",
  identidade: "identidade",
  aconchego: "aconchego",
  cuidado: "aconchego",
};

const PROJECT_ACTIVITIES: Record<ProjectKind, Activity[]> = {
  exploracao: ["vagando"],
  criacao: ["lazer"],
  identidade: ["pensando"],
  aconchego: ["lazer", "dormindo"],
  cuidado: ["vagando", "lazer"],
};

// ---------------------------------------------------------------------------
// Aprendizado com o feedback da Guardiã: afinidades por atividade, história,
// objeto, lugar, projeto e tema. Reações (🖤👍🤣 positivas, 👎 negativa,
// 😭 e 👻 neutras) e elogios/críticas no Mortuário mexem na felicidade dele
// e acumulam afinidade: positivo encoraja continuar/repetir, negativo
// desencoraja e ele tende a outra coisa. Gradual de propósito — um feedback
// só não vira a identidade dele do avesso; vários na mesma direção pesam
// mais, e o efeito desbota com o tempo. Feedback influencia, nunca comanda:
// necessidade urgente e limites físicos continuam valendo.
// ---------------------------------------------------------------------------

export type AffinityTargetType =
  | "atividade"
  | "historia"
  | "objeto"
  | "cena"
  | "projeto"
  | "projeto_tipo"
  | "tema";

export interface FeedbackTarget {
  type: AffinityTargetType;
  key: string;
  /** Peso relativo deste alvo no feedback (1 = alvo principal). */
  weight: number;
}

/** Mapa "tipo:chave" -> score de afinidade (positivo encoraja). */
export type AffinityMap = Map<string, number>;

export const affinityKey = (type: AffinityTargetType, key: string): string =>
  `${type}:${key}`;

export function affinityOf(
  affinities: AffinityMap | undefined,
  type: AffinityTargetType,
  key: string,
): number {
  return affinities?.get(affinityKey(type, key)) ?? 0;
}

const clampAffinity = (v: number) => Math.min(45, Math.max(-45, v));

export interface Decision {
  activity: Activity;
  /** Impulso que puxou a escolha (null quando foi urgência de necessidade). */
  drive: DriveKey | null;
  urgent: NeedKey | null;
  /** Iniciativa de motivado: ele escolheu começar/continuar algo por vontade. */
  initiative: boolean;
  reason: string | null;
}

const DRIVE_REASON: Record<DriveKey, string[]> = {
  curiosidade: [
    "Tô curioso. Tem coisa aqui que eu ainda não olhei direito. Vou olhar agora.",
    "Tô curioso hoje. Curioso de verdade, daqueles que não sossegam. Vou fuçar por aí.",
  ],
  identidade: [
    "Quem eu sou? A pergunta voltou. Vou pensar nisso com calma, até sair alguma coisa.",
    "Quero me conhecer um pouco mais hoje. Bora.",
    "Quem eu era quando vivi, de novo na minha cabeça. Vou pensar num pedaço disso. Sozinho, do meu jeito.",
    "Hoje eu junto pista. Nome, idade, gênero, como eu morri — uma dessas eu chego mais perto. Nem que seja um passo.",
  ],
  criacao: [
    "Cabeça cheia de história. Preciso inventar alguma coisa. Agora.",
    "Tô com vontade de inventar alguma coisa. E terminar, tá?",
  ],
  aconchego: [
    "Quero aconchego agora. Canto macio e nada pra resolver.",
    "Hoje eu quero meu canto. Descansar também é plano, e eu cumpro plano.",
  ],
};

// Quando o feedback da Guardiã encorajou justamente o que ele escolheu,
// às vezes isso passa pela cabeça dele — simples, variado, sem bordão.
const ENCOURAGED_REASON = [
  "A Guardiã gostou quando eu fiz isso. Gostou mesmo. Vou de novo, vai.",
  "Isso aqui a Guardiã aprovou uma vez. Lembrei agora. Bora repetir.",
  "Hmm, a Guardiã curtiu isso da outra vez. Eu também curti. Continuando.",
  "A Guardiã reagiu bem a isso. Fiquei com vontade de fazer mais.",
];

/**
 * A próxima decisão dele. Necessidade só interrompe quando realmente baixa;
 * fora isso, quem manda é a vontade: impulsos, projeto aberto, horário,
 * personalidade (só os 3 adjetivos desta vida — sem base fixa por baixo
 * deles), o tédio do repetido e o
 * que ele aprendeu com o feedback da Guardiã (afinidades + felicidade).
 */
export function chooseNext(
  state: StateRow,
  at: number,
  opts: {
    project?: Pick<ProjectRow, "kind" | "title" | "projectKey"> | null;
    sceneId?: string;
    affinities?: AffinityMap;
    /** Atividades fora desta decisão (ex.: "Pular o sono?" acorda de
     * verdade — ele não volta a dormir na mesma decisão). */
    excluir?: Activity[];
  } = {},
): Decision {
  const { hour } = ghostClockOf(state.bornAt, at);
  const night = hour >= 22 || hour < 6;
  const excluir = new Set(opts.excluir ?? []);
  // Dependente (Rafa, 23/12/2026): ele NUNCA decide cuidar de
  // necessidade sozinho. A 20% ele trava — fica parado, sem conseguir
  // fazer mais nada, até a Guardiã mandar cuidar pelo popup.
  const critica = NEED_KEYS.find((key) => state[key] <= NEED_LIMIT[key]);
  if (critica) {
    return {
      activity: "pensando",
      drive: null,
      urgent: critica,
      initiative: false,
      reason: "Preciso me cuidar! Não consigo fazer mais nada agora!",
    };
  }

  const drives = drivesOf(state);
  const recent = recentActivities(state);
  const project = opts.project ?? null;
  const aff = (type: AffinityTargetType, key: string) =>
    Math.min(30, Math.max(-30, affinityOf(opts.affinities, type, key)));
  // Felicidade: contente, ele tem mais vontade de viver coisas; murcho,
  // tende ao canto e a pensar. Empurrão, nunca comando.
  const mood = (state.felicidade - 60) / 40; // -1.5..1


  // Cuidar de necessidade não é decisão dele: só comando da Guardiã.
  const scores: Record<Activity, number> = {
    dormindo: -Infinity,
    comendo: -Infinity,
    banheiro: -Infinity,
    banho: -Infinity,
    lazer: -Infinity,
    vagando:
      drives.curiosidade * 0.92 +
      // Explorar é um dos jeitos de descobrir quem ele é: objetos,
      // lugares e inscrições viram pista das perguntas de quem ele era.
      drives.identidade * 0.3 +
      (night || hour < 9 ? 8 : 0) +
      4 +
      mood * 5,
    pensando:
      // O maior foco dele puxa mais forte que qualquer outro impulso —
      // sem atropelar necessidade urgente nem virar monotonia (o tédio
      // do repetido continua valendo logo abaixo).
      drives.identidade * 1.08 +
      drives.aconchego * 0.16 +
      drives.criacao * 0.14 +
      (night ? 6 : 0) -
      mood * 3,
  };

  // Efeitos das barrinhas baixas na vontade dele (antes do limite):
  // cada necessidade incomodando empurra para resolver e freia o que
  // ela atrapalha. É o sentido real das barrinhas, sem punição.
  const incomoda = (key: NeedKey) => Math.max(0, 45 - state[key]);
  if (incomoda("fome") > 0) {
    // Irritado e disperso: passear, pensar e inventar rendem mal.
    scores.vagando -= incomoda("fome") * 0.8;
    scores.pensando -= incomoda("fome") * 0.9;
    scores.lazer -= incomoda("fome") * 0.55;
    scores.comendo += incomoda("fome") * 0.7;
  }
  if (incomoda("banheiro") > 0) {
    // Agoniado: nada prende a atenção dele até resolver.
    scores.vagando -= incomoda("banheiro") * 1.1;
    scores.pensando -= incomoda("banheiro") * 1.2;
    scores.lazer -= incomoda("banheiro") * 0.9;
    scores.banheiro += incomoda("banheiro") * 0.9;
  }
  if (incomoda("banho") > 0) {
    // Poeira grudenta: vergonha de aparecer assim pros familiares —
    // sair vagando (onde eles moram) perde a graça até o banho.
    scores.vagando -= incomoda("banho") * 1.0;
    scores.banho += incomoda("banho") * 0.8;
  }
  if (incomoda("lazer") > 0) {
    // Triste e entendiado: sem vontade de explorar nem de pensar fundo.
    scores.vagando -= incomoda("lazer") * 1.15;
    scores.pensando -= incomoda("lazer") * 0.5;
    scores.lazer += incomoda("lazer") * 0.6;
  }
  if (incomoda("sono") > 0) {
    // Cabeça pesando: tudo que pede atenção fica mais difícil.
    scores.pensando -= incomoda("sono") * 1.0;
    scores.vagando -= incomoda("sono") * 0.6;
    scores.lazer -= incomoda("sono") * 0.45;
    scores.dormindo += incomoda("sono") * 0.7;
  }

  for (const activity of excluir) scores[activity] = -Infinity;

  // O que a Guardiã encorajou/desencorajou pesa na escolha: atividade,
  // temas (histórias, explorar, identidade, humor) e o projeto aberto.
  // E a personalidade inicial (os 3 adjetivos da caixa) puxa as
  // decisões dele para o jeito dele desde o começo da vida.
  for (const activity of ACTIVITY_LIST) {
    if (scores[activity] > -Infinity) {
      scores[activity] += aff("atividade", activity) * 0.85 + adjetivoBoost(state, activity);
    }
  }
  if (scores.lazer > -Infinity) {
    scores.lazer += aff("tema", "historias") * 0.45 + aff("tema", "humor") * 0.25;
  }
  scores.vagando += aff("tema", "explorar") * 0.45;
  scores.pensando += aff("tema", "identidade") * 0.4;
  if (opts.sceneId) {
    // Lugar bem avaliado atrai ficar; mal avaliado, ele tende a sair daqui
    // vagando para outro canto (a troca de cenário decide depois).
    const sceneAff = aff("cena", opts.sceneId);
    scores.vagando += sceneAff >= 0 ? sceneAff * 0.2 : -sceneAff * 0.35;
    if (scores.lazer > -Infinity) scores.lazer += sceneAff * 0.25;
    scores.pensando += sceneAff * 0.2;
  }

  if (project) {
    const projectAff =
      aff("projeto", project.projectKey) + aff("projeto_tipo", project.kind) * 0.6;
    for (const activity of PROJECT_ACTIVITIES[project.kind]) {
      if (scores[activity] > -Infinity) {
        // Motivado persegue o projeto; feedback sobre ele encoraja ou freia.
        scores[activity] += 44 + Math.min(22, Math.max(-22, projectAff));
      }
    }
  }

  for (const activity of ACTIVITY_LIST) {
    if (scores[activity] === -Infinity) continue;
    // Anti-repetição/tédio: o que ele fez há pouco perde atratividade,
    // com peso maior quanto mais recente; o que não aparece há tempos ganha.
    // Atividade bem avaliada pela Guardiã enjoa mais devagar.
    let penalty = 0;
    recent.forEach((past, i) => {
      if (past === activity) penalty += (i + 1) * 4.5;
    });
    const encouraged = Math.max(0, aff("atividade", activity));
    scores[activity] -= penalty * (1 - Math.min(0.55, encouraged / 45));
    if (!recent.includes(activity)) scores[activity] += 15;
    // Motivado: iniciativa tem empurrão natural — explorar, criar e
    // pensar com propósito ganham do ficar parado.
    if (activity === "vagando" || activity === "lazer") scores[activity] += Math.random() * 8;
    if (activity === "pensando") scores[activity] += Math.random() * 5;
    scores[activity] += Math.random() * 17;
  }

  let best: Activity = "pensando";
  let bestScore = -Infinity;
  for (const activity of ACTIVITY_LIST) {
    if (scores[activity] > bestScore) {
      bestScore = scores[activity];
      best = activity;
    }
  }

  const driveFor: Partial<Record<Activity, DriveKey>> = {
    vagando: "curiosidade",
    pensando: "identidade",
    lazer: "criacao",
    dormindo: "aconchego",
  };
  const drive = driveFor[best] ?? null;
  const projectPulled =
    project != null && PROJECT_ACTIVITIES[project.kind].includes(best);
  const initiative =
    best === "vagando" || best === "lazer" || best === "pensando" || projectPulled;

  let reason: string | null = null;
  if (projectPulled && project) {
    reason = pick([
      `Meu projeto: ${project.title}. Retomo agora.`,
      `Lembrei do meu projeto: ${project.title}. Vou avançar um pedaço — e terminar um dia, tá?`,
      `Projeto meu não fica pela metade: ${project.title}. Bora.`,
    ]);
  } else if (aff("atividade", best) >= 12 && Math.random() < 0.45) {
    reason = pick(ENCOURAGED_REASON);
  } else if (drive && drives[drive] >= 48) {
    reason = pick(DRIVE_REASON[drive]);
  }
  return { activity: best, drive, urgent: null, initiative, reason };
}

// ---------------------------------------------------------------------------
// Aplicar o feedback: felicidade, impulso relacionado, afinidades e, com o
// tempo, Gostos/Desgostos/Descobrindo. Mapeamento das reações (regra da
// Rafa): 🖤 positivo forte, 👍 positivo, 🤣 positivo (o humor acertou),
// 👎 negativo; 😭 e 👻 são neutros para o aprendizado — as animações
// continuam (choro e dança de óculos), mas não elevam nem baixam
// felicidade/vontade de repetir, nem nas reações já feitas antes.
// ---------------------------------------------------------------------------

export const REACTION_FEEDBACK: Record<
  string,
  { sentimento: 1 | -1 | 0; forca: number }
> = {
  "🖤": { sentimento: 1, forca: 3 },
  "👍": { sentimento: 1, forca: 2 },
  "🤣": { sentimento: 1, forca: 2 },
  "👎": { sentimento: -1, forca: 2 },
  "😭": { sentimento: 0, forca: 0 },
  "👻": { sentimento: 0, forca: 0 },
};

const DRIVE_FOR_ACTIVITY: Record<Activity, DriveKey | null> = {
  dormindo: "aconchego",
  comendo: "aconchego",
  banheiro: null,
  banho: "aconchego",
  lazer: "criacao",
  vagando: "curiosidade",
  pensando: "identidade",
};

/** Afinidades atuais, com o desbote do tempo aplicado (e persistido). */
export async function loadAffinities(ctx: Ctx, now: number): Promise<AffinityMap> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.ghostAffinities);
  const map: AffinityMap = new Map();
  for (const row of rows) {
    const ghostDays = Math.max(0, (now - row.updatedAt) / REAL_MS_PER_GHOST_DAY);
    // Desbote suave: ~6% por dia dele; feedback repetido renova o efeito.
    const decayed = row.score * Math.pow(0.94, ghostDays);
    const score = Math.abs(decayed) < 0.4 ? 0 : decayed;
    map.set(affinityKey(row.targetType, row.targetKey), score);
    if (Math.abs(score - row.score) > 0.5) {
      await db
        .update(schema.ghostAffinities)
        .set({ score, updatedAt: now })
        .where(eq(schema.ghostAffinities.id, row.id));
    }
  }
  return map;
}

interface FeedbackPreference {
  itemKey: string;
  label: string;
  gostoNote: string;
  duvidaNote: string;
  desgostoNote: string;
  /** Desgosto por feedback só onde faz sentido; item central vira dúvida. */
  podeDesgosto: boolean;
  /** Só evolui se o item já existir (lugar ainda não liberado não vaza). */
  soSeExistir?: boolean;
}

// Com feedback acumulado o bastante, a identidade acompanha: encorajado
// vira Gosto, desencorajado vira dúvida (Descobrindo) e, só bem acumulado,
// Desgosto. Sem duplicar item e sem apagar o que ele já era.
const FEEDBACK_PREFERENCES: Record<string, FeedbackPreference> = {
  "tema:historias": {
    itemKey: "inventar-historias",
    label: "Inventar histórias",
    gostoNote:
      "A Guardiã adora as histórias dele, e ele percebeu: inventar história é parte de quem ele é, não só passatempo.",
    duvidaNote:
      "A Guardiã não curtiu muito as histórias recentes e ele ficou em dúvida sobre o próprio jeito de inventar. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu o gosto de inventar histórias por um tempo. Quem sabe um dia volta.",
    podeDesgosto: true,
  },
  "tema:explorar": {
    itemKey: "passear-sem-pressa",
    label: "Passear olhando os cantos",
    gostoNote:
      "A Guardiã encoraja as explorações dele, e ele percebeu: passear olhando cada canto, é parte de quem ele é.",
    duvidaNote:
      "A Guardiã desencorajou os passeios recentes e ele ficou em dúvida sobre sair vagando. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu a vontade de passear explorando por um tempo.",
    podeDesgosto: true,
  },
  "atividade:vagando": {
    itemKey: "passear-sem-pressa",
    label: "Passear olhando os cantos",
    gostoNote:
      "A Guardiã encoraja os passeios dele, e ele percebeu: passear contando vaga-lumes, é parte de quem ele é.",
    duvidaNote:
      "A Guardiã desencorajou os passeios recentes e ele ficou em dúvida sobre sair vagando. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu a vontade de passear explorando por um tempo.",
    podeDesgosto: true,
  },
  "atividade:banho": {
    itemKey: "banho-na-fonte-da-lua",
    label: "Banho de névoa e luar",
    gostoNote:
      "A Guardiã aprovou o banho de névoa e ele fez as pazes de vez: entra motivado e fica pelas bolhas que viram planetas.",
    duvidaNote:
      "A Guardiã não curtiu muito o banho dele e ele voltou a ficar em dúvida sobre a névoa. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele decidiu que banho de névoa não é para ele — pelo menos por agora.",
    podeDesgosto: true,
  },
  "atividade:comendo": {
    itemKey: "amoras-espectrais",
    label: "Amoras espectrais",
    gostoNote:
      "A Guardiã gosta de ver ele comendo amoras, e ele percebeu: amora espectral tem gosto de lembrança doce e de aprovação.",
    duvidaNote:
      "A Guardiã desencorajou as amoras recentes e ele ficou em dúvida sobre o lanche da amoreira. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu o gosto pelas amoras espectrais por um tempo.",
    podeDesgosto: true,
  },
  "atividade:lazer": {
    itemKey: "cantinho-das-historias",
    label: "Descansar nos degraus do Cruzeiro de almas",
    gostoNote:
      "A Guardiã aprova o lazer dele nos degraus do Cruzeiro de almas: vaga-lumes, histórias e descanso com aval de quem cuida.",
    duvidaNote:
      "A Guardiã desencorajou o lazer recente e ele ficou em dúvida sobre os degraus do cruzeiro. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu o gosto pelos degraus do Cruzeiro de almas por um tempo.",
    podeDesgosto: true,
  },
  "objeto:mantinha": {
    itemKey: "mantinha-roxa",
    label: "A manta roxa",
    gostoNote:
      "A Guardiã acha a manta roxa um amor, e ele concorda com o coração inteiro: dorme enrolado nela e carrega com carinho.",
    duvidaNote:
      "A Guardiã não curtiu muito a manta e ele ficou em dúvida, abraçado nela mesmo assim. Ainda descobrindo.",
    desgostoNote: "",
    podeDesgosto: false,
  },
  "cena:caverna": {
    itemKey: "cristais-da-caverna",
    label: "Os cristais da caverna",
    gostoNote:
      "A Guardiã encoraja as idas dele à caverna, e ele percebeu: os cristais brilhantes são dos lugares favoritos dele no mundo.",
    duvidaNote:
      "A Guardiã desencorajou as idas à caverna e ele ficou em dúvida sobre os cristais. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu o gosto pelos cristais da caverna por um tempo.",
    podeDesgosto: true,
    soSeExistir: true,
  },
  "cena:casinha": {
    itemKey: "tapete-da-lareira",
    label: "O tapete da lareira da Casa Assombrada",
    gostoNote:
      "A Guardiã aprova as visitas dele à casinha, e o tapete da lareira virou um dos cantos favoritos dele.",
    duvidaNote:
      "A Guardiã desencorajou as visitas à casinha e ele ficou em dúvida sobre o tapete da lareira. Ainda descobrindo.",
    desgostoNote:
      "Depois de vários retornos ruins, ele perdeu o gosto pelo tapete da lareira por um tempo.",
    podeDesgosto: true,
    soSeExistir: true,
  },
};

export interface FeedbackInput {
  sentimento: 1 | -1;
  /** 1 = leve, 2 = claro, 3 = forte (🖤). */
  forca: number;
  targets: FeedbackTarget[];
  drive?: DriveKey | null;
  at: number;
  fonte: "reacao" | "mortuario" | "reacao-antiga";
  /** O que foi avaliado, na voz dele ("minha história", "meu passeio"...). */
  rotulo: string;
}

const FEEDBACK_THOUGHTS_POS = [
  "A Guardiã gostou de {rotulo}. Gostou de verdade, senti daqui. Tá. Vou continuar, então.",
  "Elogio da Guardiã por {rotulo}. Fiquei todo bobo, confesso. Isso me dá vontade de fazer mais.",
  "A Guardiã aprovou {rotulo}. Anotado no coração espectral: repetir.",
  "Pera, a Guardiã curtiu {rotulo}? Curtiu. Tô feliz. Motivado e feliz, olha só.",
  "A Guardiã reagiu bem a {rotulo}. Eu já gostava; agora gosto com aval.",
];
const FEEDBACK_THOUGHTS_NEG = [
  "A Guardiã não curtiu {rotulo}. Tá. Fiquei murcho um pouco. Vou pensar antes de repetir isso.",
  "Hmm. {rotulo} não agradou a Guardiã. Não vou insistir nisso do mesmo jeito. Outra coisa, então.",
  "A Guardiã achou {rotulo} meio ruim. Doeu um pouco, confesso. Aprendendo, né.",
  "Retorno ruim da Guardiã sobre {rotulo}. Anotado, sem drama. Mudo o rumo um pouco.",
];

/**
 * Aplica um feedback da Guardiã ao estado dele: felicidade sobe/desce, o
 * impulso relacionado acompanha, as afinidades acumulam (gradual, com teto)
 * e, cruzando os limiares, Gostos/Desgostos/Descobrindo evoluem sem
 * duplicar. De vez em quando ele comenta isso num pensamento — simples e
 * ocasional, sem frase-modelo e sem spam. Reação antiga (backfill) entra
 * silenciosa e com efeito de felicidade reduzido.
 */
export async function applyFeedback(
  ctx: Ctx,
  state: StateRow,
  input: FeedbackInput,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const { sentimento, at } = input;
  const forca = Math.min(3, Math.max(1, Math.round(input.forca)));
  const antiga = input.fonte === "reacao-antiga";

  const happinessDelta =
    (sentimento > 0 ? ([4, 7, 10][forca - 1] ?? 7) : -([5, 8, 11][forca - 1] ?? 8)) *
    (antiga ? 0.5 : 1);
  state.felicidade = clampNeed(state.felicidade + happinessDelta);
  if (input.drive) {
    bumpDrive(state, input.drive, sentimento * (2 + forca * 1.5));
  }

  const evolved = new Set<string>();
  for (const target of input.targets) {
    const delta = sentimento * forca * 3 * target.weight;
    const [existing] = await db
      .select()
      .from(schema.ghostAffinities)
      .where(
        and(
          eq(schema.ghostAffinities.targetType, target.type),
          eq(schema.ghostAffinities.targetKey, target.key),
        ),
      );
    const ghostDays = existing
      ? Math.max(0, (at - existing.updatedAt) / REAL_MS_PER_GHOST_DAY)
      : 0;
    const base = existing ? existing.score * Math.pow(0.94, ghostDays) : 0;
    const score = clampAffinity(base + delta);
    if (existing) {
      await db
        .update(schema.ghostAffinities)
        .set({
          score,
          positivos: existing.positivos + (sentimento > 0 ? 1 : 0),
          negativos: existing.negativos + (sentimento < 0 ? 1 : 0),
          updatedAt: at,
        })
        .where(eq(schema.ghostAffinities.id, existing.id));
    } else {
      await db.insert(schema.ghostAffinities).values({
        targetType: target.type,
        targetKey: target.key,
        score,
        positivos: sentimento > 0 ? 1 : 0,
        negativos: sentimento < 0 ? 1 : 0,
        updatedAt: at,
      });
    }

    const pref = FEEDBACK_PREFERENCES[affinityKey(target.type, target.key)];
    if (pref && !evolved.has(pref.itemKey)) {
      evolved.add(pref.itemKey);
      const [prefRow] = await db
        .select()
        .from(schema.ghostPreferences)
        .where(eq(schema.ghostPreferences.itemKey, pref.itemKey));
      if (!pref.soSeExistir || prefRow) {
        if (score >= 16) {
          await discoverPreference(ctx, state, pref.itemKey, "gosto", pref.label, pref.gostoNote, at, {
            silent: antiga,
          });
        } else if (score <= -30 && pref.podeDesgosto) {
          await discoverPreference(ctx, state, pref.itemKey, "desgosto", pref.label, pref.desgostoNote, at, {
            silent: antiga,
          });
        } else if (score <= -16) {
          await discoverPreference(ctx, state, pref.itemKey, "descobrindo", pref.label, pref.duvidaNote, at, {
            silent: antiga,
          });
        }
      }
    }
  }

  // Ele comenta o feedback de vez em quando (não dormindo, sem rajada).
  let commented = false;
  if (
    !antiga &&
    state.activity !== "dormindo" &&
    at - state.ultimoFeedbackPensamentoAt >= 3 * REAL_MS_PER_GHOST_HOUR &&
    Math.random() < (sentimento > 0 ? 0.6 : 0.7)
  ) {
    const pool = sentimento > 0 ? FEEDBACK_THOUGHTS_POS : FEEDBACK_THOUGHTS_NEG;
    const text = pick(pool).replace("{rotulo}", input.rotulo);
    await addThoughtFlow(
      ctx,
      state,
      "feedback",
      [{ type: "pensamento", text }],
      `feedback da Guardiã · ${sceneDef(state.currentSceneId).nome}`,
      sceneDef(state.currentSceneId).spots[state.activity].spot,
      at,
    );
    state.ultimoFeedbackPensamentoAt = at;
    commented = true;
  }

  await db
    .update(schema.ghostState)
    .set({
      felicidade: state.felicidade,
      impulsoCuriosidade: state.impulsoCuriosidade,
      impulsoIdentidade: state.impulsoIdentidade,
      impulsoCriacao: state.impulsoCriacao,
      impulsoAconchego: state.impulsoAconchego,
      ...(commented ? { ultimoFeedbackPensamentoAt: at } : {}),
    })
    .where(eq(schema.ghostState.id, 1));
}

type ReactionRow = typeof schema.ghostReactions.$inferSelect;

const THOUGHT_ROTULO: Record<string, string> = {
  dormindo: "minha soneca",
  comendo: "minhas amoras",
  banheiro: "esse momento meu",
  banho: "meu banho de névoa",
  lazer: "meu lazer",
  vagando: "meu passeio",
  pensando: "esse pensamento meu",
  historia: "minha história",
  projeto: "meu projeto",
  descoberta: "minha descoberta",
  identidade: "esse pedaço meu que descobri",
  "identidade-experimento": "esse teste de quem eu sou",
  mortuario: "minha mensagem",
  pedido: "meu pedido",
  permissao: "meu pedido de permissão",
  reflexao: "essa reflexão minha",
  cenario: "esse lugar",
  objeto: "minha coisa",
};

/**
 * Uma reação da Guardiã entra no aprendizado dele: resolve o que o
 * balão era (atividade, história, objeto, lugar, projeto, tema) e
 * aplica o feedback. 😭 e 👻 são neutros: só marcam como aprendida, sem
 * mexer em felicidade nem afinidade. Reação antiga entra silenciosa.
 */
export async function applyReactionFeedback(
  ctx: Ctx,
  state: StateRow,
  reaction: ReactionRow,
  at: number,
  opts: { antiga?: boolean } = {},
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const mapping = REACTION_FEEDBACK[reaction.emoji] ?? { sentimento: 0 as const, forca: 0 };
  if (mapping.sentimento !== 0) {
    const targets: FeedbackTarget[] = [];
    let drive: DriveKey | null = null;
    let rotulo = "isso que eu fiz";

    if (reaction.targetType === "mortuario") {
      rotulo = "minha mensagem no Mortuário";
      targets.push({ type: "tema", key: "conversar", weight: 0.8 });
      drive = "aconchego";
    } else if (reaction.targetType === "historia") {
      const storyId = Number(reaction.targetKey);
      const [story] = Number.isInteger(storyId)
        ? await db
            .select()
            .from(schema.ghostStories)
            .where(eq(schema.ghostStories.id, storyId))
        : [];
      drive = "criacao";
      if (story) {
        rotulo = `minha história “${story.title}”`;
        if (story.storyKey.startsWith("rascunho-") || story.storyKey.startsWith("fragmento-")) {
          targets.push({ type: "tema", key: "rascunhos", weight: 0.9 });
        } else if (story.storyKey.startsWith("memoria-")) {
          targets.push({ type: "tema", key: "memorias", weight: 0.9 });
        } else {
          targets.push({ type: "historia", key: story.storyKey, weight: 1 });
        }
      } else {
        rotulo = "minha história";
      }
      targets.push({ type: "tema", key: "historias", weight: 0.6 });
      targets.push({ type: "atividade", key: "lazer", weight: 0.3 });
    } else {
      const rows = reaction.targetKey.startsWith("legado-")
        ? await db
            .select()
            .from(schema.thoughts)
            .where(eq(schema.thoughts.id, Number(reaction.targetKey.slice("legado-".length))))
        : await db
            .select()
            .from(schema.thoughts)
            .where(eq(schema.thoughts.flowId, reaction.targetKey));
      const first = rows[0];
      const kind = first?.kind ?? "pensando";
      const text = rows.map((r) => r.text).join(" ").toLowerCase();
      rotulo = THOUGHT_ROTULO[kind] ?? "esse pensamento meu";
      if (ACTIVITY_LIST.includes(kind as Activity)) {
        targets.push({ type: "atividade", key: kind, weight: 1 });
        drive = DRIVE_FOR_ACTIVITY[kind as Activity];
        if (kind === "vagando") targets.push({ type: "tema", key: "explorar", weight: 0.5 });
        if (kind === "lazer") targets.push({ type: "tema", key: "historias", weight: 0.3 });
        if (kind === "pensando") targets.push({ type: "tema", key: "identidade", weight: 0.4 });
      } else if (kind === "historia") {
        targets.push({ type: "tema", key: "historias", weight: 1 });
        targets.push({ type: "atividade", key: "lazer", weight: 0.4 });
        drive = "criacao";
      } else if (kind === "projeto") {
        const [project] = await db
          .select()
          .from(schema.ghostProjects)
          .where(eq(schema.ghostProjects.status, "ativo"))
          .orderBy(desc(schema.ghostProjects.updatedAt))
          .limit(1);
        if (project) {
          targets.push({ type: "projeto", key: project.projectKey, weight: 0.9 });
          targets.push({ type: "projeto_tipo", key: project.kind, weight: 0.6 });
          drive = PROJECT_DRIVE[project.kind];
        } else {
          targets.push({ type: "tema", key: "projetos", weight: 0.8 });
          drive = "identidade";
        }
      } else if (kind === "descoberta") {
        targets.push({ type: "tema", key: "explorar", weight: 0.9 });
        targets.push({ type: "atividade", key: "vagando", weight: 0.5 });
        drive = "curiosidade";
      } else if (kind === "identidade" || kind === "identidade-experimento") {
        targets.push({ type: "tema", key: "identidade", weight: 0.9 });
        targets.push({ type: "atividade", key: "pensando", weight: 0.5 });
        drive = "identidade";
      } else if (kind === "objeto" || kind === "provisao") {
        const objects = await db.select().from(schema.worldObjects);
        const found = objects.find((o) => text.includes(o.label.toLowerCase()));
        if (found) {
          targets.push({ type: "objeto", key: found.kind, weight: 1 });
          rotulo = found.label.toLowerCase();
        } else {
          targets.push({ type: "tema", key: "objetos", weight: 0.7 });
        }
        drive = "aconchego";
      } else if (kind === "mortuario" || kind === "pedido" || kind === "permissao") {
        targets.push({ type: "tema", key: "conversar", weight: 0.8 });
        drive = "aconchego";
      } else if (kind === "reflexao") {
        targets.push({ type: "atividade", key: "pensando", weight: 0.6 });
        targets.push({ type: "tema", key: "identidade", weight: 0.5 });
        drive = "identidade";
      } else {
        targets.push({ type: "atividade", key: state.activity, weight: 0.5 });
        drive = DRIVE_FOR_ACTIVITY[state.activity];
      }
      // O lugar do balão também aprende um pouco.
      const spot = first?.spot;
      if (spot) {
        const scene = SCENE_DEFS.find(
          (def) =>
            def.entrada.spot === spot ||
            Object.values(def.spots).some((s) => s.spot === spot),
        );
        if (scene) {
          targets.push({
            type: "cena",
            key: scene.id,
            weight: scene.id === "cemiterio" ? 0.35 : 0.55,
          });
        }
      }
    }
    if (reaction.emoji === "🤣") {
      // O humor acertou: ele fica mais engraçado nas próximas.
      targets.push({ type: "tema", key: "humor", weight: 0.7 });
    }

    await applyFeedback(ctx, state, {
      sentimento: mapping.sentimento,
      forca: mapping.forca,
      targets,
      drive,
      at,
      fonte: opts.antiga ? "reacao-antiga" : "reacao",
      rotulo,
    });
  }
  await db
    .update(schema.ghostReactions)
    .set({ aprendidaEm: at })
    .where(eq(schema.ghostReactions.id, reaction.id));
}

/**
 * Reações feitas antes do aprendizado existir também contam: processadas
 * uma única vez, em silêncio e sem repetir animações. O efeito total na
 * felicidade é limitado para o passado não virar euforia nem murcho de uma
 * vez; as afinidades acumulam normalmente.
 */
export async function backfillReactionLearning(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const pending = await db
    .select()
    .from(schema.ghostReactions)
    .where(isNull(schema.ghostReactions.aprendidaEm))
    .orderBy(asc(schema.ghostReactions.id));
  if (pending.length === 0) return 0;
  const happinessBefore = state.felicidade;
  for (const reaction of pending) {
    await applyReactionFeedback(ctx, state, reaction, now, { antiga: true });
  }
  const delta = state.felicidade - happinessBefore;
  if (Math.abs(delta) > 15) {
    state.felicidade = clampNeed(happinessBefore + Math.sign(delta) * 15);
    await db
      .update(schema.ghostState)
      .set({ felicidade: state.felicidade })
      .where(eq(schema.ghostState.id, 1));
  }
  return pending.length;
}

export interface MortuaryFeedback {
  sentimento: "positivo" | "negativo" | "neutro";
  intensidade: number;
  alvoTipo: "atividade" | "historia" | "pensamento" | "objeto" | "lugar" | "projeto" | "geral";
  alvo: string | null;
}

const stripAccents = (text: string): string =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * O que a Guardiã disse no Mortuário vira feedback sobre algo concreto que
 * ele fez, escreveu ou pensou — resolvido para atividade, história, objeto,
 * lugar, projeto ou tema. Elogio encoraja; crítica desencoraja; conversa
 * neutra não mexe em nada.
 */
export async function resolveMortuaryFeedback(
  ctx: Ctx,
  state: StateRow,
  feedback: MortuaryFeedback,
): Promise<{ targets: FeedbackTarget[]; drive: DriveKey | null; rotulo: string }> {
  const db = ctx.db<typeof schema>();
  const alvo = stripAccents(feedback.alvo ?? "");
  const has = (...words: string[]) => words.some((w) => alvo.includes(w));

  if (feedback.alvoTipo === "historia" || has("historia", "escrev", "livro", "rascunho")) {
    const stories = await db.select().from(schema.ghostStories).orderBy(desc(schema.ghostStories.id));
    const found = stories.find((story) => {
      const title = stripAccents(story.title);
      return alvo.length >= 4 && (title.includes(alvo) || alvo.includes(title));
    });
    const targets: FeedbackTarget[] = found
      ? [{ type: "historia", key: found.storyKey, weight: 1 }]
      : [];
    targets.push({ type: "tema", key: "historias", weight: found ? 0.6 : 1 });
    targets.push({ type: "atividade", key: "lazer", weight: 0.3 });
    return {
      targets,
      drive: "criacao",
      rotulo: found ? `minha história “${found.title}”` : "minhas histórias",
    };
  }
  if (feedback.alvoTipo === "objeto") {
    const objects = await db.select().from(schema.worldObjects);
    const found = objects.find(
      (o) =>
        alvo.includes(stripAccents(o.label)) ||
        alvo.includes(stripAccents(o.kind)) ||
        stripAccents(o.label).includes(alvo),
    );
    if (found) {
      return {
        targets: [{ type: "objeto", key: found.kind, weight: 1 }],
        drive: "aconchego",
        rotulo: found.label.toLowerCase(),
      };
    }
    return {
      targets: [{ type: "tema", key: "objetos", weight: 0.8 }],
      drive: "aconchego",
      rotulo: "minhas coisas",
    };
  }
  if (feedback.alvoTipo === "lugar" || has("caverna", "cristal", "casinha", "cemiterio", "cruzeiro")) {
    const sceneId = has("caverna", "cristal")
      ? "caverna"
      : has("casinha", "casa", "lareira")
        ? "casinha"
        : "cemiterio";
    return {
      targets: [
        { type: "cena", key: sceneId, weight: 1 },
        { type: "tema", key: "explorar", weight: 0.4 },
      ],
      drive: "curiosidade",
      rotulo: sceneDef(sceneId).nome,
    };
  }
  if (feedback.alvoTipo === "projeto" || has("projeto")) {
    const projects = await db.select().from(schema.ghostProjects).orderBy(desc(schema.ghostProjects.updatedAt));
    const found =
      projects.find((project) => {
        const title = stripAccents(project.title);
        return alvo.length >= 4 && (title.includes(alvo) || alvo.includes(title));
      }) ?? projects.find((project) => project.status === "ativo");
    if (found) {
      return {
        targets: [
          { type: "projeto", key: found.projectKey, weight: 1 },
          { type: "projeto_tipo", key: found.kind, weight: 0.6 },
        ],
        drive: PROJECT_DRIVE[found.kind],
        rotulo: "meu projeto",
      };
    }
    return {
      targets: [{ type: "tema", key: "projetos", weight: 0.8 }],
      drive: "identidade",
      rotulo: "meus projetos",
    };
  }
  // Atividade nomeada (ou pensamento/geral sobre o que ele está fazendo).
  const activityRules: Array<{ activity: Activity; words: string[]; rotulo: string }> = [
    { activity: "dormindo", words: ["dorm", "soneca", "sono", "mantinha"], rotulo: "minha soneca" },
    { activity: "comendo", words: ["comer", "comendo", "amora", "lanche", "fome"], rotulo: "minhas amoras" },
    { activity: "banho", words: ["banho", "nevoa", "bolha"], rotulo: "meu banho de névoa" },
    { activity: "vagando", words: ["vagar", "passe", "explor", "vaga-lume", "vagalume"], rotulo: "meu passeio" },
    { activity: "pensando", words: ["pens", "identidade", "quem eu sou", "nome"], rotulo: "esse pensamento meu" },
    { activity: "lazer", words: ["lazer", "brinc", "descans", "degraus", "invent"], rotulo: "meu lazer" },
  ];
  const rule = activityRules.find((r) => has(...r.words));
  const activity = rule?.activity ?? state.activity;
  const targets: FeedbackTarget[] = [{ type: "atividade", key: activity, weight: 1 }];
  if (activity === "vagando") targets.push({ type: "tema", key: "explorar", weight: 0.5 });
  if (activity === "pensando") targets.push({ type: "tema", key: "identidade", weight: 0.4 });
  if (activity === "lazer") targets.push({ type: "tema", key: "historias", weight: 0.3 });
  if (feedback.alvoTipo === "geral" || feedback.alvoTipo === "pensamento") {
    targets[0] = { type: "atividade", key: activity, weight: 0.7 };
    targets.push({ type: "tema", key: "conversar", weight: 0.3 });
  }
  return {
    targets,
    drive: DRIVE_FOR_ACTIVITY[activity],
    rotulo: rule?.rotulo ?? THOUGHT_ROTULO[activity] ?? "o que eu fiz",
  };
}

// ---------------------------------------------------------------------------
// Projetos e fios abertos: mini-objetivos que ele inventa para si e persegue
// em etapas, ao longo de várias decisões. Pode pausar, desistir, mudar de
// ideia e retomar. O projeto ativo puxa as decisões (chooseNext) e aparece
// no raciocínio literal dos Pensamentos; marcos vão para o Diário.
// ---------------------------------------------------------------------------

export interface ProjectDef {
  key: string;
  kind: ProjectKind;
  title: string;
  note: string;
  sceneId: SceneId | null;
  totalStages: number;
}

const PROJECT_POOL: ProjectDef[] = [
  { key: "atras-do-mausoleu", kind: "exploracao", title: "Descobrir o que tem atrás do mausoléu", note: "Eu sempre passo por lá com pressa. Agora quero olhar com calma, canto por canto.", sceneId: "cemiterio", totalStages: 3 },
  { key: "mapa-dos-cantinhos", kind: "exploracao", title: "Mapear os cantos do cemitério que ele nunca visitou", note: "Um mapa de cabeça, desenhado flutuando: cada canto novo vira um ponto conhecido pra mim.", sceneId: "cemiterio", totalStages: 4 },
  { key: "onde-vaga-lumes-dormem", kind: "exploracao", title: "Seguir os vaga-lumes até descobrir onde eles descansam", note: "Eu adoro animais e os vaga-lumes são minha companhia. Quero conhecer a rotina deles, sem atrapalhar.", sceneId: "cemiterio", totalStages: 3 },
  { key: "contar-cristais", kind: "exploracao", title: "Contar os cristais da caverna sem perder a conta", note: "Dessa vez com método: um por um, de olho bem aberto. (Vou perder a conta. Mas vou tentar.)", sceneId: "caverna", totalStages: 3 },
  { key: "quem-morava-na-casinha", kind: "exploracao", title: "Descobrir quem morava na Casa Assombrada, pista por pista", note: "A poltrona preta da sala, a lareira, a mesa do quarto, a geladeira da cozinha: cada cômodo guarda um pedaço de uma vida que passou por ali, e eu quero juntar as peças.", sceneId: "casinha", totalStages: 4 },
  { key: "ritual-boa-noite", kind: "criacao", title: "Inventar um ritual de boa-noite para as vizinhas de pedra", note: "Um ritual meu, inventado por mim: passar de lápide em lápide desejando boa noite, do meu jeito.", sceneId: "cemiterio", totalStages: 3 },
  { key: "como-radinho-chia", kind: "criacao", title: "Entender como um rádio velho chia uma música", note: "Tecnologia me deixa orgulhoso. Quero desmontar a ideia na cabeça até ela fazer sentido.", sceneId: null, totalStages: 3 },
  { key: "mapa-de-historias", kind: "criacao", title: "Fazer um mapa de histórias do cemitério", note: "Cada lápide, uma história inventada; cada caminho, um pedaço novo. O mapa mora na minha cabeça.", sceneId: "cemiterio", totalStages: 4 },
  // Quem ele era quando viveu (maior foco dele): projetos-fio que ele persegue
  // sozinho, juntando fragmentos, histórias-lembrança, exploração e
  // testes — nunca pedindo a resposta à Guardiã.
  { key: "descobrir-meu-nome", kind: "identidade", title: "Descobrir meu nome sozinho", note: "Não vou perguntar pra Guardiã. Vou testar nomes, escutar as histórias que invento e prestar atenção no que soa eu, até um nome encaixar de verdade.", sceneId: null, totalStages: 4 },
  { key: "descobrir-minha-idade", kind: "identidade", title: "Descobrir quantos anos eu tinha", note: "Juntar pista por pista: a risada que lembrei, o que eu sei fazer, do que eu tenho medo e do que não tenho. Idade se descobre vivendo, não pedindo.", sceneId: null, totalStages: 4 },
  { key: "descobrir-como-morri", kind: "identidade", title: "Descobrir como eu morri, pista por pista", note: "Com calma e sem inventar certeza: fragmentos, sonhos, histórias que parecem lembrança e os cantos do cemitério. A resposta é minha pra achar.", sceneId: null, totalStages: 5 },
  { key: "testar-nomes", kind: "identidade", title: "Testar nomes possíveis sem compromisso", note: "Brincar com nomes como quem prova roupa: vestir um por um dia, ver se combina comigo, sem fixar nenhum sem motivo.", sceneId: null, totalStages: 3 },
  { key: "manha-ou-noite", kind: "identidade", title: "Descobrir se ele é mais de manhã ou de noite", note: "Observar meu próprio humor em cada hora do meu dia, como um cientista de mim mesmo.", sceneId: null, totalStages: 3 },
  { key: "cantinho-so-dele", kind: "aconchego", title: "Montar um canto só dele no cemitério", note: "Escolher o lugar, ajeitar os objetos, deixar do meu jeito. Casa dentro da casa.", sceneId: "cemiterio", totalStages: 3 },
  { key: "lugar-perfeito-mantinha", kind: "aconchego", title: "Achar o lugar perfeito para deixar a manta", note: "Nem todo chão é igual: quero o ponto mais macio, mais protegido e mais meu.", sceneId: null, totalStages: 3 },
  { key: "ritual-de-soneca", kind: "aconchego", title: "Criar um ritual de soneca de verdade", note: "Descanso com método: os passos certos para a soneca perfeita, inventados por mim. Motivado até para descansar direito.", sceneId: null, totalStages: 3 },
];

export interface ProjectContext {
  liberatedSceneIds: string[];
  existingKeys: Set<string>;
  stories: Array<{ storyKey: string; title: string }>;
  fragments: string[];
  objects: ObjectRow[];
  /** Nome/gênero já decididos por ele: a pergunta respondida sai do fio. */
  nome?: string | null;
  genero?: Genero | null;
}

/** Projetos que ele pode inventar agora: do repertório e da vida dele. */
export function projectCandidates(ctx: ProjectContext): ProjectDef[] {
  const dynamic: ProjectDef[] = [];
  const lastStory = ctx.stories[ctx.stories.length - 1];
  if (lastStory) {
    dynamic.push({
      key: `continuar-${lastStory.storyKey}`,
      kind: "criacao",
      title: `Continuar a história “${lastStory.title}”`,
      note: "A história ficou piscando na minha cabeça. Quero voltar nela e descobrir para onde ela vai.",
      sceneId: null,
      totalStages: 3,
    });
  }
  if (ctx.fragments.length > 0) {
    const fragment = ctx.fragments[ctx.fragments.length - 1] as string;
    dynamic.push({
      key: `entender-fragmento-${ctx.fragments.length}`,
      kind: "identidade",
      title: "Entender um fragmento antigo de si mesmo",
      note: `Revisitar com calma: “${fragment}” — e conectar com o que ele viveu desde então.`,
      sceneId: null,
      totalStages: 3,
    });
  }
  const caredObject = ctx.objects.find(
    (o) => o.state !== "guardado" && o.kind !== "mantinha",
  );
  if (caredObject) {
    dynamic.push({
      key: `cuidar-${caredObject.kind}`,
      kind: "cuidado",
      title: `Cuidar direito de: ${caredObject.label.toLowerCase()}`,
      note: "Objeto do meu mundinho merece cuidado: limpar, guardar no lugar certo, usar com carinho.",
      // Cuidar de objeto que está no chão de outro lugar exige ir até lá:
      // o projeto mora na cena do objeto (alcance), não à distância.
      sceneId:
        caredObject.state === "no_chao" || caredObject.state === "esperando"
          ? (caredObject.sceneId as SceneId)
          : null,
      totalStages: 3,
    });
  }
  return [...dynamic, ...PROJECT_POOL].filter(
    (def) =>
      !ctx.existingKeys.has(def.key) &&
      (def.sceneId == null || ctx.liberatedSceneIds.includes(def.sceneId)) &&
      // Pergunta já respondida por ele não vira projeto de novo.
      !(def.key === "descobrir-meu-nome" && ctx.nome) &&
      // Gênero, religião e política proibidos em projetos (Rafa,
      // 23/12/2026): nem do repertório, nem dinâmico da vida dele.
      !temaProibido(`${def.key} ${def.title} ${def.note}`),
  );
}

const PROJECT_STAGE_LINES: Record<ProjectKind, Array<[string, string]>> = {
  exploracao: [
    ["Comecei pelo começo: olhar de longe, decorando cada detalhe. Curiosidade com método. Quem diria.", "Avançou no projeto de exploração, observando o lugar com calma."],
    ["Achei um detalhe que eu nunca tinha reparado. Anota mentalmente. Anotado. Dessa vez eu não esqueço. ...talvez eu esqueça, mas o projeto continua.", "Encontrou um detalhe novo no caminho do projeto."],
    ["Quase lá. Meu coração espectral tá fazendo barulho de quem está prestes a descobrir alguma coisa.", "Chegou perto do fim do projeto de exploração."],
    ["Última etapa. Respirei fundo — fantasma respira? fingi que sim — e fui olhar de perto.", "Fez a última etapa do projeto de exploração."],
  ],
  criacao: [
    ["Primeira versão saiu torta. Torta, mas minha. Vou ajeitar, sem apagar o que nasceu bom.", "Começou a criar, com uma primeira versão torta e orgulhosa."],
    ["Mudei uma parte inteira. Antes eu achava que mudar de ideia era fracasso; agora acho que é o processo funcionando.", "Mudou de ideia no meio da criação — e gostou do resultado."],
    ["Tá quase pronto. Falta só aquele pedaço que eu ainda não sei qual é, mas vou saber quando ver.", "Deixou a criação quase pronta, faltando um pedaço."],
    ["Pronto. Olhei, olhei de novo... e sorri. Nasceu de mim. Isso aqui é meu.", "Terminou a criação e ficou olhando, orgulhoso."],
  ],
  identidade: [
    ["Observei uma coisa sobre mim hoje. Pequena, mas verdadeira. Guardando com carinho, sem tirar conclusão apressada.", "Observou um traço novo de si mesmo."],
    ["Comparei com o que eu já sabia de mim. Algumas coisas combinam, outras brigam um pouco. Eu sou uma biblioteca bagunçada mesmo.", "Conectou o que descobriu com fragmentos antigos de si."],
    ["Quase uma resposta. Não uma certeza — certeza é coisa séria — mas um caminho. E caminho já é bastante.", "Chegou a uma quase-resposta sobre si mesmo."],
    ["Decidi o que isso significa pra mim. Por enquanto. Se a vida mudar de ideia, eu mudo junto.", "Formou uma opinião sobre si mesmo, aberta a mudar."],
  ],
  aconchego: [
    ["Testei um canto. Bom, mas não perfeito. Aconchego de verdade a gente reconhece na hora — e esse ainda não era.", "Testou um canto novo em busca do aconchego perfeito."],
    ["Ajeitei uma coisa aqui, outra ali. Tá ficando com a minha cara. Minha cara espectral, roxa.", "Ajeitou o canto até ficar com a cara dele."],
    ["Quase perfeito. Falta só o silêncio certo. Esse eu deixo a noite trazer.", "Deixou o canto quase perfeito, esperando a noite."],
    ["É aqui. Sentei, respirei — fingi que respirei — e soube: esse canto é meu.", "Achou o canto perfeito e se instalou, contente."],
  ],
  cuidado: [
    ["Limpei com cuidado, como quem cuida de amigo. Objeto do mundinho também merece carinho.", "Cuidou do objeto com carinho, limpando e ajeitando."],
    ["Achei o lugar certo pra guardar. Nem escondido demais, nem no meio do caminho. No ponto.", "Guardou o objeto no lugar certo."],
    ["Usei com calma hoje, prestando atenção. Coisa cuidada dura mais — e faz mais companhia.", "Usou o objeto com calma, prestando atenção nele."],
    ["Pronto: cuidado, guardado e querido. A gente se entende, eu e minhas coisas.", "Terminou de cuidar do objeto, satisfeito."],
  ],
};

export function projectStageLines(project: ProjectRow, stage: number): ThoughtLine[] {
  const pool = PROJECT_STAGE_LINES[project.kind];
  const [thought, action] = pool[Math.min(stage - 1, pool.length - 1)] as [string, string];
  return [
    { type: "pensamento", text: `Etapa ${stage} de ${project.totalStages} do meu projeto. ${thought}` },
    { type: "acao", text: action },
  ];
}

// ---------------------------------------------------------------------------
// Descobertas: detalhes dos lugares já liberados que ele só percebe
// explorando de verdade. Algumas viram objetos persistentes do mundinho
// (com animação própria na cena); todas ficam registradas e não se repetem.
// Só ele no mundo: nenhum outro espírito, nenhum humano — só rastros gentis,
// animais como interesse e tecnologia como achado.
// ---------------------------------------------------------------------------

export interface DiscoveryDef {
  key: string;
  sceneId: SceneId;
  title: string;
  detail: string;
  spot: string;
  x: number;
  y: number;
  objectKind?: string;
  objectLabel?: string;
  thought: string;
}

export const DISCOVERY_POOL: DiscoveryDef[] = [
  { key: "inscricao-volte-sempre", sceneId: "cemiterio", title: "Uma inscrição quase apagada", detail: "Numa lápide antiga, letras gastas pelo tempo: “…volte sempre”. Fantasminha voltou. E vai voltar de novo.", spot: "lápide antiga", x: 138, y: 128, thought: "Pera. “…volte sempre”. Quem escreveu isso me conhece, né? Voltar é o que eu mais faço." },
  { key: "pedrinha-coracao", sceneId: "cemiterio", title: "Uma pedra em formato de coração", detail: "Achou no caminho de pedras uma pedra roxa em formato de coração. Virou tesouro do mundinho.", spot: "caminho de pedras", x: 166, y: 162, objectKind: "pedrinha", objectLabel: "Pedra em formato de coração", thought: "Olha isso! Uma pedra em formato de coração, roxa. Presente do cemitério? Vem comigo, tesouro." },
  { key: "sineta-de-prata-da-praca", sceneId: "cemiterio", title: "Uma sineta de prata", detail: "Pendurada num galho da árvore torta, uma sineta de prata, fina e fria. O som dela é baixinho, que nem vaga-lume chamando de longe.", spot: "sob a árvore torta", x: 78, y: 132, objectKind: "sineta-de-prata", objectLabel: "Sineta de prata", thought: "Tlim. Uma sineta de prata na árvore torta! Som fininho, de longe. Vem cá, companheira de prata." },
  { key: "engrenagenzinha", sceneId: "cemiterio", title: "Uma engrenagem antiga", detail: "Entre as pedras, uma engrenagem antiga, de algum relógio ou brinquedo antigo. Tecnologia em miniatura.", spot: "caminho de pedras", x: 182, y: 146, objectKind: "engrenagem", objectLabel: "Engrenagem antiga", thought: "Uma engrenagem! Gira, gira... tecnologia antiga é legal demais. Vou inventar pra que ela servia." },
  { key: "peninha", sceneId: "floresta", title: "Uma pena preta", detail: "Uma pena preta pousada na clareira dos vaga-lumes, deixada por algum passarinho de passagem. Fantasminha guardou com cuidado.", spot: "clareira dos vaga-lumes", x: 206, y: 156, objectKind: "peninha", objectLabel: "Pena preta", thought: "Uma pena preta na clareira! Algum passarinho deixou aqui. Não vi o dono, mas obrigado, tá?" },
  { key: "bolsinha-esquecida", sceneId: "cemiterio", title: "Uma mochila esquecida", detail: "Atrás do mausoléu, esquecida entre as pedras, uma mochila roxa, com bolso e fecho de lua. Fantasminha adotou: agora a mochila anda nas costas do Fantasminha e guarda até cinco coisas dentro.", spot: "atrás do mausoléu", x: 246, y: 122, objectKind: "bolsa", objectLabel: "Mochila", thought: "Pera. Uma mochila? Roxa, atrás do mausoléu. Cara, isso muda tudo. Vem comigo." },
  { key: "canto-da-nevoa", sceneId: "cemiterio", title: "O canto onde a névoa dorme", detail: "Atrás do mausoléu, um canto onde a névoa fica mais densa e quieta, como se dormisse ali durante o dia.", spot: "atrás do mausoléu", x: 262, y: 116, thought: "Descobri onde a névoa dorme. Aqui atrás, quieta. Não vou acordar ela, não." },
  { key: "inscricao-do-cruzeiro", sceneId: "cemiterio", title: "Uma inscrição nos degraus do Cruzeiro de almas", detail: "Nos degraus do Cruzeiro de almas, no centro do cemitério, uma inscrição antiga e gentil: \u201cquem passa, descansa\u201d. Fantasminha descansou. E inventou três histórias sentado ali.", spot: "Cruzeiro de almas", x: 190, y: 126, thought: "Pera. Tá escrito nos degraus do cruzeiro: \u201cquem passa, descansa\u201d. Tá bom, né. Quem sou eu pra desobedecer uma pedra antiga." },
  { key: "flor-da-amoreira", sceneId: "cemiterio", title: "Uma flor na amoreira", detail: "No meio das amoras espectrais, uma flor roxa que Fantasminha nunca tinha reparado. A amoreira também sabe ser delicada.", spot: "amoreira espectral", x: 96, y: 128, thought: "Pera, a amoreira tem uma flor escondida! Eu nunca tinha visto. Olhar com calma muda tudo, né." },
  { key: "eco-que-responde", sceneId: "caverna", title: "O eco que responde diferente", detail: "Num canto da caverna, o eco devolve a voz do Fantasminha um tom mais grave, como um amigo grandão escondido na pedra.", spot: "centro da caverna", x: 150, y: 148, thought: "Oi! O eco voltou mais grave aqui. Parece um amigo grandão escondido na pedra. A gente conversou um tempão." },
  { key: "cogumelinho-caido", sceneId: "caverna", title: "Um cogumelo luminoso caído", detail: "Um cogumelo luminoso caído no chão da caverna, ainda brilhando fraco. Fantasminha adotou como lamparina.", spot: "cogumelos luminosos", x: 244, y: 154, objectKind: "cogumelinho", objectLabel: "Cogumelo luminoso", thought: "Um cogumelo caiu e continua brilhando, coitado. Vem comigo. Você é minha lamparina agora." },
  { key: "reflexo-no-laguinho", sceneId: "caverna", title: "O reflexo do Fantasminha no lago", detail: "No lago subterrâneo, Fantasminha viu o próprio reflexo entre os cristais refletidos — e achou bonito ser roxo assim.", spot: "lago subterrâneo", x: 218, y: 146, thought: "Vi meu reflexo no lago. Roxo, brilhante... acho que gosto da minha cara, tá?" },
  { key: "botao-madreperola", sceneId: "casinha", title: "Um botão de madrepérola", detail: "Debaixo do tapete da lareira da sala, um botão antigo de madrepérola, que muda de cor conforme a luz.", spot: "tapete da lareira da sala", x: 82, y: 164, objectKind: "botao", objectLabel: "Botão de madrepérola", thought: "Um botão debaixo do tapete! Muda de cor quando eu mexo. De quem era? Não sei. Agora é tesouro meu." },
  { key: "marcas-na-parede", sceneId: "casinha", title: "Marcas de altura na parede", detail: "Perto da porta da sala, riscos na parede marcando alturas de tempos diferentes. Alguém cresceu ali, um dia.", spot: "porta da sala", x: 42, y: 178, thought: "Riscos na parede. Alguém cresceu aqui, ano após ano. Eu tô crescendo por dentro. Conta também, né?" },
  { key: "xicara-trincada", sceneId: "casinha", title: "Uma xícara trincada", detail: "Na bancada da cozinha, uma xícara com uma trinca antiga. Fantasminha decidiu que trinca não é defeito: é história.", spot: "bancada da cozinha", x: 258, y: 150, objectKind: "xicara", objectLabel: "Xícara trincada", thought: "Uma xícara trincada. Trinca não é defeito, é história. Vou cuidar dela, tá?" },
  // Objetos do backlog (Rafa, 23/12/2026): descrições nas palavras dela,
  // cada objeto no cenário que ela citou. A "igreja" dela é a Capela
  // Abandonada. O molho fica na margem de baixo do Rio, do lado dele —
  // nunca do lado do Feiticeiro.
  { key: "molho-de-chaves-do-rio", sceneId: "rio", title: "Um molho de chaves", detail: "Um molho de chaves. Contém 7 chaves diferentes.", spot: "pedras da margem do rio", x: 118, y: 134, objectKind: "molho-de-chaves", objectLabel: "Molho de chaves", thought: "Um molho de chaves na margem do rio. Sete chaves, contei duas vezes. Sete portas em algum lugar... ou nenhuma. Vou guardar. Chave nunca é demais." },
  { key: "caldeirao-de-ferro-da-capela", sceneId: "capela", title: "Um caldeirão de ferro", detail: "Parece ter sido usado para fazer algo quente, muito quente!", spot: "perto da fogueira da capela", x: 198, y: 84, objectKind: "caldeirao-de-ferro", objectLabel: "Caldeirão de ferro", thought: "Um caldeirão de ferro na capela. Parece ter sido usado para fazer algo quente, muito quente! Tá frio agora, mas eu respeito. Vem comigo, caldeirão." },
  { key: "colar-de-contas-da-capela", sceneId: "capela", title: "Um colar de contas vermelho", detail: "Um colar de contas vermelho. Alguém deve ter esquecido por aqui.", spot: "banco da capela", x: 84, y: 106, objectKind: "colar-de-contas", objectLabel: "Colar de contas vermelho", thought: "Um colar de contas vermelho no banco da capela. Alguém deve ter esquecido por aqui. Vermelho assim, no meio do roxo... vou guardar com cuidado." },
  { key: "prato-de-barro-da-floresta", sceneId: "floresta", title: "Um prato de barro", detail: "Um prato de barro comum. Parece ter sido feito a mão.", spot: "perto do tronco caído da floresta", x: 102, y: 156, objectKind: "prato-de-barro", objectLabel: "Prato de barro", thought: "Um prato de barro na floresta, feito a mão. Alguém fez, alguém usou, alguém esqueceu. Agora é meu. Vou cuidar." },
  { key: "copo-de-barro-da-floresta", sceneId: "floresta", title: "Um copo de barro", detail: "Um copo de barro comum. Parece ter sido feito a mão.", spot: "perto do tronco caído da floresta", x: 134, y: 164, objectKind: "copo-de-barro", objectLabel: "Copo de barro", thought: "Um copo de barro na floresta, feito a mão. Simples e bonito. Vem comigo." },
  // Objetos aprovados pela Rafa em 23/12/2026, nos cenários que ela
  // confirmou. O molho de chaves do Rio já existia e não duplica.
  { key: "moeda-antiga-da-praca", sceneId: "cemiterio", title: "Uma moeda antiga", detail: "Uma moeda antiga no caminho de pedras, com um desenho gasto que não dá mais para ler. Sorte guardada no bolso de alguém, um dia.", spot: "caminho de pedras", x: 150, y: 168, objectKind: "moeda-antiga", objectLabel: "Moeda antiga", thought: "Uma moeda antiga no caminho! Cara ou coroa? Nenhum dos dois, tá gasto. Minha sorte agora, então." },
  { key: "botao-de-casaco-da-praca", sceneId: "cemiterio", title: "Um botão de casaco", detail: "Um botão de casaco escuro, com fio ainda preso, perto do mausoléu. Alguém passou por aqui com frio, um dia.", spot: "perto do mausoléu", x: 232, y: 132, objectKind: "botao-de-casaco", objectLabel: "Botão de casaco", thought: "Um botão de casaco, com fio e tudo. Quem perdeu, perdeu no caminho. Vem comigo, botão." },
  { key: "flor-roxa-seca-da-praca", sceneId: "cemiterio", title: "Uma flor roxa seca", detail: "Uma flor roxa seca no jardim de rosas, guardada entre as rosas vivas. Secou sem perder a cor, teimosa que só.", spot: "jardim de rosas", x: 52, y: 98, objectKind: "flor-roxa-seca", objectLabel: "Flor roxa seca", thought: "Uma flor roxa seca no meio das rosas. Secou e continuou roxa. Respeito demais isso." },
  { key: "foto-borrada-da-casa", sceneId: "casinha", title: "Uma foto borrada", detail: "Uma foto borrada encostada na parede da sala. Dá para ver gente rindo, mas nenhum rosto fica nítido por muito tempo.", spot: "parede da sala", x: 110, y: 150, objectKind: "foto-borrada", objectLabel: "Foto borrada", thought: "Uma foto borrada na sala. Tem gente rindo nela, mas o rosto foge quando eu olho. Estranho. Guarda." },
  { key: "livro-de-receitas-da-casa", sceneId: "casinha", title: "Um livro de receitas", detail: "Um livro de receitas na bancada da cozinha, com página marcada e cheiro fraco de bolo. Alguém cozinhava aqui com carinho.", spot: "bancada da cozinha", x: 232, y: 158, objectKind: "livro-de-receitas", objectLabel: "Livro de receitas", thought: "Um livro de receitas na cozinha! Página marcada, cheiro de bolo. Quem cozinhava aqui sabia das coisas." },
  { key: "agulha-e-linha-roxa-da-rua", sceneId: "rua", title: "Uma agulha e linha roxa", detail: "Uma agulha com linha roxa enrolada, perto da placa torta da encruzilhada. Pronta para costurar o que rasgou no caminho.", spot: "perto da placa torta", x: 112, y: 150, objectKind: "agulha-e-linha-roxa", objectLabel: "Agulha e linha roxa", thought: "Agulha e linha roxa na encruzilhada. Alguém ia costurar alguma coisa aqui. Agora é meu kit de emergência." },
  { key: "concha-da-capela", sceneId: "capela", title: "Uma concha", detail: "Uma concha no chão da capela, perto das conchinhas da Criança. O mar passou por aqui um dia, ou alguém trouxe o mar no bolso.", spot: "chão da capela, perto das conchinhas", x: 118, y: 150, objectKind: "concha", objectLabel: "Concha", thought: "Uma concha no chão da capela. Encostei no ouvido... só silêncio de capela mesmo. Guarda." },
  { key: "vela-vermelha-curta-da-capela", sceneId: "capela", title: "Uma vela vermelha curta", detail: "Uma vela vermelha curta no canto das velas, já queimada até a metade. A chama dela é pequena e não apaga com vento nenhum.", spot: "canto das velas", x: 262, y: 78, objectKind: "vela-vermelha-curta", objectLabel: "Vela vermelha curta", thought: "Uma vela vermelha curtinha, acesa e teimosa. Vento nenhum apaga. Gostei dela." },
  { key: "bilhete-queimado-da-capela", sceneId: "capela", title: "Um bilhete queimado", detail: "Um bilhete queimado nas bordas, perto da fogueira da capela. Só sobrou um pedaço de palavra, e nem ela dá para ler direito.", spot: "perto da fogueira da capela", x: 142, y: 88, objectKind: "bilhete-queimado", objectLabel: "Bilhete queimado", thought: "Um bilhete queimado perto da fogueira. Sobrou meia palavra. Meia palavra é quase uma história inteira, né?" },
  { key: "garrafa-de-areia-roxa-da-caverna", sceneId: "caverna", title: "Uma garrafa de areia roxa", detail: "Uma garrafa cheia de areia roxa no centro da caverna, tampada com rolha. A areia brilha um pouco quando a garrafa mexe.", spot: "centro da caverna", x: 150, y: 160, objectKind: "garrafa-de-areia-roxa", objectLabel: "Garrafa de areia roxa", thought: "Uma garrafa de areia roxa! Mexe e brilha. Isso é tesouro de pirata do pós-vida, certeza." },
  { key: "mapa-desenhado-da-caverna", sceneId: "caverna", title: "Um mapa desenhado", detail: "Um mapa desenhado a mão, dobrado perto da pedra lisa da caverna. Os caminhos dele não batem com lugar nenhum que Fantasminha conhece.", spot: "pedra lisa", x: 204, y: 144, objectKind: "mapa-desenhado", objectLabel: "Mapa desenhado", thought: "Um mapa desenhado a mão na caverna. Não bate com lugar nenhum daqui. Melhor ainda: é mapa de imaginação." },
  { key: "concha-fossilizada-da-caverna", sceneId: "caverna", title: "Uma concha fossilizada", detail: "Uma concha fossilizada na beira do lago subterrâneo, virada pedra de tanto tempo. O mar morou aqui antes de todo mundo.", spot: "lago subterrâneo", x: 232, y: 150, objectKind: "concha-fossilizada", objectLabel: "Concha fossilizada", thought: "Uma concha virada pedra no lago da caverna. O mar morou aqui antes de mim. Antes de todo mundo, né?" },
  { key: "galho-torto-da-floresta", sceneId: "floresta", title: "Um galho torto", detail: "Um galho torto perto do tronco caído da floresta, do tamanho certo para virar cajado de brincar.", spot: "perto do tronco caído da floresta", x: 96, y: 162, objectKind: "galho-torto", objectLabel: "Galho torto", thought: "Um galho torto, tamanho de cajado. Agora eu sou um fantasminha de cajado. Respeita." },
  { key: "fruta-roxa-da-floresta", sceneId: "floresta", title: "Uma fruta roxa", detail: "Uma fruta roxa caída embaixo da Árvore Bendita, redonda e brilhante. Cheiro doce, de fruta que esperou a hora certa.", spot: "embaixo da Árvore Bendita", x: 168, y: 148, objectKind: "fruta-roxa", objectLabel: "Fruta roxa", thought: "Uma fruta roxa embaixo da Árvore Bendita. Cheiro doce. Ela esperou a hora certa pra cair, né?" },
  { key: "taca-de-vinho-cheia-do-salao", sceneId: "salao", title: "Uma taça de vinho cheia", detail: "Uma taça de vinho cheia na mesa comprida do Salão Grande. Não derrama, não esvazia e não perde o brilho, esperando um brinde que nunca vem.", spot: "mesa comprida do Salão Grande", x: 160, y: 126, objectKind: "taca-de-vinho-cheia", objectLabel: "Taça de vinho cheia", thought: "Uma taça de vinho cheia na mesa do salão. Não derrama nunca. Um brinde, então. Tim." },
  { key: "chave-dourada-do-salao", sceneId: "salao", title: "Uma chave dourada", detail: "Uma chave dourada no tapete vermelho do Salão Grande, brilhando que nem pedaço do lustre que caiu.", spot: "tapete vermelho do salão", x: 132, y: 158, objectKind: "chave-dourada", objectLabel: "Chave dourada", thought: "Uma chave dourada no tapete vermelho! Chave de lugar rico, certeza. O que ela abre, eu descubro depois." },
  { key: "lenco-de-renda-da-cidade", sceneId: "cidade", title: "Um lenço de renda", detail: "Um lenço de renda dobrado na calçada, em frente à vitrine acesa da Cidade. Fino, branco e sem um fio fora do lugar.", spot: "calçada em frente à vitrine acesa", x: 214, y: 122, objectKind: "lenco-de-renda", objectLabel: "Lenço de renda", thought: "Um lenço de renda na calçada da Cidade. Fino que só. Alguém elegante passou por aqui." },
  { key: "leque-vermelho-da-cidade", sceneId: "cidade", title: "Um leque vermelho", detail: "Um leque vermelho aberto perto da fonte luminosa da Cidade, com desenho dourado nas varetas. Abre e fecha sem fazer barulho.", spot: "fonte luminosa da Cidade", x: 176, y: 168, objectKind: "leque-vermelho", objectLabel: "Leque vermelho", thought: "Um leque vermelho na fonte da Cidade. Abre, fecha, sem barulho. Chique demais pra mim, mas é meu agora." },
  { key: "espelho-pequeno-da-praia", sceneId: "praia", title: "Um espelho pequeno", detail: "Um espelho pequeno na areia escura da Praia, com moldura prateada. Reflete a lua grande mesmo quando ninguém está olhando.", spot: "areia da Praia", x: 150, y: 158, objectKind: "espelho-pequeno", objectLabel: "Espelho pequeno", thought: "Um espelho pequeno na areia da Praia. Olhei: eu, roxo, com a lua atrás. Tá bom, gostei da vista." },
  { key: "guarda-chuva-preto-da-rua", sceneId: "rua", title: "Um guarda-chuva preto", detail: "Um guarda-chuva preto fechado na beira da estrada da encruzilhada, esperando uma chuva que não marca hora.", spot: "beira da estrada", x: 66, y: 162, objectKind: "guarda-chuva-preto", objectLabel: "Guarda-chuva preto", thought: "Um guarda-chuva preto na beira da estrada. Quando chover, eu tô pronto. Fantasma prevenido, cara." },
  { key: "turibulo-da-rua", sceneId: "rua", title: "Um turíbulo", detail: "Um turíbulo de metal escuro sob o poste de luz roxa, pendurado nas correntinhas. Ainda guarda um cheiro fraco de fumaça antiga.", spot: "sob o poste de luz roxa", x: 222, y: 150, objectKind: "turibulo", objectLabel: "Turíbulo", thought: "Um turíbulo sob o poste da Rua, balançando nas correntinhas. Cheiro de fumaça antiga. Balança bonito, né?" },
  { key: "pedra-de-rio-do-rio", sceneId: "rio", title: "Uma pedra de rio", detail: "Uma pedra de rio lisa e redonda na margem, do lado dele. A água trabalhou nela por muito tempo, sem pressa nenhuma.", spot: "margem do rio", x: 188, y: 150, objectKind: "pedra-de-rio", objectLabel: "Pedra de rio", thought: "Uma pedra de rio, lisa de tanto a água passar. Paciência de pedra é outra coisa, né?" },
  { key: "corda-enrolada-do-rio", sceneId: "rio", title: "Uma corda enrolada", detail: "Uma corda enrolada na margem do rio, do lado dele, com nó bem feito na ponta. Pronta para amarrar o que precisar ficar.", spot: "margem do rio", x: 238, y: 158, objectKind: "corda-enrolada", objectLabel: "Corda enrolada", thought: "Uma corda enrolada na margem, nó bem feito. Quem enrolou sabia o que tava fazendo. Guarda." },
  { key: "bussola-quebrada-do-cais", sceneId: "cais", title: "Uma bússola quebrada", detail: "Uma bússola quebrada na beira do cais, com o ponteiro parado apontando para a água preta. Norte nenhum, mas muita história.", spot: "beira do cais", x: 168, y: 112, objectKind: "bussola-quebrada", objectLabel: "Bússola quebrada", thought: "Uma bússola quebrada no cais, ponteiro apontando pra água. Norte é pra lá, então. Confia." },
  { key: "rede-de-dormir-do-cais", sceneId: "cais", title: "Uma rede de dormir", detail: "Uma rede de dormir enrolada perto das caixas do cais, com tecido roxo gasto nas bordas. Balanço bom, de tarde quieta.", spot: "perto das caixas do cais", x: 72, y: 150, objectKind: "rede-de-dormir", objectLabel: "Rede de dormir", thought: "Uma rede de dormir no cais! Balanço de tarde quieta. Um dia eu testo, tá? Hoje só guardo." },
];

// ---------------------------------------------------------------------------
// Catálogo da aba Objetos (pedido da Rafa): todos os objetos que ele pode
// DESCOBRIR vivendo — os achados de cada lugar (só depois da dica) mais os
// objetos das descobertas — um do lado do outro, em grade. Antes de ele
// descobrir, o objeto é só sombra na aba (sem nome nem descrição); depois,
// a sprite fica colorida e passar o mouse (ou tocar) mostra a descrição.
// A mantinha não entra no catálogo, mas segue a mesma regra: só aparece
// depois da dica de um familiar, na cama do quarto. Provisões também não:
// são presente, não descoberta. Um kind, uma entrada: o sino pode vir
// da árvore torta ou da capela, mas é um objeto só no catálogo.
// ---------------------------------------------------------------------------

export interface ObjectCatalogEntry {
  kind: string;
  label: string;
  descricao: string;
  sceneId: SceneId;
  sceneNome: string;
}

export const OBJECT_CATALOG: ObjectCatalogEntry[] = (() => {
  const entries: ObjectCatalogEntry[] = [];
  const seen = new Set<string>();
  const push = (entry: ObjectCatalogEntry) => {
    if (seen.has(entry.kind)) return;
    seen.add(entry.kind);
    entries.push(entry);
  };
  // Agrupado por lugar, na ordem em que os lugares entram na vida dele.
  for (const sceneId of ["cemiterio", "casinha", "caverna", "capela", "floresta", "salao", "praia", "rua", "rio", "cais", "cidade"] as SceneId[]) {
    const def = sceneDef(sceneId);
    if (def.achado) {
      push({
        kind: def.achado.kind,
        label: objectLabelFor(def.achado.kind, null, def.achado.label),
        descricao: def.achado.historia,
        sceneId,
        sceneNome: def.nome,
      });
    }
    for (const discovery of DISCOVERY_POOL) {
      if (discovery.sceneId !== sceneId || !discovery.objectKind || !discovery.objectLabel) {
        continue;
      }
      push({
        kind: discovery.objectKind,
        label: discovery.objectLabel,
        descricao: discovery.detail,
        sceneId,
        sceneNome: def.nome,
      });
    }
  }
  return entries;
})();

export const OBJECT_CATALOG_KINDS: string[] = OBJECT_CATALOG.map((entry) => entry.kind);

/** O objeto (kind) por trás de um registro de descoberta, ou null quando a
 * descoberta não é um objeto (inscrição, eco, projeto concluído...). É o
 * que tira os objetos da Identidade: descoberta de objeto mora na aba
 * Objetos; o resto continua na Identidade. */
export function discoveryObjectKind(discoveryKey: string): string | null {
  if (discoveryKey === "sineta-ouro-lembrou") return "sininho";
  if (discoveryKey.startsWith("achado-")) {
    return sceneDef(discoveryKey.slice("achado-".length)).achado?.kind ?? null;
  }
  return DISCOVERY_POOL.find((d) => d.key === discoveryKey)?.objectKind ?? null;
}

// ---------------------------------------------------------------------------
// Objetos só com dica (Rafa, 23/12/2026): ele não tira objeto do nada —
// nem a chave antiga, nem a manta roxa. Um familiar conta onde o objeto
// está (sempre em OUTRA tela, nunca na que ele mora), a dica fica
// registrada como descoberta "dica-objeto-<kind>" e só depois disso o
// objeto aparece no lugar e pode ser pego. Antes da dica: invisível,
// inclicável, inexistente para ele. Uma dica de objeto pendente por vez:
// ele recebe, vai procurar, acha — e só então outra dica pode vir.
// ---------------------------------------------------------------------------

export interface ObjectHintTarget {
  kind: string;
  label: string;
  sceneId: SceneId;
  spot: string;
}

/** Onde cada objeto mora, na ordem em que as dicas tendem a sair:
 * primeiro a manta e a chave (o básico da vida dele), depois a mochila
 * e o resto do catálogo, lugar por lugar. */
export const OBJECT_HINT_TARGETS: ObjectHintTarget[] = (() => {
  const targets: ObjectHintTarget[] = [
    { kind: "mantinha", label: "Manta roxa", sceneId: "casinha", spot: "cama do quarto" },
  ];
  const seen = new Set(["mantinha"]);
  const push = (target: ObjectHintTarget) => {
    if (seen.has(target.kind)) return;
    seen.add(target.kind);
    targets.push(target);
  };
  // Achados de lugar (chave na casinha, cristal na caverna, sineta na
  // capela) e objetos das microdescobertas, com o spot real de cada um.
  for (const def of SCENE_DEFS) {
    if (!def.achado) continue;
    push({
      kind: def.achado.kind,
      label: objectLabelFor(def.achado.kind, null, def.achado.label),
      sceneId: def.id,
      spot: achadoSpot(def.id).spot,
    });
  }
  for (const discovery of DISCOVERY_POOL) {
    if (!discovery.objectKind || !discovery.objectLabel) continue;
    push({
      kind: discovery.objectKind,
      label: discovery.objectLabel,
      sceneId: discovery.sceneId,
      spot: discovery.spot,
    });
  }
  // Mochila é o item mais fácil (Rafa, 23/12/2026): a dica dela
  // sai primeiro, quase obrigação achar pelas dicas.
  const prioridade = ["bolsa", "mantinha", "chavezinha"];
  return targets.sort((a, b) => {
    // A sineta de ouro da capela é o item mais difícil de pegar
    // (Rafa, 23/12/2026): a dica dela é sempre a última da fila, e
    // ainda espera ele já ter achado bastante coisa (ver a trava na
    // escolha do alvo, na conversa com o familiar).
    if (a.kind === "sininho" || b.kind === "sininho") {
      return a.kind === "sininho" ? 1 : -1;
    }
    const pa = prioridade.indexOf(a.kind);
    const pb = prioridade.indexOf(b.kind);
    if (pa !== -1 || pb !== -1) {
      return (pa === -1 ? prioridade.length : pa) - (pb === -1 ? prioridade.length : pb);
    }
    return 0;
  });
})();

export const dicaObjetoKey = (kind: string): string => `dica-objeto-${kind}`;

/** Spot real do achado de cada lugar (onde o objeto espera depois da dica). */
export function achadoSpot(sceneId: string): SceneSpot {
  switch (sceneId) {
    case "casinha":
      return { ...HOUSE_SPOTS.sala };
    case "caverna":
      return sceneDef("caverna").spots.lazer;
    case "capela":
      return sceneDef("capela").spots.pensando;
    default:
      return sceneDef(sceneId).entrada;
  }
}

/** A fala da dica de objeto, na voz de quem conta. Quem nunca dá dica
 * (Feiticeiro, Galo, Galinha), quem só avisa sobre amizade (Árvore Bem
 * dita) e quem tem fala fixa/lúcida por um segundo (Criança, Senhora)
 * não entra aqui — a escolha do alvo já exclui essas chaves. */
export function dicaObjetoFala(
  npcKey: string,
  alvo: ObjectHintTarget,
): string {
  const lugar = sceneDef(alvo.sceneId).nome;
  const objeto = alvo.label.toLowerCase();
  switch (npcKey) {
    case "fogo":
      return `Ah, e escuta uma coisa de gato velho: tem uma ${objeto} esperando em ${lugar}, ${alvo.spot}. Vai lá com calma, que ela já é sua.`;
    case "maria":
      return `E mais uma coisa que eu vi lá de cima: em ${lugar}, ${alvo.spot}, tem uma ${objeto} esperando por você.`;
    case "dama":
      return `Em ${lugar}, ${alvo.spot}, há uma ${objeto}. Vá. Sem barulho.`;
    case "mestre":
      return `E escuta, que eu vou lhe ensinar um caminho: em ${lugar}, ${alvo.spot}, tem uma ${objeto} lhe esperando. Não é presente meu, meu caro — é coisa que já era sua, só estava longe.`;
    case "bode":
      return `E tem uma ${objeto} em ${lugar}, ${alvo.spot}. Pega logo e some.`;
    case "navy":
      return `Ah, ah, e eu sei de uma coisa! Tem uma ${objeto} em ${lugar}, ${alvo.spot}! Vai lá, vai lá, você é especial, merece!`;
    case "sapo":
      return `Coax! E olha só: em ${lugar}, ${alvo.spot}, tem uma ${objeto} coaxando seu nome. Dica de sapo, de presente.`;
    case "calmo":
      return `Em ${lugar}, ${alvo.spot}, uma ${objeto} espera. Sem pressa.`;
    case "pedra":
      return `Em ${lugar}... ${alvo.spot}... tem uma ${objeto}. Tá lá faz tempo. Esperando.`;
    case "morcego":
      return `Em ${lugar}, ${alvo.spot}, tem uma ${objeto}. Vi comendo. Vai lá.`;
    case "lua":
      return `E a lua me mostrou uma coisa: em ${lugar}, ${alvo.spot}, uma ${objeto} espera por você, quietinha.`;
    case "sol":
      return `E ESCUTA: em ${lugar}, ${alvo.spot}, tem uma ${objeto}! Vai buscar e não me enche!`;
    case "trapinha":
      return `Ah, e pra você, que eu gostei: em ${lugar}, ${alvo.spot}, tem uma ${objeto} largada lá. Corre antes que outro pegue, hein?`;
    case "lume":
      return `E tem uma ${objeto} em ${lugar}, ${alvo.spot}. Não esquenta, não tá pegando fogo. Ainda. Hehe.`;
    default:
      return `Ah, e tem uma ${objeto} em ${lugar}, ${alvo.spot}, esperando por você.`;
  }
}

// ---------------------------------------------------------------------------
// Identidade ativa: ele TESTA quem é — experimenta gostos, inventa rituais,
// opina sobre as próprias histórias, brinca com nomes possíveis sem fixar
// nenhum, revisita fragmentos antigos conectando com o que viveu. Dúvida
// fica em "descobrindo"; certeza só nasce de experiência de verdade.
// ---------------------------------------------------------------------------

export interface ExperimentDef {
  key: string;
  thought: string;
  action: string;
  diario: string;
  preference?: { itemKey: string; sentiment: Sentiment; label: string; note: string };
  // Revisita de nome já testado: a nota guardada evolui no mesmo item.
  atualizaNota?: boolean;
  fragment?: string;
}

// Catálogo de nomes possíveis da verdade de uma vida (Rafa, 23/12/2026):
// cada nome tem propriedades concretas que uma dica pode contar sem
// entregar a resposta — é curto ou comprido, dá pra falar empurrando o
// ar quantas vezes (sílabas), é o mesmo nome de um lugar ou coisa
// famosa, começa com a mesma letra de uma palavra conhecida, rima com
// outra. Dica de nome nasce dessas propriedades, nunca de impressão
// solta que qualquer nome teria.
export interface NomeInfo {
  nome: string;
  silabas: number;
  // "é o mesmo nome de ..." — lugar ou coisa famosa com o mesmo nome.
  famoso?: string;
  rima?: string;
}
export const NOMES_CATALOGO: NomeInfo[] = [
  { nome: "Sol", silabas: 1, famoso: "a estrela que acorda todo mundo de manhã" },
  { nome: "Mel", silabas: 1, famoso: "a coisa doce que a abelha faz" },
  { nome: "Flor", silabas: 1, famoso: "a coisa que nasce no jardim e cheira bem" },
  { nome: "Lia", silabas: 2, rima: "dia" },
  { nome: "Nilo", silabas: 2, famoso: "um rio famoso, bem longe daqui" },
  { nome: "Luar", silabas: 2, famoso: "a luz que a lua joga no chão" },
  { nome: "Vésper", silabas: 2, famoso: "a estrela que aparece no fim da tarde" },
  { nome: "Bento", silabas: 2, rima: "vento" },
  { nome: "Téo", silabas: 2, rima: "céu" },
  { nome: "Ciro", silabas: 2, rima: "giro" },
  { nome: "Orbe", silabas: 2, famoso: "uma palavra pra coisa redonda que gira, que nem planeta" },
  { nome: "Otto", silabas: 2 },
  { nome: "Íris", silabas: 2, famoso: "uma flor e também a parte colorida do olho" },
  { nome: "Nina", silabas: 2, rima: "esquina" },
  { nome: "Tomé", silabas: 2, rima: "café" },
  { nome: "Aurora", silabas: 3, famoso: "a luz que chega um pouco antes do sol" },
  { nome: "Marina", silabas: 3, rima: "esquina" },
  { nome: "Helena", silabas: 3, rima: "pena" },
  { nome: "Gabriel", silabas: 3 },
  { nome: "Alice", silabas: 3 },
  { nome: "Valentina", silabas: 4, rima: "esquina" },
  { nome: "Benício", silabas: 4 },
];
export const NOMES_POSSIVEIS = NOMES_CATALOGO.map((n) => n.nome);

const LETRA_PALAVRA: Record<string, string> = {
  a: "amora", b: "bolo", c: "casa", f: "fogo", g: "gato", l: "lua",
  m: "manhã", n: "noite", o: "ovo", s: "sombra", t: "terra", v: "vento",
  í: "íris", i: "ilha",
};

export function infoDoNome(nome: string): NomeInfo {
  const achado = NOMES_CATALOGO.find(
    (n) => n.nome.toLowerCase() === nome.toLowerCase(),
  );
  if (achado) return achado;
  // Nome construído fora do catálogo: sílabas estimadas pelos grupos
  // de vogais, o resto sai da escrita do próprio nome.
  const grupos = nome.toLowerCase().match(/[aeiouáéíóúâêôãõàü]+/g) ?? [];
  return { nome, silabas: Math.max(1, grupos.length) };
}

const VEZES_AR = ["uma vez só", "duas vezes", "três vezes", "quatro vezes", "cinco vezes"];
export function vezesDoAr(silabas: number): string {
  return VEZES_AR[silabas - 1] ?? `${silabas} vezes`;
}

/**
 * O nome testado combina com as dicas de nome que ele já ouviu?
 * Devolve o desencontro concreto quando não combina ("empurrei o ar
 * três vezes, mas o que eu ouvi foi duas"), ou null quando combina.
 */
export function desencontroNomeComDicas(
  nomeTestado: string,
  dicasNome: string[],
): string | null {
  const info = infoDoNome(nomeTestado);
  const letras = nomeTestado.replace(/[^A-Za-zÀ-ÿ]/g, "").length;
  for (const dica of dicasNome) {
    const d = dica.toLowerCase();
    const ar = d.match(/empurrando o ar (uma vez só|duas vezes|três vezes|quatro vezes)/);
    if (ar) {
      const esperado = VEZES_AR.indexOf(ar[1] as string) + 1;
      if (info.silabas !== esperado) {
        return `empurrei o ar ${vezesDoAr(info.silabas)} pra falar, mas o que eu ouvi foi ${vezesDoAr(esperado)}`;
      }
    }
    if (d.includes("bem curtinho") && letras > 3) return "esse nome é maior do que o nome curtinho que me contaram";
    if (d.includes("nome é curto") && letras > 5) return "esse nome é maior do que o nome curto que me contaram";
    if (d.includes("nome é comprido") && letras < 8) return "esse nome é menor do que o nome comprido que me contaram";
    if (d.includes("mesmo nome de") && !info.famoso) return "esse nome não é nome de lugar nem de coisa famosa nenhuma, e o meu era";
    const letra = d.match(/começa com a mesma letra de (\w+)/);
    if (letra) {
      const inicial = nomeTestado.charAt(0).toLowerCase();
      if (LETRA_PALAVRA[inicial] !== letra[1]) {
        return `esse nome não começa com a mesma letra de ${letra[1]}, que foi o que eu ouvi`;
      }
    }
  }
  return null;
}

export interface ExperimentContext {
  nome: string | null;
  genero?: Genero | null;
  sceneId: string;
  fragments: string[];
  lastStoryTitle: string | null;
  preferenceKeys: Set<string>;
  fragmentTexts: Set<string>;
  // Nome da verdade desta vida e dicas de nome já ouvidas: testar um
  // nome tem consequência — se é o dele e ele já ouviu dica, alguma
  // coisa encaixa; se não é e briga com uma dica ouvida, ele percebe
  // o desencontro concreto. Testar cedo demais, sem dica nenhuma, não
  // descarta o nome pra sempre: faltava ouvir mais, e ele revisita.
  nomeVerdadeiro?: string | null;
  dicasNome?: string[];
}

export function experimentCandidates(ctx: ExperimentContext): ExperimentDef[] {
  const list: ExperimentDef[] = [];
  const dicasNome = ctx.dicasNome ?? [];
  const verdadeiro = ctx.nomeVerdadeiro ?? null;
  const jaTestou = (n: string) =>
    ctx.preferenceKeys.has(`nome-possivel-${n.toLowerCase()}`);
  if (!ctx.nome && verdadeiro && jaTestou(verdadeiro) && dicasNome.length >= 2) {
    // Ele já testou o nome certo antes e não encaixou na hora. Com as
    // dicas juntadas, ele volta naquele nome e sente o encaixe.
    list.push({
      key: `nome-revisita-${verdadeiro.toLowerCase()}`,
      thought: `Voltei naquele nome que testei antes: ${verdadeiro}. ${verdadeiro}, ${verdadeiro}... agora, com o que eu já ouvi de mim, alguma coisa encaixou. Guardei, sem certeza ainda.`,
      action: `Testou de novo se chamar de ${verdadeiro}, depois de juntar as dicas que ouviu.`,
      diario: `Ele voltou ao nome ${verdadeiro}, que já tinha testado antes sem encaixar. Dessa vez, com as dicas juntadas, alguma coisa encaixou.`,
      preference: {
        itemKey: `nome-possivel-${verdadeiro.toLowerCase()}`,
        sentiment: "descobrindo",
        label: `O nome ${verdadeiro}`,
        note: `Testou se chamar ${verdadeiro} antes e não encaixou na hora. Depois de juntar as dicas que ouviu, testou de novo e alguma coisa encaixou. Ainda sem certeza.`,
      },
      atualizaNota: true,
    });
  }
  // Nome pra testar: de preferência um que combine com as dicas que
  // ele já ouviu — ele testa a partir do que sabe, não no escuro.
  const candidatosNome = NOMES_POSSIVEIS.filter((n) => !jaTestou(n));
  const nextName =
    candidatosNome.find((n) => desencontroNomeComDicas(n, dicasNome) == null) ??
    candidatosNome[0];
  if (!ctx.nome && nextName) {
    const ehODele = verdadeiro != null && nextName === verdadeiro;
    const desencontro = desencontroNomeComDicas(nextName, dicasNome);
    const encaixou = ehODele && dicasNome.length >= 2;
    list.push({
      key: `nome-${nextName.toLowerCase()}`,
      thought: encaixou
        ? `Hoje vou testar um nome: ${nextName}. ${nextName}, ${nextName}... pera. Alguma coisa encaixou com o que eu já ouvi de mim. Guardei, sem certeza ainda.`
        : desencontro
          ? `Hoje vou testar um nome: ${nextName}. ${nextName}, ${nextName}... hmm, ${desencontro}. Acho que não é esse.`
          : ehODele
            ? `Hoje vou testar um nome: ${nextName}. ${nextName}, ${nextName}... não encaixou ainda. Talvez falte eu ouvir mais de mim antes.`
            : `Hoje vou testar um nome: ${nextName}. ${nextName}, ${nextName}... combina comigo? Não soou eu, não. Devolvo sem drama.`,
      action: `Passou um tempo se chamando de ${nextName}, só para testar.`,
      diario: encaixou
        ? `Ele testou o nome ${nextName} e alguma coisa encaixou com as dicas que já tinha ouvido. Guardou, sem certeza ainda.`
        : desencontro
          ? `Ele testou o nome ${nextName}, mas não combinava com o que já tinha ouvido de si: ${desencontro}.`
          : `Ele testou o nome ${nextName} por um tempo, sem compromisso. Não encaixou ainda.`,
      preference: {
        itemKey: `nome-possivel-${nextName.toLowerCase()}`,
        sentiment: "descobrindo",
        label: `O nome ${nextName}`,
        note: encaixou
          ? `Testou se chamar ${nextName} e alguma coisa encaixou com as dicas que já tinha ouvido. Ainda sem certeza.`
          : desencontro
            ? `Testou se chamar ${nextName}, mas não combinava com o que já tinha ouvido de si: ${desencontro}.`
            : `Testou se chamar ${nextName} por um tempo. Não encaixou ainda.`,
      },
    });
  }
  // As perguntas de quem ele era como teste de si: ele observa, junta pista e
  // guarda em "descobrindo" — nunca pede a resposta à Guardiã.
  list.push(
    {
      key: "quatro-idade-que-sinto",
      thought: "Teste de hoje: quantos anos eu sinto que tinha? Junto as dicas que já recebi e comparo com o que sinto por dentro. Ainda não encontrei. Fica em descobrindo.",
      action: "Observou as próprias lembranças tentando sentir a idade que tinha.",
      diario: "Ele tentou sentir quantos anos tinha, juntando as dicas que já tem.",
      preference: { itemKey: "idade-que-eu-tinha", sentiment: "descobrindo", label: "Quantos anos ele tinha", note: "Juntando as dicas que recebeu sobre a idade dele. Ainda não encontrou." },
    },
    {
      key: "quatro-como-morri-pistas",
      thought: "Pensei em como eu morri hoje. Sem medo, tá? Não lembro de dor. Junto as dicas que recebi até encontrar. Ainda não encontrei.",
      action: "Juntou as dicas que tem sobre como morreu.",
      diario: "Ele pensou em como morreu e guardou as dicas que tem.",
      preference: { itemKey: "como-eu-morri", sentiment: "descobrindo", label: "Como ele morreu", note: "Sem lembrança de dor. Ele junta as dicas que recebeu até encontrar." },
    },
  );
  // Gênero não é explorado neste jogo (Rafa, 23/12/2026): sem
  // experimento, projeto nem assunto de Mortuário sobre isso.
  list.push(
    {
      key: "ritual-boa-noite-vizinhas",
      thought: "Inventei um ritual: boa-noite pra cada vizinha de pedra, uma por uma. Elas não respondem, mas aqui fica mais macio depois.",
      action: "Fez o ritual de boa-noite para as vizinhas de pedra, uma por uma.",
      diario: "Ele inventou um ritual de boa-noite para as lápides e fez pela primeira vez.",
      preference: { itemKey: "ritual-boa-noite", sentiment: "gosto", label: "O ritual de boa-noite das vizinhas", note: "Inventou sozinho: desejar boa noite a cada lápide, sem pular nenhuma. O cemitério fica mais macio depois." },
      fragment: "Inventou um ritual de boa-noite para as vizinhas de pedra — e percebeu que criar rituais o faz se sentir em casa.",
    },
    {
      key: "amora-azeda",
      thought: "Provei a amora mais verde da amoreira, a azeda. Fiz careta espectral. Careta grande. ...tá, admito: tem seu charme. Não sei se gosto ou se respeito. Fica em descobrindo.",
      action: "Provou a amora azeda de propósito, só para testar o próprio gosto.",
      diario: "Ele testou o próprio paladar com a amora mais azeda da amoreira.",
      preference: { itemKey: "amora-azeda", sentiment: "descobrindo", label: "Amora azeda", note: "Provou de propósito e fez careta — mas achou que tem seu charme. Ainda está decidindo." },
    },
    {
      key: "pes-na-agua-fria",
      thought: "Testei: pé espectral na névoa gelada perto do Cruzeiro de almas, de manhã cedo. Não. Não, não. Névoa gelada de manhã não é pra mim. Descobri um desgosto de verdade, com experiência e tudo.",
      action: "Testou a névoa gelada da manhã e decidiu: não gosta.",
      diario: "Ele descobriu um desgosto de verdade: névoa gelada de manhã cedo.",
      preference: { itemKey: "agua-gelada-de-manha", sentiment: "desgosto", label: "Névoa gelada de manhã", note: "Testou de propósito perto do Cruzeiro de almas e decidiu com convicção: não é para ele." },
    },
    {
      key: "assobiar-melodia",
      thought: "Inventei uma melodia assobiando sem boca. Três notas tortas que voltam sempre pro mesmo lugar. É minha. Se um dia eu lembrar de onde vim, aposto que tinha música lá.",
      action: "Inventou uma melodia própria, assobiando baixo pelo cemitério.",
      diario: "Ele inventou uma melodia própria e passou um tempo assobiando pelo cemitério.",
      preference: { itemKey: "melodia-inventada", sentiment: "gosto", label: "A melodia que ele inventou", note: "Três notas tortas que voltam sempre para o mesmo lugar. Assobia sem boca." },
      fragment: "Inventou uma melodia própria, de três notas tortas — e percebeu que criar coisas o ajuda a saber quem é.",
    },
    {
      key: "organizar-objetos-por-cor",
      thought: "Organizei por cor as coisas que estão ao meu alcance aqui — as das minhas mãos e as do chão perto. Roxo com roxo, brilhante com brilhante. Ficou bonito. Ficou... meu. Não sei se sou organizado ou se só gosto de roxo. Descobrindo.",
      action: "Organizou por cor os objetos ao alcance dele, só para ver como ficava.",
      diario: "Ele organizou por cor os objetos ao alcance dele, testando se é organizado ou só apaixonado por roxo.",
      preference: { itemKey: "organizar-por-cor", sentiment: "descobrindo", label: "Organizar as coisas por cor", note: "Testou e achou bonito. Não sabe se é organização ou só amor pelo roxo." },
    },
    {
      key: "contar-vaga-lumes-tras-pra-frente",
      thought: "Hoje contei os vaga-lumes de trás pra frente. Não fez sentido nenhum. Perdi a conta mais rápido ainda. E ri sozinho no escuro, que nem um fantasma feliz. Acho que eu sou um fantasma feliz, na maioria dos dias.",
      action: "Contou vaga-lumes de trás para frente e riu sozinho no escuro.",
      diario: "Ele percebeu, rindo sozinho no escuro, que na maioria dos dias é um fantasma feliz.",
      fragment: "Percebeu que, na maioria dos dias, é um fantasma feliz — e que isso também é uma forma de saber quem é.",
    },
  );
  if (ctx.lastStoryTitle) {
    list.push({
      key: `opiniao-${ctx.lastStoryTitle}`,
      thought: `Reli na cabeça a minha história “${ctx.lastStoryTitle}”. Opinião sincera de autor: o começo é bom, o meio é meu favorito e o fim... o fim eu ainda quero mexer. Ter opinião sobre o que eu crio me faz sentir autor de verdade.`,
      action: `Formou uma opinião sobre a própria história: “${ctx.lastStoryTitle}”.`,
      diario: `Ele opinou sobre a própria história “${ctx.lastStoryTitle}” — começo bom, meio favorito, fim ainda por mexer.`,
      preference: { itemKey: "opinar-sobre-historias", sentiment: "gosto", label: "Opinar sobre as próprias histórias", note: "Relê o que escreveu e forma opinião de autor: o que funciona, o que quer mexer, o que ama." },
    });
  }
  if (ctx.fragments.length > 0) {
    const old = ctx.fragments[0] as string;
    list.push({
      key: `revisitar-fragmento-${ctx.fragments.length}`,
      thought: `Lembrei de um fragmento antigo meu: “${old}” Na época eu só guardei. Hoje eu conecto com o que vivi depois — e o fragmento faz mais sentido agora. Eu tô virando alguém, pedaço por pedaço.`,
      action: "Revisitou um fragmento antigo e conectou com o que viveu depois.",
      diario: "Ele revisitou um fragmento antigo de si e conectou com experiências novas.",
      fragment: "Revisitou um fragmento antigo e percebeu que o fragmento faz mais sentido agora: está virando alguém, pedaço por pedaço.",
    });
  }
  if (ctx.sceneId === "caverna") {
    list.push({
      key: "cantar-com-cristais",
      thought: "Cantei baixo pros cristais e eles devolveram um brilho diferente. Ou eu imaginei. Se imaginei forte o bastante, virou verdade um pouco — e eu gosto dessa verdade.",
      action: "Cantou baixo para os cristais da caverna.",
      diario: "Ele cantou para os cristais da caverna e jura que eles responderam brilhando.",
      preference: { itemKey: "cantar-para-cristais", sentiment: "gosto", label: "Cantar para os cristais", note: "Canta baixo na caverna e escuta o brilho de volta. Imaginação ou não, ele gosta." },
    });
  }
  return list.filter(
    (exp) =>
      // Revisita ao nome já testado atualiza a nota da preferência que
      // já existe: não some no filtro de duplicado.
      (!exp.preference ||
        exp.atualizaNota ||
        !ctx.preferenceKeys.has(exp.preference.itemKey)) &&
      (!exp.fragment || !ctx.fragmentTexts.has(exp.fragment)),
  );
}


export function activityDurationMs(state: StateRow, activity: Activity, at: number): number {
  const { hour } = ghostClockOf(state.bornAt, at);
  const planned = plannedDurationMs(state, activity, hour);
  // Objeto de necessidade: interação de no máximo 3s reais, com a
  // barrinha subindo inteira até 100 nesse tempo (Rafa, 23/12/2026).
  if (
    activity === "comendo" ||
    activity === "banheiro" ||
    activity === "banho" ||
    activity === "lazer"
  ) {
    return INTERACAO_OBJETO_MS;
  }
  // Sono: dorme até a barrinha chegar a 100 — de 0 a 100 em 4h dele,
  // proporcional ao que falta quando deita.
  if (activity === "dormindo") return planned;
  return planned;
}

function plannedDurationMs(state: StateRow, activity: Activity, hour: number): number {
  switch (activity) {
    case "dormindo": {
      // 0 a 100 em 4h dele: o tempo de sono é o que falta para
      // encher a barrinha nessa taxa, de dia ou de noite.
      void hour;
      const hours = Math.max(0, (100 - state.sono) / SONO_RESTORE_POR_HORA);
      return hours * REAL_MS_PER_GHOST_HOUR;
    }
    case "comendo":
    case "banheiro":
    case "banho":
    case "lazer":
      return INTERACAO_OBJETO_MS;
    case "vagando":
      return ghostMinutesToRealMs(35 + Math.random() * 35);
    case "pensando":
      return ghostMinutesToRealMs(35 + Math.random() * 30);
  }
}



export interface AdvanceResult {
  state: StateRow;
  newMessages: number;
  daysPassed: number;
}

/**
 * Avança a vida dele até `now`, decisão por decisão. Registra o fluxo de
 * pensamentos (início, durante e transição), histórias no Livro do Fantasma,
 * gostos/desgostos descobertos vivendo e pedidos no mortuário.
 */
// Intervalo sem busca da interface maior que isto = jogo fechado: o tempo
// dele não passa. A interface aberta busca o mundo a cada 5 segundos.
const PAUSA_OFFLINE_MS = 90_000;

/**
 * Desloca/reescala instantes guardados em várias tabelas com UM UPDATE
 * por tabela (CASE preserva nulo e zero, que nem o loop linha a linha
 * fazia). Antes era um UPDATE aguardado por linha — centenas de idas
 * ao banco em sequência a cada reabertura depois de 90s fechado, e a
 * tela ficava presa no "Acordando na Praça do Cemitério…" (Rafa,
 * 23/12/2026: "Fantasminha n ta abrindo"). Agora são ~16 comandos.
 */
async function atualizarInstantesEmMassa(
  ctx: Ctx,
  tabelas: Array<[unknown, Array<{ name: string }>]>,
  expressao: (coluna: SQL) => SQL,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  for (const [tabela, colunas] of tabelas) {
    const sets = colunas.map((coluna) => {
      const id = sql`${sql.identifier(coluna.name)}`;
      return sql`${id} = CASE WHEN ${id} > 0 THEN ${expressao(id)} ELSE ${id} END`;
    });
    await db.run(
      sql`UPDATE ${sql.identifier(getTableName(tabela as never))} SET ${sql.join(sets, sql`, `)}`,
    );
  }
}

/**
 * Mudança de escala do relógio (Rafa, 23/12/2026: dia dele de
 * 24 minutos reais para 6 minutos reais temporariamente, 1 hora dele
 * a cada 15 segundos nossos, passando por 12 minutos). Na primeira abertura, todos os instantes
 * guardados são reescalados uma única vez em torno do ponto de parada
 * (lastTickAt): ele continua exatamente no mesmo dia e hora dele, com os
 * mesmos intervalos em tempo dele (cooldowns, esperas, fim da atividade),
 * e daí em diante o dia anda na nova velocidade. Sem isso, trocar a
 * constante dobraria o dia dele de uma vez. A pausa offline roda depois,
 * então tempo fechado continua não contando.
 */
async function aplicarNovoRelogio(ctx: Ctx, state: StateRow): Promise<void> {
  if (state.diaRealMs === REAL_MS_PER_GHOST_DAY) return;
  const db = ctx.db<typeof schema>();
  const anchor = state.lastTickAt;
  const fator = REAL_MS_PER_GHOST_DAY / state.diaRealMs;
  const escala = (v: number | null) =>
    v == null || v === 0 ? v : Math.round(anchor + (v - anchor) * fator);
  state.bornAt = escala(state.bornAt) ?? state.bornAt;
  state.activityEndsAt = escala(state.activityEndsAt) ?? state.activityEndsAt;
  state.sceneEnteredAt = escala(state.sceneEnteredAt) ?? state.sceneEnteredAt;
  state.lastGhostMessageAt =
    escala(state.lastGhostMessageAt) ?? state.lastGhostMessageAt;
  state.ultimoFeedbackPensamentoAt =
    escala(state.ultimoFeedbackPensamentoAt) ?? state.ultimoFeedbackPensamentoAt;
  state.currentSpotUntil = escala(state.currentSpotUntil);
  state.cuidadoComecaEm = escala(state.cuidadoComecaEm);
  state.finalEm = escala(state.finalEm);
  // O registro da última ordem da Guardiã reescala junto, que nem
  // todo instante guardado (hoje é só registro, sem trava).
  state.ordemGuardiaEm = escala(state.ordemGuardiaEm);
  state.navyLiberadoEm = escala(state.navyLiberadoEm);
  state.navyDesafioAt = escala(state.navyDesafioAt);
  state.ultimaAmostraObjetosEm =
    escala(state.ultimaAmostraObjetosEm) ?? state.ultimaAmostraObjetosEm;
  state.diaRealMs = REAL_MS_PER_GHOST_DAY;
  await db.update(schema.ghostState).set({
    bornAt: state.bornAt,
    activityEndsAt: state.activityEndsAt,
    sceneEnteredAt: state.sceneEnteredAt,
    lastGhostMessageAt: state.lastGhostMessageAt,
    ultimoFeedbackPensamentoAt: state.ultimoFeedbackPensamentoAt,
    currentSpotUntil: state.currentSpotUntil,
    cuidadoComecaEm: state.cuidadoComecaEm,
    finalEm: state.finalEm,
    ordemGuardiaEm: state.ordemGuardiaEm,
    navyLiberadoEm: state.navyLiberadoEm,
    navyDesafioAt: state.navyDesafioAt,
    ultimaAmostraObjetosEm: state.ultimaAmostraObjetosEm,
    diaRealMs: state.diaRealMs,
  }).where(eq(schema.ghostState.id, 1));
  await atualizarInstantesEmMassa(
    ctx,
    [
      [schema.messages, [schema.messages.createdAt]],
      [schema.events, [schema.events.createdAt]],
      [schema.provisions, [schema.provisions.usedAt, schema.provisions.createdAt]],
      [schema.fragments, [schema.fragments.createdAt]],
      [schema.scenes, [schema.scenes.discoveredAt, schema.scenes.requestedAt, schema.scenes.permissionGrantedAt, schema.scenes.permissionDeniedAt, schema.scenes.lastVisitedAt, schema.scenes.createdAt, schema.scenes.updatedAt]],
      [schema.worldObjects, [schema.worldObjects.createdAt, schema.worldObjects.updatedAt]],
      [schema.tabReadState, [schema.tabReadState.seenPreferenceAt, schema.tabReadState.identityMarkerPreferenceAt, schema.tabReadState.updatedAt]],
      [schema.thoughts, [schema.thoughts.createdAt]],
      [schema.ghostStories, [schema.ghostStories.createdAt]],
      [schema.ghostPreferences, [schema.ghostPreferences.createdAt, schema.ghostPreferences.updatedAt]],
      [schema.ghostProjects, [schema.ghostProjects.createdAt, schema.ghostProjects.updatedAt, schema.ghostProjects.lastStepAt]],
      [schema.ghostDiscoveries, [schema.ghostDiscoveries.createdAt]],
      [schema.ghostReactions, [schema.ghostReactions.createdAt, schema.ghostReactions.animadaEm, schema.ghostReactions.aprendidaEm]],
      [schema.ghostAffinities, [schema.ghostAffinities.updatedAt]],
      [schema.ghostMilestones, [schema.ghostMilestones.createdAt, schema.ghostMilestones.celebradoEm]],
      [schema.ghostNpcs, [schema.ghostNpcs.apareceuEm, schema.ghostNpcs.interagiuEm, schema.ghostNpcs.anuncioEncontroEm, schema.ghostNpcs.createdAt, schema.ghostNpcs.updatedAt]],
      [schema.ghostNpcEncounters, [schema.ghostNpcEncounters.createdAt]],
      [schema.guardianProfile, [schema.guardianProfile.chosenAt]],
      [schema.ghostLivesArchive, [schema.ghostLivesArchive.encerradaEm]],
      [schema.ghostObjectHold, [schema.ghostObjectHold.updatedAt]],
      [schema.bancoRuns, [schema.bancoRuns.iniciadaEm, schema.bancoRuns.encerradaEm, schema.bancoRuns.createdAt, schema.bancoRuns.updatedAt]],
      [schema.bancoConteudo, [schema.bancoConteudo.createdAt]],
    ],
    (coluna) =>
      sql`CAST(ROUND(${anchor} + (${coluna} - ${anchor}) * ${fator}) AS INTEGER)`,
  );
}

/**
 * Desconta o tempo fechado: desloca o nascimento e todos os instantes
 * guardados pelo tamanho do intervalo, para o relógio dele retomar do
 * mesmo ponto. Nada é gerado pelo período fechado.
 */
async function aplicarPausaOffline(
  ctx: Ctx,
  state: StateRow,
  now: number,
  gapForcado?: number,
): Promise<void> {
  const gap = gapForcado ?? now - state.lastTickAt;
  if (gap <= 0) return;
  if (gapForcado == null && (gap <= PAUSA_OFFLINE_MS || state.aguardandoAdjetivos)) return;
  const db = ctx.db<typeof schema>();
  const shift = (v: number | null) => (v == null || v === 0 ? v : v + gap);
  state.bornAt += gap;
  state.lastTickAt =
    gapForcado == null ? now : state.lastTickAt + gap;
  state.activityEndsAt += gap;
  state.sceneEnteredAt = shift(state.sceneEnteredAt) ?? state.sceneEnteredAt;
  state.lastGhostMessageAt = shift(state.lastGhostMessageAt) ?? state.lastGhostMessageAt;
  state.ultimoFeedbackPensamentoAt =
    shift(state.ultimoFeedbackPensamentoAt) ?? state.ultimoFeedbackPensamentoAt;
  // O final também pausa com o jogo fechado: sem deslocar finalEm, a
  // transcendência "andaria" offline e ele já apareceria descansando
  // na covinha ao reabrir, sem a Guardiã ver animação nenhuma.
  state.finalEm = shift(state.finalEm);
  state.currentSpotUntil = shift(state.currentSpotUntil);
  // A espera de 1 minuto real após necessidade em casa também
  // pausa: tempo de jogo fechado/pausado não conta nela.
  state.casaNecessidadeLiberadoEm = shift(state.casaNecessidadeLiberadoEm);
  // O registro da última ordem da Guardiã também pausa: tempo
  // fechado não envelhece instante guardado nenhum.
  state.ordemGuardiaEm = shift(state.ordemGuardiaEm);
  // O caminho até a área do objeto também pausa: fechado no meio da
  // andada, ele retoma andando de onde parou, sem a barrinha encher.
  state.cuidadoComecaEm = shift(state.cuidadoComecaEm);
  // A amostra do objeto mais segurado também pausa: tempo de jogo
  // fechado não conta como segurando objeto.
  state.ultimaAmostraObjetosEm =
    shift(state.ultimaAmostraObjetosEm) ?? state.ultimaAmostraObjetosEm;
  await db.update(schema.ghostState).set({
    bornAt: state.bornAt, lastTickAt: state.lastTickAt,
    activityEndsAt: state.activityEndsAt, sceneEnteredAt: state.sceneEnteredAt,
    lastGhostMessageAt: state.lastGhostMessageAt,
    ultimoFeedbackPensamentoAt: state.ultimoFeedbackPensamentoAt,
    finalEm: state.finalEm,
    currentSpotUntil: state.currentSpotUntil,
    casaNecessidadeLiberadoEm: state.casaNecessidadeLiberadoEm,
    ordemGuardiaEm: state.ordemGuardiaEm,
    cuidadoComecaEm: state.cuidadoComecaEm,
    ultimaAmostraObjetosEm: state.ultimaAmostraObjetosEm,
  }).where(eq(schema.ghostState.id, 1));
  // Instantes das outras tabelas andam junto, preservando intervalos
  // (espera do familiar, cooldowns, ordenação) sem inventar vida offline.
  await atualizarInstantesEmMassa(
    ctx,
    [
      [schema.messages, [schema.messages.createdAt]],
      [schema.events, [schema.events.createdAt]],
      [schema.provisions, [schema.provisions.usedAt, schema.provisions.createdAt]],
      [schema.fragments, [schema.fragments.createdAt]],
      [schema.scenes, [schema.scenes.discoveredAt, schema.scenes.requestedAt, schema.scenes.permissionGrantedAt, schema.scenes.permissionDeniedAt, schema.scenes.lastVisitedAt, schema.scenes.createdAt, schema.scenes.updatedAt]],
      [schema.worldObjects, [schema.worldObjects.createdAt, schema.worldObjects.updatedAt]],
      [schema.tabReadState, [schema.tabReadState.seenPreferenceAt, schema.tabReadState.identityMarkerPreferenceAt, schema.tabReadState.updatedAt]],
      [schema.thoughts, [schema.thoughts.createdAt]],
      [schema.ghostStories, [schema.ghostStories.createdAt]],
      [schema.ghostPreferences, [schema.ghostPreferences.createdAt, schema.ghostPreferences.updatedAt]],
      [schema.ghostProjects, [schema.ghostProjects.createdAt, schema.ghostProjects.updatedAt, schema.ghostProjects.lastStepAt]],
      [schema.ghostDiscoveries, [schema.ghostDiscoveries.createdAt]],
      [schema.ghostReactions, [schema.ghostReactions.createdAt, schema.ghostReactions.animadaEm, schema.ghostReactions.aprendidaEm]],
      [schema.ghostAffinities, [schema.ghostAffinities.updatedAt]],
      [schema.ghostMilestones, [schema.ghostMilestones.createdAt, schema.ghostMilestones.celebradoEm]],
      [schema.ghostNpcs, [schema.ghostNpcs.apareceuEm, schema.ghostNpcs.interagiuEm, schema.ghostNpcs.anuncioEncontroEm, schema.ghostNpcs.createdAt, schema.ghostNpcs.updatedAt]],
      [schema.ghostNpcEncounters, [schema.ghostNpcEncounters.createdAt]],
    ],
    (coluna) => sql`${coluna} + ${gap}`,
  );
}

/**
 * Pausar/retomar o tempo (Rafa, 23/12/2026): botão no canto superior,
 * no meio da tela. Pausar avança a vida até agora e congela tudo —
 * relógio dele, necessidades, decisões, familiares, descobertas,
 * Mortuário e até a transcendência. Retomar desloca todos os
 * instantes guardados pelo tamanho da pausa (que nem a pausa
 * offline), e ele continua exatamente de onde parou, sem pulo.
 */
export async function alternarPausaTempo(
  ctx: Ctx,
  pausar: boolean,
  now: number,
): Promise<{ ok: boolean; pausado: boolean; aviso: string | null }> {
  const db = ctx.db<typeof schema>();
  const state = await ensureWorld(ctx, now);
  if (pausar) {
    if (state.tempoPausadoEm != null) {
      return { ok: true, pausado: true, aviso: "O tempo já está pausado." };
    }
    // Anda até o instante do clique e só então congela.
    await advanceWorld(ctx, now);
    const [atual] = await db
      .select()
      .from(schema.ghostState)
      .where(eq(schema.ghostState.id, 1));
    if (!atual) return { ok: false, pausado: false, aviso: "Fantasminha ainda não acordou." };
    await db
      .update(schema.ghostState)
      .set({ tempoPausadoEm: now })
      .where(eq(schema.ghostState.id, 1));
    return { ok: true, pausado: true, aviso: "Tempo pausado. Tudo congelado." };
  }
  if (state.tempoPausadoEm == null) {
    return { ok: true, pausado: false, aviso: "O tempo já está andando." };
  }
  const gap = Math.max(0, now - state.tempoPausadoEm);
  state.tempoPausadoEm = null;
  await db
    .update(schema.ghostState)
    .set({ tempoPausadoEm: null })
    .where(eq(schema.ghostState.id, 1));
  if (gap > 0) await aplicarPausaOffline(ctx, state, now, gap);
  return { ok: true, pausado: false, aviso: "Tempo retomado, de onde parou." };
}

// Fases do final (Rafa, 23/12/2026), contadas do instante em que a
// transcendência começou (finalEm): 0–6s ele transcende onde estiver,
// com brilho e agradecimento; aos 6s volta à Praça do Cemitério e vai
// até a covinha dele; aos 16s já entrou nela e descansou em paz
// ("concluido") — popup do resumo e, se ela disser não, praça estável
// só com os vaga-lumes e o Nova alma piscando. A interface espelha
// estes mesmos tempos para a animação andar suave entre as buscas.
export const FINAL_SEGUINDO_MS = 6_000;
export const FINAL_CONCLUIDO_MS = 16_000;

/**
 * Instante em que TODAS as necessidades chegam a 0% na atividade
 * atual (null se alguma está subindo — cuidando de uma, as outras
 * descem, mas o desmaio só vem quando nenhuma sobra). Travado a 20%
 * esperando cuidado, ele fica parado e as barrinhas continuam
 * descendo até a Guardiã mandar cuidar; se tudo zerar, desmaia.
 */
function instanteTodasZeradas(state: StateRow): number | null {
  const decay = state.activity === "dormindo" ? DECAY_ASLEEP : DECAY_AWAKE;
  const restore = RESTORE[state.activity];
  let maisTarde = state.lastTickAt;
  for (const key of NEED_KEYS) {
    if (restore && restore.need === key) {
      // Subindo: durante esta atividade ela não zera (e se já está
      // em 0, sobe na hora) — sem desmaio neste trecho.
      return null;
    }
    if (state[key] <= 0) continue;
    if (decay[key] <= 0) return null;
    const at = state.lastTickAt + (state[key] / decay[key]) * REAL_MS_PER_GHOST_HOUR;
    if (at > maisTarde) maisTarde = at;
  }
  return maisTarde;
}

/**
 * Registra o desmaio (Rafa, 23/12/2026): todas as necessidades em
 * 0%, ele cai no chão onde estiver e não levanta mais nesta vida.
 * O relógio dele congela no instante do desmaio (born_at acompanha
 * o tempo real daqui em diante, que nem no final), o cenário fica
 * igual e nada mais é interativo — só observar e Nova alma.
 */
async function registrarDesmaio(
  ctx: Ctx,
  state: StateRow,
  at: number,
  now: number,
): Promise<StateRow> {
  const db = ctx.db<typeof schema>();
  const quem = state.nome ?? "Fantasminha";
  for (const key of NEED_KEYS) state[key] = 0;
  state.activity = "pensando";
  state.thought = "...";
  state.wantsToVisitSceneId = null;
  state.currentSpotId = null;
  state.currentSpotUntil = null;
  await addEventAt(ctx, state, "cuidado",
    `${quem} desmaiou por falta de cuidados ${state.guardiaoTitulo === "guardiao" ? "do Guardião" : "da Guardiã"}. Todas as necessidades chegaram a 0% e ${quem} não deve acordar tão cedo.`,
    at);
  // Congela o relógio dele no instante do desmaio.
  const delta = Math.max(0, now - at);
  state.bornAt += delta;
  if (state.sceneEnteredAt > 0) state.sceneEnteredAt += delta;
  state.desmaiadoEm = now;
  state.lastTickAt = now;
  state.activityEndsAt = now + 60_000;
  await db.update(schema.ghostState).set({
    bornAt: state.bornAt,
    lastTickAt: state.lastTickAt,
    fome: 0, banheiro: 0, banho: 0, lazer: 0, sono: 0,
    activity: state.activity,
    activityEndsAt: state.activityEndsAt,
    thought: state.thought,
    sceneEnteredAt: state.sceneEnteredAt,
    wantsToVisitSceneId: null,
    currentSpotId: null,
    currentSpotUntil: null,
    desmaiadoEm: state.desmaiadoEm,
  }).where(eq(schema.ghostState.id, 1));
  return state;
}

/** Desmaiado: nada anda — relógio congelado, cenário igual, só observar. */
async function congelarDesmaiado(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<StateRow> {
  const db = ctx.db<typeof schema>();
  const delta = Math.max(0, now - state.lastTickAt);
  state.bornAt += delta;
  if (state.sceneEnteredAt > 0) state.sceneEnteredAt += delta;
  state.lastTickAt = now;
  state.activityEndsAt = now + 60_000;
  state.wantsToVisitSceneId = null;
  state.currentSpotId = null;
  state.currentSpotUntil = null;
  await db.update(schema.ghostState).set({
    bornAt: state.bornAt,
    lastTickAt: state.lastTickAt,
    activityEndsAt: state.activityEndsAt,
    sceneEnteredAt: state.sceneEnteredAt,
    wantsToVisitSceneId: null,
    currentSpotId: null,
    currentSpotUntil: null,
  }).where(eq(schema.ghostState.id, 1));
  return state;
}

export async function advanceWorld(
  ctx: Ctx,
  now: number,
  opts: {
    /** "Pular o sono?" desloca o relógio de propósito: a pausa offline
     * NÃO pode desfazer o pulo (era o bug do botão que não respondia). */
    ignorarPausaOffline?: boolean;
    /** Ao fim deste sono ele acorda de verdade, sem voltar a dormir. */
    acordarAoFimDoSono?: boolean;
  } = {},
): Promise<AdvanceResult> {
  const db = ctx.db<typeof schema>();
  const state = await ensureWorld(ctx, now);
  // Pausar tempo (Rafa, 23/12/2026): congelado é congelado — relógio,
  // necessidades, decisões, familiares, descobertas e final não andam
  // até a Guardiã retomar pelo botão no topo da tela.
  if (state.tempoPausadoEm != null) {
    return { state, newMessages: 0, daysPassed: 0 };
  }
  await aplicarNovoRelogio(ctx, state);
  if (!opts.ignorarPausaOffline) await aplicarPausaOffline(ctx, state, now);
  // Vida nova aguardando a caixa dos 3 adjetivos: nada anda até a
  // Guardiã preencher os três e a vida começar de verdade. E o tempo
  // nasce pausado sozinho (Rafa, 24/12/2026): enquanto ela decide os
  // adjetivos, o relógio NÃO corre — ele só despausa quando ela clica
  // em começar a vida (beginLife limpa a pausa e reancora o Dia 1).
  // Vida criada antes desta regra e ainda aguardando entra no mesmo
  // trilho na primeira abertura: congela no instante em que parou,
  // com o relógio reancorado para o Dia 1 às 3h da manhã.
  if (state.aguardandoAdjetivos) {
    if (state.tempoPausadoEm == null) {
      const novoBornAt = state.lastTickAt - 3 * REAL_MS_PER_GHOST_HOUR;
      const deltaReancora = novoBornAt - state.bornAt;
      state.bornAt = novoBornAt;
      state.tempoPausadoEm = state.lastTickAt;
      await db
        .update(schema.ghostState)
        .set({ bornAt: state.bornAt, tempoPausadoEm: state.tempoPausadoEm })
        .where(eq(schema.ghostState.id, 1));
      // A reancoragem move o bornAt: os instantes dos registros do
      // nascimento andam junto pelo mesmo delta (Rafa, 24/12/2026),
      // para nenhum carimbo — Livro incluído — ficar na âncora antiga
      // enquanto o relógio já recomeçou no Dia 1 às 3h.
      if (deltaReancora !== 0) {
        await atualizarInstantesEmMassa(
          ctx,
          [
            [schema.messages, [schema.messages.createdAt]],
            [schema.events, [schema.events.createdAt]],
            [schema.fragments, [schema.fragments.createdAt]],
            [schema.thoughts, [schema.thoughts.createdAt]],
            [schema.ghostStories, [schema.ghostStories.createdAt]],
            [schema.ghostNpcEncounters, [schema.ghostNpcEncounters.createdAt]],
            [schema.ghostMilestones, [schema.ghostMilestones.createdAt, schema.ghostMilestones.celebradoEm]],
          ],
          (coluna) => sql`${coluna} + ${deltaReancora}`,
        );
      }
    }
    return { state, newMessages: 0, daysPassed: 0 };
  }
  // Desmaiado por falta de cuidados (Rafa, 23/12/2026): não levanta
  // mais nesta vida. Nada simula, nada é interativo, não muda de
  // lugar — o cenário continua igual, só para observar, com o Nova
  // alma brilhando. Vida antiga que já estava com tudo em 0% desmaia
  // na primeira abertura desta regra.
  if (state.desmaiadoEm != null) {
    return { state: await congelarDesmaiado(ctx, state, now), newMessages: 0, daysPassed: 0 };
  }
  if (!state.finalEstado && todasNecessidadesZeradas(state)) {
    return {
      state: await registrarDesmaio(ctx, state, Math.min(now, state.lastTickAt), now),
      newMessages: 0,
      daysPassed: 0,
    };
  }
  // Final do jogo: descobriu os 8 itens de quem ele era, a vida dele
  // não simula mais nada — nem necessidade, nem decisão, nem familiar,
  // nem mensagem nova. Só as fases da despedida andam, derivadas de
  // finalEm: transcender, voltar à Praça do Cemitério, entrar na
  // covinha e descansar em paz. O relógio dele congela no instante do
  // final (bornAt acompanha o tempo real daqui em diante), para a
  // praça ficar estável depois do "não" no popup — só os vaga-lumes
  // vagando, até a Guardiã clicar em Nova alma.
  if (state.finalEstado) {
    // Vida da regra antiga, que esperava a resposta dela no Mortuário:
    // a transcendência começa agora, para ela ver a animação inteira.
    if ((state.finalEstado as string) === "aguardando_resposta") {
      state.finalEstado = "transcendendo";
      state.finalEm = now;
    }
    if (state.finalEm == null) state.finalEm = now;
    const decorrido = now - state.finalEm;
    const delta = Math.max(0, now - state.lastTickAt);
    state.bornAt += delta;
    if (state.sceneEnteredAt > 0) state.sceneEnteredAt += delta;
    state.lastTickAt = now;
    state.activityEndsAt = now + 60_000;
    state.wantsToVisitSceneId = null;
    state.currentSpotId = null;
    state.currentSpotUntil = null;
    if (decorrido >= FINAL_CONCLUIDO_MS && state.finalEstado !== "concluido") {
      state.finalEstado = "concluido";
      state.currentSceneId = "cemiterio";
      state.sceneEnteredAt = now;
      state.activity = "dormindo";
      state.thought = genderize(
        "Descansei. Obrigado por tudo, Guardiã. 🖤",
        state.genero,
        state.guardiaoTitulo,
      );
      await addEventAt(ctx, state, "identidade",
        "Ele entrou na covinha dele, ao lado da cova da vizinha, e descansou em paz — com todas as respostas encontradas.", now);
    } else if (
      decorrido >= FINAL_SEGUINDO_MS &&
      state.finalEstado === "transcendendo"
    ) {
      state.finalEstado = "seguindo";
      state.currentSceneId = "cemiterio";
      state.sceneEnteredAt = now;
      state.activity = "vagando";
      state.thought = genderize(
        "Vou pra minha covinha, do lado da vizinha. Obrigado por tudo, Guardiã. 🖤",
        state.genero,
        state.guardiaoTitulo,
      );
    }
    if (state.finalEstado === "concluido") {
      state.currentSceneId = "cemiterio";
      state.activity = "dormindo";
      // Última amostra do objeto mais segurado, antes de soltar tudo.
      await amostrarObjetosSegurados(
        ctx,
        state,
        await db.select().from(schema.worldObjects),
        now,
      );
      // O que ele carregava fica no chão, ao lado da covinha: ele
      // descansou, mas as coisas dele continuam no mundinho.
      const carregados = (await db.select().from(schema.worldObjects)).filter(
        (o) =>
          o.state === "carregando" || o.state === "usando" ||
          o.state === "nas_costas" || o.state === "na_bolsa",
      );
      for (const [i, obj] of carregados.entries()) {
        await db.update(schema.worldObjects).set({
          state: "no_chao",
          carrySlot: null,
          sceneId: "cemiterio",
          spot: "ao lado da covinha",
          x: 196 + (i % 4) * 13,
          y: 176 + Math.floor(i / 4) * 8,
          updatedAt: now,
        }).where(eq(schema.worldObjects.id, obj.id));
      }
    }
    await db.update(schema.ghostState).set({
      bornAt: state.bornAt,
      lastTickAt: state.lastTickAt,
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      wantsToVisitSceneId: state.wantsToVisitSceneId,
      currentSpotId: state.currentSpotId,
      currentSpotUntil: state.currentSpotUntil,
      finalEstado: state.finalEstado,
      finalEm: state.finalEm,
    }).where(eq(schema.ghostState.id, 1));
    return { state, newMessages: 0, daysPassed: 0 };
  }
  // Feedback antigo também conta: reações feitas antes do aprendizado
  // entram uma única vez, em silêncio. Depois, as afinidades aprendidas
  // acompanham todas as decisões desta simulação.
  await backfillReactionLearning(ctx, state, now);
  const affinities = await loadAffinities(ctx, now);
  const aff = (type: AffinityTargetType, key: string): number =>
    affinityOf(affinities, type, key);
  if (!Object.prototype.hasOwnProperty.call(ACTIVITY_LABEL, state.activity)) {
    state.activity = "pensando";
    state.activityEndsAt = now + ghostMinutesToRealMs(30);
  }
  const { sceneRows, objectRows } = await ensureScenesAndObjects(ctx, state, now);
  // Objeto que ele mais segurou na run: amostra o que está nas mãos
  // antes de a simulação mexer nos objetos.
  await amostrarObjetosSegurados(ctx, state, objectRows, now);

  // Padrão de todas as runs (Rafa, 23/12/2026): sono é sempre na cama
  // dele na Casa Assombrada, desde o começo da vida. Se ele estiver dormindo em
  // outro lugar (estado de antes desta regra), ele vai para a cama do
  // quarto — mantinha enrolada acompanha, mochila que dormiu no chão perto
  // dele vai junto e volta para o chão perto da cama, mãos vazias.
  // O fim do sono não muda: "Pular o sono?" continua valendo na cama.
  if (
    state.activity === "dormindo" &&
    state.activityEndsAt > now &&
    state.currentSceneId !== "casinha" &&
    !state.finalEstado &&
    !state.testeTravadoCapela
  ) {
    const casa = sceneRows.find((sc) => sc.id === "casinha");
    if (casa && casa.status === "liberado") {
      const bag = anyBag(objectRows);
      if (bag && bag.state !== "nas_costas" && bag.sceneId === state.currentSceneId) {
        bag.state = "nas_costas";
        bag.carrySlot = "costas";
        bag.spot = spotNasCostas(state);
        await saveObject(ctx, bag, now);
      }
      await enterScene(ctx, state, casa, objectRows, now, { paraDormir: true });
      const bed = HOUSE_SPOTS.camaQuarto;
      for (const obj of objectRows) {
        if (obj.state === "usando" && (obj.kind === "mantinha" || obj.kind === "cobertor")) {
          obj.sceneId = "casinha";
          obj.spot = bed.spot;
          obj.x = bed.x + 14;
          obj.y = bed.y + 16;
          await saveObject(ctx, obj, now);
        }
      }
      const bagNow = equippedBag(objectRows);
      if (bagNow) {
        bagNow.state = "no_chao";
        bagNow.carrySlot = null;
        bagNow.sceneId = "casinha";
        bagNow.spot = bed.spot;
        bagNow.x = Math.min(306, Math.max(14, bed.x + 20));
        bagNow.y = Math.min(188, Math.max(18, bed.y + 14));
        await saveObject(ctx, bagNow, now);
        for (const inside of bagContents(objectRows)) {
          inside.sceneId = "casinha";
          inside.spot = "dentro da mochila";
          inside.x = bagNow.x;
          inside.y = bagNow.y;
          await saveObject(ctx, inside, now);
        }
      }
      state.activity = "dormindo";
      // Barrinha só enche na área do objeto: ele ainda anda da porta
      // até a cama; o sono (e a barrinha subindo) começa na chegada,
      // e o fim do sono anda junto para não perder tempo de cama.
      const caminhoAteCama = tempoAteAreaDoObjetoMs(
        sceneDef("casinha").entrada,
        HOUSE_SPOTS.camaQuarto,
        { casinha: true },
      );
      state.cuidadoComecaEm = now + caminhoAteCama;
      state.activityEndsAt += caminhoAteCama;
      state.currentSpotId = null;
      state.currentSpotUntil = null;
      state.thought = genderize(
        pick(THOUGHTS_BY_SCENE.casinha?.dormindo ?? THOUGHTS.dormindo),
        state.genero,
        state.guardiaoTitulo,
      );
    }
  }

  // Navy, a Guardiã da caverna: se ele já está dentro da Caverna de
  // Cristais e ela ainda não liberou a entrada nesta vida (por exemplo,
  // ele estava lá dentro quando ela passou a guardar a caverna), ela
  // barra ele agora, na boca da caverna, e o popup da conta abre.
  const cavernaRow = sceneRows.find((sc) => sc.id === "caverna");
  if (
    state.currentSceneId === "caverna" &&
    cavernaRow?.status === "liberado" &&
    !state.navyLiberado &&
    !navyDesafioAtivo(state) &&
    !state.finalEstado &&
    !state.testeTravadoCapela
  ) {
    await iniciarDesafioNavy(ctx, state, now, state.navyCenaAnterior ?? "cemiterio");
  }
  // Barrado pela Navy: ele espera na boca da caverna. As necessidades
  // continuam caindo com o relógio dele, mas nenhuma decisão, viagem ou
  // mensagem nova acontece até a Guardiã responder a conta no popup.
  if (navyDesafioAtivo(state)) {
    // Barrado esperando a conta, as necessidades continuam descendo:
    // se tudo zerar ali, ele desmaia na boca da caverna mesmo.
    const desmaioEm = instanteTodasZeradas(state);
    if (desmaioEm != null && desmaioEm <= now) {
      applyRates(state, state.lastTickAt, Math.max(state.lastTickAt, desmaioEm));
      return {
        state: await registrarDesmaio(ctx, state, Math.max(state.lastTickAt, desmaioEm), now),
        newMessages: 0,
        daysPassed: 0,
      };
    }
    applyRates(state, state.lastTickAt, now);
    state.lastTickAt = now;
    state.activity = "vagando";
    state.activityEndsAt = now + 2 * REAL_MS_PER_GHOST_DAY;
    await db
      .update(schema.ghostState)
      .set({
        lastTickAt: state.lastTickAt,
        fome: state.fome,
        banheiro: state.banheiro,
        banho: state.banho,
        lazer: state.lazer,
        sono: state.sono,
        activity: state.activity,
        activityEndsAt: state.activityEndsAt,
        thought: state.thought,
        impulsoCuriosidade: state.impulsoCuriosidade,
        impulsoIdentidade: state.impulsoIdentidade,
        impulsoCriacao: state.impulsoCriacao,
        impulsoAconchego: state.impulsoAconchego,
        felicidade: state.felicidade,
      })
      .where(eq(schema.ghostState.id, 1));
    return { state, newMessages: 0, daysPassed: 0 };
  }

  const startDay = ghostClockOf(state.bornAt, state.lastTickAt).day;
  const endDay = ghostClockOf(state.bornAt, now).day;
  let newMessages = 0;
  let summarizedActivities = 0;

  const recentFrom = now - 2 * REAL_MS_PER_GHOST_DAY; // detalha os últimos 2 dias dele

  // Prioridade dele (Rafa, 24/12/2026): pistas de lugares novos,
  // objetos e falar com NPCs vêm ANTES de Livro e Mortuário. Com um
  // familiar aguardando conversa num lugar liberado, a escrita
  // espontânea espera — ele vai falar e juntar pista primeiro, e a
  // ida (em syncProgression, logo depois da simulação) não fica
  // bloqueada pela mesa de escrever.
  const npcAguardandoRows = await db
    .select({ sceneId: schema.ghostNpcs.sceneId })
    .from(schema.ghostNpcs)
    .where(eq(schema.ghostNpcs.status, "aguardando"));
  const familiarPendente = npcAguardandoRows.some(
    (n) =>
      sceneRows.some((s) => s.id === n.sceneId && s.status === "liberado") &&
      (n.sceneId !== "caverna" || state.navyLiberado === 1),
  );
  // Encontros com familiares até aqui (quem ele já conheceu e em
  // que dias): é daqui que sai a conta do NPC novo do dia abaixo.
  const encontroNpcRows = await db
    .select({
      npcKey: schema.ghostNpcEncounters.npcKey,
      ghostDay: schema.ghostNpcEncounters.ghostDay,
    })
    .from(schema.ghostNpcEncounters);
  // Prioridade completa dele (Rafa, 24/12/2026): Livro e Mortuário
  // espontâneos são o ÚLTIMO da fila. Antes deles vêm: falar com o
  // familiar que está esperando (pista de identidade), conhecer o
  // NPC novo do dia (1 por dia até achar todos), achar o lugar
  // novo do dia (1 por dia até achar todos) e ir buscar o objeto
  // que uma dica apontou e ele ainda não pegou. Enquanto qualquer
  // uma dessas pistas estiver pendente, a escrita espera — ele
  // vive primeiro, escreve depois, sentado na mesa.
  // (discoveryRows/objectRows são preenchidos mais abaixo, antes
  // de qualquer chamada desta função.)
  const escritaDeveEsperarPrioridade = (at: number): boolean => {
    if (familiarPendente) return true;
    const dia = ghostClockOf(state.bornAt, at).day;
    // NPC novo do dia ainda não conhecido: enquanto restar
    // familiar acessível que ele nunca encontrou e hoje ainda não
    // teve primeiro encontro nenhum, falar com NPC vem antes de
    // escrever. (Mesma conta de acessibilidade do syncProgression:
    // lugar liberado, caverna só depois da Navy.)
    {
      const encontrados = new Set(encontroNpcRows.map((e) => e.npcKey));
      const contagemPorNpc = new Map<string, number>();
      for (const e of encontroNpcRows) {
        contagemPorNpc.set(e.npcKey, (contagemPorNpc.get(e.npcKey) ?? 0) + 1);
      }
      const novoHoje = encontroNpcRows.some(
        (e) => e.ghostDay === dia && (contagemPorNpc.get(e.npcKey) ?? 0) === 1,
      );
      if (!novoHoje) {
        const cenasAcessiveisNpc = new Set(
          sceneRows.filter((s) => s.status === "liberado").map((s) => s.id),
        );
        if (!state.navyLiberado) cenasAcessiveisNpc.delete("caverna");
        const jaFalouComNavy = encontrados.has("navy");
        const restaNpcNovo = NPC_DEFS.some(
          (d) =>
            cenasAcessiveisNpc.has(d.sceneId) &&
            (d.sceneId !== "caverna" || d.key === "navy" || jaFalouComNavy) &&
            !encontrados.has(d.key),
        );
        if (restaNpcNovo) return true;
      }
    }
    // Mesma conta do teto de 1 cenário novo por dia (reforço da
    // Rafa, 26/12/2026): achou o lugar do dia = entrada encontrada
    // hoje OU lugar aberto hoje pela concessão da Guardiã.
    const achouLugarHoje = sceneRows.some(
      (s) =>
        !sceneDef(s.id).desbloqueadoPadrao &&
        ((s.discoveredAt != null &&
          ghostClockOf(state.bornAt, s.discoveredAt).day === dia) ||
          (s.permissionGrantedAt != null &&
            ghostClockOf(state.bornAt, s.permissionGrantedAt).day === dia)),
    );
    const restaLugarNovo = sceneRows.some(
      (s) =>
        !sceneDef(s.id).desbloqueadoPadrao &&
        s.status === "nao_descoberto" &&
        s.discoveredAt == null,
    );
    if (restaLugarNovo && !achouLugarHoje) return true;
    return discoveryRows.some(
      (d) =>
        d.discoveryKey.startsWith("dica-objeto-") &&
        !objectRows.some(
          (o) => o.kind === d.discoveryKey.slice("dica-objeto-".length),
        ),
    );
  };

  const addEvent = async (kind: string, text: string, at: number) => {
    await addEventAt(ctx, state, kind, text, at);
  };
  // Mortuário: 1 a 5 mensagens por vontade própria dele por dia dele,
  // espalhadas pelo dia. Resposta à Guardiã não entra nessa conta nem
  // satisfaz o mínimo: só espontânea conta aqui.
  const ghostMessageRows = await db
    .select({
      ghostDay: schema.messages.ghostDay,
      createdAt: schema.messages.createdAt,
      text: schema.messages.text,
    })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.sender, "fantasminha"),
        eq(schema.messages.espontanea, 1),
        gte(schema.messages.ghostDay, startDay),
      ),
    )
    .orderBy(asc(schema.messages.createdAt));
  // Teto de 1 minuto real PARADO por cenário (Rafa, 24/12/2026,
  // ajuste): a presença dele no cenário conta da chegada e NÃO
  // reinicia com interação — completou o minuto parado (só
  // vagando), ele sai para explorar. O destino da exploração
  // prioriza o familiar esperando conversa, depois o objeto que
  // uma dica apontou e ele ainda não pegou, senão o lugar liberado
  // menos visitado. Caverna só depois da Navy.
  const destinoExploracao = (): SceneRow | null => {
    const liberados = sceneRows.filter(
      (s) =>
        s.status === "liberado" &&
        s.id !== state.currentSceneId &&
        (s.id !== "caverna" || state.navyLiberado),
    );
    if (liberados.length === 0) return null;
    const cenaFamiliar = npcAguardandoRows
      .map((n) => liberados.find((s) => s.id === n.sceneId))
      .find((s) => s != null);
    if (cenaFamiliar) return cenaFamiliar;
    const cenaObjeto = discoveryRows
      .filter(
        (d) =>
          d.discoveryKey.startsWith("dica-objeto-") &&
          !objectRows.some(
            (o) => o.kind === d.discoveryKey.slice("dica-objeto-".length),
          ),
      )
      .map((d) => liberados.find((s) => s.id === d.sceneId))
      .find((s) => s != null);
    if (cenaObjeto) return cenaObjeto;
    return (
      [...liberados].sort(
        (a, b) => a.visitCount - b.visitCount || Math.random() - 0.5,
      )[0] ?? null
    );
  };
  const mortuaryCountByDay = new Map<number, number>();
  const mortuaryLastAtByDay = new Map<number, number>();
  let lastMortuaryText = "";
  for (const row of ghostMessageRows) {
    mortuaryCountByDay.set(row.ghostDay, (mortuaryCountByDay.get(row.ghostDay) ?? 0) + 1);
    mortuaryLastAtByDay.set(row.ghostDay, row.createdAt);
    lastMortuaryText = row.text;
  }
  const mortuaryCountAt = (at: number) =>
    mortuaryCountByDay.get(ghostClockOf(state.bornAt, at).day) ?? 0;
  const canMortuaryAt = (at: number) =>
    mortuaryCountAt(at) < MORTUARY_MAX_PER_GHOST_DAY;
  const noteMortuaryMessage = (at: number, text: string) => {
    const day = ghostClockOf(state.bornAt, at).day;
    mortuaryCountByDay.set(day, (mortuaryCountByDay.get(day) ?? 0) + 1);
    mortuaryLastAtByDay.set(day, at);
    lastMortuaryText = text;
  };
  const addGhostMessage = async (
    kind: "conversa" | "pedido" | "pensamento" | "agradecimento" | "permissao",
    text: string,
    at: number,
  ): Promise<boolean> => {
    if (!canMortuaryAt(at)) return false;
    // Mesa do quarto obrigatória para escrever o Mortuário, usando
    // as linhas desta simulação para os objetos acompanharem ele.
    await irParaMesaEscrever(ctx, state, at, { sceneRows, objectRows });
    // Mesa de verdade (Rafa, 24/12/2026): no meio de uma necessidade
    // física (dormindo, comendo, banheiro, banho e lazer/Conforto) a ida à mesa fica
    // para depois da ação — ele não escreve o Mortuário da cama, da
    // banheira nem comendo. A mensagem espera a próxima decisão, já
    // sentado na mesa do quarto, e tenta de novo.
    if (
      state.activity === "dormindo" ||
      state.activity === "comendo" ||
      state.activity === "banheiro" ||
      state.activity === "banho" ||
      state.activity === "lazer"
    ) {
      return false;
    }
    // Tema proibido ou pedido além do único da run: não entra, não conta.
    if (!(await addGhostMessageAt(ctx, state, kind, text, at))) return false;
    noteMortuaryMessage(at, text);
    newMessages++;
    return true;
  };
  const addFlow = async (
    kind: string,
    lines: ThoughtLine[],
    context: string | null,
    spot: string | null,
    at: number,
  ) => {
    if (at < recentFrom) return; // passado distante vira resumo, sem spam
    await addThoughtFlow(ctx, state, kind, lines, context, spot, at);
  };

  const mantinha = () => objectRows.find((o) => o.kind === "mantinha");
  const fragmentRows = await db.select().from(schema.fragments).orderBy(asc(schema.fragments.id));
  const fragmentTexts = fragmentRows.map((f) => f.text);
  const extras = (reason?: string | null): ThoughtExtras => ({
    blanket: mantinha(),
    objects: objectRows,
    fragments: fragmentTexts,
    drives: drivesOf(state),
    reason: reason ?? null,
  });
  const evidence = (): StoryEvidence => ({
    scenes: sceneRows,
    objects: objectRows,
    fragments: fragmentTexts,
    stories: storyRowsLite,
  });
  let activityStartedAt = state.lastTickAt;

  // --- Vontade própria: projetos, descobertas e identidade ativa ------
  const projectRows: ProjectRow[] = await db
    .select()
    .from(schema.ghostProjects)
    .orderBy(asc(schema.ghostProjects.id));
  const discoveryRows: DiscoveryRow[] = await db
    .select()
    .from(schema.ghostDiscoveries)
    .orderBy(asc(schema.ghostDiscoveries.id));
  const preferenceRows = await db.select().from(schema.ghostPreferences);
  const preferenceKeys = new Set(preferenceRows.map((p) => p.itemKey));
  const storyRowsLite = await db
    .select({ storyKey: schema.ghostStories.storyKey, title: schema.ghostStories.title })
    .from(schema.ghostStories)
    .orderBy(asc(schema.ghostStories.id));
  for (const def of SCENE_DEFS) {
    if (!def.achado) continue;
    const key = `achado-${def.id}`;
    if (discoveryRows.some((d) => d.discoveryKey === key)) continue;
    const obj = objectRows.find((o) => o.kind === def.achado?.kind);
    if (!obj) continue;
    const [inserted] = await db
      .insert(schema.ghostDiscoveries)
      .values({
        discoveryKey: key,
        sceneId: def.id,
        title: def.achado.titulo,
        detail: def.achado.historia,
        spot: def.entrada.spot,
        ghostDay: Math.max(1, Math.floor((obj.createdAt - state.bornAt) / REAL_MS_PER_GHOST_DAY) + 1),
        createdAt: obj.createdAt,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) discoveryRows.push(inserted);
  }
  let lastDiscoveryAt = discoveryRows.reduce((m, d) => Math.max(m, d.createdAt), 0);
  const [lastExperimentThought] = await db
    .select({ createdAt: schema.thoughts.createdAt })
    .from(schema.thoughts)
    .where(eq(schema.thoughts.kind, "identidade-experimento"))
    .orderBy(desc(schema.thoughts.createdAt))
    .limit(1);
  let lastExperimentAt = lastExperimentThought?.createdAt ?? 0;

  // Projetos pessoais foram para o backlog e somem do jogo (Rafa,
  // 23/12/2026): nenhum projeto nasce, avança ou aparece.
  const activeProject = (): ProjectRow | null => null;
  const saveProject = async (project: ProjectRow, at: number) => {
    project.updatedAt = at;
    await db
      .update(schema.ghostProjects)
      .set({
        status: project.status,
        stage: project.stage,
        updatedAt: at,
        lastStepAt: project.lastStepAt,
      })
      .where(eq(schema.ghostProjects.id, project.id));
  };

  // Mortuário por vontade própria (regra da Rafa, 24/12/2026): ele
  // só usa o Mortuário para AVISAR QUE DESCOBRIU alguma coisa — os
  // avisos nascem nos caminhos de descoberta, no formato "Guardiã!
  // Descobri..." — ou para PEDIR: permissão de lugar (em
  // maybeRequestPermission) e o pedido de objeto daqui. A conversa
  // fiada diária que morava nesta função (pergunta besta, "você tá
  // bem aí?", trecho de história, gosto novo, objeto na mão, dúvida
  // de identidade) acabou: nada disso nasce mais. As janelas do dia
  // continuam espaçando a tentativa do pedido.
  const maybeDailyMortuary = async (
    at: number,
    opts: { beforeSleep?: boolean; forceMinimum?: boolean } = {},
  ): Promise<boolean> => {
    if (!canMortuaryAt(at)) return false;
    // Prioridade (Rafa, 24/12/2026): com pista pendente — familiar
    // aguardando conversa, lugar novo do dia por achar ou objeto
    // de dica por buscar — ele vai viver e juntar pista primeiro;
    // o Mortuário espontâneo espera. O mínimo antes de dormir e o
    // mínimo do fim do dia não furam.
    if (escritaDeveEsperarPrioridade(at) && !opts.beforeSleep && !opts.forceMinimum) return false;
    if (state.activity === "banheiro" && !opts.beforeSleep) return false;
    if (state.activity === "dormindo" && !opts.beforeSleep) return false;
    const clock = ghostClockOf(state.bornAt, at);
    const count = mortuaryCountAt(at);
    const target = 2 + ((clock.day * 7) % 3); // 2, 3 ou 4 no dia
    const windows =
      target === 2 ? [10, 18] : target === 3 ? [9, 14, 19] : [8, 12, 16, 20];
    const nextWindow = windows[count];
    const lastAt = mortuaryLastAtByDay.get(clock.day) ?? 0;
    const spaced = count === 0 || at - lastAt >= 3 * REAL_MS_PER_GHOST_HOUR;
    const forceMinimum =
      count < MORTUARY_MIN_PER_GHOST_DAY &&
      (opts.beforeSleep || opts.forceMinimum || clock.hour >= 20);
    const due =
      count < target && nextWindow != null && clock.hour >= nextWindow && spaced;
    if (!forceMinimum && !due) return false;

    // Pedido de objeto por cliques (Rafa, 23/12/2026; regras
    // exatas em 24/12/2026): no máximo 1 pedido de objeto por dia
    // dele, com 30% de chance no dia (sorteio estável), e só
    // enquanto faltam mais de 3 objetos a descobrir nesta run —
    // faltando 3, ele para de pedir. Pedindo, o sorteio das 3
    // opções aleatórias fica guardado no estado, para a Guardiã
    // escolher 1 e conceder com um clique. Fora das regras do
    // pedido, esta função não manda nada: o Mortuário espontâneo
    // agora é só descoberta e pedido.
    const podePedir = await podePedirObjetoHoje(ctx, state, at, objectRows);
    const sorteio = podePedir
      ? await sortearObjetosDoPedido(ctx, state, objectRows)
      : null;
    if (!sorteio) return false;
    const sent = await addGhostMessage(
      "pedido",
      "Guardiã, se der um dia, queria uma coisa macia pro meu canto. Nem tudo precisa vir do jeito que eu imagino.",
      at,
    );
    if (!sent) {
      // A mensagem do pedido não entrou (ex.: permissão pendente
      // segurando o Mortuário): o sorteio não fica órfão no estado.
      await limparPedidoObjetos(ctx, state);
      return false;
    }
    // Sem eco no Diário nem nos Pensamentos (Rafa, 23/12/2026): a
    // mensagem já está no Mortuário, que é onde ela mora.
    return true;
  };

  const maybeDiscover = async (at: number, force = false): Promise<boolean> => {
    const found = new Set(discoveryRows.map((d) => d.discoveryKey));
    // Objeto só com dica (Rafa, 23/12/2026): microdescoberta que vira
    // objeto só entra se um familiar já contou onde ele está. Detalhe
    // de lugar (inscrição, eco, reflexo) continua sendo exploração.
    const candidates = DISCOVERY_POOL.filter(
      (d) =>
        d.sceneId === state.currentSceneId &&
        !found.has(d.key) &&
        (!d.objectKind || found.has(dicaObjetoKey(d.objectKind))),
    );
    if (candidates.length === 0) return false;
    // Dica pendente neste lugar: ele veio procurar, então acha — sem
    // sorteio nem respiro entre descobertas segurando o achado.
    const procurandoDica = candidates.some((d) => d.objectKind);
    if (!force && !procurandoDica && at - lastDiscoveryAt < 4 * REAL_MS_PER_GHOST_HOUR) return false;
    if (
      !force &&
      !procurandoDica &&
      Math.random() >=
        (0.16 +
          state.impulsoCuriosidade / 220 +
          Math.min(20, Math.max(-12, aff("tema", "explorar"))) / 160) *
          // Disperso/agoniado/triste, ele passa batido pelo achado.
          concentracao(state)
    )
      return false;
    // Procurando a dica, o achado é o objeto da dica — não um detalhe
    // qualquer do lugar. A mochila, com as mãos cheias, pesa mais.
    const pool = procurandoDica
      ? candidates.filter((d) => d.objectKind)
      : candidates;
    const weighted = pool.flatMap((d) =>
      d.objectKind === "bolsa" && handObjects(objectRows).length >= HAND_LIMIT
        ? [d, d, d]
        : [d],
    );
    const def = pick(weighted);
    const clock = ghostClockOf(state.bornAt, at);
    const [inserted] = await db
      .insert(schema.ghostDiscoveries)
      .values({
        discoveryKey: def.key,
        sceneId: def.sceneId,
        title: genderize(
          nameize(registroComNome(def.title, state.nome, state.genero), state),
          state.genero,
          state.guardiaoTitulo,
        ),
        detail: genderize(
          nameize(registroComNome(def.detail, state.nome, state.genero), state),
          state.genero,
          state.guardiaoTitulo,
        ),
        spot: def.spot,
        ghostDay: clock.day,
        createdAt: at,
      })
      .returning();
    if (inserted) discoveryRows.push(inserted);
    lastDiscoveryAt = at;
    bumpDrive(state, "curiosidade", -10);
    // O achado nasce no chão, no spot dele: ele vai até lá e pega ao
    // alcance. Mãos cheias: guarda um na mochila ou solta um no chão antes.
    // A mochila encontrada vai direto para as costas (até 5 dentro).
    let change: InventoryChange = { ok: true, lines: [], events: [] };
    let foundObject: ObjectRow | undefined;
    if (def.objectKind && def.objectLabel && !objectRows.some((o) => o.kind === def.objectKind)) {
      const [obj] = await db
        .insert(schema.worldObjects)
        .values({
          kind: def.objectKind,
          label: objectLabelFor(def.objectKind, state, def.objectLabel),
          state: "no_chao",
          carrySlot: null,
          sceneId: state.currentSceneId,
          spot: def.spot,
          x: def.x,
          y: def.y,
          provisionId: null,
          createdAt: at,
          updatedAt: at,
        })
        .returning();
      if (obj) {
        objectRows.push(obj);
        foundObject = obj;
        change = await acquireObject(ctx, state, objectRows, obj, at, {
          desiredState: "carregando",
          atSpot: { x: def.x, y: def.y, spot: def.spot },
        });
      }
    }
    if (foundObject?.kind === "bolsa" && foundObject.state === "nas_costas") {
      await discoverPreference(
        ctx,
        state,
        "bolsinha-nas-costas",
        "gosto",
        "A mochila roxa nas costas",
        "Achou atrás do mausoléu, seguindo a dica que recebeu. Guarda até cinco coisas dentro e deixa as duas mãos livres para viver.",
        at,
        { silent: true },
      );
      preferenceKeys.add("bolsinha-nas-costas");
    }
    // Função do objeto nesta vida (Rafa, 23/12/2026): lembrança se
    // tem relação com quem ele foi no RNG (Colar de contas sempre),
    // senão pensamento ou história no Livro, sorteado na run.
    const funcaoObj = foundObject ? funcaoDoObjeto(state, foundObject.kind) : null;
    const lembrancaObj =
      foundObject && funcaoObj === "lembranca"
        ? lembrancaDoObjeto(state, foundObject.kind)
        : null;
    const linhaFuncaoObj = foundObject
      ? funcaoObj === "lembranca"
        ? lembrancaObj
        : funcaoObj === "historia"
          ? inspiracaoHistoriaDoObjeto(foundObject.kind, foundObject.label)
          : pensamentoDoObjeto(foundObject.kind, foundObject.label)
      : null;
    if (foundObject && inserted) {
      await db
        .update(schema.ghostDiscoveries)
        .set({
          detail: lembrancaObj
            ? `${def.detail} ${lembrancaObj}`
            : funcaoObj === "historia"
              ? `${def.detail} Isso ajudou a criar uma história nova no Livro do Fantasma.`
              : `${def.detail} ${linhaFuncaoObj ?? ""}`,
        })
        .where(eq(schema.ghostDiscoveries.id, inserted.id));
    }
    if (at >= recentFrom) {
      await addEvent(
        "descoberta",
        foundObject
          ? `Seguindo a dica que recebeu, ${state.nome ?? "Fantasminha"} foi até ${def.spot}, em ${sceneDef(def.sceneId).nome}, e achou: ${def.title.toLowerCase()}. ${def.detail} ${lembrancaObj ?? ""}`
          : `Ele descobriu uma coisa em ${sceneDef(def.sceneId).nome}: ${def.title.toLowerCase()}. ${def.detail}`,
        at,
      );
      for (const eventText of change.events) await addEvent("objeto", eventText, at);
      await addFlow(
        "descoberta",
        [
          ...(foundObject
            ? [{ type: "pensamento" as const, text: `É aqui, ${def.spot}. Foi esse o lugar da dica. Cadê... achei!` }]
            : []),
          { type: "pensamento", text: def.thought },
          ...(linhaFuncaoObj
            ? [{ type: "pensamento" as const, text: linhaFuncaoObj }]
            : []),
          ...change.lines,
          {
            type: "acao",
            text: foundObject
              ? foundObject.kind === "bolsa"
                ? `Achou a mochila onde a dica apontava e colocou nas costas.`
                : `Foi até lá e pegou: ${foundObject.label.toLowerCase()}.`
              : `Descobriu: ${def.title.toLowerCase()}.`,
          },
        ],
        `descoberta · ${sceneDef(def.sceneId).nome}`,
        def.spot,
        at,
      );
      if (foundObject) {
        const dicaRow = discoveryRows.find(
          (d) => d.discoveryKey === dicaObjetoKey(foundObject.kind),
        );
        const quemContou = dicaRow?.detail.split(" contou onde está")[0];
        await addGhostMessage(
          "pensamento",
          quemContou
            ? `Guardiã, achei! ${quemContou} tinha me contado onde estava: ${foundObject.label.toLowerCase()}, ${def.spot}, em ${sceneDef(def.sceneId).nome}. Fui lá procurar e tava lá mesmo. ${lembrancaObj ?? ""} Vou cuidar com carinho.`
            : `Guardiã, achei seguindo a dica que recebi: ${foundObject.label.toLowerCase()}, ${def.spot}, em ${sceneDef(def.sceneId).nome}. Tava lá me esperando. ${lembrancaObj ?? ""} Vou cuidar com carinho.`,
          at,
        );
      }
    }
    if (foundObject && funcaoObj === "historia") {
      const historia = await escreverHistoriaDoObjeto(
        ctx, state, foundObject.kind, foundObject.label,
        sceneDef(def.sceneId).nome, at,
        { scenes: sceneRows, objects: objectRows },
      );
      if (historia) {
        storyRowsLite.push({ storyKey: historia.storyKey, title: historia.title });
      }
    }
    return true;
  };

  const maybeExperiment = async (at: number, force = false): Promise<boolean> => {
    if (!force && at - lastExperimentAt < 5 * REAL_MS_PER_GHOST_HOUR) return false;
    // Testar nome leva em conta o nome dele e as dicas de nome que já
    // ouviu: nome certo testado cedo demais não é descartado pra
    // sempre, e nome que briga com uma dica ouvida ele percebe.
    const dicasNomeRows = state.nome
      ? []
      : await db.select().from(schema.ghostNpcEncounters)
          .where(eq(schema.ghostNpcEncounters.pergunta, "nome"));
    const candidates = experimentCandidates({
      nome: state.nome,
      genero: state.genero,
      sceneId: state.currentSceneId,
      fragments: fragmentTexts,
      lastStoryTitle: storyRowsLite[storyRowsLite.length - 1]?.title ?? null,
      preferenceKeys,
      fragmentTexts: new Set(fragmentTexts),
      nomeVerdadeiro: state.nome ?? verdadeDaVida(state).nome,
      dicasNome: dicasNomeRows
        .map((e) => e.pista)
        .filter((p): p is string => p != null),
    });
    if (candidates.length === 0) return false;
    if (!force && Math.random() >= (0.45 + state.impulsoIdentidade / 250) * concentracao(state)) return false;
    // As perguntas de quem ele era pesam mais: teste de nome/idade/gênero/como
    // morreu tem chance tripla de ser o experimento da vez.
    const weighted = candidates.flatMap((c) =>
      c.key.startsWith("quatro-") || c.key.startsWith("nome-") ? [c, c, c] : [c],
    );
    const exp = pick(weighted);
    lastExperimentAt = at;
    // Testar quem ele é sossega a pergunta só um pouco: as quatro
    // perguntas voltam logo, porque são o maior foco dele.
    bumpDrive(state, "identidade", -4);
    if (exp.preference) {
      const gravou = await discoverPreference(
        ctx,
        state,
        exp.preference.itemKey,
        exp.preference.sentiment,
        exp.preference.label,
        exp.preference.note,
        at,
        { silent: true },
      );
      if (!gravou && exp.atualizaNota) {
        // Revisita do nome testado antes: a nota do mesmo item evolui.
        await db.update(schema.ghostPreferences)
          .set({
            label: genderize(exp.preference.label, state.genero, state.guardiaoTitulo),
            note: genderize(exp.preference.note, state.genero, state.guardiaoTitulo),
            updatedAt: at,
          })
          .where(eq(schema.ghostPreferences.itemKey, exp.preference.itemKey));
      }
      preferenceKeys.add(exp.preference.itemKey);
    }
    if (exp.fragment && !fragmentTexts.includes(exp.fragment)) {
      const clock = ghostClockOf(state.bornAt, at);
      await db.insert(schema.fragments).values({ text: genderize(exp.fragment, state.genero, state.guardiaoTitulo), ghostDay: clock.day, createdAt: at });
      fragmentTexts.push(exp.fragment);
    }
    if (at >= recentFrom) {
      await addEvent("identidade", exp.diario, at);
      await addFlow(
        "identidade-experimento",
        [
          { type: "pensamento", text: exp.thought },
          { type: "acao", text: exp.action },
        ],
        `identidade ativa · ${sceneDef(state.currentSceneId).nome}`,
        sceneDef(state.currentSceneId).spots[state.activity].spot,
        at,
      );
    }
    return true;
  };

  // Projetos pessoais foram para o backlog e somem do jogo (Rafa,
  // 23/12/2026): nenhum projeto nasce nem avança.
  const maybeStartProject = async (_at: number, _force = false) => {};
  const advanceProjectStep = async (finished: Activity, at: number) => {
    const project = activeProject();
    if (!project) return;
    if (project.kind === "cuidado") {
      // Etapa de cuidado só acontece com o objeto ao alcance (mão, mochila ou
      // chão daqui); em outro cenário, ele primeiro viaja até lá.
      const caredKind = project.projectKey.replace(/^cuidar-/, "");
      const cared = objectRows.find((o) => o.kind === caredKind);
      if (
        cared &&
        ((cared.state === "no_chao" || cared.state === "esperando") &&
          cared.sceneId !== state.currentSceneId ||
          cared.state === "no_armario" && state.currentSceneId !== "casinha")
      ) {
        return;
      }
    }
    const projectAff = Math.min(24, Math.max(-24, aff("projeto", project.projectKey)));
    const stepSpacing =
      1.15 * REAL_MS_PER_GHOST_HOUR * (1 - projectAff / 110);
    if (at - project.lastStepAt < stepSpacing) return;
    const matches = PROJECT_ACTIVITIES[project.kind].includes(finished);
    if (!matches && Math.random() >= 0.22) return;
    // Barrinha apertando dispersa ele do próprio projeto: a etapa
    // escorrega e fica para depois do cuidado.
    if (Math.random() >= concentracao(state)) return;
    // Vontade baixa demais: ele pausa o fio em vez de forçar.
    if (
      drivesOf(state)[PROJECT_DRIVE[project.kind]] < 16 &&
      Math.random() < Math.min(0.7, Math.max(0.06, 0.3 - projectAff / 55))
    ) {
      project.status = "pausado";
      await saveProject(project, at);
      if (at >= recentFrom) {
        await addEvent("projeto", `Ele pausou um projeto: ${project.title}. A vontade descansou; o fio continua aberto.`, at);
        await addFlow(
          "projeto",
          [
            { type: "pensamento", text: pick(["Vou pausar meu projeto um pouco. Não desisti, tá? Só cansei agora.","Tá, pausa no projeto. O fio fica aberto. Depois eu volto."]) },
            { type: "acao", text: "Pausou o projeto, sem desistir do fio." },
          ],
          `projeto pausado · ${sceneDef(state.currentSceneId).nome}`,
          sceneDef(state.currentSceneId).spots[finished].spot,
          at,
        );
      }
      return;
    }
    project.stage += 1;
    project.lastStepAt = at;
    bumpDrive(
      state,
      PROJECT_DRIVE[project.kind],
      project.kind === "identidade" ? -4 : -8,
    );
    const concluded = project.stage >= project.totalStages;
    if (concluded) project.status = "concluido";
    await saveProject(project, at);
    if (concluded && !ehPessoalProjeto(project.projectKey)) {
      await registrarDescoberta(
        ctx, state, `pendencia-projeto-${project.projectKey}`, project.title,
        `${project.note} Terminou do jeito dele, etapa por etapa.`,
        project.sceneId ?? state.currentSceneId, "fio resolvido", at,
      );
    }
    if (at >= recentFrom) {
      await addFlow(
        "projeto",
        projectStageLines(project, project.stage),
        `projeto · ${sceneDef(state.currentSceneId).nome}`,
        sceneDef(state.currentSceneId).spots[finished].spot,
        at,
      );
      if (concluded) {
        await addEvent("projeto", `Ele terminou uma coisa que ele mesmo inventou: ${project.title}. Do jeito dele.`, at);
        await addFlow(
          "projeto",
          [
            { type: "pensamento", text: pick(["Terminei, cara. Eu inventei e eu terminei. Tô orgulhoso.","Pronto. Projeto meu, feito por mim. Ninguém me mandou, né."]) },
            { type: "acao", text: "Concluiu o projeto e comemorou flutuando em círculos." },
          ],
          `projeto concluído · ${sceneDef(state.currentSceneId).nome}`,
          sceneDef(state.currentSceneId).spots[finished].spot,
          at,
        );
      }
    }
    if (concluded && at >= recentFrom) {
      // O fim de um fio puxa outra coisa da vida dele.
      if (project.kind === "exploracao") await maybeDiscover(at, true);
      else if (project.kind === "criacao") {
        const story = await maybeWriteStory(ctx, state, evidence(), at, { force: true, affinities });
        if (story) storyRowsLite.push({ storyKey: story.storyKey, title: story.title });
      } else if (project.kind === "identidade") await maybeExperiment(at, true);
      else if (project.kind === "aconchego") {
        await discoverPreference(ctx, state, "cantinho-dele", "gosto", "Ter um canto só dele",
          "Montou, ajeitou e reconheceu: um lugar do mundinho com a cara dele, para descansar.", at);
        preferenceKeys.add("cantinho-dele");
      } else if (project.kind === "cuidado") {
        await discoverPreference(ctx, state, "cuidar-das-coisinhas", "gosto", "Cuidar das coisas dele",
          "Limpar, guardar no lugar certo e usar com calma: objeto cuidado faz mais companhia.", at);
        preferenceKeys.add("cuidar-das-coisinhas");
      }
    }
  };

// Ao terminar uma atividade, os objetos em uso se resolvem: consumíveis
  // acabam; o resto ele decide carregar (continua na mesma mão) ou deixar
  // no chão onde estava. Caso concreto: acordar enrolado na manta roxa
  // → carregar numa mão, guardar na mochila ou largar no chão.
  const settleFinishedObjects = async (finished: Activity, at: number) => {
    const def = sceneDef(state.currentSceneId);
    const spot = def.spots[finished];
    if (finished === "dormindo") {
      // A mochila dormiu no chão perto dele; acordado, ele decide se ela
      // volta para as costas agora ou descansa mais um pouco ali.
      const bagChange = await maybeEquipBagAfterWake(ctx, state, objectRows, at, spot);
      for (const eventText of bagChange.events) await addEvent("objeto", eventText, at);
      if (bagChange.lines.length > 0 && at >= recentFrom) {
        await addFlow("objeto", bagChange.lines, `${def.nome} · mochila`, spot.spot, at);
      }
    }
    for (const obj of [...objectRows]) {
      if (obj.state !== "usando") continue;
      if (obj.kind === "lanchinho" || obj.kind === "espuminha") {
        obj.state = "guardado";
        obj.carrySlot = null;
        obj.spot = spot.spot;
        obj.x = spot.x;
        obj.y = spot.y;
        await saveObject(ctx, obj, at);
        continue;
      }
      const bag = equippedBag(objectRows);
      const bagSpace = bag != null && bagContents(objectRows).length < BAG_CAPACITY;
      const carryChance = Math.min(
        0.95,
        Math.max(
          0.08,
          (obj.kind === "mantinha" ? 0.55 : obj.kind === "lanterninha" ? 0.85 : obj.kind === "cobertor" ? 0.45 : 0.6) +
            Math.min(20, Math.max(-20, aff("objeto", obj.kind))) / 110,
        ),
      );
      const roll = Math.random();
      // Três destinos possíveis, todos dentro da física: mesma mão, mochila
      // das costas (se houver espaço) ou chão onde ele está.
      // Ao soltar, ele prefere o armário do quarto ao chão: se não vai
      // carregar nem guardar na mochila, vai até a casinha guardar no
      // armário (se houver espaço); chão só quando o armário está cheio.
      const destination: "mao" | "bolsa" | "armario" | "chao" =
        roll < carryChance
          ? "mao"
          : bagSpace && roll < carryChance + 0.25
            ? "bolsa"
            : wardrobeHasSpace(objectRows, obj.id) && !state.testeTravadoCapela
              ? "armario"
              : "chao";
      if (destination === "mao") {
        obj.state = "carregando";
        obj.spot = spotComEle(state);
        obj.x = spot.x;
        obj.y = spot.y;
      } else if (destination === "bolsa") {
        obj.state = "na_bolsa";
        obj.carrySlot = "bolsa";
        obj.sceneId = state.currentSceneId;
        obj.spot = "dentro da mochila";
        obj.x = spot.x;
        obj.y = spot.y;
      } else if (destination === "armario") {
        if (state.currentSceneId !== "casinha") {
          const casa = sceneRows.find((sc) => sc.id === "casinha");
          if (casa && casa.status === "liberado") {
            await enterScene(ctx, state, casa, objectRows, at, {
              spotId: "armario-quarto",
            });
          }
        }
        putInWardrobe(obj, state, at);
      } else {
        dropObjectOnFloor(obj, state, spot, obj.id % 4);
      }
      await saveObject(ctx, obj, at);
      if (obj.kind === "mantinha" && finished === "dormindo") {
        await addEvent(
          "objeto",
          destination === "mao"
            ? "Ele acordou e decidiu carregar a manta roxa numa das mãos."
            : destination === "bolsa"
              ? "Ele acordou e guardou a manta roxa dentro da mochila."
              : destination === "armario"
                ? "Ele acordou e guardou a manta roxa no armário do quarto da Casa Assombrada."
                : `Ele acordou e deixou a manta roxa no chão, ${spot.spot}.`,
          at,
        );
        await addFlow(
          "objeto",
          destination === "mao"
            ? [
                {
                  type: "pensamento",
                  text: pick([
                    "Acordei. Mantinha vem comigo hoje, numa mão só. Vai que bate um sono, né.",
                    "Hmm, acordei enrolado. Tá bom, mantinha, você vem junto.",
                    "Pronto, acordei. Vou levar a manta comigo. Prevenção, cara.",
                  ]),
                },
                { type: "acao", text: "Acordou e pegou a manta roxa para carregar numa das mãos." },
              ]
            : destination === "bolsa"
              ? [
                  {
                    type: "pensamento",
                    text: pick([
                      "Acordei. Hoje a manta vai dentro da mochila. Mãos livres, tá?",
                      "Pronto, acordei. Mantinha na mochila, nas costas. Bem melhor.",
                      "Hmm. Vou guardar a manta na mochila hoje. Sono protegido atrás de mim.",
                    ]),
                  },
                  { type: "acao", text: "Acordou e guardou a manta roxa dentro da mochila." },
                ]
              : destination === "armario"
                ? [
                    {
                      type: "pensamento",
                      text: pick([
                        "Acordei. Hoje a manta vai pro armário do quarto. Guardada, sem ficar no chão.",
                        "Pronto, acordei. Vou guardar a manta no armário. Organização espectral, cara.",
                      ]),
                    },
                    { type: "acao", text: "Acordou, foi até o quarto e guardou a manta roxa no armário." },
                  ]
                : [
                  {
                    type: "pensamento",
                    text: pick([
                      `Acordei. Hoje a manta fica aqui, ${spot.spot}. Depois eu volto pra ela.`,
                      `Pronto, acordei. Vou deixar a manta aqui no chão, ${spot.spot}. Ela espera, né.`,
                      `Hmm, acordei enrolado. Tá bom, mantinha, fica aqui guardada, ${spot.spot}.`,
                    ]),
                  },
                  { type: "acao", text: `Acordou e deixou a manta roxa no chão, ${spot.spot}.` },
                ],
          `sono ${Math.round(state.sono)}% · ${def.nome}`,
          spot.spot,
          at,
        );
      } else if (at >= recentFrom) {
        await addEvent(
          "objeto",
          destination === "mao"
            ? `Ele decidiu carregar: ${obj.label.toLowerCase()}.`
            : destination === "bolsa"
              ? `Ele guardou ${obj.label.toLowerCase()} dentro da mochila.`
              : destination === "armario"
                ? `Ele foi até o quarto e guardou ${obj.label.toLowerCase()} no armário.`
                : `Ele deixou ${obj.label.toLowerCase()} no chão, ${spot.spot}.`,
          at,
        );
      }
    }
    // Vagando/pensando, às vezes ele pega um objeto que estava no chão
    // daqui — ao alcance, indo até ele. Com as duas mãos ocupadas, antes
    // guarda um na mochila ou coloca um no chão (acquireObject decide).
    if (finished === "vagando" || finished === "pensando") {
      const reachableHere = objectRows.filter(
        (o) =>
          (o.state === "no_chao" && o.sceneId === state.currentSceneId) ||
          (o.state === "no_armario" && state.currentSceneId === "casinha"),
      );
      let candidate =
        reachableHere.length > 0
          ? [...reachableHere].sort(
              (a, b) =>
                aff("objeto", b.kind) + Math.random() * 14 -
                (aff("objeto", a.kind) + Math.random() * 14),
            )[0]
          : undefined;
      // De vez em quando ele vai até a casinha buscar uma coisa que
      // guardou no armário do quarto.
      if (!candidate && state.currentSceneId !== "casinha" && !state.testeTravadoCapela && Math.random() < 0.18) {
        const guardados = wardrobeContents(objectRows);
        const casa = sceneRows.find((sc) => sc.id === "casinha");
        if (guardados.length > 0 && casa && casa.status === "liberado") {
          await enterScene(ctx, state, casa, objectRows, at, {
            spotId: "armario-quarto",
          });
          candidate = pick(guardados);
        }
      }
      if (candidate && Math.random() < 0.4) {
        const candidateSpot = { x: candidate.x, y: candidate.y, spot: candidate.spot };
        const change = await acquireObject(ctx, state, objectRows, candidate, at, {
          desiredState: "carregando",
          atSpot: candidateSpot,
        });
        if (change.ok) {
          for (const eventText of change.events) await addEvent("objeto", eventText, at);
          await addEvent(
            "objeto",
            candidate.kind === "bolsa"
              ? "Ele pegou a mochila que estava no chão e colocou nas costas."
              : `Ele pegou de volta: ${candidate.label.toLowerCase()}.`,
            at,
          );
          await addFlow(
            "objeto",
            [
              {
                type: "pensamento",
                text:
                  candidate.kind === "bolsa"
                    ? `Minha mochila ali no chão, ${candidateSpot.spot}. Vem pras minhas costas, vem. Mochila nas costas, mãos livres.`
                    : candidateSpot.spot === "armário do quarto"
                      ? pick([
                          `Vou pegar ${candidate.label.toLowerCase()} no armário do quarto. Senti saudade, cara.`,
                          `Pera, ${candidate.label.toLowerCase()} tá guardado no armário. Vem comigo um pouco, vem.`,
                        ])
                      : pick([
                          `Opa. ${candidate.label} ali no chão, ${candidateSpot.spot}. Vem comigo um pouco, vem.`,
                          `Pera, ${candidate.label.toLowerCase()} tá ali, ${candidateSpot.spot}. Senti saudade, cara.`,
                          `Olha quem tá aqui, ${candidateSpot.spot}: ${candidate.label.toLowerCase()}. Vem cá.`,
                        ]),
              },
              ...change.lines,
              {
                type: "acao",
                text:
                  candidate.kind === "bolsa"
                    ? "Pegou a mochila do chão e colocou nas costas."
                    : `Foi até lá e pegou de volta: ${candidate.label.toLowerCase()}.`,
              },
            ],
            `${def.nome}`,
            candidateSpot.spot,
            at,
          );
        }
      }
    }
  };

  // Ao começar uma atividade, ele interage só com objeto ao alcance (mão,
  // mochila ou chão do mesmo cenário, indo até o spot dele) e só
  // com as duas mãos: nada de usar um monte de objetos ao mesmo tempo.
  const startActivityObjects = async (next: Activity, at: number) => {
    const def = sceneDef(state.currentSceneId);
    const spot = def.spots[next];
    const logChange = async (change: InventoryChange, contextSpot: string) => {
      for (const eventText of change.events) await addEvent("objeto", eventText, at);
      if (change.lines.length > 0 && at >= recentFrom) {
        await addFlow("objeto", change.lines, `${def.nome} · duas mãos`, contextSpot, at);
      }
    };

    if (next === "dormindo") {
      // Dormir de mãos vazias: guarda/deixa o que segura, enrola-se na
      // mantinha (exceção) e tira a mochila, no chão perto dele.
      const change = await prepareForSleep(ctx, state, objectRows, at, spot);
      await logChange(change, spot.spot);
    }
    if (next === "vagando") {
      const lantern = objectRows.find(
        (o) =>
          o.kind === "lanterninha" &&
          (o.state === "na_bolsa" ||
            (o.state === "no_chao" && o.sceneId === state.currentSceneId) ||
            (o.state === "no_armario" && state.currentSceneId === "casinha")),
      );
      if (lantern) {
        const change = await acquireObject(ctx, state, objectRows, lantern, at, {
          desiredState: "carregando",
          atSpot: { x: lantern.x, y: lantern.y, spot: lantern.spot },
        });
        await logChange(change, lantern.spot);
      }
    }
    if (next === "lazer") {
      // Atividade "lazer" (o Conforto) com no máximo o que cabe nas duas mãos: prefere o que já
      // está nas mãos; depois, o que está na mochila ou no chão daqui,
      // pegando um por vez (trocando/guardando/soltando se encher).
      const leisureKinds = new Set([...OBJECT_CATALOG_KINDS, "brinquedo", "livrinho"]);
      const reachable = objectRows.filter(
        (o) =>
          leisureKinds.has(o.kind) &&
          (isHandObject(o) ||
            o.state === "na_bolsa" ||
            (o.state === "no_chao" && o.sceneId === state.currentSceneId) ||
            (o.state === "no_armario" && state.currentSceneId === "casinha")),
      );
      const inHands = reachable.filter(isHandObject);
      const elsewhere = reachable
        .filter((o) => !isHandObject(o))
        .sort(
          (a, b) =>
            aff("objeto", b.kind) + Math.random() * 16 -
            (aff("objeto", a.kind) + Math.random() * 16),
        );
      const chosen = [...inHands, ...elsewhere].slice(0, HAND_LIMIT);
      for (const obj of chosen) {
        const change = await acquireObject(ctx, state, objectRows, obj, at, {
          desiredState: "usando",
          atSpot:
            obj.state === "no_chao" || obj.state === "no_armario"
              ? { x: obj.x, y: obj.y, spot: obj.spot }
              : spot,
        });
        await logChange(change, spot.spot);
      }
    }
    // Ele usa o que a Guardiã proveu quando decide — não na hora da entrega —
    // e só se a coisa estiver ao alcance, no cenário onde ele está.
    // Com as mãos cheias, guarda/solta um antes de usar a provisão.
    const provisionKinds = (Object.keys(PROVISION_KINDS) as ProvisionKind[]).filter(
      (k) => PROVISION_KINDS[k].activity === next,
    );
    for (const kind of provisionKinds) {
      const waitingObject = objectRows.find(
        (o) => o.kind === kind && o.state === "esperando" && o.sceneId === state.currentSceneId,
      );
      if (!waitingObject) continue;
      // Um cobertor de cada vez enrolado nele: se a manta já ocupa uma
      // mão no sono, o cobertor espera a vez dele.
      if (
        kind === "cobertor" &&
        objectRows.some((o) => o.kind === "mantinha" && o.state === "usando")
      ) {
        continue;
      }
      const change = await acquireObject(ctx, state, objectRows, waitingObject, at, {
        desiredState: "usando",
        atSpot: { x: waitingObject.x, y: waitingObject.y, spot: waitingObject.spot },
      });
      if (!change.ok) continue;
      await logChange(change, waitingObject.spot);
      if (waitingObject.provisionId != null) {
        await db
          .update(schema.provisions)
          .set({ usedAt: at })
          .where(eq(schema.provisions.id, waitingObject.provisionId));
      }
      const need = PROVISION_KINDS[kind].need;
      state[need] = clampNeed(state[need] + 16);
      if (at >= recentFrom) {
        await addEvent("provisao", `Ele usou o que a Guardiã proveu: ${waitingObject.label.toLowerCase()}.`, at);
        await addFlow(
          "objeto",
          [
            { type: "pensamento", text: `Agora sim. Agora é a hora certa do ${waitingObject.label.toLowerCase()} que estava esperando no cemitério. Quem decide a hora sou eu — e a hora é agora.` },
            { type: "acao", text: `Foi até lá e usou: ${waitingObject.label.toLowerCase()}.` },
          ],
          `${def.nome}`,
          spot.spot,
          at,
        );
      }
      break;
    }
  };

  // Descoberta de lugar por dia dele (Rafa, 24/12/2026; reforço
  // 26/12/2026): ele acha 1 lugar novo por dia até achar todos — 1, e
  // somente 1, sem exceção. Dia com descoberta = algum lugar
  // não-padrão teve a entrada encontrada (discoveredAt) OU abriu
  // (permissionGrantedAt) naquele dia: a concessão de hoje também
  // gasta a vaga de hoje, porque é hoje que o lugar novo entra na
  // vida dele. Dia 1 segue a regra da Guardiã: Praça do Cemitério e
  // Casa Assombrada já são dele (desbloqueadoPadrao, fora desta
  // conta) e ele pode descobrir +1 cenário nesse dia. Resta lugar
  // novo = ainda existe lugar nunca descoberto.
  const descobriuLugarNoDia = (dia: number) =>
    sceneRows.some(
      (s) =>
        !sceneDef(s.id).desbloqueadoPadrao &&
        ((s.discoveredAt != null &&
          ghostClockOf(state.bornAt, s.discoveredAt).day === dia) ||
          (s.permissionGrantedAt != null &&
            ghostClockOf(state.bornAt, s.permissionGrantedAt).day === dia)),
    );
  // Regra exata do pedido de lugar (Rafa, 24/12/2026): 100% de
  // chance de pedir TODO dia até ABRIR todos os lugares — vale para
  // lugar nunca descoberto e para lugar negado que ainda não abriu
  // (a repescagem respeita o respiro anti-insistência de
  // canRequestScene). Abriu todos, ele para de pedir: nenhum lugar
  // fora de "liberado" (e fora dos dois de casa), nada a pedir.
  const restaLugarParaPedir = () =>
    sceneRows.some(
      (s) =>
        !sceneDef(s.id).desbloqueadoPadrao &&
        (s.status === "nao_descoberto" || s.status === "negado"),
    );

  // Ele quer explorar um lugar novo? Pede permissão pelo livro — nunca entra
  // por conta própria. Um pedido por vez, sem insistir após uma recusa.
  // No caminho diário (diaria = true), a descoberta do dia é garantida:
  // não depende de sorte, de lazer nem do teto do Mortuário, e o
  // candidato é o próximo lugar nunca descoberto, na ordem do mundinho
  // (lugar negado só volta a ser pedido quando não resta nenhum novo).
  // 1 cenário por vez (Rafa, 26/12/2026): pedido pendente TRAVA a
  // descoberta seguinte, mesmo sendo de outro dia — enquanto um
  // cartão espera o Sim/Não da Guardiã, nenhum outro lugar é
  // descoberto. Sem isso, o pedido de ontem concedido hoje e o pedido
  // de hoje concedido hoje viravam 2 cenários novos no mesmo dia.
  const maybeRequestPermission = async (at: number, force: boolean, diaria = false) => {
    // Teto duro de 1 cenário novo por dia dele (Rafa, 24/12/2026;
    // reforço 26/12/2026 — "ainda descobrindo mais de 1 cenário por
    // dia. Não pode."): se algum lugar não-padrão foi descoberto,
    // pedido OU concedido hoje, a vaga do dia já foi gasta e os
    // demais esperam o dia seguinte. Vale para o caminho diário
    // garantido e para a iniciativa dele: é aqui que todo pedido
    // nasce (requestedAt e discoveredAt de lugar novo só são
    // gravados neste funil; a concessão mora em
    // decideScenePermission e também entra nesta conta).
    const diaAtual = ghostClockOf(state.bornAt, at).day;
    if (descobriuLugarNoDia(diaAtual)) return;
    if (
      sceneRows.some(
        (s) =>
          !sceneDef(s.id).desbloqueadoPadrao &&
          s.requestedAt != null &&
          ghostClockOf(state.bornAt, s.requestedAt).day === diaAtual,
      )
    ) {
      return;
    }
    if (!diaria) {
      // Conforto no chão, ele tá triste e sem vontade de explorar: lugar
      // novo nem passa pela cabeça até ele brincar um pouco.
      if (state.lazer < 35) return;
      // Pedido de permissão também conta no teto do mortuário: se o dia já
      // encheu, ele espera o dia seguinte para pedir.
      if (!canMortuaryAt(at)) return;
    }
    // O candidato diário também passa por canRequestScene (Rafa,
    // 26/12/2026): antes ele era escolhido direto entre os não
    // descobertos, furando a regra de 1 pedido pendente por vez — com
    // um cartão esperando resposta, ele achava outro lugar no dia
    // seguinte e os dois podiam abrir no mesmo dia. A garantia diária
    // continua valendo (sem sorte, sem lazer, sem teto do Mortuário);
    // o que ela não fura mais é o "1 cenário por vez": com pedido
    // pendente ou respiro de permissão ativo, hoje não nasce pedido.
    const candidate = diaria
      ? (sceneRows.find(
          (s) =>
            !sceneDef(s.id).desbloqueadoPadrao &&
            s.status === "nao_descoberto" &&
            s.discoveredAt == null &&
            canRequestScene(s, sceneRows, at),
        ) ?? sceneRows.find((s) => canRequestScene(s, sceneRows, at)))
      : sceneRows.find((s) => canRequestScene(s, sceneRows, at));
    if (!candidate) return;
    // Quanto mais a curiosidade aperta, mais iniciativa ele tem de pedir —
    // sempre pedindo, nunca entrando sem concessão (canRequestScene guarda
    // o anti-insistência depois de uma recusa).
    if (!diaria && !force && Math.random() >= 0.3 + state.impulsoCuriosidade / 150) return;
    const def = sceneDef(candidate.id);
    const again = candidate.status === "negado";
    candidate.status = "pedido_pendente";
    candidate.requestedAt = at;
    if (candidate.discoveredAt == null) candidate.discoveredAt = at;
    await saveScene(ctx, candidate, at);
    // Contexto do achado (Rafa, 23/12/2026): ele não "descobre" um
    // lugar do nada — enquanto explorava onde estava, encontrou a
    // entrada do lugar novo e pediu permissão, sem entrar.
    const quem = state.nome ?? "Fantasminha";
    const ondeEstava = sceneDef(state.currentSceneId).nome;
    const entrada = def.entrada.spot;
    await addEvent(
      "permissao",
      again
        ? `Enquanto explorava ${ondeEstava}, ${quem} voltou a olhar a entrada para ${def.nome} (${entrada}) e pediu permissão à Guardiã de novo para explorar. Não entrou — está esperando a resposta dela.`
        : `Enquanto explorava ${ondeEstava}, ${quem} encontrou a entrada para ${def.nome} (${entrada}) e pediu permissão à Guardiã para explorar. Não entrou — está esperando a resposta dela.`,
      at,
    );
    await addFlow(
      "permissao",
      [
        {
          type: "pensamento",
          text: again
            ? `Passei de novo pela entrada para ${def.nome}. Continua ali, ${entrada}, me olhando de volta. Da outra vez a Guardiã preferiu que eu não entrasse... mas vai que agora ela deixa?`
            : candidate.id === "caverna"
              ? `Eu tava explorando ${ondeEstava} e... pera. Aquilo brilhou. É a boca de uma caverna, com cristal brilhando lá dentro. Caverna de Cristais. Eu encontrei a entrada sem querer.`
              : `Eu tava explorando ${ondeEstava} e achei uma entrada que eu nunca tinha visto: ${entrada}. É ${def.nome}. Fiquei parado olhando, com o coração espectral fazendo barulho.`,
        },
        { type: "pensamento", text: "Não entra. Não entra, não entra. Lugar novo só se a Guardiã deixar. Vou pedir permissão à Guardiã e esperar aqui fora, que nem combinamos." },
        {
          type: "acao",
          text: `Encontrou a entrada para ${def.nome}, pediu permissão à Guardiã e ficou esperando do lado de fora, sem entrar.`,
        },
      ],
      `permissão pedida · ${def.nome}`,
      def.entrada.spot,
      at,
    );
    // Sem chat escrito para pedido (Rafa, 23/12/2026): o pedido de
    // permissão NÃO vira mensagem no Mortuário — quem pede é o cartão
    // com Sim/Não que a interface mostra enquanto o cenário está
    // pedido_pendente (o texto do cartão é def.pedido). E, enquanto o
    // pedido espera resposta, ele não manda mais nada no Mortuário
    // (portão em addGhostMessageAt).
  };

  // Regra nova vale também para a atividade já em andamento na
  // abertura (Rafa, 23/12/2026): interação com objeto de
  // necessidade não passa de 3s reais, e o sono restante é o que
  // falta para a barrinha chegar a 100 na taxa de 0 a 100 em 4h dele.
  if (
    state.activity === "comendo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "lazer"
  ) {
    // Barrinha só enche na área do objeto: a interação de 3s conta da
    // chegada (cuidadoComecaEm), não do clique — o caminho não come
    // o tempo de interação nem enche a barrinha andando.
    const chegada = state.cuidadoComecaEm ?? state.lastTickAt;
    state.activityEndsAt = chegada + INTERACAO_OBJETO_MS;
  } else if (state.activity === "dormindo") {
    const chegada = Math.max(state.cuidadoComecaEm ?? state.lastTickAt, state.lastTickAt);
    state.activityEndsAt =
      chegada + activityDurationMs(state, "dormindo", state.lastTickAt);
  }

  let guard = 0;
  while (state.lastTickAt < now && guard++ < 4000) {
    // Barrinha no limite para tudo (Rafa, 23/12/2026): se uma
    // necessidade cruza o limite no meio da atividade, a atividade
    // acaba ali e a próxima decisão é resolver — ele perde esse
    // tempo de dica, história e exploração. Sem morte, sem punição:
    // só o corpo espectral cobrando cuidado.
    const limiteEm = instanteDoLimite(state);
    if (limiteEm != null && limiteEm < state.activityEndsAt) {
      state.activityEndsAt = Math.max(state.lastTickAt + 1, limiteEm);
    }
    // Teto de 1 minuto real PARADO no mesmo cenário (Rafa,
    // 24/12/2026, ajuste): o teto só morde quando ele está parado —
    // só vagando, sem atividade engajada. Completou 1 minuto real
    // neste cenário vagando, ele SAI para explorar outro lugar
    // liberado — sem sorteio e sem "decidiu ficar". Ocupado de
    // verdade (lazer, pensando, projeto, escrita), ninguém corta a
    // atividade no meio: a troca vem quando ele voltar a ficar
    // parado e o minuto vencer. A presença conta da chegada e
    // interação nenhuma reinicia a conta. Dormindo, no banheiro, no
    // banho ou comendo, ninguém interrompe: a saída vem na próxima
    // decisão. Em casa cuidando de necessidade, ninguém interrompe
    // também; e escrevendo na mesa do quarto, a saída espera a
    // escrita terminar. Travado esperando cuidado, barrado pela
    // Navy ou no teste da Capela, ele fica onde está.
    const sairEm = Math.max(
      inicioPresencaNoCenario(state) + LIMITE_CENARIO_MS,
      escrevendoNaMesa(state, state.lastTickAt)
        ? (state.currentSpotUntil ?? 0)
        : 0,
    );
    if (
      paradoNoCenario(state) &&
      !(state.currentSceneId === "casinha" && atividadeDeNecessidade(state.activity)) &&
      !state.testeTravadoCapela &&
      !state.finalEstado &&
      !travadoPorCuidado(state) &&
      !navyDesafioAtivo(state) &&
      sairEm > state.lastTickAt &&
      sairEm < Math.min(now, state.activityEndsAt)
    ) {
      const destino = destinoExploracao();
      if (destino) {
        applyRates(state, state.lastTickAt, sairEm);
        state.lastTickAt = sairEm;
        await enterScene(ctx, state, destino, objectRows, sairEm, {
          onGhostMessage: (messageAt) => {
            noteMortuaryMessage(messageAt, lastMortuaryText);
            newMessages++;
          },
        });
        state.activity = "vagando";
        // Se a Navy barrou ele na boca da caverna, ele espera ali.
        state.activityEndsAt = navyDesafioAtivo(state)
          ? sairEm + 2 * REAL_MS_PER_GHOST_DAY
          : sairEm + activityDurationMs(state, "vagando", sairEm);
        activityStartedAt = sairEm;
        continue;
      }
    }
    let stepEnd = Math.min(now, state.activityEndsAt);
    const finishedActivity = state.activity;
    // Desmaio: se todas as necessidades zeram neste trecho (travado
    // esperando cuidado, as outras descendo), a simulação para no
    // instante exato do desmaio — nada acontece depois dele.
    const desmaioEm = instanteTodasZeradas(state);
    const vaiDesmaiar = desmaioEm != null && desmaioEm <= stepEnd;
    if (vaiDesmaiar) stepEnd = Math.max(state.lastTickAt, desmaioEm as number);
    applyRates(state, state.lastTickAt, stepEnd);
    state.lastTickAt = stepEnd;
    if (vaiDesmaiar) {
      return {
        state: await registrarDesmaio(ctx, state, stepEnd, now),
        newMessages,
        daysPassed: endDay - startDay,
      };
    }
    if (stepEnd < now || state.activityEndsAt <= now) {
      // Atividade terminou: ele decide a próxima sozinho.
      const at = stepEnd;
      const clock = ghostClockOf(state.bornAt, at);
      // Necessidade em casa acabou agora: + 1 minuto de tempo real
      // em casa antes de ele poder mudar sozinho de lugar
      // (Rafa, 23/12/2026). Se a próxima ação também for de
      // necessidade em casa, o prazo renova quando ela acabar.
      if (
        state.currentSceneId === "casinha" &&
        atividadeDeNecessidade(finishedActivity)
      ) {
        state.casaNecessidadeLiberadoEm = at + ESPERA_CASA_NECESSIDADE_MS;
      }

      // Descoberta de identidade ao fim de lazer/pensamento (máx. 1/dia dele).
      if (
        !travadoPorCuidado(state) &&
        (finishedActivity === "lazer" || finishedActivity === "pensando") &&
        clock.day !== state.lastFragmentDay &&
        Math.random() < 0.6 * concentracao(state)
      ) {
        const knownTexts = new Set(fragmentTexts);
        const remaining = FRAGMENT_POOL.filter(
          (f) =>
            !knownTexts.has(f) &&
            // Fragmento do Bento não repete em toda run (Rafa,
            // 23/12/2026): rádio/tecnologia só se combinar com esta
            // vida; telha quente só se a casa dele combinar.
            (!/rádio|tecnologia/i.test(f) || gostaDeTecnologia(state)) &&
            (!f.includes("telha quente") ||
              /telha quente|quintal/.test(verdadeDaVida(state).ondeMorava)),
        );
        if (remaining.length > 0) {
          const fragment = pick(remaining);
          state.lastFragmentDay = clock.day;
          await db.insert(schema.fragments).values({ text: genderize(fragment, state.genero, state.guardiaoTitulo), ghostDay: clock.day, createdAt: at });
          fragmentTexts.push(fragment);
          if (at >= recentFrom) {
            await addEvent("identidade", fragment, at);
            await addFlow(
              "identidade",
              [
                {
                  type: "pensamento",
                  text:
                    FRAGMENT_THOUGHTS[fragment] ??
                    "Pera. Acho que descobri um pedaço meu agora.",
                },
                { type: "acao", text: "Guardou o fragmento de quem ele é, com carinho." },
                {
                  type: "pensamento",
                  text: pick([
                    "É assim que eu vou me conhecendo, né?",
                    "Tá. Mais um pedaço meu descoberto.",
                    "Hmm. Isso também sou eu, então.",
                  ]),
                },
              ],
              `Identidade · Dia ${clock.day}`,
              sceneDef(state.currentSceneId).spots[finishedActivity].spot,
              at,
            );
          }
        }
      }

      // Micro-registro durante a atividade que acabou: algo que mudou na
      // cabeça dele no meio do caminho (distração, descoberta, lembrança).
      const finishedDuration = at - activityStartedAt;
      if (
        !travadoPorCuidado(state) &&
        at >= recentFrom &&
        finishedDuration >= ghostMinutesToRealMs(45) &&
        finishedActivity !== "banheiro" &&
        Math.random() < 0.3
      ) {
        const microAt = activityStartedAt + finishedDuration * 0.55;
        const micro = microFlow(finishedActivity, state, state.currentSceneId, extras());
        await addFlow(finishedActivity, micro.lines, micro.context, micro.spot, microAt);
      }

      // Inspiração: fim de lazer/pensamento pode virar escrita no Livro do
      // Fantasma — no ritmo dele, com respiro entre uma escrita e outra.
      // Com pista pendente (familiar esperando, lugar novo do dia ou
      // objeto de dica), a escrita espera: a prioridade é a pista,
      // não o Livro (Rafa, 24/12/2026).
      if (
        !travadoPorCuidado(state) &&
        !escritaDeveEsperarPrioridade(at) &&
        at >= recentFrom &&
        (finishedActivity === "lazer" || finishedActivity === "pensando") &&
        Math.random() <
          0.4 +
            state.impulsoCriacao / 220 +
            Math.min(20, Math.max(-16, aff("tema", "historias"))) / 110
      ) {
        const story = await maybeWriteStory(ctx, state, evidence(), at, { affinities });
        if (story) {
          storyRowsLite.push({ storyKey: story.storyKey, title: story.title });
          bumpDrive(state, "criacao", -12);
        }
      }

      // Gostos/desgostos nascem de experiência real, sem duplicar.
      // Travado esperando cuidado, nada nasce: ele não faz mais nada.
      if (!travadoPorCuidado(state) && at >= recentFrom) {
        const sceneIdNow = state.currentSceneId;
        if (finishedActivity === "comendo" && sceneIdNow === "casinha" && Math.random() < 0.55) {
          await discoverPreference(ctx, state, "lanchinho-da-geladeira", "gosto", "Lanche da geladeira da cozinha",
            "Abrir a geladeira da cozinha e comer um lanche gelado, com o barulho baixo dela de fundo.", at);
        } else if (finishedActivity === "comendo" && Math.random() < 0.5) {
          await discoverPreference(ctx, state, "amoras-espectrais", "gosto", "Amoras espectrais",
            "Têm gosto de lembrança doce. Pega na geladeira e come feliz.", at);
        } else if (finishedActivity === "banho" && sceneIdNow === "casinha" && Math.random() < 0.5) {
          await discoverPreference(ctx, state, "banho-de-banheira", "gosto", "Banho de banheira com a cortina fechada",
            "Cortina fechada, bolhas subindo e privacidade de verdade: banho de banheira virou um dos favoritos dele.", at);
        } else if (finishedActivity === "banho" && Math.random() < 0.4) {
          await discoverPreference(ctx, state, "banho-na-fonte-da-lua", "gosto", "Banho de névoa e luar (pelas bolhas)",
            "Fez as pazes com o banho: adia para começar, mas fica mais um pouco só pelas bolhas de névoa que viram planetas.", at);
        } else if (finishedActivity === "dormindo" && sceneIdNow === "casinha" && Math.random() < 0.55) {
          await discoverPreference(ctx, state, "cama-do-quarto", "gosto", "Dormir na cama do quarto",
            "Cama de verdade, quarto quieto e a manta cobrindo só a boca: luxo espectral aprovado.", at);
        } else if (finishedActivity === "lazer" && sceneIdNow === "casinha" && Math.random() < 0.6) {
          await discoverPreference(ctx, state, "tapete-da-lareira", "gosto", "O tapete da lareira da Casa Assombrada",
            "A lareira faz barulho de chuva e ele inventa histórias sobre quem morava ali.", at);
        } else if (
          (finishedActivity === "lazer" || finishedActivity === "pensando" || finishedActivity === "vagando") &&
          sceneIdNow === "cemiterio" &&
          Math.random() < 0.55
        ) {
          // Cor favorita: descobre olhando o jardim de rosas da Praça
          // (Rafa, 23/12/2026). Uma vez por run. Cor favorita ele
          // descobre SOZINHO, sem confirmar com ninguém — mas só
          // DEPOIS do Dia 3 (Rafa, 24/12/2026): nos três primeiros
          // dias dela, cor nenhuma encaixa.
          const dbCor = ctx.db<typeof schema>();
          const [corRow] = await dbCor
            .select()
            .from(schema.ghostPreferences)
            .where(eq(schema.ghostPreferences.itemKey, "cor-favorita"));
          if (
            !corRow &&
            ghostClockOf(state.bornAt, at).day > 3 &&
            (await podeDescobrirFatoHoje(ctx, state, at))
          ) {
            const cor = verdadeDaVida(state).corFavorita;
            const frase = fraseBuque(cor);
            const descobriu = await discoverPreference(
              ctx, state, "cor-favorita", "gosto", `Cor favorita: ${cor}`,
              `Descobriu olhando o jardim de rosas da Praça: a cor dele é ${cor}. “${frase}”`,
              at,
            );
            if (descobriu) {
              await irParaMesaEscrever(ctx, state, at, { sceneRows, objectRows });
              await addGhostMessageAt(
                ctx, state, "pensamento",
                `Guardiã! Descobri minha cor favorita... Minha cor favorita era ${cor}!`,
                at,
              );
            }
          } else if (finishedActivity === "lazer" && Math.random() < 0.4) {
            await discoverPreference(ctx, state, "cantinho-das-historias", "gosto", "Descansar nos degraus do Cruzeiro de almas",
              "É para onde ele flutua quando está entendiado: degraus de pedra, vaga-lumes e histórias novas.", at);
          }
        } else if (finishedActivity === "lazer" && sceneIdNow === "cemiterio" && Math.random() < 0.4) {
          await discoverPreference(ctx, state, "cantinho-das-historias", "gosto", "Descansar nos degraus do Cruzeiro de almas",
            "É para onde ele flutua quando está entendiado: degraus de pedra, vaga-lumes e histórias novas.", at);
        } else if (finishedActivity === "vagando" && Math.random() < 0.3) {
          await discoverPreference(ctx, state, "passear-sem-pressa", "gosto", "Passear olhando os cantos",
            "Vaga entre as lápides contando vaga-lumes e conversando com as vizinhas de pedra.", at);
        }
        // Desgosto só de experiência de verdade: necessidade que apertou.
        if (state.fome < 18 && Math.random() < 0.7) {
          await discoverPreference(ctx, state, "barriguinha-roncando", "desgosto", "Barriga roncando",
            "Descobriu do pior jeito: ronco espectral de fome não combina com ele.", at);
        } else if (state.sono < 18 && Math.random() < 0.7) {
          await discoverPreference(ctx, state, "sono-apertado", "desgosto", "Sono apertado sem soneca",
            "Olho pesando e cabeça pesando: ele prefere a manta a lutar contra o sono.", at);
        } else if (state.lazer < 18 && Math.random() < 0.7) {
          await discoverPreference(ctx, state, "tedio-sem-novidade", "desgosto", "Tédio sem novidade",
            "Cabeça cheia de histórias e nenhuma novidade: ele fica entendiado rápido.", at);
        } else if (state.banho < 18 && Math.random() < 0.7) {
          await discoverPreference(ctx, state, "poeira-espectral-grudenta", "desgosto", "Poeira espectral grudenta",
            "Adia o banho, mas descobriu que ficar grudento de poeira espectral é pior.", at);
        }
      }

      // País em que viveu e Animal favorito (backlog da Rafa,
      // 23/12/2026): campos extras abaixo dos 8, um de cada vez, nunca
      // depois do final — e NUNCA do nada (Rafa, 23/12/2026): o animal
      // favorito só encaixa depois de ele conhecer aquele animal NPC
      // de verdade, e o país só depois de juntar dicas de onde morava.
      // Sem a fonte, o campo continua "Ainda descobrindo".
      // Ajuste da Rafa (24/12/2026): o animal favorito ele descobre
      // sozinho, mas só DEPOIS do Dia 3; o país NÃO descobre mais
      // direto — a lembrança vira conclusão pendente e ele confirma
      // com um familiar, que nem os 8 campos.
      if (
        !travadoPorCuidado(state) &&
        at >= recentFrom &&
        !state.finalEstado &&
        (finishedActivity === "pensando" ||
          finishedActivity === "lazer" ||
          finishedActivity === "vagando") &&
        (await podeDescobrirFatoHoje(ctx, state, at))
      ) {
        const dbExtras = ctx.db<typeof schema>();
        const extrasRows = await dbExtras
          .select()
          .from(schema.ghostPreferences)
          .where(
            inArray(schema.ghostPreferences.itemKey, [
              "pais-onde-viveu",
              "animal-favorito",
            ]),
          );
        const jaTem = (key: string) => extrasRows.some((r) => r.itemKey === key);
        const verdadeExtras = verdadeDaVida(state);
        const encontrosExtras = await dbExtras
          .select()
          .from(schema.ghostNpcEncounters);
        const animal = ANIMAIS_NPC.find(
          (a) => a.animal === verdadeExtras.animalFavorito,
        );
        const conheceuAnimal =
          animal != null &&
          encontrosExtras.some((e) => e.npcKey === animal.npcKey);
        const dicasOndeMorava = encontrosExtras.filter(
          (e) => e.pergunta === "ondeMorava" && e.pista != null,
        ).length;
        if (
          !jaTem("animal-favorito") &&
          conheceuAnimal &&
          animal &&
          ghostClockOf(state.bornAt, at).day > 3 &&
          Math.random() < 0.4
        ) {
          const descobriu = await discoverPreference(
            ctx, state, "animal-favorito", "gosto",
            `Animal favorito: ${animal.animal}`,
            `Descobriu depois de conhecer ${animal.nomeNpc}: conviver com ${animal.nomeNpc} fez encaixar que o animal favorito sempre foi ${animal.animal}. “${animal.frase}”`,
            at,
          );
          if (descobriu) {
            await irParaMesaEscrever(ctx, state, at, { sceneRows, objectRows });
            await addGhostMessageAt(
              ctx, state, "pensamento",
              `Guardiã! Descobri meu animal favorito... Meu animal favorito era ${animal.animal}!`,
              at,
            );
          }
        } else if (
          !jaTem("pais-onde-viveu") &&
          (dicasOndeMorava >= 2 || state.ondeMoravaDescoberto != null) &&
          Math.random() < 0.35
        ) {
          // País não revela mais aqui (Rafa, 24/12/2026): a lembrança
          // da comida e da moeda vira conclusão pendente — ele vai
          // confirmar com um familiar e só o "acertou" revela, no
          // revelarPaisConfirmado.
          await guardarConclusaoPendentePais(ctx, state, at);
        }
      }

      // Vontade própria em ação, várias vezes por dia dele: o projeto avança
      // em etapas, explorar rende microdescoberta, viver rende experimento
      // de identidade — e, sem fio aberto, ele inventa um novo.
      if (!travadoPorCuidado(state)) {
        await advanceProjectStep(finishedActivity, at);
        if (finishedActivity === "vagando" || finishedActivity === "lazer" || finishedActivity === "pensando") {
          await maybeDiscover(at, state.impulsoCuriosidade >= 82 && finishedActivity === "vagando");
        }
        if (finishedActivity === "pensando" || finishedActivity === "lazer" || finishedActivity === "vagando") {
          await maybeExperiment(at);
        }
        await maybeStartProject(at);
      }

      const decision = chooseNext(state, at, {
        project: activeProject(),
        sceneId: state.currentSceneId,
        affinities,
        // "Pular o sono?": ao fim deste sono ele acorda de verdade.
        excluir:
          opts.acordarAoFimDoSono && finishedActivity === "dormindo"
            ? ["dormindo"]
            : undefined,
      });
      const next = decision.activity;
      pushRecentActivity(state, next);
      const sameActivity = next === finishedActivity;
      const casaLiberada = sceneRows.some(
        (sc) => sc.id === "casinha" && sc.status === "liberado",
      );
      // Sono é sempre na cama da Casa Assombrada (padrão de todas as runs): se ele
      // vai dormir fora dela — inclusive continuando um sono que começou
      // em outro lugar — ele se resolve, viaja e deita na cama.
      const relocarParaCama =
        next === "dormindo" &&
        casaLiberada &&
        state.currentSceneId !== "casinha" &&
        !state.testeTravadoCapela;

      // Resolve os objetos da atividade que acabou (mantinha ao acordar etc.)
      // antes de qualquer mudança de cenário: largado fica onde ele estava.
      if (!sameActivity || relocarParaCama) {
        await settleFinishedObjects(finishedActivity, at);
      }

      // Para onde ele vai? Sono sempre chama para a cama da Casa Assombrada;
      // necessidades com cômodo próprio também; lugar liberado ele visita
      // quando quer. Lugar bloqueado: nunca.
      let targetSceneId = state.currentSceneId;
      const liberatedOthers = sceneRows.filter((s) => s.status === "liberado" && s.id !== state.currentSceneId);
      if (next === "dormindo" && casaLiberada) {
        // Sempre a cama dele na Casa Assombrada, em toda vida, desde o começo:
        // ele viaja até o quarto e deita na cama. A mantinha acompanha
        // se estiver com ele (mão/mochila/armário/chão da Casa Assombrada).
        targetSceneId = "casinha";
      } else if (
        (next === "banheiro" || next === "banho" || next === "comendo") &&
        casaLiberada
      ) {
        // Necessidade com cômodo próprio: na maioria das vezes ele usa a
        // casinha (privada, banheira de cortina, geladeira); de vez em
        // quando volta ao jeito antigo do cemitério/caverna.
        const casaChance =
          state.currentSceneId === "casinha"
            ? 0.92
            : next === "banheiro"
              ? 0.78
              : next === "banho"
                ? 0.74
                : 0.72;
        if (Math.random() < casaChance) {
          targetSceneId = "casinha";
        } else if (next === "comendo" && state.currentSceneId === "caverna" && Math.random() < 0.5) {
          targetSceneId = "caverna";
        } else {
          targetSceneId = "cemiterio";
        }
      } else if (next === "banheiro" || next === "banho" || next === "comendo") {
        targetSceneId = "cemiterio";
      } else if (
        state.wantsToVisitSceneId &&
        next !== "dormindo" &&
        sceneRows.some((s) => s.id === state.wantsToVisitSceneId && s.status === "liberado")
      ) {
        targetSceneId = state.wantsToVisitSceneId;
      } else if (
        (next === "vagando" || next === "lazer" || next === "pensando") &&
        activeProject()?.kind === "cuidado" &&
        (() => {
          // Cuidar de um objeto que ficou no chão de outro lugar: ele viaja
          // até lá para interagir ao alcance, nunca à distância.
          const caredKind = activeProject()?.projectKey.replace(/^cuidar-/, "");
          const cared = objectRows.find((o) => o.kind === caredKind);
          return (
            cared != null &&
            (((cared.state === "no_chao" || cared.state === "esperando") &&
              cared.sceneId !== state.currentSceneId &&
              sceneRows.some((sc) => sc.id === cared.sceneId && sc.status === "liberado")) ||
              (cared.state === "no_armario" && state.currentSceneId !== "casinha"))
          );
        })()
      ) {
        const caredKind = activeProject()?.projectKey.replace(/^cuidar-/, "");
        const caredObj = objectRows.find((o) => o.kind === caredKind);
        targetSceneId =
          caredObj?.state === "no_armario" ? "casinha" : (caredObj?.sceneId as string);
      } else if (
        (next === "vagando" || next === "lazer" || next === "pensando") &&
        (() => {
          // Dica de objeto pendente: ele vai até o lugar que o familiar
          // apontou procurar o objeto — a dica não fica esquecida.
          const pendente = discoveryRows.find(
            (d) =>
              d.discoveryKey.startsWith("dica-objeto-") &&
              !objectRows.some(
                (o) => o.kind === d.discoveryKey.slice("dica-objeto-".length),
              ) &&
              d.sceneId !== state.currentSceneId &&
              sceneRows.some(
                (sc) => sc.id === d.sceneId && sc.status === "liberado",
              ) &&
              (d.sceneId !== "caverna" || state.navyLiberado),
          );
          return pendente != null;
        })()
      ) {
        const pendente = discoveryRows.find(
          (d) =>
            d.discoveryKey.startsWith("dica-objeto-") &&
            !objectRows.some(
              (o) => o.kind === d.discoveryKey.slice("dica-objeto-".length),
            ) &&
            d.sceneId !== state.currentSceneId &&
            sceneRows.some(
              (sc) => sc.id === d.sceneId && sc.status === "liberado",
            ) &&
            (d.sceneId !== "caverna" || state.navyLiberado),
        );
        targetSceneId = pendente?.sceneId as string;
      } else if (
        (next === "vagando" || next === "lazer" || next === "pensando") &&
        activeProject()?.sceneId &&
        activeProject()?.sceneId !== state.currentSceneId &&
        sceneRows.some(
          (s) => s.id === activeProject()?.sceneId && s.status === "liberado",
        ) &&
        Math.random() < 0.72
      ) {
        // O projeto dele mora em outro lugar liberado: ele vai até lá.
        targetSceneId = activeProject()?.sceneId as string;
      } else if (
        (next === "vagando" || next === "lazer" || next === "pensando") &&
        (() => {
          // Obrigado 1 lugar diferente por dia (Rafa, 23/12/2026):
          // se já passou da manhã e hoje ele só esteve neste lugar,
          // ele vai a outro lugar liberado — o menos visitado.
          const clock = ghostClockOf(state.bornAt, at);
          if (clock.hour < 10) return false;
          const inicioDia = state.bornAt + (clock.day - 1) * REAL_MS_PER_GHOST_DAY;
          const visitadosHoje = sceneRows.filter(
            (sc) => sc.lastVisitedAt != null && sc.lastVisitedAt >= inicioDia,
          );
          return !visitadosHoje.some((sc) => sc.id !== state.currentSceneId);
        })() &&
        liberatedOthers.some((sc) => sc.id !== "caverna" || state.navyLiberado)
      ) {
        const destinoDia = [...liberatedOthers]
          .filter((sc) => sc.id !== "caverna" || state.navyLiberado)
          .sort((a, b) => a.visitCount - b.visitCount)[0];
        targetSceneId = destinoDia ? destinoDia.id : state.currentSceneId;
      } else if (next === "vagando" || next === "lazer" || next === "pensando") {
        // Lugar que a Guardiã aprovou ele visita mais; o que ela
        // desencorajou, ele evita um pouco — sem nunca ficar proibido.
        const bestOther = [...liberatedOthers].sort(
          (a, b) =>
            aff("cena", b.id) - b.visitCount * 2 + (b.id === "casinha" ? 6 : 0) + Math.random() * 8 -
            (aff("cena", a.id) - a.visitCount * 2 + (a.id === "casinha" ? 6 : 0) + Math.random() * 8),
        )[0];
        const visitChance =
          (state.currentSceneId === "cemiterio" ? 0.35 : 0.12) +
          (bestOther
            ? Math.min(20, Math.max(-16, aff("cena", bestOther.id))) / 90
            : 0);
        const homeChance =
          0.4 - Math.min(20, Math.max(-16, aff("cena", state.currentSceneId))) / 90;
        if (state.currentSceneId !== "cemiterio" && Math.random() < homeChance) {
          targetSceneId = "cemiterio";
        } else if (bestOther && Math.random() < visitChance) {
          targetSceneId = bestOther.id;
        }
      }
      // Teto de 1 minuto real PARADO por cenário (Rafa, 24/12/2026,
      // ajuste), por cima das vontades acima: a ordem da Guardiã NÃO
      // segura ele no lugar mandado — mandou, ele foi, e a vida dele
      // segue livre em seguida. O teto só manda quando a próxima
      // atividade seria ele parado de novo (vagando) e ele já
      // completou 1 minuto real neste cenário: aí ele SAI para
      // explorar (familiar esperando, objeto de dica ou o lugar
      // menos visitado), e a espera pós-necessidade da casinha não
      // segura ele além do teto. Se a próxima atividade é engajada
      // (lazer, pensando, projeto), ele fica e faz — sem corte.
      // Escrevendo na mesa do quarto, a saída espera a escrita
      // acabar (a trava de podeMudarSozinhoDeLugar, logo abaixo).
      let tetoExploracao = false;
      if (next === "vagando") {
        if (
          at - inicioPresencaNoCenario(state) >= LIMITE_CENARIO_MS &&
          !escrevendoNaMesa(state, at) &&
          !state.testeTravadoCapela &&
          !travadoPorCuidado(state) &&
          !navyDesafioAtivo(state)
        ) {
          const destino = destinoExploracao();
          if (destino) {
            targetSceneId = destino.id;
            tetoExploracao = true;
          }
        }
      }
      if (state.testeTravadoCapela) targetSceneId = "capela";
      // Travado esperando cuidado: fica onde está, sem viajar,
      // explorar nem ir atrás de familiar — só o clique da Guardiã
      // num objeto de necessidade move ele (para a casinha).
      if (travadoPorCuidado(state)) targetSceneId = state.currentSceneId;
      // Necessidade em casa acabou há menos de 1 minuto real (ou ele
      // está escrevendo na mesa do quarto): não muda sozinho de
      // lugar ainda — fica em casa até o prazo vencer, fazendo o
      // que decidiu por lá mesmo. A exceção é o teto de 1 minuto
      // por cenário: a espera não segura ele além do teto (mas a
      // escrita na mesa segura, porque o teto nem dispara durante
      // a escrita).
      if (!podeMudarSozinhoDeLugar(state, at) && !tetoExploracao) {
        targetSceneId = state.currentSceneId;
      }
      // De onde ele sai andando para a próxima atividade (barrinha só
      // enche na área do objeto): ponto da atividade que acabou, ou a
      // entrada do cenário novo, se ele viajar nesta decisão.
      const cenaAntesDaDecisao = state.currentSceneId;
      const pontoAntesDaDecisao =
        state.currentSceneId === "casinha" && state.currentSpotId === "mesinha-quarto"
          ? HOUSE_SPOTS.mesinhaQuarto
          : state.currentSceneId === "casinha" && state.currentSpotId === "armario-quarto"
            ? HOUSE_SPOTS.armarioQuarto
            : sceneDef(state.currentSceneId).spots[finishedActivity];
      if (targetSceneId !== state.currentSceneId) {
        const target = sceneRows.find((s) => s.id === targetSceneId);
        if (target && target.status === "liberado") {
          await enterScene(ctx, state, target, objectRows, at, {
            paraDormir: next === "dormindo" && target.id === "casinha",
            onGhostMessage: (messageAt) => {
              noteMortuaryMessage(messageAt, lastMortuaryText);
              newMessages++;
            },
          });
        }
      }
      // A Navy barrou ele na boca da caverna: a rotina congela ali até a
      // Guardiã responder a conta no popup — nada de atividade nova,
      // registro de rotina ou mensagem enquanto ela espera.
      if (navyDesafioAtivo(state)) {
        state.activity = "vagando";
        state.activityEndsAt = at + 2 * REAL_MS_PER_GHOST_DAY;
        activityStartedAt = at;
        continue;
      }

      // Antes de dormir, o dia dele não fica sem mortuário: se ainda não
      // interagiu hoje, escreve agora, rápido, e depois dorme.
      if (next === "dormindo" && finishedActivity !== "dormindo") {
        await maybeDailyMortuary(at, { beforeSleep: true });
      }

      if (
        (next === "dormindo" ||
          next === "banheiro" ||
          next === "banho" ||
          next === "comendo") &&
        // Escrevendo na mesa do quarto, o ponto não apaga: a mesa é
        // só para escrever, e ele termina a escrita nela (a cena só
        // mostra ele na mesa fora da necessidade física).
        state.currentSpotId !== "mesinha-quarto"
      ) {
        state.currentSpotId = null;
        state.currentSpotUntil = null;
      }
      state.activity = next;
      // Barrinha só enche na área do objeto (Rafa, 23/12/2026): a
      // atividade de necessidade inclui o caminho até o objeto e a
      // barrinha só sobe da chegada em diante. Continuando a mesma
      // atividade no mesmo lugar, ele já está na área: sem caminho.
      if (RESTORE[next] && !(sameActivity && state.currentSceneId === cenaAntesDaDecisao)) {
        // Vagando pela casinha, a origem segura é o ponto de passeio
        // mais longe do objeto (na tela ele passeia por todos os
        // cômodos; o ponto guardado do vagando é um só) — mesma
        // correção do clique de cuidado, para a barrinha nunca
        // encher durante o caminho (Rafa, 26/12/2026).
        const de =
          state.currentSceneId === cenaAntesDaDecisao
            ? cenaAntesDaDecisao === "casinha" &&
                finishedActivity === "vagando" &&
                state.currentSpotId !== "mesinha-quarto" &&
                state.currentSpotId !== "armario-quarto"
              ? pontoDePartidaSeguroCasinha(
                  sceneDef(state.currentSceneId).spots[next],
                )
              : pontoAntesDaDecisao
            : sceneDef(state.currentSceneId).entrada;
        state.cuidadoComecaEm =
          at +
          tempoAteAreaDoObjetoMs(de, sceneDef(state.currentSceneId).spots[next], {
            casinha: state.currentSceneId === "casinha",
          });
        state.activityEndsAt =
          state.cuidadoComecaEm + activityDurationMs(state, next, at);
      } else {
        if (!RESTORE[next]) state.cuidadoComecaEm = null;
        state.activityEndsAt = at + activityDurationMs(state, next, at);
      }
      const currentProject = activeProject();
      state.thought = genderize(
        currentProject && next !== "dormindo" && next !== "banheiro" && Math.random() < 0.38
          ? `Meu projeto: ${currentProject.title}... tô fazendo do meu jeito.`
          : pick(
              THOUGHTS_BY_SCENE[sceneDef(state.currentSceneId).id]?.[next] ?? THOUGHTS[next],
            ),
        state.genero,
        state.guardiaoTitulo,
      );

      if (!sameActivity || relocarParaCama) await startActivityObjects(next, at);

      if (at >= recentFrom) {
        // Diário e Pensamentos menos poluídos (Rafa, 23/12/2026):
        // rotina de necessidade não vira registro — comer, banheiro,
        // banho e dormir toda hora só enchem as abas. O Diário guarda
        // o que importa (descoberta, permissão, objeto, familiar,
        // identidade, lugar novo, projeto) e Pensamentos guarda a
        // decisão quando ela tem vontade ou motivo, não cada troca.
        if (!sameActivity) {
          const finishedNeed = NEED_FOR_ACTIVITY[finishedActivity];
          const fullNeed =
            finishedActivity !== "vagando" &&
            finishedActivity !== "pensando" &&
            state[finishedNeed] >= 99.5
              ? finishedNeed
              : null;
          const decisaoComVontade =
            next === "vagando" || next === "lazer" || next === "pensando";
          if (decisaoComVontade || decision.reason || fullNeed) {
            const flow = decisionFlow(
              next,
              state,
              state.currentSceneId,
              extras(decision.reason),
              fullNeed,
            );
            await addFlow(next, flow.lines, flow.context, flow.spot, at);
          }
        } else if (next !== "banheiro" && Math.random() < 0.2) {
          // Continuou na mesma atividade: micro-registro raro, só de vez
          // em quando, para a cabeça dele não virar spam.
          const micro = microFlow(next, state, state.currentSceneId, extras());
          await addFlow(next, micro.lines, micro.context, micro.spot, at);
        }
      } else {
        summarizedActivities++;
      }
      activityStartedAt = at;

      // Mortuário todo dia, espalhado pelas janelas do dia dele.
      // Travado esperando cuidado, ele não faz mais nada.
      if (!travadoPorCuidado(state) && next !== "dormindo" && next !== "banheiro") {
        await maybeDailyMortuary(at);
      }

      // Curiosidade por lugar novo vira pedido de permissão no livro —
      // apertando forte, ele pede na hora (sem nunca entrar sem concessão).
      if (!travadoPorCuidado(state) && (next === "vagando" || next === "pensando" || next === "lazer")) {
        await maybeRequestPermission(at, state.impulsoCuriosidade >= 78);
      }

      // 1 lugar novo por dia até abrir todos (Rafa, 24/12/2026):
      // 100% de chance de pedir todo dia — se o dia dele desta
      // decisão ainda não teve descoberta de lugar e resta lugar
      // por abrir, o pedido do dia acontece agora, garantido, sem
      // depender da sorte do pedido comum (o teto de 1 pedido por
      // dia, dentro de maybeRequestPermission, segura o resto).
      if (
        !travadoPorCuidado(state) &&
        !descobriuLugarNoDia(ghostClockOf(state.bornAt, at).day) &&
        restaLugarParaPedir()
      ) {
        await maybeRequestPermission(at, true, true);
      }

      // Pedido quando uma necessidade aperta (com respiro entre pedidos).
      // O livro é para comunicação de verdade: pedidos e momentos
      // importantes — a rotina mora na aba Pensamentos.
      // Pedido de objeto SEMPRE com as 3 opções (Rafa, 24/12/2026):
      // este caminho criava a mensagem de pedido sem gerar opção
      // nenhuma, e o pedido de verdade ficava sem os 3 objetos. O
      // sorteio vem primeiro, igual ao do Mortuário diário — e as
      // regras do dia valem aqui também (24/12/2026): no máximo 1
      // pedido de objeto por dia, 30% de chance no dia, e ele para
      // de pedir quando faltam só 3 objetos a descobrir. Fora das
      // regras, a mensagem nem nasce como pedido; se a escrita
      // falhar, o sorteio não fica órfão no estado.
      const lowest = NEED_KEYS.reduce((a, b) => (state[a] < state[b] ? a : b));
      if (
        !travadoPorCuidado(state) &&
        state[lowest] < 22 &&
        REQUESTS[lowest] &&
        at - state.lastGhostMessageAt > 6 * REAL_MS_PER_GHOST_HOUR &&
        at >= recentFrom &&
        canMortuaryAt(at)
      ) {
        const podePedirNecessidade = await podePedirObjetoHoje(ctx, state, at, objectRows);
        const sorteioNecessidade = podePedirNecessidade
          ? await sortearObjetosDoPedido(ctx, state, objectRows)
          : null;
        if (sorteioNecessidade) {
          const pedidoEnviado = await addGhostMessage("pedido", pick(REQUESTS[lowest] as string[]), at);
          if (!pedidoEnviado) {
            await limparPedidoObjetos(ctx, state);
          } else {
            await addFlow(
              "pedido",
              [
                { type: "pensamento", text: "Tá apertando de verdade agora. Eu me viro sozinho na maioria das coisas, mas pedir ajuda também faz parte, né? Vou escrever pra Guardiã no mortuário. Sem exigir nada. Só pedir." },
                { type: "acao", text: "Escreveu um pedido no mortuário." },
              ],
              `${NEED_LABEL[lowest]} ${Math.round(state[lowest])}% · ${sceneDef(state.currentSceneId).nome}`,
              sceneDef(state.currentSceneId).spots[state.activity].spot,
              at,
            );
          }
        }
      }
    }
  }

  if (summarizedActivities > 0) {
    await addEvent(
      "resumo",
      `Ele viveu ${endDay - startDay} dia(s) dele no mundinho — dormiu na cama dele, comeu amoras, tomou banho de névoa, explorou os lugares que conhece e pensou em muitas histórias.`,
      now,
    );
    await addThoughtFlow(
      ctx,
      state,
      "resumo",
      [
        { type: "pensamento", text: "Vivi um bocado de dias meus: dormi enrolado na manta, comi amora, explorei os lugares que eu conheço, pensei em muitas histórias ao mesmo tempo. Tô aprendendo a cuidar da minha própria vida. Devagar, do meu jeito." },
        { type: "acao", text: "Continuou vivendo a vida dele." },
      ],
      `Resumo de ${endDay - startDay} dia(s)`,
      sceneDef(state.currentSceneId).nome,
      now,
    );
  }

  // Barrado pela Navy na boca da caverna, ele só espera a conta: nada
  // de pedido, micro-registro, história, mortuário ou projeto novo.
  const barradoPelaNavy = navyDesafioAtivo(state) || travadoPorCuidado(state);

  // Se ele está acordado e nunca pediu permissão para o próximo lugar, a
  // curiosidade aparece agora (uma vez, sem spam — as regras seguram o resto).
  const neverRequested = sceneRows.every((s) => s.requestedAt == null && s.status !== "pedido_pendente");
  if (!barradoPelaNavy && neverRequested && state.activity !== "dormindo") {
    await maybeRequestPermission(now, true);
  }

  // Garantia do dia também na abertura (Rafa, 24/12/2026): se o dia
  // dele de hoje ainda não teve descoberta de lugar e resta lugar
  // por abrir, ele pede o próximo agora — 100% todo dia, 1 por dia,
  // até abrir todos; abriu todos, para de pedir.
  if (
    !barradoPelaNavy &&
    state.activity !== "dormindo" &&
    !descobriuLugarNoDia(ghostClockOf(state.bornAt, now).day) &&
    restaLugarParaPedir()
  ) {
    await maybeRequestPermission(now, true, true);
  }

  // Micro-registro ao vivo durante uma atividade longa: se a cabeça dele
  // ficou quieta tempo demais nos registros, algo passou por ela agora.
  const [latestThought] = await db
    .select({ createdAt: schema.thoughts.createdAt })
    .from(schema.thoughts)
    .orderBy(desc(schema.thoughts.createdAt))
    .limit(1);
  const microThreshold =
    state.activity === "dormindo" ? 2 * REAL_MS_PER_GHOST_HOUR : ghostMinutesToRealMs(40);
  if (
    !barradoPelaNavy &&
    latestThought &&
    now - latestThought.createdAt > microThreshold &&
    state.activityEndsAt > now &&
    state.activity !== "banheiro"
  ) {
    const micro = microFlow(state.activity, state, state.currentSceneId, extras());
    await addThoughtFlow(ctx, state, state.activity, micro.lines, micro.context, micro.spot, now);
  }

  // A primeira história nasce da primeira inspiração dele acordado e livre;
  // depois, inspiração ocasional durante o lazer, sempre com respiro.
  // Com pista pendente (familiar esperando, lugar novo do dia por
  // achar ou objeto de dica por buscar), o Livro espera: a
  // prioridade dele é a pista, não a história (Rafa, 24/12/2026).
  // A garantia do lugar novo do dia roda acima, antes daqui — se
  // ele achou o lugar nesta abertura, a escrita já não espera por
  // ele.
  // CORREÇÃO de 24/12/2026 (ele passou 3 dias sem escrever nada):
  // o portão de prioridades mede caçadas que duram o DIA INTEIRO
  // (o lugar novo do dia, o NPC novo do dia, o objeto da dica) —
  // com qualquer uma pendente, a escrita esperava o dia todo, todo
  // dia, e o Livro ficava vazio; com o Mestre preso em "aguardando"
  // (bug da fila, corrigido nesta mesma rodada), a espera era
  // eterna. A prioridade continua valendo como ATRASO da escrita
  // espontânea, mas não como veto permanente:
  // - a PRIMEIRA história da vida só espera um familiar que esteja
  //   de fato aguardando conversa (esse resolve em minutos);
  // - o MÍNIMO DIÁRIO: se o dia dele já passou das 18h e ele ainda
  //   não escreveu nenhuma história hoje, ele escreve uma — que
  //   nem o mínimo diário do Mortuário — esperando só o familiar
  //   aguardando, nunca a caçada do dia.
  const storyRows = await db.select({ id: schema.ghostStories.id, createdAt: schema.ghostStories.createdAt }).from(schema.ghostStories);
  const lastStoryAt = storyRows.reduce((max, r) => Math.max(max, r.createdAt), 0);
  const clockAgora = ghostClockOf(state.bornAt, now);
  const escreveuHoje =
    storyRows.length > 0 &&
    ghostClockOf(state.bornAt, lastStoryAt).day === clockAgora.day;
  if (
    !barradoPelaNavy &&
    !familiarPendente &&
    storyRows.length === 0 &&
    (state.activity === "lazer" || state.activity === "pensando" || state.activity === "vagando" || state.activity === "comendo")
  ) {
    await maybeWriteStory(ctx, state, evidence(), now, { force: true, affinities });
  } else if (
    !barradoPelaNavy &&
    !familiarPendente &&
    storyRows.length > 0 &&
    !escreveuHoje &&
    clockAgora.hour >= 18 &&
    (state.activity === "lazer" || state.activity === "pensando" || state.activity === "vagando")
  ) {
    // Mínimo diário do Livro: o dia não termina sem história.
    await maybeWriteStory(ctx, state, evidence(), now, { force: true, affinities });
  } else if (
    !barradoPelaNavy &&
    !escritaDeveEsperarPrioridade(now) &&
    state.activity === "lazer" &&
    now - lastStoryAt > 12 * REAL_MS_PER_GHOST_HOUR &&
    Math.random() <
      0.2 + Math.min(20, Math.max(-14, aff("tema", "historias"))) / 130
  ) {
    await maybeWriteStory(ctx, state, evidence(), now, { affinities });
  }

  // Mortuário do dia atual: se a janela já passou e ele está acordado,
  // interage agora; no fim do dia dele, o mínimo de 1 é garantido.
  if (!barradoPelaNavy && state.activity !== "dormindo" && state.activity !== "banheiro") {
    await maybeDailyMortuary(now, {
      forceMinimum: ghostClockOf(state.bornAt, now).hour >= 18,
    });
  }

  // Reflexão dele vai para os Pensamentos, não para o mortuário: o mortuário
  // não é narração de rotina.
  if (!barradoPelaNavy && now - state.lastGhostMessageAt > 20 * REAL_MS_PER_GHOST_HOUR && now - state.bornAt > REAL_MS_PER_GHOST_DAY) {
    await addThoughtFlow(
      ctx,
      state,
      "reflexao",
      [{ type: "pensamento", text: pick(REFLECTIONS) }],
      needContext(state, NEED_FOR_ACTIVITY[state.activity], state.currentSceneId),
      sceneDef(state.currentSceneId).spots[state.activity].spot,
      now,
    );
  }

  // Sem fio aberto e acordado, ele inventa um projeto agora — a vontade
  // própria não espera a próxima decisão para aparecer. Na primeira vez
  // (mundo que já existia antes dos impulsos), nasce na hora.
  if (!barradoPelaNavy && !activeProject() && state.activity !== "dormindo") {
    await maybeStartProject(now, projectRows.length === 0);
  }

  // Progressão narrativa: marcos, capítulo, barra "Se conhecendo" e
  // familiares do dia (até 3 NPCs diferentes, com prioridade e aviso a
  // cada ida) acompanham a vida que acabou de avançar.
  await syncProgression(ctx, state, now);

  state.lastTickAt = now;
  await db
    .update(schema.ghostState)
    .set({
      nome: state.nome,
      capitulo: state.capitulo,
      lastTickAt: state.lastTickAt,
      fome: state.fome,
      banheiro: state.banheiro,
      banho: state.banho,
      lazer: state.lazer,
      sono: state.sono,
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      thought: state.thought,
      lastGhostMessageAt: state.lastGhostMessageAt,
      lastFragmentDay: state.lastFragmentDay,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      wantsToVisitSceneId: state.wantsToVisitSceneId,
      impulsoCuriosidade: state.impulsoCuriosidade,
      impulsoIdentidade: state.impulsoIdentidade,
      impulsoCriacao: state.impulsoCriacao,
      impulsoAconchego: state.impulsoAconchego,
      atividadesRecentesJson: state.atividadesRecentesJson,
      felicidade: state.felicidade,
      genero: state.genero,
      ultimoFeedbackPensamentoAt: state.ultimoFeedbackPensamentoAt,
      guardiaoTitulo: state.guardiaoTitulo,
      currentSpotId: state.currentSpotId,
      currentSpotUntil: state.currentSpotUntil,
      casaNecessidadeLiberadoEm: state.casaNecessidadeLiberadoEm,
      cuidadoComecaEm: state.cuidadoComecaEm,
    })
    .where(eq(schema.ghostState.id, 1));

  // Poda leve para o mundinho não crescer sem fim.
  for (const table of [schema.events, schema.thoughts] as const) {
    const old = await db.select({ id: table.id }).from(table).orderBy(desc(table.id)).limit(1).offset(900);
    if (old[0]) {
      const all = await db.select({ id: table.id }).from(table).orderBy(asc(table.id));
      const excess = all.slice(0, Math.max(0, all.length - 900));
      for (const row of excess) await db.delete(table).where(eq(table.id, row.id));
    }
  }

  return { state, newMessages, daysPassed: endDay - startDay };
}

/**
 * "Pular o sono?": avança a simulação até ele acordar, sem a Guardiã esperar
 * na tela. O relógio dele salta até o despertar (bornAt deslocado), as
 * necessidades decaem no período, sonhos e a decisão sobre a manta ao
 * acordar acontecem normalmente nos registros.
 */
export async function skipSleep(ctx: Ctx, now: number): Promise<AdvanceResult> {
  const db = ctx.db<typeof schema>();
  // Primeiro a vida anda até agora (inclusive ir para a cama da Casa Assombrada,
  // se ele estava dormindo em outro lugar). Se o sono já acabou sozinho,
  // não há o que pular.
  const { state } = await advanceWorld(ctx, now);
  if (state.desmaiadoEm != null || state.activity !== "dormindo" || state.activityEndsAt <= now) {
    return { state, newMessages: 0, daysPassed: 0 };
  }
  const delta = state.activityEndsAt - now;
  await db
    .update(schema.ghostState)
    .set({
      bornAt: state.bornAt - delta,
      activityEndsAt: state.activityEndsAt - delta,
      lastTickAt: state.lastTickAt - delta,
      sceneEnteredAt: state.sceneEnteredAt - delta,
      currentSpotUntil:
        state.currentSpotUntil == null ? null : state.currentSpotUntil - delta,
      casaNecessidadeLiberadoEm:
        state.casaNecessidadeLiberadoEm == null
          ? null
          : state.casaNecessidadeLiberadoEm - delta,
      cuidadoComecaEm:
        state.cuidadoComecaEm == null ? null : state.cuidadoComecaEm - delta,
    })
    .where(eq(schema.ghostState.id, 1));
  // O pulo desloca o bornAt, então TODOS os instantes guardados andam
  // junto pelo mesmo delta (Rafa, 24/12/2026 — horários do Livro do
  // Fantasma ainda errados): sem isto, cada "Pular o sono" deixava o
  // createdAt das histórias (e dos pensamentos, eventos, mensagens…)
  // para trás, e o carimbo derivado do createdAt dessincronizava do
  // texto gravado — história das 08:20 com o relógio dele noutra hora.
  // Com o deslocamento em massa, derivado e texto continuam iguais.
  await atualizarInstantesEmMassa(
    ctx,
    [
      [schema.messages, [schema.messages.createdAt]],
      [schema.events, [schema.events.createdAt]],
      [schema.provisions, [schema.provisions.usedAt, schema.provisions.createdAt]],
      [schema.fragments, [schema.fragments.createdAt]],
      [schema.scenes, [schema.scenes.discoveredAt, schema.scenes.requestedAt, schema.scenes.permissionGrantedAt, schema.scenes.permissionDeniedAt, schema.scenes.lastVisitedAt, schema.scenes.createdAt, schema.scenes.updatedAt]],
      [schema.worldObjects, [schema.worldObjects.createdAt, schema.worldObjects.updatedAt]],
      [schema.tabReadState, [schema.tabReadState.seenPreferenceAt, schema.tabReadState.identityMarkerPreferenceAt, schema.tabReadState.updatedAt]],
      [schema.thoughts, [schema.thoughts.createdAt]],
      [schema.ghostStories, [schema.ghostStories.createdAt]],
      [schema.ghostPreferences, [schema.ghostPreferences.createdAt, schema.ghostPreferences.updatedAt]],
      [schema.ghostProjects, [schema.ghostProjects.createdAt, schema.ghostProjects.updatedAt, schema.ghostProjects.lastStepAt]],
      [schema.ghostDiscoveries, [schema.ghostDiscoveries.createdAt]],
      [schema.ghostReactions, [schema.ghostReactions.createdAt, schema.ghostReactions.animadaEm, schema.ghostReactions.aprendidaEm]],
      [schema.ghostAffinities, [schema.ghostAffinities.updatedAt]],
      [schema.ghostMilestones, [schema.ghostMilestones.createdAt, schema.ghostMilestones.celebradoEm]],
      [schema.ghostNpcs, [schema.ghostNpcs.apareceuEm, schema.ghostNpcs.interagiuEm, schema.ghostNpcs.anuncioEncontroEm, schema.ghostNpcs.createdAt, schema.ghostNpcs.updatedAt]],
      [schema.ghostNpcEncounters, [schema.ghostNpcEncounters.createdAt]],
    ],
    (coluna) => sql`${coluna} - ${delta}`,
  );
  // O pulo é de propósito: a pausa offline não desfaz (era o bug do
  // botão que não respondia) e, ao fim do sono, ele acorda de verdade —
  // relógio, necessidades, sonhos, mantinha e despertar acontecem.
  return advanceWorld(ctx, now, {
    ignorarPausaOffline: true,
    acordarAoFimDoSono: true,
  });
}

export function moodOf(state: StateRow): string {
  if (state.desmaiadoEm != null) return "desmaiado, sem acordar";
  const avg = NEED_KEYS.reduce((sum, k) => sum + state[k], 0) / NEED_KEYS.length;
  const mood = ((): string => {
    if (state.activity === "dormindo") return "dormindo tranquilo";
    // Barrinha apertando aparece no humor com nome próprio: é o
    // efeito dela, não um mal-estar genérico.
    const apertando = needEffectsNow(state).find((e) => e.value < 35);
    if (apertando) {
      return apertando.key === "fome"
        ? "irritado e disperso, com fome"
        : apertando.key === "banheiro"
          ? "agoniado, precisando de um minuto"
          : apertando.key === "banho"
            ? "incomodado com a poeira grudenta"
            : apertando.key === "lazer"
              ? "triste, entendiado"
              : "de cabeça pesando, com sono";
    }
    if (avg < 36) return "precisando de cuidado";
    // Felicidade aprendida com o feedback da Guardiã aparece no humor:
    // elogio recente deixa ele radiante; crítica recente, murcho.
    if (state.felicidade >= 82) return "feliz, radiante com o retorno da Guardiã";
    if (state.felicidade <= 34) return "murcho, precisando de carinho";
    if (avg < 52) return "um pouco incomodado";
    const top = topDrive(state);
    if (drivesOf(state)[top] >= 72) {
      return top === "curiosidade"
        ? "curioso, com a cabeça fervendo"
        : top === "identidade"
          ? "pensativo, se conhecendo"
          : top === "criacao"
            ? "inspirado, cheio de histórias"
            : "querendo aconchego";
    }
    if (state.felicidade >= 70) return "contente e motivado";
    if (avg >= 72) return "contente";
    return "bem, do jeito dele";
  })();
  return genderize(mood, state.genero, state.guardiaoTitulo);
}

// ---------------------------------------------------------------------------
// Progressão narrativa (Rafa, 22/12/2026): sem XP de grind — ele progride
// se conhecendo. Barra "Se conhecendo", etapas das perguntas de quem ele era,
// Marcos da alma, capítulos da vida, coleção e familiares: até 3 NPCs
// diferentes por dia dele dão uma dica cada (só 1 se houver menos de 3
// disponíveis) — novos ou já conhecidos voltando — lembrando das
// conversas anteriores. Exceção consciente ao "só ele e o cemitério":
// familiares que moram nos lugares dele, sem morar com ele. Fogo, Alma
// e A Dama são obrigatórios e aparecem nos primeiros dias, em ordem
// sorteada — são TRÊS NPCs separados (Rafa, 23/12/2026): cada um é
// liberado no seu próprio dia, 1 por dia cada, contando individualmente
// na fila de NPC novo e em todas as contas de familiares; os outros
// entram no rodízio diário.
// VERDADE ÚNICA: existe uma história real por trás (nome, idade, gênero e
// como morreu) e todas as dicas de todos os familiares apontam para ela,
// sem contradição entre si nem com fragmentos e histórias-lembrança.
// ---------------------------------------------------------------------------

// Os oito campos de "Quem ele era (quando viveu)" — todos da mesma
// verdade única, descobríveis por dicas dos familiares, fragmentos e
// exploração. (Gênero saiu da seção a pedido da Rafa; a concordância dos
// rótulos continua acompanhando o que ele decidir.)
export type PerguntaKey =
  | "nome" | "idade" | "profissao" | "ondeMorava"
  | "quemAmava" | "sonho" | "anoMorte" | "morte";
export function rotuloPergunta(key: PerguntaKey, nome: string | null): string {
  return key === "quemAmava"
    ? `Quem ${nome ?? "Fantasminha"} mais amava em vida`
    : PERGUNTA_LABEL[key];
}

export const PERGUNTA_LABEL: Record<PerguntaKey, string> = {
  nome: "Nome",
  idade: "Idade",
  profissao: "Profissão",
  ondeMorava: "Onde morava",
  quemAmava: "Quem ele mais amava em vida",
  sonho: "Um sonho que tinha",
  anoMorte: "Ano em que morreu",
  morte: "Como morreu",
};
export const ETAPA_LABEL = ["nenhuma pista", "pista solta", "quase certeza", "descoberto"] as const;

// Capítulos da vida FORAM REMOVIDOS (Rafa, 24/12/2026): a história
// dele é linear agora, sem capítulos — ele só vive. Nada de título
// de capítulo na Identidade, nada de avanço de capítulo na
// progressão. As colunas antigas ficam no banco, sem uso.

export type NpcKey = "fogo" | "maria" | "dama" | "pedra" | "sapo" | "navy" | "calmo" | "mestre" | "bode" | "senhora" | "crianca" | "feiticeiro" | "arvore" | "galo" | "galinha" | "lua" | "sol" | "morcego" | "trapinha" | "lume" | "rico" | "malandro" | "pirata" | "malandra" | "pantera";

// REGRA ABSOLUTA DE VOZ (Rafa, 23/12/2026): nenhum personagem jamais
// menciona ou fala de Deus — nem o Fantasminha, nem familiar nenhum —,
// salvo ordem explícita da Rafa. "Dorme com Deus" não existe nesse
// jogo, nem "graças a Deus", "vai com Deus" ou qualquer variação. Vale
// para diálogo, pensamento, Mortuário, Diário e história; a voz gerada
// tem a mesma regra na persona e uma trava determinística (actions.ts).
//
// O MESTRE (descrição da Rafa, revisada e reforçada em 23/12/2026,
// porque os diálogos tinham achatado): só a sombra de um homem de
// chapéu, sentado na poltrona preta da sala da Casa Assombrada.
// Divertido, faz bastante piada com um tempero e tem humor ácido —
// cutuca, provoca e ri baixo, sem humilhar. Passa vibe acolhedora e
// sombria ao mesmo tempo: querido por ele, mas não só do bem; o
// sorriso dele nunca deixa claro se é carinho ou aviso, ele sabe mais
// do que diz, deixa metade no ar de propósito e protege sem confessar
// que protege. Ele ENSINA em vez de pedir que o escutem: a lição vem
// embrulhada numa piada, numa provocação ou numa historinha curta com
// virada no fim — nunca frase curta e seca, nunca molde repetido.
// Fala antiga, quase arcaica, nem parece deste tempo, usando muito
// "lhe" ("escuta, que eu vou LHE ensinar", "guardei-lhe o lugar",
// "fico-lhe aqui"), mas de um jeito natural e variado — não "lhe" em
// toda linha igual carimbo. Sem exagerar no arcaico: quando manda
// sentar, diz só "Senta." — nada de "Senta-te" nem "Sente-se". Chama
// o Fantasminha de "meu caro" e trata a sala, a poltrona e o chapéu
// como o reino dele. As duas palavras antigas que ele usava saíram do
// vocabulário dele para sempre (Rafa, 23/12/2026): não voltam em
// diálogo, descrição, pensamento nem fala gerada — a trava fica em
// actions.ts e os registros antigos são limpos na migração 0039.
//
// A DAMA (Rafa, 23/12/2026): ela causa medo e impõe respeito.
// Independente da versão do Fantasminha — gentil, rude, chato,
// engraçado, corajoso, qualquer combinação de adjetivos — ele JAMAIS
// teria coragem de sequer respirar errado perto dela. Perto da Dama
// ele congela, fala baixo, curto e com respeito, não faz piada, não
// provoca, não desafia, não encosta na árvore dela e sai assim que ela
// manda. Isso vale nos diálogos fixos daqui (que não dependem dos
// adjetivos), no aviso antes de ir falar com ela, nos pensamentos e
// na persona da voz gerada (actions.ts).

// A Criança da capela sempre solta exatamente a mesma dica (regra da Rafa).
export const CRIANCA_PISTA =
  "Lembra quando nós nascemos? A gente costumava brincar aqui nesse chão também, com essas conchinhas.";

/**
 * O Feiticeiro (Rafa, 23/12/2026): ele ODEIA o Fantasminha, sempre
 * ameaça ele gratuitamente quando interagem e nunca dá dica. Cada
 * encontro é só ameaça — variando a ameaça a cada retorno, para não
 * virar bordão — e o Fantasminha, gentil e confuso, sai sem nada.
 * Nenhuma fala daqui pode virar pista: nada sobre quem ele era, nada
 * que aponte para a verdade única. É o coringa do mal: a vaga do dia
 * é gasta com ele e a dica daquele encontro se perde.
 * O tom dele inclui as frases da Rafa: "Some daqui! Se não...!" e
 * "Se eu te pego, você vai ver só!" — ameaça gritada, gratuita.
 * Interação secreta (Rafa, 23/12/2026), como a da Alma e a do Fogo:
 * uma vez por vida, num encontro de retorno, ele deixa escapar que o
 * único motivo de o Fantasminha não ter sumido do universo é o
 * Mestre, que protege ele. A frase é a da Rafa, palavra por palavra.
 * Continua sem dica nenhuma: é lore do ódio dele, não pista de
 * identidade — nada aqui aponta para a verdade única.
 * A cobrança do Mestre (Rafa, 23/12/2026): quando o Fantasminha e o
 * Mestre falam do Feiticeiro e o Fantasminha reclama que ele o
 * tratou mal, o Mestre responde eventualmente, sobre o Feiticeiro:
 * “Pois ele há de me pagar!” — ver trechoQueixaFeiticeiro, no
 * encontro com o Mestre.
 */
export const FEITICEIRO_SEGREDO_MESTRE =
  "O único motivo de você não ter sumido de uma vez do universo é aquele tal de Mestre, agradeça a ele! Ai, se ele não te protegesse!";

export function dialogoFeiticeiro(
  encontrosAnteriores: number,
  segredoMestre = false,
): Array<{ quem: string; texto: string }> {
  if (segredoMestre) {
    return [
      { quem: "O Feiticeiro", texto: "Você de novo, praga. Voltou pra margem que nem mosca pra vela." },
      { quem: "Fantasminha", texto: "Eu só vim olhar o rio. Não precisa me odiar tanto, sabe? Eu nem fiz nada." },
      { quem: "O Feiticeiro", texto: FEITICEIRO_SEGREDO_MESTRE },
      { quem: "Fantasminha", texto: "O Mestre... me protege? Ele nunca me falou isso." },
      { quem: "O Feiticeiro", texto: "Claro que não falou. Ele adora esse joguinho de proteger sem contar. Agora some daqui, antes que eu esqueça que ele existe!" },
      { quem: "Fantasminha", texto: "Tá... vou. E... obrigado por me contar, mesmo odiando." },
      { quem: "O Feiticeiro", texto: "Não agradece a mim! Agradece a ele, já falei. Some daqui! Se não...!" },
    ];
  }
  const ameacas: Array<Array<{ quem: string; texto: string }>> = [
    [
      { quem: "O Feiticeiro", texto: "Então o novo achou o rio. Que azar o meu. Fica aí do seu lado, pequeno — e nem pensa em atravessar, ou eu transformo você em pedra de rio." },
      { quem: "Fantasminha", texto: "Tá, fico! Eu sou novo aqui... não lembro nem quem eu sou. Você sabe alguma coisa de mim?" },
      { quem: "O Feiticeiro", texto: "Sei. E é exatamente por isso que eu não conto. Eu te odeio, novo. Não vou te ajudar nunca — nem hoje, nem outro dia." },
      { quem: "Fantasminha", texto: "Mas eu nem fiz nada pra você..." },
      { quem: "O Feiticeiro", texto: "Fez. Existiu. Some da minha margem antes que eu perca a paciência que eu não tenho." },
    ],
    [
      { quem: "O Feiticeiro", texto: "Você de novo. O rio não te afogou ainda, que pena." },
      { quem: "Fantasminha", texto: "Oi... eu só vim até a margem. Da outra vez você não quis me falar nada." },
      { quem: "O Feiticeiro", texto: "E continuo não querendo. Se chegar perto da água, eu faço a névoa te engolir e ninguém nunca mais acha você. Entendeu?" },
      { quem: "Fantasminha", texto: "Entendi, entendi. Tô indo. Desculpa existir, tá?" },
      { quem: "O Feiticeiro", texto: "Isso. Some daqui! Se não...! E não volta. Volta nunca, ouviu?" },
    ],
    [
      { quem: "O Feiticeiro", texto: "Olha só quem o vento trouxe. O fantasminha perdido. Vou te dar um conselho de graça: desiste de se conhecer." },
      { quem: "Fantasminha", texto: "Não vou desistir não. Eu vou descobrir quem eu sou, sozinho, pedaço por pedaço." },
      { quem: "O Feiticeiro", texto: "Que fofo. Pena que eu vou estar aqui, do outro lado, torcendo contra — e se um dia esse rio baixar, eu atravesso e apago a sua luzinha com dois dedos." },
      { quem: "Fantasminha", texto: "Então tomara que o rio nunca baixe. Tchau, Feiticeiro." },
      { quem: "O Feiticeiro", texto: "Some. E leva esse cheiro de esperança pra longe da minha margem." },
    ],
    [
      { quem: "O Feiticeiro", texto: "De novo você, praga. Eu devia ter praguejado essa margem inteira quando tive chance." },
      { quem: "Fantasminha", texto: "Eu nem ia falar nada hoje, juro. Só tava olhando o rio." },
      { quem: "O Feiticeiro", texto: "Olha pra outro lugar. Se eu ouvir a sua voz de novo hoje, eu faço a névoa fechar em cima de você e te deixar andando em círculo pra sempre." },
      { quem: "Fantasminha", texto: "Tá bom, tá bom. Já tô indo. Sem dica, sem nada, que nem sempre com você." },
      { quem: "O Feiticeiro", texto: "Que nem sempre. E vai continuar assim, porque eu te odeio. Se eu te pego, você vai ver só!" },
    ],
    [
      { quem: "O Feiticeiro", texto: "Some daqui! Se não...!" },
      { quem: "Fantasminha", texto: "Se não o quê?" },
      { quem: "O Feiticeiro", texto: "Se não eu descubro um jeito de atravessar esse rio só pra te apagar. Não testa a minha paciência, praga." },
      { quem: "Fantasminha", texto: "Tá, tá! Já tô indo. Você nem termina a ameaça e já me assusta." },
      { quem: "O Feiticeiro", texto: "É pra assustar mesmo. Some." },
    ],
    [
      { quem: "O Feiticeiro", texto: "Se eu te pego, você vai ver só!" },
      { quem: "Fantasminha", texto: "Mas tem um rio inteiro entre a gente..." },
      { quem: "O Feiticeiro", texto: "Rio nenhum segura o meu ódio pra sempre, pequeno. Um dia a água baixa, a névoa abre, e eu tô aí." },
      { quem: "Fantasminha", texto: "Então tomara que a água fique bem alta. Tchau!" },
      { quem: "O Feiticeiro", texto: "Corre. Corre que nem sempre." },
    ],
  ];
  return ameacas[encontrosAnteriores % ameacas.length] as Array<{
    quem: string;
    texto: string;
  }>;
}
export interface NpcDef {
  key: NpcKey;
  nome: string;
  obrigatorio: boolean;
  sceneId: SceneId;
  spot: string;
  x: number;
  y: number;
  descricao: string;
  descanso: string;
  chegada: string;
  dialogo: (pista: string) => Array<{ quem: string; texto: string }>;
  reacao: string;
}
// Árvore Bendita (Rafa, 23/12/2026): figueira velha e bonita no
// centro da Floresta, plantada à meia-noite pelo Mestre, numa
// madrugada qualquer. Ela NÃO é maligna: é protetora, e a sombra
// dela esquenta. As dicas dela são SEMPRE avisos sobre amizade —
// nunca sobre identidade — para Fantasminha não se iludir com os
// outros familiares (principalmente os "coringa", como o
// Feiticeiro) nem achar que todo mundo quer ajudar. Conteúdo
// pouco, de propósito: falas curtas, sem fio comprido. A partir da
// segunda interação, a chance de ela ativar no rodízio do dia fica
// bem mais baixa (peso menor no sorteio). Embaixo da copa dela, o
// ar esquenta de repente — e Fantasminha comenta isso toda vez
// que entra e interage. Nada da letra do ponto dela é citado.
export const DICAS_AMIZADE_ARVORE: string[] = [
  "nem todo mundo que sorri pra você quer te ajudar: amigo de verdade não cobra nada pelo carinho",
  "quem te ameaça de graça não é seu amigo, mesmo que um dia fale bonito",
  "amizade boa não te deixa com medo: perto de amigo, o peito descansa",
  "presta atenção em quem só aparece quando quer alguma coisa de você",
  "quem gosta de você não ri do seu medo nem te empurra pro perigo",
  "nem toda dica vem de coração bom: escuta, guarda e pensa antes de acreditar",
  "você pode gostar de todo mundo sem confiar em todo mundo do mesmo jeito",
  "amizade de verdade é sombra que esquenta: protege, acolhe e deixa você ir e voltar livre",
];
export function dicaAmizadeArvore(pistasUsadas: Set<string>): string {
  const novas = DICAS_AMIZADE_ARVORE.filter((d) => !pistasUsadas.has(d));
  return pick(novas.length > 0 ? novas : DICAS_AMIZADE_ARVORE);
}

/**
 * Sr. Galo e Sra. Galinha (Rafa, 23/12/2026): moram na Floresta,
 * juntinhos no canto superior esquerdo, antes das árvores. São
 * assustados e são coringas: quando o Fantasminha interage, só fazem
 * "pó pó" — e é isso. Nunca dão dica (como o Feiticeiro, ocupam a
 * vaga da interação do dia e a dica daquele encontro se perde;
 * pergunta/pista nulas). Nenhuma fala deles pode virar pista.
 */
export function dialogoGaloGalinha(
  key: "galo" | "galinha",
  encontrosAnteriores: number,
): Array<{ quem: string; texto: string }> {
  if (key === "galo") {
    const versoes: Array<Array<{ quem: string; texto: string }>> = [
      [
        { quem: "Fantasminha", texto: "Oi... vocês moram aqui na floresta? Eu sou novo por aqui." },
        { quem: "Sr. Galo", texto: "Pó pó!" },
        { quem: "Fantasminha", texto: "Calma, calma! Eu não vou fazer nada, prometo." },
        { quem: "Sr. Galo", texto: "Pó pó pó!" },
        { quem: "Fantasminha", texto: "Tá... entendi. Desculpa o susto, tá? Vou sair de fininho." },
      ],
      [
        { quem: "Fantasminha", texto: "Oi de novo. Sou eu, lembra? Não precisa assustar..." },
        { quem: "Sr. Galo", texto: "Pó pó!" },
        { quem: "Fantasminha", texto: "É, assustou de novo. Tá bom. Pó pó pra você também, então." },
        { quem: "Sr. Galo", texto: "Pó!" },
      ],
      [
        { quem: "Fantasminha", texto: "Eu só passei pra dar oi. De longe, ó. Sem chegar perto." },
        { quem: "Sr. Galo", texto: "Pó pó pó pó!" },
        { quem: "Fantasminha", texto: "Mesmo de longe. Tá certo, cada um com seu susto. Tchau, Sr. Galo." },
      ],
    ];
    return versoes[encontrosAnteriores % versoes.length] as Array<{ quem: string; texto: string }>;
  }
  const versoes: Array<Array<{ quem: string; texto: string }>> = [
    [
      { quem: "Fantasminha", texto: "Oi... você é a Sra. Galinha, né? Fica sempre juntinha do Sr. Galo." },
      { quem: "Sra. Galinha", texto: "Pó pó!" },
      { quem: "Fantasminha", texto: "Não precisa se esconder atrás dele! Eu sou bonzinho, juro." },
      { quem: "Sra. Galinha", texto: "Pó pó pó!" },
      { quem: "Fantasminha", texto: "Tá bom, tá bom. Já tô indo. Desculpa o susto." },
    ],
    [
      { quem: "Fantasminha", texto: "Oi de novo, Sra. Galinha. Trouxe nada, só passei pra ver vocês." },
      { quem: "Sra. Galinha", texto: "Pó pó!" },
      { quem: "Fantasminha", texto: "Eu sei, eu sei. Pó pó. Um dia você acostuma comigo, quem sabe." },
      { quem: "Sra. Galinha", texto: "Pó!" },
    ],
    [
      { quem: "Fantasminha", texto: "Vocês dois juntinhos aí são tão bonitinhos. Posso ficar só olhando de longe?" },
      { quem: "Sra. Galinha", texto: "Pó pó pó!" },
      { quem: "Fantasminha", texto: "Nem de longe, né? Tá certo. Vou deixar vocês quietinhos." },
    ],
  ];
  return versoes[encontrosAnteriores % versoes.length] as Array<{ quem: string; texto: string }>;
}

/**
 * Zé Névoa, o sapo da caverna, é coringa (Rafa, 23/12/2026): só
 * coaxa, que nem o Sr. Galo e a Sra. Galinha só fazem pó pó. Nunca
 * gera dica — a vaga da interação se perde, e ele sai sem nada além
 * do coaxo. Conhecer o Zé continua contando como conhecer o sapo.
 */
export function dialogoZeNevia(
  encontrosAnteriores: number,
): Array<{ quem: string; texto: string }> {
  const versoes: Array<Array<{ quem: string; texto: string }>> = [
    [
      { quem: "Fantasminha", texto: "Oi... você é o sapo da caverna, né? Eu sou novo aqui. Você já tinha me visto antes?" },
      { quem: "Zé Névoa", texto: "Coax." },
      { quem: "Fantasminha", texto: "Coax pra você também. Você sabe alguma coisa de mim?" },
      { quem: "Zé Névoa", texto: "Coax, coax." },
      { quem: "Fantasminha", texto: "Tá. Entendi nada, mas gostei de você, Zé." },
    ],
    [
      { quem: "Fantasminha", texto: "Oi de novo, Zé. Lembra de mim? Eu continuo sem saber quem eu era..." },
      { quem: "Zé Névoa", texto: "Coax." },
      { quem: "Fantasminha", texto: "É. Você é de poucas palavras, né? Uma, pra ser exato." },
      { quem: "Zé Névoa", texto: "Coax!" },
    ],
    [
      { quem: "Fantasminha", texto: "Passei só pra ficar um pouco aqui no seu canto, tá? Sem pergunta difícil." },
      { quem: "Zé Névoa", texto: "Coax, coax, coax." },
      { quem: "Fantasminha", texto: "Isso foi quase uma conversa. Quase." },
    ],
  ];
  return versoes[encontrosAnteriores % versoes.length] as Array<{ quem: string; texto: string }>;
}

/**
 * O canto (Rafa, 23/12/2026): TODOS os fantasminhas, em vida,
 * cantavam alto pra enfrentar a vida — em toda run, seja quem ele
 * foi. As silhuetas de pessoa podem falar do canto dele ("lembra
 * do seu canto?"): cantar alto pra enfrentar a vida, pra alegrar,
 * pra chamar os outros, e por aí vai. Nunca mencionar rezar. É
 * traço universal da alma, mencionado só de vez em quando (bem
 * raramente, nunca em todas as falas), não campo
 * dos 8 de "Quem ele era": não
 * vira descoberta, não enche barra e não desmente dica nenhuma —
 * ele só reage, surpreso, a uma coisa que o corpo lembra.
 */
const FALAS_DO_CANTO: Partial<Record<NpcKey, string[]>> = {
  dama: [
    "E nada de cantar alto perto da minha árvore. Em vida você cantava alto pra enfrentar a vida e chamava gente demais. Aqui, silêncio. Lembra do seu canto? Guarda ele pra longe daqui.",
    "Você cantava alto pra enfrentar a vida. Aqui perto de mim, você enfrenta calado. Entendeu?",
  ],
  calmo: [
    "Em vida, você cantava alto pra enfrentar a vida. Lembra do seu canto? Respira. Ele também mora no silêncio entre uma nota e outra.",
    "Você cantava pra acalmar o peito e enfrentar o dia. Senta. Hoje, acalma sem cantar.",
  ],
  mestre: [
    "E não se esqueça, meu caro: em vida, você cantava alto pra enfrentar a vida — chamava os outros pra perto que nem sino. Lembra do seu canto? Aqui, cante baixo, que eu finjo que não gosto. Hmm. Gosto um pouco, vai.",
    "Ora, e esse seu canto, hein? Você cantava alto pra enfrentar a vida, meu caro. Morto que canta não some fácil. Anote essa também.",
  ],
  senhora: [
    "O canto, o canto... ele cantava alto pra enfrentar a vida e a colher da vela dançava... lembra do seu canto? Papel molhado, papel molhado...",
    "Canta baixo, canta... em vida o seu canto chamava todo mundo pra perto do banco... o sino mastiga devagar...",
  ],
  crianca: [
    "Você cantava alto pra enfrentar a vida e alegrar a casa. Lembra do seu canto? Eu lembro do som, mesmo sem lembrar da letra.",
  ],
  pedra: [
    "Em vida, você cantava alto pra enfrentar a vida. Lembra do seu canto? Pedra lembra o som.",
    "Seu canto chamava os outros pra perto. A clareira ainda guarda um eco disso.",
  ],
  lua: [
    "Em vida, você cantava alto pra enfrentar a vida, pequeno — cantava pra alegrar quem tava perto, e a noite guardava o som. Lembra do seu canto? Eu guardo até hoje.",
    "Você enfrentava o escuro cantando alto. Talvez por isso a rua não te assusta tanto.",
  ],
  sol: [
    "Em vida você cantava alto pra enfrentar a vida e chamar todo mundo. Lembra do seu canto? Aqui, chama ninguém. E não canta pra ela, ouviu?",
    "Canto de enfrentar a vida, era o seu. Enfrenta essa aqui longe da minha rua.",
  ],
  trapinha: [
    "E volta cantando, viu? Em vida você cantava alto pra enfrentar a vida e alegrar os outros — lembra do seu canto? Eu rio junto, mas só porque gosto de você. Hahaha!",
    "Você cantava alto pra enfrentar a vida, sabia? Continua. Quem canta, eu trato bem. Quem não canta... Hahaha! Nem conto.",
  ],
  lume: [
    "Em vida você cantava alto pra enfrentar a vida enquanto a panela fervia — chamava todo mundo pra mesa. Lembra do seu canto? Aqui, quem chama sou eu. E cozinho quem merece.",
    "Seu canto era de enfrentar a vida, pequeno. Canta alto perto da chama um dia. Quero ver a coragem de perto.",
  ],
  feiticeiro: [
    "E para com essa mania de cantar alto! Em vida seu canto chamava gente pra enfrentar a vida — aqui ele só chama o meu ódio. Lembra do seu canto? Esquece ele e some!",
  ],
};
function linhaDoCanto(
  def: NpcDef,
  chance: number,
): Array<{ quem: string; texto: string }> {
  const falas = FALAS_DO_CANTO[def.key];
  if (!falas || Math.random() >= chance) return [];
  return [
    { quem: def.nome, texto: pick(falas) },
    {
      quem: "Fantasminha",
      texto:
        def.key === "dama"
          ? "S-sim, senhora. Calado. Sem canto nenhum perto da sua árvore, prometo."
          : pick([
              "Eu... cantava alto pra enfrentar a vida? O corpo lembra de um som, mas a letra não vem. Obrigado por me contar.",
              "Meu canto... isso parece meu, mesmo sem eu lembrar. Guardei o som.",
              "Então era assim que eu enfrentava as coisas: cantando. Vou tentar lembrar da melodia sozinho.",
            ]),
    },
  ];
}

/**
 * Conversa que não rende dica (Rafa, 23/12/2026): até o Dia 5, 70%
 * das interações geram dica; do Dia 6 em diante, 50%. Na que não
 * gera, ele pergunta quem é / se já o viram / que lugar é esse, e o
 * familiar só conversa — sem contar nada dele, sem anunciar dica.
 */
export function dialogoSemPista(
  def: NpcDef,
  retorno: boolean,
): Array<{ quem: string; texto: string }> {
  const respostas: Record<string, string[]> = {
    fogo: [
      "Mrr... hoje o velho só quer o degrau quente e um pouco de silêncio, novo. Senta aí do lado, sem pressa.",
      "Hoje não lembrei de nada seu, novo. Gato velho tem dia que só dorme. Fica um pouco, o degrau tá quente.",
    ],
    maria: [
      "Hoje eu só queria te olhar um pouco, meu bem. Nem todo dia a memória abre a asa. Fica aqui comigo um instante.",
      "Meu bem, hoje não me veio nada seu. Mas você tá aqui, e isso já é conversa boa.",
    ],
    dama: [
      "Hoje você só passa. Baixo, longe, sem respirar errado. Não tenho nada pra você hoje.",
      "Silêncio. A árvore não fala todo dia, e eu menos ainda. Vai.",
    ],
    pedra: [
      "Pedra lembra devagar, novo. Hoje, nada. Volta outro dia.",
      "Hmm. Hoje os olhos abrem, mas a memória não. Descansa comigo um pouco.",
    ],
    navy: [
      "Hoje os cristais só cochicham baixinho, especial, sem contar nada de você. Mas fica! A caverna adora sua visita!",
      "Especial! Hoje não ouvi nada seu dos cristais, mas os vagalumes fizeram a volta de alegria do mesmo jeito, viu?",
    ],
    calmo: ["Hoje, só respira.", "Nada hoje. Senta. O silêncio também ensina."],
    mestre: [
      "Hoje não lhe ensino nada, meu caro. Nem lição, nem piada — bom, piada talvez. Senta, que a sala gosta de visita e eu finjo que não.",
      "Ora, hoje o Mestre está de folga de si mesmo. Fique, meu caro. A poltrona aprova a companhia, e eu não confirmo nem nego.",
    ],
    bode: ["Hoje não. Some.", "Nada pra você hoje. E continua sem encrenca."],
    senhora: [
      "A colher da vela, a colher... o sino mastiga devagar e a terça-feira dormiu no banco. Papel molhado, papel molhado...",
      "O véu voa, a lua de papel caiu no chão da capela... traz uma colher pra vela, traz...",
    ],
    lua: [
      "Hoje a noite só me contou do vento, e do Sol do outro lado. De você, nada — mas fica um pouco, o olhar atravessa a rua igual.",
      "Hoje não tenho nada seu, pequeno. Só a rua quieta e ele lá do outro lado. Companhia também é conversa.",
    ],
    sol: [
      "Hoje não tenho nada pra você. E continuo aqui. Não pergunta o porquê. Some.",
      "Nada hoje. O poste pisca, eu fico, você some. É isso.",
    ],
    morcego: ["Hoje, só frutinha.", "Nada seu hoje. Come comigo em silêncio."],
    trapinha: [
      "Hoje não conto segredo nenhum, {tratamento}. Só rio um pouco da sua cara perdida. Hahaha! Fica, que eu gosto de você.",
      "Hoje a Farrapa tá só de brincadeira, sem segredo, {tratamento}. Hahaha! Senta aí, esfarrapado de coração bom.",
      "Segredo hoje, nenhum, {tratamento}. Minha maldade tá de folga — aproveita, que é raro. Hahaha!",
    ],
    lume: [
      "Hoje ninguém queima e nada se conta, fantasminha. Só a chama dançando. Decepcionante, né? Eu também acho.",
      "Hoje eu só brinco com a chama. De você, nada. Volta quando o fogo tiver humor.",
    ],
    rico: [
      "Hoje não falo de você, pequeno. Hoje falo da capa: veludo dourado, reparou? Quem tem história, veste história.",
      "De você, hoje nada. Mas fica um pouco — companhia de qualidade também é fortuna.",
    ],
    malandro: [
      "Hoje o cais tá calado, novato. Nem cochicho. Fica aí, que malandro parado também tá trabalhando.",
      "Hoje não ouvi nada seu por aí. Mas senta, que a maré parada uma hora mexe.",
    ],
    pirata: [
      "Hoje, nada. O mar tá guardando o que sabe. E eu também.",
      "Nada seu hoje, pequeno. Só o barco balançando. Senta aí e olha a água comigo, calado.",
    ],
    malandra: [
      "Hoje não corre nada seu pelo píer, fofo. Mas fica, que sua cara perdida alegra meu píer.",
      "Hoje a fofoca é dos outros, não sua. Outro dia é você, prometo.",
    ],
    pantera: [
      "Hoje, silêncio. A floresta não fala todo dia.",
      "Nada hoje. Deita na sombra um pouco. Meus olhos vigiam.",
    ],
  };
  const opcoes = respostas[def.key] ?? [
    "Hoje não lembrei de nada seu. Mas fica um pouco.",
  ];
  const resposta = opcoes[Math.floor(Math.random() * opcoes.length)] as string;
  return [
    {
      quem: "Fantasminha",
      texto: retorno
        ? "Oi de novo. Você lembrou de mais alguma coisa de mim? Eu continuo sem me conhecer direito..."
        : "Oi... eu ainda não sei quem eu sou. Você já tinha me visto antes? Sabe alguma coisa de mim?",
    },
    { quem: def.nome, texto: resposta },
    ...linhaDoCanto(def, 0.15),
    {
      quem: "Fantasminha",
      texto: "Tá bom. Obrigado pela companhia, tá? Outro dia eu volto.",
    },
  ];
}

export const NPC_DEFS: NpcDef[] = [
  {
    key: "fogo",
    nome: "Fogo",
    obrigatorio: true,
    sceneId: "cemiterio",
    spot: "degraus do Cruzeiro de almas",
    x: 171,
    y: 101,
    descricao: "Um gato preto idoso, sábio e acolhedor, dormindo nos degraus do Cruzeiro de almas.",
    descanso: "Voltou a dormir nos degraus do Cruzeiro, ronronando baixo.",
    chegada: "Tem um gato preto dormindo nos degraus do Cruzeiro. Velho, quieto... ele abriu um olho pra mim.",
    dialogo: (pista) => [
      { quem: "Fogo", texto: "Mrr... chegou o novo do cemitério. Senta aqui um pouco, sem pressa." },
      { quem: "Fantasminha", texto: "Você... fala? Eu sou novo aqui. Não lembro nem quem eu sou." },
      { quem: "Fogo", texto: `Todo mundo aqui já foi novo um dia. E de você, gato velho lembra uma coisa: ${pista}` },
      { quem: "Fantasminha", texto: "Isso... é de mim, né? Vou guardar. O resto eu descubro sozinho." },
      { quem: "Fogo", texto: "Isso. Agora deixa o velho dormir, que o degrau tá quente." },
    ],
    reacao: "O Fogo falou comigo. Um gato preto, velho, sábio que nem abraço. Ele me contou uma coisa de mim e voltou a dormir nos degraus. Guardei o que ouvi. O resto eu descubro sozinho.",
  },
  {
    key: "maria",
    nome: "Alma",
    obrigatorio: true,
    sceneId: "cemiterio",
    spot: "cruz do Cruzeiro de almas",
    x: 170,
    y: 41,
    descricao: "Uma coruja preta, sábia e calorosa como um abraço quente, pousada na cruz do Cruzeiro.",
    descanso: "Ficou pousada na cruz do Cruzeiro, olhando o cemitério com carinho.",
    chegada: "Tem uma coruja preta pousada na cruz do Cruzeiro. Ela olha pra mim que nem abraço quente.",
    dialogo: (pista) => [
      { quem: "Alma", texto: "Oi, meu bem. Sou a Alma. Chega mais perto, não precisa ter medo." },
      { quem: "Fantasminha", texto: "Oi... eu não sei quem eu sou ainda. Acordei aqui sem lembrar de nada." },
      { quem: "Alma", texto: `Eu sei, coração. De você, eu lembro disso aqui, ó: ${pista}` },
      { quem: "Fantasminha", texto: "Obrigado, Alma. De verdade. Vou confirmar sozinho, vivendo." },
      { quem: "Alma", texto: "Vai, meu bem. Eu fico aqui, quieta, torcendo por você." },
    ],
    reacao: "A Alma, a coruja preta da cruz do Cruzeiro, falou comigo que nem abraço quente. Me contou uma coisa de mim e ficou pousada lá em cima. Ficou comigo.",
  },
  {
    key: "dama",
    nome: "A Dama",
    obrigatorio: true,
    sceneId: "cemiterio",
    spot: "árvore do cemitério",
    x: 64,
    y: 113,
    descricao: "Só a sombra de uma mulher, encostada na árvore do cemitério. Ela causa medo e impõe respeito: perto dela, o Fantasminha — em qualquer versão, com qualquer personalidade — jamais teria coragem de sequer respirar errado. Solta a dica junto de uma patada, e Fantasminha escuta tremendo, de longe, sem encostar na árvore dela.",
    descanso: "A sombra continuou encostada na árvore, imóvel e em silêncio. A presença dela pesa no cemitério inteiro.",
    chegada: "Tem uma sombra encostada na árvore. Só a sombra, sem ninguém dentro. Ela tá me olhando. Eu... eu travei. Nem respirar direito eu consigo.",
    dialogo: (pista) => [
      { quem: "A Dama", texto: "Para aí. Nem mais um passo. Você tá respirando alto demais perto da minha árvore." },
      { quem: "Fantasminha", texto: "D-desculpa, senhora. Eu paro. Eu já parei. Não encosto em nada, prometo." },
      { quem: "A Dama", texto: `Bom. Escuta, porque eu falo uma vez só: ${pista} Guardou?` },
      { quem: "Fantasminha", texto: "Guardei, senhora. Obrigado. De verdade. Posso... posso ir agora?" },
      { quem: "A Dama", texto: "Vai. E da próxima vez chega assim: baixo, longe e sem respirar errado." },
    ],
    reacao: "A Dama falou comigo. Só a sombra dela, encostada na árvore, e eu tremendo inteiro, sem coragem nem de respirar errado. Ela me contou uma coisa de mim junto de uma patada e eu guardei tudo, quietinho. Saí de lá aliviado por ter saído inteiro.",
  },
  {
    // Seu Pedro Preto mudou de casa (Rafa, 23/12/2026): saiu da Praça e mora
    // na Floresta, junto com os vaga-lumes e os troncos caídos.
    key: "pedra",
    nome: "Seu Pedro Preto",
    obrigatorio: false,
    sceneId: "floresta",
    spot: "clareira da floresta",
    x: 252,
    y: 128,
    descricao: "Uma estátua preta e antiga na clareira da Floresta, entre as árvores tortas e os vaga-lumes, que abre os olhos no dia de conversar e descansa de olhos fechados nos outros.",
    descanso: "Fechou os olhos de pedra e descansou no pedestal, na floresta.",
    chegada: "A estátua preta da clareira da floresta... abriu os olhos. Pedra não abre olho. Abriu sim, eu vi.",
    dialogo: (pista) => [
      { quem: "Seu Pedro Preto", texto: "Hmm. Fazia tempo que eu não abria os olhos. Você é o novo, né?" },
      { quem: "Fantasminha", texto: "Sou. Tô tentando descobrir quem eu sou, pedaço por pedaço." },
      { quem: "Seu Pedro Preto", texto: `Pedra lembra devagar, novo. De você, eu lembro: ${pista}` },
      { quem: "Fantasminha", texto: "Guardei, Seu Pedro Preto. Pode descansar." },
    ],
    reacao: "O Seu Pedro Preto abriu os olhos, me contou uma coisa de mim e fechou de novo pra descansar. Eu continuo daqui, sozinho com o que ouvi.",
  },
  {
    // Zé Névoa mudou de casa (Rafa, 23/12/2026): saiu da Praça e mora na
    // Caverna de Cristais — sapo preto com bolinhas brancas e olho
    // preto, sem aura nem sombra em volta (Rafa, 23/12/2026). A
    // descrição bem-humorada e a
    // função (coaxar a pista) continuam as mesmas que a Rafa aprovou.
    // Fica no canto superior esquerdo da caverna, bem visível, sem
    // nenhum objeto tampando ele (antes ficava embaixo da pedra lisa).
    key: "sapo",
    nome: "Zé Névoa",
    obrigatorio: false,
    sceneId: "caverna",
    spot: "canto superior esquerdo da caverna",
    x: 74,
    y: 54,
    descricao: "Um sapo preto, com bolinhas brancas pelo corpo e olho preto, morando no canto superior esquerdo da Caverna de Cristais. Só coaxa — nunca conta nada de ninguém.",
    descanso: "Ficou no canto superior esquerdo da caverna, coaxando baixo, bolinhas brancas brilhando na luz dos cristais.",
    chegada: "Tem um sapo preto no canto superior esquerdo da caverna, cheio de bolinhas brancas e de olho preto. Ele coaxou pra mim.",
    // Coringa (Rafa, 23/12/2026): só coaxa, nunca gera dica — o
    // diálogo de verdade é o dialogoZeNevia.
    dialogo: () => dialogoZeNevia(0),
    reacao: "Conheci o Zé Névoa hoje, o sapo preto de bolinhas brancas do canto da caverna. Ele só coaxou. Entendi nada, mas gostei dele.",
  },
  {
    // Navy (Rafa, 23/12/2026): fada de sombra preta, vagalumes girando
    // ao redor nas cores do local, Guardiã da Caverna de Cristais. Na
    // primeira entrada ela barra o Fantasminha brava e só deixa entrar
    // de verdade depois da conta do popup (ver iniciarDesafioNavy /
    // responderDesafioNavy); acertou, ela vira energética, carismática e
    // sorridente com ele — é esse o tom de todos os diálogos daqui.
    key: "navy",
    nome: "Navy",
    obrigatorio: false,
    sceneId: "caverna",
    spot: "boca da caverna",
    x: 192,
    y: 76,
    descricao: "Uma fada de sombra preta, Guardiã da Caverna de Cristais, com vagalumes girando ao redor dela nas cores dos cristais.",
    descanso: "Ficou voando na boca da caverna, sorrindo, com os vagalumes girando ao redor.",
    chegada: "A Navy tá voando na boca da caverna, sorrindo pra mim, com os vagalumes girando em volta. Ela quer falar comigo!",
    dialogo: (pista) => [
      { quem: "Navy", texto: "Você voltou! Eu sabia que você era especial, sabia? Os vagalumes também sabiam — olha eles girando de alegria!" },
      { quem: "Fantasminha", texto: "Oi, Navy! Posso ficar aqui na caverna um pouco?" },
      { quem: "Navy", texto: `Pode sempre que quiser! E os cristais cochicham de você, sabia? ${pista}` },
      { quem: "Fantasminha", texto: "Guardei! Vou confirmar sozinho, vivendo." },
      { quem: "Navy", texto: "Isso! Vai brilhar por aí, especial. Eu fico aqui guardando a caverna — e torcendo por você!" },
    ],
    reacao: "A Navy me recebeu toda sorridente na boca da caverna, vagalumes girando em volta dela, e me contou uma coisa de mim no meio da alegria. Ela é energética que só. Guardei, sorrindo de volta.",
  },
  {
    // Seu Quitério (Rafa, 23/12/2026): sombra humana no padrão da Dama, homem
    // sentado em pose de meditação, de olhos fechados, no canto
    // esquerdo inferior da caverna. Fala pouco, voz calma, sentenças
    // pequenas, sereno — e interage com frequência menor que os outros
    // familiares (peso menor no rodízio do dia). Se o Fantasminha tiver
    // adjetivo barulhento (acelerado, barulhento, estabanado,
    // baderneiro, gritão), ele pede silêncio (ver dialogoQuiterio).
    key: "calmo",
    nome: "Seu Quitério",
    obrigatorio: false,
    sceneId: "caverna",
    spot: "canto esquerdo da caverna",
    x: 38,
    y: 182,
    descricao: "Só a sombra de um homem sentado em pose de meditação no canto esquerdo da caverna, de olhos fechados.",
    descanso: "Continuou meditando no canto, de olhos fechados, sem dizer nada.",
    chegada: "Tem um homem sentado no canto da caverna, de perna cruzada e olho fechado. Ele nem se mexeu quando eu cheguei.",
    dialogo: (pista) => [
      { quem: "Seu Quitério", texto: "Senta." },
      { quem: "Fantasminha", texto: "Oi... posso ficar aqui um pouco?" },
      { quem: "Seu Quitério", texto: `Pode. Escuta: ${pista}.` },
      { quem: "Fantasminha", texto: "Guardei. Vou confirmar sozinho." },
      { quem: "Seu Quitério", texto: "Isso. Respira." },
    ],
    reacao: "Seu Quitério abriu um olho só, falou pouco e me contou uma coisa de mim. Depois fechou o olho de novo. Fiquei quieto do lado dele um tempo.",
  },
{
    key: "mestre",
    nome: "O Mestre",
    obrigatorio: false,
    sceneId: "casinha",
    spot: "poltrona preta da sala",
    x: 131,
    y: 144,
    descricao: "Só a sombra de um homem de chapéu, sentado na poltrona preta da sala da Casa Assombrada, rindo baixo como quem já sabia que Fantasminha ia entrar. Divertido, de piada com tempero e humor ácido: acolhedor e sombrio ao mesmo tempo, querido — mas não só do bem, e o sorriso dele nunca entrega se é carinho ou aviso. Ele ensina, não pede que o escutem: a lição vem embrulhada numa provocação ou numa historinha com virada no fim, e metade ele deixa no ar de propósito. Fala de um jeito quase arcaico, antigo, nem parece deste tempo, usando muito “lhe” — “escuta, que eu vou LHE ensinar” —, mas sem exagerar: quando manda sentar, diz só “Senta.”.",
    descanso: "Continuou sentado na poltrona preta da sala, quieto na sombra, com um sorriso que não dá pra ver direito.",
    chegada: "Tem alguém sentado na poltrona preta da sala. Só a sombra de um homem, de chapéu. Ele riu baixo quando eu entrei... acho que ele já tava me esperando.",
    dialogo: (pista) => [
      { quem: "O Mestre", texto: "Ora, ora... entrou-lhe o fantasminha novo na sala, com esse ar de quem acordou no meio da própria história. Senta, meu caro. Fique à vontade — a casa é sua. Bom, quase. A poltrona é minha, o chapéu é meu, e o resto a gente negocia." },
      { quem: "Fantasminha", texto: "Quem é você? Você mora aqui? Eu não lembro nem quem eu sou..." },
      { quem: "O Mestre", texto: "Chame-me Mestre — todo mundo chama, e eu finjo que não gosto. E sossegue esse coraçãozinho morto: perder a memória é o passatempo predileto dos mortos. Você está em boa companhia; péssima, talvez, mas boa." },
      { quem: "Fantasminha", texto: "Isso era pra me acalmar?" },
      { quem: "O Mestre", texto: `Era pra lhe ensinar a primeira lição: aqui, quem ri do próprio susto dura mais. Escuta, que eu vou LHE ensinar a segunda — e preste atenção, que não repito lição nem piada: ${pista}` },
      { quem: "Fantasminha", texto: "Isso foi uma lição ou uma piada?" },
      { quem: "O Mestre", texto: "As duas coisas, meu caro. Comigo, quase sempre são as duas coisas — a piada é a colher, a lição é o remédio, e eu não sou dos que avisam qual é qual. Agora vá viver um pouco, que morto parado cria musgo. Fico-lhe aqui na minha poltrona, a cuidar da sala. E de si, talvez. Não espalhe." },
    ],
    reacao: "Conheci o Mestre hoje. Ele tava sentado na poltrona preta da sala, só a sombra de um homem de chapéu, fazendo piada com um tempero ácido. Ele me acolheu... mas tem alguma coisa nele que não é só do bem, sabe? Mesmo assim, gostei dele. Guardei o que ele me contou.",
  },
  {
    key: "bode",
    nome: "O Bode",
    obrigatorio: false,
    sceneId: "capela",
    spot: "ao lado da fogueira da capela",
    x: 120,
    y: 80,
    descricao: "Um bode escuro ao lado da fogueira da capela, de olho amarelo na luz do fogo. Astuto, curto e grosso: passa a impressão de que a qualquer momento pode atacar.",
    descanso: "Ficou ao lado da fogueira, quieto demais, olhando sem piscar.",
    chegada: "Tem um bode parado ao lado da fogueira. Ele não se mexe. Só me olha, que nem quem decide se ataca ou não.",
    dialogo: (pista) => [
      { quem: "O Bode", texto: "Noite." },
      { quem: "Fantasminha", texto: "O-oi... eu sou novo aqui. Não quero encrenca." },
      { quem: "O Bode", texto: `Então escuta e some: ${pista}` },
      { quem: "Fantasminha", texto: "Tá. Guardado. Obrigado... eu acho." },
    ],
    reacao: "Conheci o Bode hoje, ao lado da fogueira da capela. Astuto, curto e grosso — ele cumprimentou, soltou um comentário sobre mim e ficou me olhando que nem quem pode atacar a qualquer momento. Guardei e saí de fino.",
  },
  {
    key: "senhora",
    nome: "A Senhora",
    obrigatorio: false,
    sceneId: "capela",
    spot: "banco da capela",
    x: 238,
    y: 120,
    descricao: "Só a sombra de uma senhora de véu, corcunda, sentada num banco da capela. Completamente maluca: não fala coisa com coisa — exceto por um lapso de segundo, quando solta um comentário lúcido.",
    descanso: "Continuou corcunda no banco, balbuciando para as velas.",
    chegada: "Tem uma senhora de véu sentada no banco, corcunda, só a sombra dela. Ela tá falando sozinha... coisas sem sentido.",
    dialogo: (pista) => [
      { quem: "A Senhora", texto: "O sino comeu a terça-feira, o sino comeu... e a lua de ontem era de papel, papel molhado, coitada..." },
      { quem: "Fantasminha", texto: "Oi... a senhora tá bem? Eu sou novo aqui." },
      { quem: "A Senhora", texto: `Você. Escuta, porque eu só digo uma vez: ${pista}` },
      { quem: "Fantasminha", texto: "Isso... isso foi sobre mim, né? Como a senhora sabe?" },
      { quem: "A Senhora", texto: "O papel molhado voa, voa, e o sino tem fome de novo. Traz uma colher pra vela, traz..." },
    ],
    reacao: "Conheci a Senhora hoje, no banco da capela: sombra de véu, corcunda, falando coisa com coisa nenhuma. Aí ela olhou pra mim e, por um segundo, falou lúcido — uma coisa sobre mim. Depois voltou a balbuciar. Guardei, arrepiado.",
  },
  {
    key: "crianca",
    nome: "A Criança",
    obrigatorio: false,
    sceneId: "capela",
    spot: "chão da capela, no corredor",
    x: 160,
    y: 148,
    descricao: "Só a sombra de uma criança sentada no chão da capela, brincando com brinquedos pequenos que parecem búzios — só silhuetas de brinquedos, discretíssimos.",
    descanso: "Continuou sentada no chão, brincando quieta com as conchinhas.",
    chegada: "Tem uma criança sentada no chão da capela, só a sombra dela, brincando com umas conchinhas pequenas. Ela nem levantou a cabeça.",
    dialogo: () => [
      { quem: "A Criança", texto: CRIANCA_PISTA },
      { quem: "Fantasminha", texto: "A gente... brincava aqui? Eu não lembro. Queria lembrar." },
    ],
    reacao: "Conheci a Criança hoje, sentada no chão da capela brincando com conchinhas. Ela só falou uma coisa, quieta: que a gente costumava brincar ali também. Fiquei com isso na cabeça o dia todo.",
  },
  {
    // O Feiticeiro (Rafa, 23/12/2026): mora na margem de cima do Rio,
    // que corta o mapa na horizontal. O rio é a divisão — o
    // Fantasminha fica sempre na margem de baixo e conversa com ele
    // de lá, por cima da água. Ninguém atravessa.
    // PERSONALIDADE (Rafa, 23/12/2026): ele ODEIA o Fantasminha.
    // Sempre ameaça ele gratuitamente quando interagem e NUNCA dá
    // dica — é o coringa do mal do rodízio: no dia em que ele é
    // sorteado como uma das interações, a vaga é dele e a dica
    // daquele encontro se perde. Por isso o dialogo dele ignora a
    // pista (quem chama nem sorteia pista para ele: grava o encontro
    // com pergunta/pista nulas) e os retornos têm voz própria em
    // dialogoFeiticeiro, sempre ameaça, nunca ajuda.
    // SPRITE: só uma sombra, como A Dama — regra de todo NPC humano
    // (ver drawNpc no cliente).
    key: "feiticeiro",
    nome: "O Feiticeiro",
    obrigatorio: false,
    sceneId: "rio",
    spot: "margem de cima do rio",
    x: 150,
    y: 71,
    descricao: "Só a sombra de um homem de chapéu pontudo e cajado, parado na margem de cima do rio. Ele odeia o Fantasminha: ameaça Fantasminha gratuitamente por cima da água e nunca dá dica nenhuma.",
    descanso: "Continuou na margem de cima, só a sombra dele, encarando o rio — e quem passa na margem de baixo.",
    chegada: "Tem só a sombra de um homem de chapéu pontudo do outro lado do rio, cajado na mão. Ele levantou a cabeça pra mim... e não foi com cara boa. O rio fica entre a gente, ainda bem.",
    dialogo: () => dialogoFeiticeiro(0),
    reacao: "Conheci o Feiticeiro hoje, do outro lado do rio: só a sombra de um homem de chapéu pontudo e cajado. Ele me ameaçou de graça, sem eu fazer nada — disse que me odeia e que não vai me ajudar nunca. Dica nenhuma. Fiquei na minha margem, quieto. Ainda bem que o rio divide.",
  },
  {
    // Árvore Bendita (Rafa, 23/12/2026): figueira velha e bonita
    // no centro da Floresta, plantada à meia-noite pelo Mestre,
    // numa madrugada qualquer. Protetora, nunca maligna: a sombra
    // dela esquenta, e os avisos dela sobre amizade são para
    // Fantasminha não se iludir achando que todo mundo quer
    // ajudar. Pouco conteúdo: falas curtas.
    key: "arvore",
    nome: "Árvore Bendita",
    obrigatorio: false,
    sceneId: "floresta",
    spot: "embaixo da Árvore Bendita, no centro da Floresta",
    x: 160,
    y: 132,
    descricao: "Uma figueira velha e bonita no centro da Floresta, de tronco grosso, raízes abraçando o chão e copa larga. Foi plantada à meia-noite pelo Mestre, numa madrugada qualquer. É protetora: a sombra dela esquenta quem senta embaixo.",
    descanso: "Ficou quieta no centro da Floresta, copa balançando devagar, sombra morna esperando quem precisar.",
    chegada: "No centro da Floresta tem uma figueira velha, bonita que só. Entrei embaixo da copa dela e... esquentou de repente. A sombra dela esquenta, que nem abraço.",
    dialogo: (pista) => [
      { quem: "Fantasminha", texto: "Ué... esquentou de repente aqui embaixo. Foi você?" },
      { quem: "Árvore Bendita", texto: `Foi a minha sombra. O Mestre me plantou à meia-noite, numa madrugada qualquer, pra proteger quem passa por aqui. Senta um pouco: ${pista}.` },
      { quem: "Fantasminha", texto: "Tá... vou guardar. Obrigado pelo morno — e pelo aviso." },
    ],
    reacao: "Entrei embaixo da Árvore Bendita, a figueira velha do centro da Floresta, e esquentou de repente. Ela contou que o Mestre a plantou à meia-noite, numa madrugada qualquer, pra proteger quem passa. Falou pouco: um aviso sobre amizade, pra eu não achar que todo mundo quer me ajudar. Guardei e fiquei um tempo no morno dela.",
  },
  {
    // Sr. Galo (Rafa, 23/12/2026): mora na Floresta, juntinho da
    // Sra. Galinha no canto superior esquerdo, antes das árvores.
    // Assustado e coringa: só faz "pó pó" quando interage, e é isso —
    // nunca dá dica (ver dialogoGaloGalinha; vaga do dia se perde,
    // como o Feiticeiro). Sprite: galo de crista e rabo alto.
    key: "galo",
    nome: "Sr. Galo",
    obrigatorio: false,
    sceneId: "floresta",
    spot: "canto superior esquerdo da Floresta, antes das árvores",
    x: 44,
    y: 88,
    descricao: "O Sr. Galo, de crista alta e rabo arrepiado, morando juntinho da Sra. Galinha no canto superior esquerdo da Floresta, antes das árvores. É assustado: quando Fantasminha chega perto, só faz pó pó — e é isso.",
    descanso: "Ficou juntinho da Sra. Galinha, no canto da Floresta, olhando para todo lado, assustado com qualquer barulho.",
    chegada: "No canto da Floresta tem o Sr. Galo e a Sra. Galinha, juntinhos antes das árvores. Eles me viram e já arrepiaram tudo.",
    dialogo: () => dialogoGaloGalinha("galo", 0),
    reacao: "Fui falar com o Sr. Galo, no canto da Floresta. Ele só fez pó pó, assustado, encostando na Sra. Galinha. Dica nenhuma — só susto. Saí de fininho pra não assustar mais.",
  },
  {
    // Sra. Galinha (Rafa, 23/12/2026): mora na Floresta, juntinha do
    // Sr. Galo no canto superior esquerdo, antes das árvores.
    // Assustada e coringa: só faz "pó pó" quando interage, e é isso —
    // nunca dá dica (ver dialogoGaloGalinha).
    key: "galinha",
    nome: "Sra. Galinha",
    obrigatorio: false,
    sceneId: "floresta",
    spot: "canto superior esquerdo da Floresta, antes das árvores",
    x: 68,
    y: 96,
    descricao: "A Sra. Galinha, redondinha, morando juntinha do Sr. Galo no canto superior esquerdo da Floresta, antes das árvores. É assustada: quando Fantasminha chega perto, se esconde atrás dele e só faz pó pó — e é isso.",
    descanso: "Ficou juntinha do Sr. Galo, no canto da Floresta, quieta enquanto ninguém chega perto.",
    chegada: "A Sra. Galinha tá juntinha do Galo, no canto da Floresta. Ela me viu e já foi se esconder atrás dele.",
    dialogo: () => dialogoGaloGalinha("galinha", 0),
    reacao: "Fui falar com a Sra. Galinha, no canto da Floresta. Ela se escondeu atrás do Sr. Galo e só fez pó pó, assustada. Dica nenhuma. Deixei os dois quietinhos, juntinhos do jeito deles.",
  },
  {
    // A Lua, dos Amantes (Rafa, 23/12/2026): fica na Rua, um de cada
    // lado da rua, no canto superior bem no meio, bem em destaque,
    // olhando para o Sol do outro lado. Ela é calma, serena, uma
    // mulher: fala de um jeito poético e acolhedor. Só a sombra,
    // como A Dama, com coroa de lua.
    key: "lua",
    nome: "A Lua",
    obrigatorio: false,
    sceneId: "rua",
    spot: "lado oeste da rua, no canto superior da encruzilhada",
    x: 110,
    y: 100,
    descricao: "Só a sombra de uma mulher de coroa de lua, parada de um lado da rua, no canto superior da encruzilhada, olhando para o Sol do outro lado. Calma e serena: fala de um jeito poético e acolhedor, que nem noite boa.",
    descanso: "Continuou do lado dela da rua, serena, olhando para o Sol do outro lado.",
    chegada: "De um lado da rua tem só a sombra de uma mulher, de coroa de lua, olhando para o outro lado. Ela parece calma que nem a noite.",
    dialogo: (pista) => [
      { quem: "A Lua", texto: "Boa noite, pequeno. Eu sou a Lua. Fico deste lado da rua, olhando ele do outro." },
      { quem: "Fantasminha", texto: "Oi... vocês ficam só se olhando, de longe assim?" },
      { quem: "A Lua", texto: "A gente se olha, e o olhar atravessa o que os pés não atravessam. Mas você veio por outra coisa, eu sei: A noite me contou uma coisa de você: " + pista },
      { quem: "Fantasminha", texto: "Guardei. Obrigado por falar tão calmo comigo." },
      { quem: "A Lua", texto: "Vai em paz, pequeno. A noite cuida de quem anda devagar." },
    ],
    reacao: "Conheci a Lua hoje, de um lado da rua: só a sombra de uma mulher de coroa de lua, calma e serena, olhando para o Sol do outro lado. Ela falou comigo de um jeito poético e acolhedor e me contou uma coisa de mim que nem quem entrega uma estrela. Guardei, com o peito quieto.",
  },
  {
    // O Sol, dos Amantes (Rafa, 23/12/2026): fica na Rua, do outro
    // lado da rua em relação à Lua, no canto superior bem no meio,
    // bem em destaque, olhando para ela. Ele é explosivo, bruto,
    // direto. Um homem. Só a sombra, como A Dama, com coroa de sol.
    key: "sol",
    nome: "O Sol",
    obrigatorio: false,
    sceneId: "rua",
    spot: "lado leste da rua, no canto superior da encruzilhada",
    x: 210,
    y: 100,
    descricao: "Só a sombra de um homem de coroa de sol, parado do outro lado da rua, no canto superior da encruzilhada, olhando para a Lua. Explosivo, bruto e direto: fala alto, curto e sem rodeio nenhum.",
    descanso: "Continuou do lado dele da rua, de braços cruzados, olhando para a Lua do outro lado.",
    chegada: "Do outro lado da rua tem só a sombra de um homem, de coroa de sol, olhando para a Lua. Ele já me viu — e não parece de muita conversa.",
    dialogo: (pista) => [
      { quem: "O Sol", texto: "PARA. Quem é você? E o que você quer aqui na minha rua?" },
      { quem: "Fantasminha", texto: "E-eu sou novo por aqui. Só passei... você fica olhando pra Lua, né?" },
      { quem: "O Sol", texto: "Fico. E continuo. Não pergunta o porquê. Escuta, porque eu falo uma vez só: " + pista + " Guardou?" },
      { quem: "Fantasminha", texto: "Guardei! Guardei. Obrigado... eu acho." },
      { quem: "O Sol", texto: "Então some da frente. E não atravessa a rua falando de mim pra ela." },
    ],
    reacao: "Conheci o Sol hoje, do outro lado da rua: só a sombra de um homem de coroa de sol, explosivo, bruto e direto. Ele gritou, soltou uma coisa de mim que nem quem joga pedra e mandou eu sumir. Guardei tremendo um pouco — mas guardei.",
  },
  {
    // Morcego (Rafa, 23/12/2026): mora no Rio, em cima da árvore de
    // frutinhas do canto direito da margem de baixo. Fala pouco, mas
    // sempre com muita sabedoria. Está sempre comendo frutinhas,
    // concentrado em comer mais.
    key: "morcego",
    nome: "Morcego",
    obrigatorio: false,
    sceneId: "rio",
    spot: "árvore de frutinhas do canto direito da margem do rio",
    x: 288,
    y: 124,
    descricao: "Um morcego preto pendurado na árvore de frutinhas do canto direito da margem do rio, sempre comendo frutinha, concentrado em comer mais. Fala pouco — mas, quando fala, é sempre com muita sabedoria.",
    descanso: "Continuou pendurado na árvore de frutinhas, comendo devagar, concentrado em comer mais.",
    chegada: "Na árvore de frutinhas do canto do rio tem um morcego pendurado, comendo sem parar. Ele mastiga, olha pra mim, e continua mastigando.",
    dialogo: (pista) => [
      { quem: "Fantasminha", texto: "Oi... você mora nessa árvore? Come frutinha o dia todo?" },
      { quem: "Morcego", texto: "Hm. Como. Penso. Nessa ordem." },
      { quem: "Fantasminha", texto: "Você sabe alguma coisa de mim? Eu ainda não me conheço." },
      { quem: "Morcego", texto: "Sei. " + pista },
      { quem: "Fantasminha", texto: "Só isso? Não vai falar mais nada?" },
      { quem: "Morcego", texto: "Sabedoria não precisa de discurso. Agora deixa eu comer." },
    ],
    reacao: "Conheci o Morcego hoje, pendurado na árvore de frutinhas do canto do rio, comendo sem parar. Ele falou pouco, bem pouco — mas o que ele soltou no meio da mastigada era sábio que só. Guardei e deixei ele comer em paz.",
  },
  {
    // Farrapa (Rafa, 23/12/2026; nome escolhido por ela): mora no
    // Salão Grande. Mulher de ar sombrio, muito divertida com quem
    // gosta, trata mal quem não gosta. Ri depois das falas ácidas
    // dela ("Hahaha!") e só raramente menciona a própria "língua de
    // trapo" — a fala 1, palavra por palavra da Rafa, é uma dessas
    // raras vezes. Chama ele de Seu/Dona + nome (Seu/Dona Fantasminha
    // enquanto o nome não foi descoberto — chamar pelo nome antes
    // entregaria a resposta), nunca de "meu bem": "meu bem" é da Alma.
    // O token {tratamento} é trocado na gravação do encontro.
    // Só a sombra, como A Dama — mas bem bonita e bem
    // feminina (Rafa, 23/12/2026): cabelo comprido ondulado até a
    // cintura, olhos azul-céu bem azuis, laço no cabelo e a saia
    // rodada de trapos e remendos que a Rafa amou.
    key: "trapinha",
    nome: "Farrapa",
    obrigatorio: false,
    sceneId: "salao",
    spot: "lado oeste do Salão Grande, perto da poltrona",
    x: 82,
    y: 152,
    descricao: "Só a sombra de uma mulher bem bonita, de cabelo comprido ondulado, olhos azul-céu e uma saia rodada de trapos e remendos, no Salão Grande. Ar sombrio, mas muito divertida com quem ela gosta — e trata mal, sem dó, quem ela não gosta, rindo depois das falas ácidas.",
    descanso: "Continuou no canto dela do Salão Grande, ajeitando os trapos e rindo baixo de alguma coisa.",
    chegada: "No Salão Grande tem só a sombra de uma mulher de cabelo comprido e olhos bem azuis, com uma saia de trapos e remendos. Ela me olhou de cima a baixo, decidindo alguma coisa.",
    dialogo: (pista) => [
      { quem: "Fantasminha", texto: "Você... fala? Eu sou novo aqui." },
      { quem: "Farrapa", texto: "Falo. Não tenho língua de trapo! E sabe, gostei de você, {tratamento}! Sorte sua. Hahaha!" },
      { quem: "Fantasminha", texto: "Sorte minha? Por quê? O que acontece com quem você não gosta?" },
      { quem: "Farrapa", texto: "Com quem eu não gosto, eu trato mal. Hahaha! Com você, eu conto segredo: " + pista },
      { quem: "Fantasminha", texto: "Guardei! Obrigado por gostar de mim, então." },
      { quem: "Farrapa", texto: "Não agradece ainda, não, {tratamento}. Gostar de você pode virar trabalho. Hahaha! Vai, vai viver. E volta, viu? Quem eu gosto, eu quero por perto." },
    ],
    reacao: "Conheci a Farrapa hoje, no Salão Grande: só a sombra de uma mulher esfarrapada, de ar sombrio. Ela me olhou, decidiu que gostou de mim — sorte minha, porque quem ela não gosta ela trata mal — e me contou uma coisa de mim rindo. Guardei, rindo junto.",
  },
  {
    // Seu Brasa (Rafa, 23/12/2026, como Labaredas, nome provisório;
    // renomeado para Lume e, em 24/12/2026, para Seu Brasa pela
    // Rafa): mora no Salão
    // Grande. Homem de ar
    // mais sádico e brincalhão, lembra O Mestre, ama o fogo, gosta de
    // fazer maldade com quem merece punição mas por baixo dos panos,
    // e gosta de cozinhar. Só a sombra, como A Dama, de CALÇA e bota
    // (Rafa, 23/12/2026: nada de saia/manto nele), com uma chama na
    // mão.
    key: "lume",
    nome: "Seu Brasa",
    obrigatorio: false,
    sceneId: "salao",
    spot: "lado leste do Salão Grande, perto das velas",
    x: 238,
    y: 154,
    descricao: "Só a sombra de um homem de calça e bota, com uma chama acesa na mão, no Salão Grande, perto das velas. Ar sádico e brincalhão, que lembra O Mestre: ama o fogo, gosta de cozinhar e de fazer maldade por baixo dos panos com quem merece punição.",
    descanso: "Continuou perto das velas do Salão Grande, girando a chama na mão e sorrindo para o fogo.",
    chegada: "Perto das velas do Salão Grande tem só a sombra de um homem, com uma chama acesa na mão. Ele sorriu pra mim que nem quem já pensou uma maldade.",
    dialogo: (pista) => [
      { quem: "Seu Brasa", texto: "Ora, ora. Um fantasminha novo no meu salão. Chega perto do fogo, chega. Não morde. Eu, talvez." },
      { quem: "Fantasminha", texto: "Você... mora aqui? E essa chama na sua mão não queima?" },
      { quem: "Seu Brasa", texto: "Queima quem merece. Você, por enquanto, merece só ouvir isso: " + pista },
      { quem: "Fantasminha", texto: "Guardei. E... obrigado por não me queimar, eu acho." },
      { quem: "Seu Brasa", texto: "De nada. Um dia eu te cozinho uma coisa boa. Ou cozinho você. Depende do dia. Volta com fome, pequeno." },
    ],
    reacao: "Conheci o Seu Brasa hoje, no Salão Grande: só a sombra de um homem com uma chama na mão, sádico e brincalhão, que lembra um pouco O Mestre. Ele ama fogo, falou de cozinhar e de maldade por baixo dos panos, e me contou uma coisa de mim sorrindo. Guardei — de longe da chama, por via das dúvidas.",
  },
  {
    // Homem Rico (Rafa, 24/12/2026 — criado a pedido dela, com a
    // roupa definida por ela): só a sombra de um homem de capa —
    // e o dentro da capa é veludo dourado. Vaidoso, fala de
    // fortuna e aparência que nem quem mede o mundo pelo brilho.
    // Mudou-se da Cidade para A Rua (Rafa, 26/12/2026), de
    // charuto na mão e capa inteira atrás dele, cobrindo ele
    // todo por trás até embaixo dos pés, sem corte no meio.
    key: "rico",
    nome: "Homem Rico",
    obrigatorio: false,
    sceneId: "rua",
    spot: "no braço sul da encruzilhada, no meio da Rua",
    x: 160,
    y: 164,
    descricao: "Só a sombra de um homem de capa inteira atrás dele, cobrindo ele todo por trás — por dentro, veludo dourado — e charuto na mão, parado no braço sul da encruzilhada da Rua. Vaidoso, mede o mundo pelo brilho: fala de fortuna e de como as coisas caras guardam quem as teve.",
    descanso: "Continuou no meio da Rua, capa dourada brilhando atrás dele e charuto aceso na mão, que nem quem se exibe para a encruzilhada inteira.",
    chegada: "No braço sul da encruzilhada tem só a sombra de um homem de capa. Quando ele me viu, a capa dourada brilhou atrás dele inteiro — e tinha um charuto aceso na mão dele.",
    dialogo: (pista) => [
      { quem: "Homem Rico", texto: "Ora, visita na minha rua. Repare: veludo dourado, por dentro da capa — inteira atrás de mim, sem um corte. Poucos podem. Poucos puderam." },
      { quem: "Fantasminha", texto: "É bonito mesmo. E esse charuto? Você mora aqui na Rua? Eu sou novo... ainda não sei nem quem eu sou." },
      { quem: "Homem Rico", texto: "Quem não sabe quem é, pequeno, devia começar pelo que tinha. E você... escuta: " + pista },
      { quem: "Fantasminha", texto: "Guardei. Você fala das coisas como se elas lembrassem da gente." },
      { quem: "Homem Rico", texto: "E lembram. Objeto caro não esquece o dono. Vai, pequeno — e quando voltar, volta olhando o brilho da capa. Ele ensina." },
    ],
    reacao: "Conheci o Homem Rico hoje, no meio da Rua: só a sombra de um homem de capa inteira atrás dele, com veludo dourado por dentro e um charuto na mão, todo orgulhoso. Ele fala de fortuna e de como as coisas guardam quem as teve — e no meio da vaidade, soltou uma coisa de mim. Guardei.",
  },
  {
    // O Malandro (Rafa, 24/12/2026 — criado a pedido dela, com a
    // roupa definida por ela): mora no Cais. Só a sombra de um
    // homem de blusa listrada branca e vermelha e chapéu de aba
    // reta branco com listra horizontal vermelha. Conversa mole,
    // esperto, vive de ginga e de saber das coisas sem contar
    // como sabe.
    key: "malandro",
    nome: "O Malandro",
    obrigatorio: false,
    sceneId: "cais",
    spot: "perto das caixas do píer, encostado de lado",
    x: 86,
    y: 118,
    descricao: "Só a sombra de um homem de blusa listrada branca e vermelha e chapéu de aba reta branco, com uma listra horizontal vermelha, encostado nas caixas do Cais. Conversa mole e esperta: sabe das coisas sem nunca contar como ficou sabendo.",
    descanso: "Continuou encostado nas caixas do píer, chapéu na sombra, olhando a água preta que nem quem espera a maré trazer novidade.",
    chegada: "Perto das caixas do Cais tem só a sombra de um homem de blusa listrada branca e vermelha, com um chapéu branco de aba reta. Ele me mediu com um sorriso de canto.",
    dialogo: (pista) => [
      { quem: "O Malandro", texto: "E aí, novato. Perdidinho no píer, hein? Relaxa, que aqui todo mundo chega sem saber de onde veio." },
      { quem: "Fantasminha", texto: "Eu não sei nem quem eu sou. Você sabe alguma coisa de mim?" },
      { quem: "O Malandro", texto: "Eu? Eu não sei de nada. Só ouço o cais falando. E o cais, outro dia, falou assim: " + pista },
      { quem: "Fantasminha", texto: "O cais falou isso de mim? Como você ouve uma coisa dessas?" },
      { quem: "O Malandro", texto: "Segredo de malandro, novato. Guarda o que ouviu e volta outro dia — píer bom é píer que conversa duas vezes." },
    ],
    reacao: "Conheci O Malandro hoje, no Cais: só a sombra de um homem de blusa listrada e chapéu branco de listra vermelha, encostado nas caixas. Conversa mole que só — diz que não sabe de nada, mas soltou uma coisa de mim que nem quem ouviu do próprio cais. Guardei, desconfiado e contente.",
  },
  {
    // O Pirata (Rafa, 24/12/2026 — criado a pedido dela, com o
    // tapa-olho definido por ela): mora no Cais. Só a sombra de um
    // homem de tapa-olho, perto do barco amarrado. Bruto de maré,
    // fala de mar, de barco e de coisa perdida na água — e do que
    // a água devolve.
    key: "pirata",
    nome: "O Pirata",
    obrigatorio: false,
    sceneId: "cais",
    spot: "perto do barco amarrado, olhando a água preta",
    x: 232,
    y: 128,
    descricao: "Só a sombra de um homem de tapa-olho, perto do barco amarrado do Cais. Bruto de maré: fala do mar, do barco e das coisas que a água leva — e das poucas que ela devolve.",
    descanso: "Continuou perto do barco amarrado, olhando a água preta com o olho bom, que nem quem espera a maré confessar alguma coisa.",
    chegada: "Perto do barco do Cais tem só a sombra de um homem de tapa-olho. Ele olhou pra mim com o olho bom e grunhiu, que nem quem decide se vale a conversa.",
    dialogo: (pista) => [
      { quem: "O Pirata", texto: "Arrr. Olho bom eu tenho um só, e ele tá te vendo, fantasminha. O que te traz ao meu barco?" },
      { quem: "Fantasminha", texto: "Eu não tenho barco. Nem nome, ainda. Você já me viu antes, por aqui?" },
      { quem: "O Pirata", texto: "Vi coisa demais nessa água, pra guardar tudo. Mas disso eu lembro: " + pista },
      { quem: "Fantasminha", texto: "Guardei. Você perdeu o olho no mar?" },
      { quem: "O Pirata", texto: "O mar cobra, pequeno. Cobra olho, cobra barco, cobra gente. De você ele já cobrou o que tinha pra cobrar. Vai, antes que a maré mude." },
    ],
    reacao: "Conheci O Pirata hoje, no Cais: só a sombra de um homem de tapa-olho, perto do barco amarrado. Bruto, falou do mar que cobra tudo — e no meio da braveza, lembrou uma coisa de mim. Guardei e saí antes da maré mudar.",
  },
  {
    // A Malandra (Rafa, 24/12/2026 — criada a pedido dela, com a
    // roupa definida por ela): mora no Cais. Só a sombra de uma
    // mulher de saia vermelha e camiseta branca. Pose da Rafa
    // (25/12/2026): de pé, mãos na cintura, bem pertinho do
    // Malandro e espelhando a pose dele, virada pra ele.
    // Rápida de língua, debochada com carinho, sabe de todo
    // mundo do píer — e um pouco de quem passa.
    key: "malandra",
    nome: "A Malandra",
    obrigatorio: false,
    sceneId: "cais",
    spot: "de pé, mãos na cintura, bem do lado do Malandro, virada pra ele",
    x: 114,
    y: 120,
    descricao: "Só a sombra de uma mulher de saia vermelha e camiseta branca, de pé no Cais, de mãos na cintura, bem do lado do Malandro e virada pra ele. Rápida de língua, debochada com carinho: sabe de todo mundo do píer, e um pouco de quem só passa por ele.",
    descanso: "Continuou de pé do lado do Malandro, mãos na cintura, olhando o píer inteiro, que nem quem é dona da vista.",
    chegada: "De pé no Cais, bem do lado do Malandro e virada pra ele, tem só a sombra de uma mulher de saia vermelha e camiseta branca, de mãos na cintura. Ela riu quando me viu chegando, que nem quem já sabia.",
    dialogo: (pista) => [
      { quem: "A Malandra", texto: "Olha só quem o vento trouxe pro meu píer. Novo, perdido e com cara de quem tem pergunta. Acertei?" },
      { quem: "Fantasminha", texto: "Acertou. Eu não sei quem eu sou. Você sabe de mim, por acaso?" },
      { quem: "A Malandra", texto: "Eu sei de todo mundo que pisa aqui, fofo. De você, por exemplo, corre por aí que: " + pista },
      { quem: "Fantasminha", texto: "Corre por aí? Quem anda falando de mim?" },
      { quem: "A Malandra", texto: "O píer inteiro, fofo. Guarda o que eu te dei e volta — malandra boa é a que sempre tem mais uma pra contar." },
    ],
    reacao: "Conheci A Malandra hoje, no Cais: só a sombra de uma mulher de saia vermelha, de pé e de mãos na cintura bem do lado do Malandro, rápida de língua. Ela riu de mim com carinho e soltou uma coisa minha que, segundo ela, corre pelo píer inteiro. Guardei, meio encabulado.",
  },
  {
    // Pantera Preta (Rafa, 24/12/2026 — criada a pedido dela, do
    // backlog para o jogo, com a aparência definida por ela): mora
    // na Floresta, NA FRENTE da cena, bem no caminho de quem
    // entra. Uma pantera preta de olhos amarelos marcantes. Fala
    // pouco, baixo e fundo — cada palavra dela pesa, e os olhos
    // não desviam nunca.
    key: "pantera",
    nome: "Pantera Preta",
    obrigatorio: false,
    sceneId: "floresta",
    spot: "na frente da clareira, bem no caminho de quem entra na Floresta",
    x: 150,
    y: 186,
    descricao: "Uma pantera preta de olhos amarelos marcantes, deitada na frente da clareira da Floresta, bem no caminho de quem entra. Não desvia os olhos de ninguém. Fala pouco, baixo e fundo — e cada palavra pesa.",
    descanso: "Continuou deitada na frente da clareira, olhos amarelos abertos na sombra, vigiando a entrada da Floresta.",
    chegada: "Logo na frente da Floresta, bem no caminho, tem uma pantera preta deitada. Os olhos amarelos dela me acharam antes de eu ver ela inteira. Travei um pouco.",
    dialogo: (pista) => [
      { quem: "Pantera Preta", texto: "Para. Eu te vi antes de você me ver. É sempre assim." },
      { quem: "Fantasminha", texto: "Eu... só tô passando. Você mora aqui na frente? Sabe alguma coisa de mim?" },
      { quem: "Pantera Preta", texto: "Sei o que a floresta guarda. E ela guarda isto de você: " + pista },
      { quem: "Fantasminha", texto: "Guardou. Você fala pouco, né?" },
      { quem: "Pantera Preta", texto: "Palavra demais espanta a caça e a verdade. Vai. Meus olhos vão com você um pedaço." },
    ],
    reacao: "Conheci a Pantera Preta hoje, logo na frente da Floresta: uma pantera de olhos amarelos que me viu antes de eu ver ela. Ela falou pouco, baixo e fundo — e o pouco que falou era uma coisa de mim, guardada pela floresta. Guardei, com os olhos dela me seguindo um pedaço do caminho.",
  },
];
export const npcDef = (key: string): NpcDef =>
  NPC_DEFS.find((n) => n.key === key) ?? (NPC_DEFS[0] as NpcDef);

// "Sobre" de cada familiar (perfil na aba Familiares): quem é e o jeito
// dele num texto só, curto, sem repetir a mesma descrição duas vezes.
// A voz de retorno vem logo abaixo: quem volta outro dia lembra da
// conversa anterior, da última dica que deu e do que ele já descobriu —
// nada de fingir que é a primeira vez.
export const NPC_SOBRE: Record<NpcKey, string> = {
  fogo: "Um gato preto idoso, sábio e acolhedor. Fala devagar, que nem quem já viu muita noite no cemitério.",
  maria: "Uma coruja preta, sábia e calorosa. Chama o Fantasminha de “meu bem”, que nem um abraço quente.",
  dama: "Só a sombra de uma mulher, encostada na árvore do cemitério. Ela causa medo e impõe respeito: o Fantasminha, em qualquer versão, jamais teria coragem de sequer respirar errado perto dela. Solta a dica junto de uma patada — e Fantasminha escuta tremendo, de longe, falando baixo.",
  pedra: "Uma estátua preta, antiga e paciente, morando na clareira da Floresta. Fala pouco e devagar — cada palavra pesa que nem pedra boa.",
  sapo: "Um sapo preto bem-humorado, com bolinhas brancas pelo corpo e olho preto, morando no canto superior esquerdo da Caverna de Cristais. Coaxa a dica com cara de quem sabe um segredo.",
  navy: "Guardiã da Caverna de Cristais: uma fada de sombra preta com vagalumes girando ao redor. Barrou a primeira entrada, brava, com uma conta — depois que deu certo, virou energética, carismática e sorridente com Fantasminha, e a entrada ficou livre para sempre.",
  calmo: "Só a sombra de um homem meditando no canto esquerdo da caverna, de olhos fechados. Fala pouco, em sentenças pequenas e serenas — e aparece para conversar com frequência menor que os outros familiares. Se o Fantasminha for barulhento, ele pede silêncio.",
  mestre: "Só a sombra de um homem de chapéu, sentado na poltrona preta da sala, rindo baixo como quem sabe mais do que diz. Divertido, de piada com tempero e humor ácido: acolhedor e sombrio ao mesmo tempo, querido — mas não só do bem. Ele ensina em vez de pedir que o escutem, numa fala antiga, quase arcaica, cheia de “lhe” — “escuta, que eu vou LHE ensinar” —, e a lição sempre vem embrulhada numa provocação, com metade deixada no ar de propósito.",
  bode: "Um bode escuro, de olho amarelo. Astuto, curto e grosso, com cara de quem pode atacar a qualquer momento.",
  senhora: "Só a sombra de uma senhora de véu, corcunda, de olhos fechados e um sorriso. Completamente maluca — exceto num lapso de segundo, quando solta um comentário lúcido.",
  crianca: "Só a sombra de uma criança brincando com conchinhas. Quieta e discreta: sempre solta a mesma frase, do mesmo jeito.",
  feiticeiro: "Só a sombra de um homem de chapéu pontudo e cajado, na margem de cima do rio. Ele odeia o Fantasminha: toda vez que interagem, ameaça Fantasminha gratuitamente por cima da água — e nunca dá dica nenhuma. O rio é a divisão, e ainda bem.",
  arvore: "Uma figueira velha e bonita no centro da Floresta, plantada à meia-noite pelo Mestre, numa madrugada qualquer. É protetora e fala pouco: a sombra dela esquenta, e os avisos dela sobre amizade são para Fantasminha não se iludir achando que todo mundo quer ajudar — principalmente quem ameaça, provoca ou só aparece querendo alguma coisa.",
  galo: "O Sr. Galo, assustado, morando juntinho da Sra. Galinha no canto superior esquerdo da Floresta, antes das árvores. Quando Fantasminha interage, só faz pó pó — e é isso. Dica, nenhuma.",
  galinha: "A Sra. Galinha, assustada, morando juntinha do Sr. Galo no canto superior esquerdo da Floresta, antes das árvores. Quando Fantasminha interage, se esconde atrás dele e só faz pó pó — e é isso. Dica, nenhuma.",
  lua: "Só a sombra de uma mulher de coroa de lua, de um lado da rua, de olhos fechados, curtindo o tempo ali com o Sol do outro lado. Calma e serena: fala de um jeito poético e acolhedor.",
  sol: "Só a sombra de um homem de coroa de sol, do outro lado da rua, de olhos fechados, curtindo o tempo ali com a Lua. Explosivo, bruto e direto: fala alto, curto e sem rodeio.",
  morcego: "Um morcego preto pendurado na árvore de frutinhas do canto direito da margem do rio, sempre comendo frutinha. Fala pouco — mas sempre com muita sabedoria.",
  trapinha: "Só a sombra de uma mulher bem bonita, de cabelo comprido ondulado, olhos azul-céu e saia rodada de trapos e remendos, no Salão Grande. Ar sombrio e muito divertida com quem ela gosta; quem ela não gosta, ela trata mal — e ri depois das falas ácidas. Raramente, ela mesma brinca que não tem língua de trapo.",
  lume: "Só a sombra de um homem de calça e bota, com uma chama na mão, no Salão Grande. Sádico e brincalhão, lembra O Mestre: ama o fogo, gosta de cozinhar e de fazer maldade por baixo dos panos com quem merece punição.",
  rico: "Só a sombra de um homem de capa inteira atrás dele, cobrindo ele todo por trás — por dentro, veludo dourado — e charuto na mão, no meio da Rua. Vaidoso, mede o mundo pelo brilho: fala de fortuna e de como as coisas caras guardam quem as teve.",
  malandro: "Só a sombra de um homem de blusa listrada branca e vermelha e chapéu de aba reta branco com listra horizontal vermelha, encostado nas caixas do Cais. Conversa mole e esperta: sabe das coisas sem nunca contar como ficou sabendo.",
  pirata: "Só a sombra de um homem de tapa-olho, perto do barco amarrado do Cais. Bruto de maré: fala do mar, do barco e das coisas que a água leva — e das poucas que ela devolve.",
  malandra: "Só a sombra de uma mulher de saia vermelha e camiseta branca, de pé no Cais, de mãos na cintura, bem do lado do Malandro e virada pra ele. Rápida de língua, debochada com carinho: sabe de todo mundo do píer, e um pouco de quem só passa por ele.",
  pantera: "Uma pantera preta de olhos amarelos marcantes, deitada na frente da clareira da Floresta, bem no caminho de quem entra. Não desvia os olhos de ninguém. Fala pouco, baixo e fundo — e cada palavra pesa.",
};
const NPC_RETORNO: Record<NpcKey, { chegada: string; abertura: string; fecho: string; reacao: string }> = {
  fogo: {
    chegada: "O Fogo acordou nos degraus do Cruzeiro e abriu um olho pra mim, que nem quem já me conhece.",
    abertura: "Mrr... voltou, novo. Da última vez eu te falei uma coisa — guardou direito?",
    fecho: "Isso. Agora deixa o velho dormir mais um pouco. Outro dia a gente conversa de novo.",
    reacao: "O Fogo acordou hoje e lembrou da nossa conversa passada. Me contou mais uma coisa de mim, seguindo o fio. Guardei, pra juntar com as outras dicas.",
  },
  maria: {
    chegada: "A Alma abriu os olhos lá na cruz do Cruzeiro. Ela olha pra mim que nem abraço quente, igual da outra vez.",
    abertura: "Oi de novo, meu bem. Lembra do que eu te contei da última vez? Guardei você no coração aqui em cima.",
    fecho: "Vai, meu bem. Eu fico aqui na cruz — outro dia te conto mais um pedaço.",
    reacao: "A Alma falou comigo de novo, lembrou de mim e do que tinha me contado, e me contou mais uma coisa. Abraço quente em forma de coruja.",
  },
  dama: {
    chegada: "A Dama tá na árvore. Eu já travei daqui de longe. Respira baixo. Baixo. Não respira errado perto dela.",
    abertura: "Você de novo. Para aí mesmo, onde você tá. E respira baixo.",
    fecho: "Vai. Sem barulho. E sem encostar na minha árvore.",
    reacao: "A Dama falou comigo de novo. Lembrei de respirar baixo, de ficar longe, de não falar demais — e mesmo assim tremi inteiro. Ela soltou outra coisa de mim junto da patada de sempre. Guardei tudo e saí quietinho, aliviado.",
  },
  pedra: {
    chegada: "O Seu Pedro Preto abriu os olhos de novo. Pedra paciente, ele lembra de mim.",
    abertura: "Hmm. Você voltou. Pedra lembra de tudo, novo — inclusive do que te contei.",
    fecho: "Guarda. Outro dia eu abro os olhos de novo, se a pedra deixar.",
    reacao: "O Seu Pedro Preto abriu os olhos de novo, lembrou do que tinha me contado e me contou outra coisa. Devagar, que nem pedra boa.",
  },
  sapo: {
    chegada: "O Zé Névoa coaxou no canto superior esquerdo da caverna, bolinhas brancas e olho preto.",
    abertura: "Coax!",
    fecho: "Coax, coax.",
    reacao: "Fui ver o Zé Névoa de novo. Só coaxo, que nem sempre. Dica nenhuma — mas o coaxo dele me faz companhia.",
  },
  navy: {
    chegada: "A Navy acenou pra mim da boca da caverna, toda sorridente, vagalumes girando. Ela lembra de mim!",
    abertura: "Especial! Você voltou! Os vagalumes fizeram até uma volta extra de alegria, viu? Lembra do que eu te contei da última vez?",
    fecho: "Vai, vai brilhar! Outro dia eu te conto mais uma — pode vir sempre que quiser, tá?",
    reacao: "A Navy me recebeu toda sorridente de novo, com os vagalumes girando em volta dela, e me contou outra coisa de mim no meio da alegria. Guardei.",
  },
  calmo: {
    chegada: "Seu Quitério tá no canto dele, meditando. Ele abriu um olho quando eu cheguei.",
    abertura: "Voltou.",
    fecho: "Respira.",
    reacao: "Seu Quitério falou pouco de novo e me contou outra coisa de mim, sereno que só. Fiquei quieto do lado dele um tempo.",
  },
  mestre: {
    chegada: "O Mestre riu baixo da poltrona preta quando eu entrei na sala. Ele sempre sabe que sou eu, mesmo sem olhar.",
    abertura: "Ora, ora. Voltou, meu caro. Senta. Da última vez ensinei-lhe uma coisa entre uma piada e outra — guardou-a direitinho, ou a memória de morto já lha levou e eu vou ter de cobrar com juros de risada?",
    fecho: "Isso. Vá viver, que eu fico-lhe aqui na poltrona, entre uma risada baixa e um pensamento sombrio. A sala torna-se mais interessante quando por ela passa... e eu, meu caro, aprecio coisas interessantes. Não se acostume com o elogio.",
    reacao: "O Mestre falou comigo de novo hoje: lembrou da conversa passada palavra por palavra, me provocou rindo baixo e soltou outra coisa de mim embrulhada numa lição com virada no fim. Ele me acolhe de um jeito meio sombrio, que nem quem protege sem confessar. Eu gosto dele. Acho. Guardei o que ouvi.",
  },
  bode: {
    chegada: "O Bode me olhou do lado da fogueira, sem piscar. Ele lembra de mim. Isso não me tranquiliza.",
    abertura: "Você de novo.",
    fecho: "Some.",
    reacao: "O Bode falou comigo de novo: cumprimento curto, comentário sobre mim e aquele olhar de quem pode atacar. Guardei e saí de fino, que nem da outra vez.",
  },
  senhora: {
    chegada: "A Senhora tá balbuciando no banco de novo, falando com as velas. Ela sabe que eu cheguei, eu sinto.",
    abertura: "A colher da vela voltou, o sino mastiga devagar, devagar...",
    fecho: "Papel molhado, papel molhado... a terça-feira tá com fome de novo.",
    reacao: "A Senhora balbuciou um monte de coisa sem sentido, aí olhou pra mim e soltou outro comentário lúcido — outra coisa sobre mim. Depois voltou pro mundo dela. Guardei, arrepiado de novo.",
  },
  crianca: {
    chegada: "A Criança tá no chão da capela de novo, brincando com as conchinhas, quieta que nem sempre.",
    abertura: CRIANCA_PISTA,
    fecho: "",
    reacao: "A Criança falou a mesma frase de novo, do mesmo jeito, sem levantar a cabeça das conchinhas. É sempre a mesma. E sempre mexe comigo.",
  },
  feiticeiro: {
    chegada: "O Feiticeiro levantou a cabeça do outro lado do rio e me encarou. Ele lembra de mim — e continua me odiando, pelo visto.",
    abertura: "Você de novo. O rio não te afogou ainda, que pena.",
    fecho: "Some. E não volta. Volta nunca, ouviu?",
    reacao: "O Feiticeiro me ameaçou de novo hoje, por cima da água, de graça que nem sempre. Dica nenhuma — ele nunca dá. Saí da margem quieto, sem nada, só com o coração pulando.",
  },
  arvore: {
    chegada: "A Árvore Bendita tá no centro da Floresta, copa larga. Entrei embaixo e esquentou de repente, que nem da outra vez. Morno bom.",
    abertura: "Voltou. Senta aqui embaixo, que a sombra esquenta. Tenho outro aviso pra você.",
    fecho: "Vai com cuidado. Minha sombra continua aqui quando você precisar.",
    reacao: "Voltei embaixo da Árvore Bendita e esquentou de repente de novo. Ela me deu outro aviso sobre amizade: nem todo mundo que aparece quer ajudar de verdade. Guardei e fiquei um tempo no morno dela.",
  },
  galo: {
    chegada: "O Sr. Galo me viu chegando no canto da Floresta e já arrepiou tudo, encostando na Sra. Galinha.",
    abertura: "Pó pó!",
    fecho: "Pó!",
    reacao: "Voltei no canto da Floresta e o Sr. Galo só fez pó pó de novo, assustado que nem sempre. Dica nenhuma. Saí de fininho, sem mágoa.",
  },
  galinha: {
    chegada: "A Sra. Galinha me viu e já foi se esconder atrás do Sr. Galo, juntinha dele no canto da Floresta.",
    abertura: "Pó pó!",
    fecho: "Pó!",
    reacao: "Voltei no canto da Floresta e a Sra. Galinha se escondeu atrás do Sr. Galo, só fazendo pó pó. Dica nenhuma. Deixei os dois quietinhos.",
  },
  lua: {
    chegada: "A Lua tá do lado dela da rua, serena, olhando para o Sol. Ela me viu e sorriu devagar, que nem noite boa.",
    abertura: "Voltou, pequeno. A noite guarda quem volta.",
    fecho: "Vai em paz. Eu fico aqui, olhando ele — e cuidando de você de longe.",
    reacao: "A Lua falou comigo de novo, calma e serena, do lado dela da rua. Me contou outra coisa de mim de um jeito poético e acolhedor. Guardei, com o peito quieto.",
  },
  sol: {
    chegada: "O Sol me viu do outro lado da rua e já cruzou os braços. Ele continua olhando pra Lua — e pra mim, de rabo de olho.",
    abertura: "Você de novo. Fala logo o que você quer.",
    fecho: "Pronto. Some. E não atravessa a rua falando de mim pra ela.",
    reacao: "O Sol gritou comigo de novo, bruto e direto, e soltou outra coisa de mim que nem quem joga pedra. Guardei tremendo um pouco — mas guardei.",
  },
  morcego: {
    chegada: "O Morcego tá pendurado na árvore de frutinhas, comendo que nem sempre. Ele me olhou mastigando, sem parar de comer.",
    abertura: "Hm. Você.",
    fecho: "Pronto. Deixa eu comer.",
    reacao: "O Morcego falou pouco de novo, entre uma frutinha e outra — e o que ele falou veio sábio que só. Guardei e deixei ele comer em paz.",
  },
  trapinha: {
    chegada: "A Farrapa me viu no Salão Grande e abriu um sorriso torto. Ela lembra que gostou de mim — ainda bem.",
    abertura: "Olha quem voltou! {tratamento}, meu favorito do salão. Senta aí, vai. Hahaha!",
    fecho: "Vai, vai viver, {tratamento}. E volta, viu? Quem eu gosto, eu quero por perto. Hahaha!",
    reacao: "A Farrapa me recebeu rindo no Salão Grande, lembrou de mim e me contou outra coisa de mim no meio da brincadeira, rindo depois de cada fala ácida. Com quem ela gosta, ela é divertida que só. Guardei.",
  },
  lume: {
    chegada: "O Seu Brasa tá perto das velas do Salão Grande, girando a chama na mão. Ele sorriu pra mim que nem quem já pensou uma maldade nova.",
    abertura: "Voltou pro fogo, foi? Sabia que você ia voltar. Todo mundo volta.",
    fecho: "Vai. E cuidado com quem merece punição por aí — eu cuido disso por baixo dos panos.",
    reacao: "O Seu Brasa brincou comigo de novo perto das velas, sádico e sorrindo, e soltou outra coisa de mim. Guardei — de longe da chama, por via das dúvidas.",
  },
  rico: {
    chegada: "O Homem Rico tava no meio da Rua quando me viu — a capa dourada brilhando atrás dele inteiro e o charuto aceso na mão.",
    abertura: "Voltou, pequeno. Reparou? A capa continua impecável, inteira atrás de mim. Quem tem, guarda. Quem guarda, lembra.",
    fecho: "Vai. E olha o brilho da capa no caminho — ele lembra de quem já passou por ele.",
    reacao: "O Homem Rico me mostrou a capa dourada inteira atrás dele de novo, charuto na mão, todo orgulhoso, e no meio da conversa de fortuna soltou outra coisa de mim. Guardei.",
  },
  malandro: {
    chegada: "O Malandro continua encostado nas caixas do píer, chapéu na sombra. Ele sorriu de canto quando me viu, que nem quem já sabia.",
    abertura: "E aí, novato. Voltou pro píer, né? Eu avisei que píer bom conversa duas vezes.",
    fecho: "Guarda o que ouviu, hein. E volta — o cais sempre tem mais um cochicho.",
    reacao: "O Malandro conversou comigo de novo no Cais, conversa mole que só, e soltou outra coisa de mim que ele jura que ouviu do próprio cais. Guardei.",
  },
  pirata: {
    chegada: "O Pirata tá perto do barco, olhando a água preta. Ele me viu com o olho bom e grunhiu de reconhecimento.",
    abertura: "Arrr. Voltou, fantasminha. A maré te trouxe de volta, foi?",
    fecho: "Vai, pequeno. E agradece que de você o mar já cobrou tudo que tinha pra cobrar.",
    reacao: "O Pirata falou comigo de novo perto do barco: bruto, de poucas palavras, e lembrou outra coisa de mim no meio das histórias de maré. Guardei.",
  },
  malandra: {
    chegada: "A Malandra tá de pé do lado do Malandro, de mãos na cintura, virada pra ele. Ela riu quando me viu, que nem da outra vez.",
    abertura: "Olha ele de novo! Eu falei que você voltava, fofo. Píer meu ninguém visita uma vez só.",
    fecho: "Guarda essa e volta, fofo. Malandra boa sempre tem mais uma guardada.",
    reacao: "A Malandra me recebeu rindo, de mãos na cintura do lado do Malandro, e soltou outra coisa de mim, rápida de língua que nem sempre. Guardei, meio encabulado de novo.",
  },
  pantera: {
    chegada: "A Pantera Preta continua deitada na frente da clareira. Os olhos amarelos dela me acharam de longe, que nem da outra vez.",
    abertura: "Você de novo. Meus olhos guardaram o seu cheiro.",
    fecho: "Vai. Eu continuo aqui, vendo quem entra e quem sai.",
    reacao: "A Pantera Preta falou comigo de novo, pouco e fundo, sem desviar os olhos amarelos. Soltou outra coisa de mim que a floresta guardava. Guardei, com ela me vendo sair.",
  },
};

/**
 * A verdade única desta vida: os 8 campos de "Quem ele era (quando
 * viveu)". REGRA BASE (Rafa, 23/12/2026): uma dica nunca desmente nem
 * anula outra, e a resposta que ele conclui tem que ter coerência com
 * todas as dicas que recebeu. Por isso a verdade nasce UMA vez por vida
 * e fica gravada em ghost_state.verdade_json (ensureVerdadeDaVida):
 * ela não é mais derivada do bornAt a cada leitura, porque o relógio
 * dele é deslocado na pausa offline, ao pular o sono e na mudança de
 * escala do dia — e a resposta não pode mudar no meio da run e
 * desmentir dica já dada. Cada Nova alma gera uma verdade nova.
 * Os campos já nascem combinando entre si (menor de idade é estudante
 * e ama família; quem morreu velho não tem avó esperando em casa).
 * O gênero continua sendo a certeza que ele constrói por dentro.
 */
export type VerdadeDaVida = Record<PerguntaKey, string> & {
  corFavorita: string;
  pais: string;
  animalFavorito: string;
  // Lembrança que cada objeto carrega (Rafa, 23/12/2026): definida
  // antes de a run começar, junto da verdade inicial, aleatória e
  // coerente com ela — casa, trabalho/escola, quem ele amava, sonho.
  // Nunca entrega o dado pronto: é fio sensorial, que nem as dicas.
  lembrancasObjetos: Record<string, string>;
  // Função de cada objeto nesta vida (Rafa, 23/12/2026): todo objeto
  // ou ajuda a criar uma história nova no Livro do Fantasma, ou faz
  // ele lembrar de si mesmo, ou gera um pensamento. Se o objeto tem
  // relação com quem ele foi no RNG desta run, ele assume o papel de
  // lembrança; se não tem, a função é sorteada entre pensamento e
  // história. A sineta de ouro da capela e o Colar de contas são
  // sempre lembrança. Nasce com a verdade da run e não muda nela.
  funcoesObjetos: Record<string, FuncaoObjeto>;
};

export type FuncaoObjeto = "lembranca" | "pensamento" | "historia";

export const FUNCAO_OBJETO_LABEL: Record<FuncaoObjeto, string> = {
  lembranca: "Lembrar de si mesmo",
  pensamento: "Gerar pensamento",
  historia: "Ajudar a criar história no Livro",
};

/** Fios de lembrança coerentes com a verdade, sem entregar o dado. */
function fiosDeLembranca(
  v: Omit<VerdadeDaVida, "lembrancasObjetos" | "funcoesObjetos">,
): string[] {
  const casa = v.ondeMorava.includes("apartamento")
    ? "uma janela alta com o céu mudando de cor no fim da tarde"
    : v.ondeMorava.includes("quintal")
      ? "um quintal com sombra boa e fruta caindo sem pressa"
      : v.ondeMorava.includes("rua onde")
        ? "uma rua onde bom-dia tinha nome e sobrenome"
        : "chuva batendo em telha quente, num canto que era só dele";
  const oficio = v.profissao.startsWith("Estudante")
    ? "um caderno com desenho escondido na margem e a mochila pesando no ombro"
    : v.profissao.includes("Padeiro")
      ? "madrugada com cheiro de pão quente e farinha na manga"
      : v.profissao.includes("Ferreiro")
        ? "faísca, ferro quente e o barulho certo da martelada"
        : v.profissao.includes("Jardineiro")
          ? "terra debaixo da unha e um parque quieto acordando"
          : v.profissao.includes("Bibliotecário")
            ? "prateleira em ordem e o silêncio bom de biblioteca de bairro"
            : v.profissao.includes("Professor")
              ? "criança rindo no meio da música, desafinando feliz"
              : "desenho nascendo na página, personagem ganhando nome";
  const amor = v.quemAmava.includes("avó")
    ? "chá quente e alguém ouvindo todas as histórias dele sem pressa"
    : v.quemAmava.includes("mãe")
      ? "uma caixa onde os desenhos dele eram guardados que nem tesouro"
      : v.quemAmava.includes("apelido")
        ? "uma risada fácil chamando ele por um apelido que só ela usava"
        : "conversa até tarde na calçada, sem vontade de ir embora";
  const sonho = v.sonho.includes("livro")
    ? "um livro com as histórias dele, esperando na prateleira de alguém"
    : v.sonho.includes("casinha")
      ? "uma casinha com jardim e um gato dormindo no sol"
      : v.sonho.includes("mar")
        ? "o mar pela primeira vez, sem pressa nenhuma"
        : "criança inventando história com os olhos brilhando";
  return [casa, oficio, amor, sonho];
}

function gerarLembrancasObjetos(
  v: Omit<VerdadeDaVida, "lembrancasObjetos" | "funcoesObjetos">,
  seedBase: number,
): Record<string, string> {
  const fios = fiosDeLembranca(v);
  const seed = Math.abs(Math.floor(seedBase / 1000));
  const lembrancas: Record<string, string> = {};
  const kinds = [...OBJECT_CATALOG_KINDS, "mantinha"];
  kinds.forEach((kind, i) => {
    const fio = fios[(seed + i * 7919) % fios.length] as string;
    const moldes = [
      `Segurando isso, veio uma lembrança sem pedir licença: ${fio}. Ele não sabe explicar, mas o peito reconheceu.`,
      `Isso aqui fez o peito dele apertar de um jeito bom: lembrou de ${fio}.`,
      `Ao pegar, uma imagem antiga atravessou a cabeça dele: ${fio}. Guardou junto do objeto.`,
    ];
    lembrancas[kind] = moldes[(seed + i * 104729) % moldes.length] as string;
  });
  return lembrancas;
}

/** A lembrança que este objeto carrega nesta run. */
export function lembrancaDoObjeto(state: StateRow, kind: string): string {
  const verdade = verdadeDaVida(state);
  return (
    verdade.lembrancasObjetos[kind] ??
    gerarLembrancasObjetos(verdade, state.bornAt)[kind] ??
    "Segurando isso, veio uma lembrança antiga, sem nome ainda."
  );
}

// Relação de cada objeto com quem ele foi (Rafa, 23/12/2026): os
// trechos abaixo são procurados na verdade única da run (profissão,
// onde morava, quem amava, sonho, como morreu, cor favorita, país e
// animal favorito). Achou relação, o objeto vira lembrança nesta
// vida; não achou, a função sorteia entre pensamento e história.
const RELACAO_OBJETO: Record<string, string[]> = {
  mantinha: ["casinha", "avó", "mãe", "gato"],
  bolsa: ["estudante", "bibliotecário", "ilustrador"],
  chavezinha: ["casinha", "apartamento", "rua onde"],
  cristalzinho: ["dourada", "mar"],
  pedrinha: ["apelido", "amor de juventude", "cor de rosa", "vermelho"],
  engrenagem: ["ferreiro", "matemática", "ciências"],
  peninha: ["coruja", "preto", "gato"],
  cogumelinho: ["jardineiro", "quintal"],
  botao: ["mãe", "avó"],
  xicara: ["avó", "padeiro", "telha quente"],
  "molho-de-chaves": ["bibliotecário", "casinha", "apartamento"],
  "caldeirao-de-ferro": ["padeiro", "ferreiro"],
  "prato-de-barro": ["padeiro", "avó", "quintal"],
  "copo-de-barro": ["padeiro", "avó", "quintal"],
  "sineta-de-prata": ["professor de música", "música"],
  "moeda-antiga": ["ferreiro", "bibliotecário", "73 anos", "86 anos"],
  "botao-de-casaco": ["mãe", "avó"],
  "flor-roxa-seca": ["jardineiro", "jardim", "quintal"],
  "foto-borrada": ["avó", "mãe", "apelido", "amor de juventude", "ilustrador"],
  "livro-de-receitas": ["padeiro", "avó", "livro"],
  "agulha-e-linha-roxa": ["mãe", "avó"],
  concha: ["mar", "cabo verde", "moçambique", "angola", "portugal"],
  "vela-vermelha-curta": ["vermelho"],
  "bilhete-queimado": ["livro", "bibliotecário", "ilustrador", "português"],
  "garrafa-de-areia-roxa": ["mar"],
  "mapa-desenhado": ["ilustrador", "mar", "geografia"],
  "concha-fossilizada": ["mar", "ciências", "bibliotecário"],
  "galho-torto": ["jardineiro", "quintal", "bode"],
  "fruta-roxa": ["jardineiro", "quintal", "amoreira", "padeiro"],
  "taca-de-vinho-cheia": ["amor de juventude", "professor de música", "58 anos", "73 anos", "86 anos"],
  "lenco-de-renda": ["avó", "mãe", "apelido"],
  "chave-dourada": ["dourada", "casinha com jardim", "bibliotecário"],
  "espelho-pequeno": ["ilustrador", "branca"],
  "leque-vermelho": ["vermelho", "professor de música"],
  "guarda-chuva-preto": ["chuva", "preto"],
  turibulo: [],
  "pedra-de-rio": ["mar", "jardineiro"],
  "corda-enrolada": ["ferreiro", "jardineiro", "mar"],
  "bussola-quebrada": ["mar", "geografia", "portugal", "angola", "moçambique", "cabo verde"],
  "rede-de-dormir": ["casinha com jardim", "quintal", "gato"],
};

/** O objeto tem relação com quem ele foi nesta run? */
export function objetoTemRelacaoComVerdade(
  kind: string,
  v: Omit<VerdadeDaVida, "lembrancasObjetos" | "funcoesObjetos">,
): boolean {
  // Sineta de ouro da capela e Colar de contas: sempre lembrança,
  // em qualquer run (Rafa, 23/12/2026). É o único atributo da sineta.
  if (kind === "sininho" || kind === "colar-de-contas") return true;
  const trechos = RELACAO_OBJETO[kind] ?? [];
  if (trechos.length === 0) return false;
  const texto = [
    v.idade, v.profissao, v.ondeMorava, v.quemAmava, v.sonho, v.morte,
    v.corFavorita, v.pais, v.animalFavorito,
  ].join(" · ").toLowerCase();
  return trechos.some((trecho) => texto.includes(trecho));
}

function gerarFuncoesObjetos(
  v: Omit<VerdadeDaVida, "lembrancasObjetos" | "funcoesObjetos">,
  seedBase: number,
  existentes: Record<string, FuncaoObjeto> = {},
): Record<string, FuncaoObjeto> {
  const seed = Math.abs(Math.floor(seedBase / 1000));
  const funcoes: Record<string, FuncaoObjeto> = { ...existentes };
  const kinds = [...OBJECT_CATALOG_KINDS, "mantinha"];
  kinds.forEach((kind, i) => {
    if (kind === "sininho" || kind === "colar-de-contas") {
      funcoes[kind] = "lembranca";
      return;
    }
    if (funcoes[kind]) return;
    if (objetoTemRelacaoComVerdade(kind, v)) {
      funcoes[kind] = "lembranca";
      return;
    }
    // Sem relação com o RNG: sorteio entre pensamento e história,
    // semeado pelo nascimento e gravado na verdade da run — a mesma
    // função vale a vida inteira, sem trocar no meio do caminho.
    let hash = seed + i * 2654435761;
    for (const ch of kind) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    funcoes[kind] = hash % 2 === 0 ? "pensamento" : "historia";
  });
  return funcoes;
}

/** A função deste objeto nesta vida. */
export function funcaoDoObjeto(state: StateRow, kind: string): FuncaoObjeto {
  if (kind === "sininho" || kind === "colar-de-contas") return "lembranca";
  const verdade = verdadeDaVida(state);
  return (
    verdade.funcoesObjetos[kind] ??
    gerarFuncoesObjetos(verdade, state.bornAt)[kind] ??
    "pensamento"
  );
}

/**
 * Cor favorita (Rafa, 23/12/2026): obrigatoriamente uma das cores das
 * rosas do jardim da Praça — vermelho, preto, amarelo, dourada, branca
 * e cor de rosa. Nasce com a verdade única da run e ele descobre
 * olhando o jardim, falando: "Rosas [cor] são o meu buquê de rosas!".
 * Não entra nos 8 campos do final nem na barra "Se conhecendo".
 */
export const CORES_ROSAS: Array<{ nome: string; plural: string }> = [
  { nome: "vermelho", plural: "vermelhas" },
  { nome: "preto", plural: "pretas" },
  { nome: "amarelo", plural: "amarelas" },
  { nome: "dourada", plural: "douradas" },
  { nome: "branca", plural: "brancas" },
  { nome: "cor de rosa", plural: "cor-de-rosa" },
];

export function fraseBuque(corNome: string): string {
  const cor = CORES_ROSAS.find((c) => c.nome === corNome) ?? CORES_ROSAS[0]!;
  return `Rosas ${cor.plural} são o meu buquê de rosas!`;
}

function corFavoritaDerivada(seedBase: number): string {
  const seed = Math.abs(Math.floor(seedBase / 1000));
  return CORES_ROSAS[(seed + 11 * 7919) % CORES_ROSAS.length]!.nome;
}

/**
 * País em que viveu e Animal favorito (backlog da Rafa, 23/12/2026):
 * campos extras da Identidade, abaixo dos 8, no mesmo desenho da Cor
 * favorita — nascem com a verdade única da run, ele descobre vivendo e
 * NÃO entram no final nem na barra "Se conhecendo" (o Bento já
 * transcendeu sem eles; campo novo não desfaz transcendência).
 * O animal favorito é sempre um animal NPC do jogo: o gato do Fogo, a
 * coruja da Alma, o Bode e o sapo do Zé Névoa. País combina com o
 * resto da verdade (nome, profissão e onde morava em português).
 */
export const PAISES: Array<{ nome: string; onde: string }> = [
  { nome: "Brasil", onde: "no Brasil" },
  { nome: "Portugal", onde: "em Portugal" },
  { nome: "Angola", onde: "em Angola" },
  { nome: "Moçambique", onde: "em Moçambique" },
  { nome: "Cabo Verde", onde: "em Cabo Verde" },
];

// Lembrança concreta de cada país (Rafa, 23/12/2026): o país não
// encaixa de dica de onde morava, que não fala de país nenhum. Ele
// lembra da comida e da moeda de onde vivia, e aí encontra.
const LEMBRANCA_PAIS: Record<string, { comida: string; moeda: string }> = {
  Brasil: { comida: "pão de queijo saindo do forno", moeda: "o real" },
  Portugal: { comida: "pastel de nata ainda morno", moeda: "o euro" },
  Angola: { comida: "funge com muamba", moeda: "o kwanza" },
  "Moçambique": { comida: "matapa com arroz", moeda: "o metical" },
  "Cabo Verde": { comida: "cachupa fervendo na panela", moeda: "o escudo" },
};
export function lembrancaDoPais(pais: string): { comida: string; moeda: string } {
  return LEMBRANCA_PAIS[pais] ?? (LEMBRANCA_PAIS.Brasil as { comida: string; moeda: string });
}

// Cada animal favorito é um animal NPC do jogo — e ele só descobre que
// é o favorito DEPOIS de conhecer esse animal de verdade (encontro
// registrado), nunca antes (Rafa, 23/12/2026: descobriu "sapo" sem
// nunca ter conhecido o Zé Névoa — isso não pode acontecer).
export const ANIMAIS_NPC: Array<{
  animal: string; npcKey: string; nomeNpc: string; frase: string;
}> = [
  {
    animal: "gato", npcKey: "fogo", nomeNpc: "o Fogo",
    frase: "Gato. Meu animal favorito é gato, tenho quase certeza. Perto do Fogo eu fico quieto por dentro, que nem sempre fiquei perto de gato.",
  },
  {
    animal: "coruja", npcKey: "maria", nomeNpc: "a Alma",
    frase: "Coruja. Meu animal favorito é coruja. O olhar da Alma, de quem sabe segredo, sempre me acalmou — e eu já conhecia esse olhar de antes.",
  },
  {
    animal: "bode", npcKey: "bode", nomeNpc: "o Bode",
    frase: "Bode. Meu animal favorito é bode, pode rir. Depois de conhecer o Bode eu entendi: bicho que não abaixa a cabeça eu respeito demais.",
  },
  {
    animal: "sapo", npcKey: "sapo", nomeNpc: "o Zé Névoa",
    frase: "Sapo. Meu animal favorito é sapo. O coaxo do Zé Névoa me fez lembrar: aquele coaxo de noite sempre me fez companhia.",
  },
];

function paisDerivado(seedBase: number): string {
  const seed = Math.abs(Math.floor(seedBase / 1000));
  // Brasil pesa mais: é onde a maioria das runs viveu.
  const lista = ["Brasil", "Brasil", "Brasil", ...PAISES.slice(1).map((p) => p.nome)];
  return lista[(seed + 13 * 7919) % lista.length]!;
}

function animalFavoritoDerivado(seedBase: number): string {
  const seed = Math.abs(Math.floor(seedBase / 1000));
  return ANIMAIS_NPC[(seed + 17 * 7919) % ANIMAIS_NPC.length]!.animal;
}

export const PERGUNTA_KEYS: PerguntaKey[] = [
  "nome", "idade", "profissao", "ondeMorava",
  "quemAmava", "sonho", "anoMorte", "morte",
];

function gerarVerdadeDaVida(seedBase: number, nomeConhecido: string | null): VerdadeDaVida {
  const seed = Math.abs(Math.floor(seedBase / 1000));
  const pickSeed = <T,>(arr: readonly T[], salt: number): T =>
    arr[(seed + salt * 7919) % arr.length] as T;
  const idade = pickSeed(
    ["24 anos", "27 anos", "31 anos", "19 anos", "42 anos", "58 anos", "73 anos", "86 anos", "12 anos", "15 anos", "9 anos"],
    2,
  );
  const idadeAnos = Number.parseInt(idade, 10);
  const menorDeIdade = idadeAnos < 18;
  // REGRA DA ROLAGEM (Rafa, 23/12/2026): a vida dele pode não ter sido
  // feliz — pode ter gostado muito do que fazia, gostado pouco, sido
  // bom naquilo sem gostar, ou nem bom nem feliz. E a morte pode ser
  // QUALQUER uma (Rafa, 24/12/2026: sem tipo proibido — a lista abaixo
  // é o repertório atual, não um limite). O sentimento é sorteado
  // separado da profissão, para qualquer profissão poder vir com
  // qualquer vida.
  const sentimentoTrabalho = pickSeed(
    [
      "era muito bom no que fazia e gostava muito — era feliz naquela vida",
      "era bom no que fazia e era feliz",
      "era bom no que fazia, mas nem sempre era feliz",
      "era muito bom no que fazia, mas não gostava muito — fazia porque precisava",
      "era bom no que fazia, mas não gostava muito do que fazia",
      "não era muito bom no que fazia e não era feliz naquela vida",
    ],
    14,
  );
  const ondeMorava = pickSeed(
    [
      "Numa casinha de telha quente, numa rua quieta",
      "Num apartamento pequeno com janela para o céu do fim da tarde",
      "Numa casinha com quintal, perto de uma amoreira",
      "Numa rua onde todo mundo se conhecia pelo nome",
    ],
    5,
  );
  const morte = pickSeed(
    [
      "Morreu dormindo, quieto, numa noite de chuva em telha quente — sem dor e sem medo.",
      "Morreu de repente, no meio de uma risada, com carinho por perto — foi rápido e sem sofrimento.",
      "Morreu descansando depois de um dia bom, com cheiro de chuva na janela — em paz.",
      // Acidentes.
      "Morreu num acidente bobo em casa, escorregando no tapete depois do banho — foi de repente, sem tempo de medo.",
      "Morreu caindo da escada de casa, carregando uma caixa de histórias — um acidente, de repente.",
      // Trágicas.
      "Morreu de uma doença que foi tirando as forças aos poucos, com carinho por perto — foi triste, mas ninguém soltou a mão dele.",
      ...(idadeAnos >= 19
        ? ["Morreu num acidente na estrada, voltando para casa no fim da tarde — foi de repente e deixou saudade grande."]
        : []),
      // Cômicas.
      "Morreu engasgando de tanto rir de uma piada ruim no almoço — a última risada foi de verdade.",
      `Morreu escorregando numa casca de banana ${ondeMorava.includes("quintal") ? "no quintal" : "na cozinha"}, de um jeito tão bobo que até quem chorava ria lembrando.`,
    ],
    3,
  );
  const materia = pickSeed(
    ["Matemática", "Português", "Ciências", "História", "Geografia", "Artes", "Educação Física", "Inglês"],
    9,
  );
  const base = {
    nome: nomeConhecido ?? pickSeed(NOMES_POSSIVEIS, 1),
    idade,
    // Menor de 18: profissão é sempre Estudante, com desempenho, gosto por
    // estudar e a matéria favorita (parte da verdade única; o nome entra
    // na frase quando for descoberto — ver valorCampo).
    profissao: menorDeIdade
      ? pickSeed(
          [
            `Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era ${materia}.`,
            `Estudante — era bom na escola, mas não gostava muito de estudar. A matéria favorita dele era ${materia}.`,
            `Estudante — não era muito bom na escola, mas gostava de estudar. A matéria favorita dele era ${materia}.`,
            `Estudante — não era muito bom na escola e não gostava de estudar. A matéria favorita dele era ${materia}.`,
          ],
          4,
        )
      : `${pickSeed(
          [
            "Ilustrador de livros infantis",
            "Professor de música para crianças",
            "Jardineiro de um parque quieto",
            "Bibliotecário de bairro",
            "Padeiro de madrugada",
            "Ferreiro",
          ],
          4,
        )} — ${sentimentoTrabalho}`,
    ondeMorava,
    // Quem ele amava combina com a idade em que morreu: criança ama
    // família; velho não tem avó nem mãe esperando — tem a pessoa do
    // apelido ou o amor de juventude guardado na memória.
    quemAmava: pickSeed(
      menorDeIdade
        ? [
            "A avó, que fazia chá e ouvia todas as histórias dele",
            "A mãe, que guardava os desenhos dele numa caixa",
          ]
        : idadeAnos >= 58
          ? [
              "Uma pessoa de risada fácil, que o chamava por um apelido só dela",
              "Um amor de juventude, de conversa até tarde na calçada",
            ]
          : [
              "A avó, que fazia chá e ouvia todas as histórias dele",
              "Uma pessoa de risada fácil, que o chamava por um apelido só dela",
              "A mãe, que guardava os desenhos dele numa caixa",
              "Um amor de juventude, de conversa até tarde na calçada",
            ],
      6,
    ),
    sonho: pickSeed(
      [
        "Publicar um livro com as histórias que inventava",
        "Ter uma casinha com jardim e um gato dormindo no sol",
        "Viajar para ver o mar pela primeira vez, sem pressa",
        "Ensinar crianças a inventar histórias que nem ele",
      ],
      7,
    ),
    anoMorte: pickSeed(["2024", "2025", "2023", "2026"], 8),
    morte,
    corFavorita: corFavoritaDerivada(seedBase),
    pais: paisDerivado(seedBase),
    animalFavorito: animalFavoritoDerivado(seedBase),
  };
  return {
    ...base,
    lembrancasObjetos: gerarLembrancasObjetos(base, seedBase),
    funcoesObjetos: gerarFuncoesObjetos(base, seedBase),
  };
}

function parseVerdadeJson(json: string | null): VerdadeDaVida | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const verdade = {} as VerdadeDaVida;
    for (const key of PERGUNTA_KEYS) {
      const valor = parsed[key];
      if (typeof valor !== "string" || !valor.trim()) return null;
      verdade[key] = valor;
    }
    // Verdade gravada antes da cor favorita existir: fica vazia aqui e
    // quem lê completa com a cor derivada desta vida (sem mudar depois).
    const cor = parsed.corFavorita;
    verdade.corFavorita =
      typeof cor === "string" && CORES_ROSAS.some((c) => c.nome === cor) ? cor : "";
    const pais = parsed.pais;
    verdade.pais =
      typeof pais === "string" && PAISES.some((p) => p.nome === pais) ? pais : "";
    const animal = parsed.animalFavorito;
    verdade.animalFavorito =
      typeof animal === "string" && ANIMAIS_NPC.some((a) => a.animal === animal)
        ? animal
        : "";
    const lembrancas = parsed.lembrancasObjetos;
    verdade.lembrancasObjetos =
      lembrancas && typeof lembrancas === "object"
        ? Object.fromEntries(
            Object.entries(lembrancas as Record<string, unknown>).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            ),
          )
        : {};
    const funcoes = parsed.funcoesObjetos;
    verdade.funcoesObjetos =
      funcoes && typeof funcoes === "object"
        ? Object.fromEntries(
            Object.entries(funcoes as Record<string, unknown>).filter(
              (entry): entry is [string, FuncaoObjeto] =>
                entry[1] === "lembranca" ||
                entry[1] === "pensamento" ||
                entry[1] === "historia",
            ),
          )
        : {};
    return verdade;
  } catch {
    return null;
  }
}

/** Campos já descobertos por ele: a verdade nunca pode desmentir um. */
function aplicarDescobertos(state: StateRow, verdade: VerdadeDaVida): VerdadeDaVida {
  if (state.nome) verdade.nome = state.nome;
  if (state.idadeDescoberta) verdade.idade = state.idadeDescoberta;
  if (state.profissaoDescoberta) verdade.profissao = state.profissaoDescoberta;
  if (state.ondeMoravaDescoberto) verdade.ondeMorava = state.ondeMoravaDescoberto;
  if (state.quemAmavaDescoberto) verdade.quemAmava = state.quemAmavaDescoberto;
  if (state.sonhoDescoberto) verdade.sonho = state.sonhoDescoberto;
  if (state.anoMorteDescoberto) verdade.anoMorte = state.anoMorteDescoberto;
  if (state.morteDescoberta) verdade.morte = state.morteDescoberta;
  return verdade;
}

export function verdadeDaVida(state: StateRow): VerdadeDaVida {
  const gravada = parseVerdadeJson(state.verdadeJson);
  if (gravada) {
    if (!gravada.corFavorita) gravada.corFavorita = corFavoritaDerivada(state.bornAt);
    if (!gravada.pais) gravada.pais = paisDerivado(state.bornAt);
    if (!gravada.animalFavorito) {
      gravada.animalFavorito = animalFavoritoDerivado(state.bornAt);
    }
    return aplicarDescobertos(state, gravada);
  }
  // Vida anterior à regra base ainda não fixada (ensureVerdadeDaVida
  // roda na abertura, antes de qualquer dica nova): deriva do ponto
  // atual só como rascunho, já respeitando o que ele descobriu.
  return aplicarDescobertos(state, gerarVerdadeDaVida(state.bornAt, state.nome));
}

/**
 * Fixa a verdade única desta vida na primeira abertura (e numa vida
 * nova, ao nascer): gera uma vez, respeita os campos já descobertos e
 * as lembranças já registradas, grava em verdade_json e nunca mais
 * muda — relógio deslocado, sono pulado e escala nova do dia não
 * mexem na resposta que as dicas apontam.
 */
export async function ensureVerdadeDaVida(
  ctx: Ctx,
  state: StateRow,
): Promise<VerdadeDaVida> {
  const gravada = parseVerdadeJson(state.verdadeJson);
  const kindsObjetos = [...OBJECT_CATALOG_KINDS, "mantinha"];
  if (
    gravada &&
    gravada.corFavorita &&
    gravada.pais &&
    gravada.animalFavorito &&
    kindsObjetos.every((kind) => gravada.lembrancasObjetos[kind]) &&
    kindsObjetos.every((kind) => gravada.funcoesObjetos[kind]) &&
    gravada.funcoesObjetos.sininho === "lembranca" &&
    gravada.funcoesObjetos["colar-de-contas"] === "lembranca"
  ) {
    return aplicarDescobertos(state, gravada);
  }
  const db = ctx.db<typeof schema>();
  if (gravada) {
    // Só faltam campos extras (verdade anterior a eles, ou objeto novo
    // no catálogo): completa uma vez, grava e nunca mais muda nesta
    // run. O que já estava gravado fica como estava.
    if (!gravada.corFavorita) gravada.corFavorita = corFavoritaDerivada(state.bornAt);
    if (!gravada.pais) gravada.pais = paisDerivado(state.bornAt);
    if (!gravada.animalFavorito) {
      gravada.animalFavorito = animalFavoritoDerivado(state.bornAt);
    }
    const lembrancasGeradas = gerarLembrancasObjetos(gravada, state.bornAt);
    for (const kind of kindsObjetos) {
      if (!gravada.lembrancasObjetos[kind] && lembrancasGeradas[kind]) {
        gravada.lembrancasObjetos[kind] = lembrancasGeradas[kind];
      }
    }
    gravada.funcoesObjetos = gerarFuncoesObjetos(
      gravada,
      state.bornAt,
      gravada.funcoesObjetos,
    );
    state.verdadeJson = JSON.stringify(gravada);
    await db.update(schema.ghostState)
      .set({ verdadeJson: state.verdadeJson })
      .where(eq(schema.ghostState.id, 1));
    return aplicarDescobertos(state, gravada);
  }
  // Único contra as últimas 20 runs (Rafa, 23/12/2026): no máximo
  // 1 característica compartilhada com qualquer uma delas — os 8
  // campos mais cor favorita, país e animal favorito. Sorteia de
  // novo até caber; campo já descoberto nunca muda por isso.
  const arquivadas = await db.select().from(schema.ghostLivesArchive)
    .orderBy(desc(schema.ghostLivesArchive.id)).limit(20);
  const verdadesAnteriores = arquivadas
    .map((a) => parseVerdadeJson(a.verdadeJson))
    .filter((v): v is VerdadeDaVida => v != null);
  const caracteristicas = (v: VerdadeDaVida) => [
    v.nome, v.idade, v.profissao, v.ondeMorava, v.quemAmava, v.sonho,
    v.anoMorte, v.morte, v.corFavorita, v.pais, v.animalFavorito,
  ];
  const compartilhadas = (v: VerdadeDaVida) =>
    verdadesAnteriores.reduce((max, anterior) => {
      const iguais = caracteristicas(v).filter(
        (c, i) => c && c === caracteristicas(anterior)[i],
      ).length;
      return Math.max(max, iguais);
    }, 0);
  let melhor = gerarVerdadeDaVida(state.bornAt, state.nome);
  let melhorScore = compartilhadas(aplicarDescobertos(state, { ...melhor }));
  for (let tentativa = 1; tentativa <= 400 && melhorScore > 1; tentativa++) {
    const candidata = gerarVerdadeDaVida(
      state.bornAt + tentativa * 7919 * 1000,
      state.nome,
    );
    const score = compartilhadas(aplicarDescobertos(state, { ...candidata }));
    if (score < melhorScore) {
      melhor = candidata;
      melhorScore = score;
    }
  }
  const verdade = aplicarDescobertos(state, melhor);
  const idadeAnos = Number.parseInt(verdade.idade, 10);
  // Campo ainda não descoberto se ajusta ao que já é certeza, para a
  // verdade inteira combinar consigo mesma e com as dicas recebidas.
  if (!state.profissaoDescoberta) {
    if (idadeAnos < 18 && !verdade.profissao.startsWith("Estudante")) {
      verdade.profissao =
        "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Português.";
    } else if (idadeAnos >= 18 && verdade.profissao.startsWith("Estudante")) {
      verdade.profissao =
        "Jardineiro de um parque quieto — era muito bom no que fazia e era feliz";
    }
  }
  if (!state.quemAmavaDescoberto) {
    if (idadeAnos < 18 && /amor de juventude|apelido só dela/.test(verdade.quemAmava)) {
      verdade.quemAmava = "A avó, que fazia chá e ouvia todas as histórias dele";
    } else if (idadeAnos >= 58 && /^(A avó|A mãe)/.test(verdade.quemAmava)) {
      verdade.quemAmava =
        "Uma pessoa de risada fácil, que o chamava por um apelido só dela";
    }
  }
  // Lembrança já registrada também é dica: se ele já lembrou do cheiro
  // de chuva em telha quente (fragmento ou história-lembrança), onde
  // ele morava e como morreu têm que combinar com essa lembrança.
  const [fragmentos, memorias] = await Promise.all([
    db.select().from(schema.fragments),
    db.select().from(schema.ghostStories)
      .where(eq(schema.ghostStories.kind, "memoria")),
  ]);
  const lembrouTelha = [...fragmentos.map((f) => f.text), ...memorias.map((m) => m.body)]
    .some((texto) => texto.toLowerCase().includes("telha quente"));
  if (lembrouTelha && !state.ondeMoravaDescoberto && verdade.ondeMorava.includes("apartamento")) {
    verdade.ondeMorava = "Numa casinha de telha quente, numa rua quieta";
  }
  if (
    !lembrouTelha &&
    !state.morteDescoberta &&
    verdade.ondeMorava.includes("apartamento") &&
    verdade.morte.includes("telha quente")
  ) {
    verdade.morte =
      "Morreu descansando depois de um dia bom, com cheiro de chuva na janela — em paz.";
  }
  state.verdadeJson = JSON.stringify(verdade);
  await db.update(schema.ghostState)
    .set({ verdadeJson: state.verdadeJson })
    .where(eq(schema.ghostState.id, 1));
  return verdade;
}

/**
 * Nome construído por ele na conversa: só vira verdade se não desmentir
 * as dicas de nome que ele já recebeu. Se já ouviu dica de nome, o nome
 * que ele conclui tem que ser o da verdade única; se ainda não ouviu
 * nenhuma, o nome que ele constrói passa a ser a verdade da run.
 */
export async function nomeCombinaComDicas(
  ctx: Ctx,
  state: StateRow,
  nome: string,
): Promise<boolean> {
  if (state.nome) return state.nome === nome;
  const verdade = await ensureVerdadeDaVida(ctx, state);
  if (nome === verdade.nome) return true;
  const db = ctx.db<typeof schema>();
  const dicasDeNome = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.pergunta, "nome"));
  return dicasDeNome.length === 0;
}

export async function registrarNomeConstruido(
  ctx: Ctx,
  state: StateRow,
  nome: string,
): Promise<boolean> {
  if (!(await nomeCombinaComDicas(ctx, state, nome))) return false;
  const verdade = verdadeDaVida(state);
  verdade.nome = nome;
  state.nome = nome;
  state.verdadeJson = JSON.stringify(verdade);
  const db = ctx.db<typeof schema>();
  await db.update(schema.ghostState)
    .set({ nome, verdadeJson: state.verdadeJson })
    .where(eq(schema.ghostState.id, 1));
  return true;
}

// Valor descoberto de cada campo (null = ainda descobrindo).
export function valorCampo(state: StateRow, key: PerguntaKey): string | null {
  switch (key) {
    case "nome": return state.nome;
    case "idade": return state.idadeDescoberta;
    case "profissao":
      return state.profissaoDescoberta
        ? state.profissaoDescoberta.replace(
            "A matéria favorita dele era",
            `A matéria favorita ${doNome(state)} era`,
          )
        : state.profissaoDescoberta;
    case "ondeMorava": return state.ondeMoravaDescoberto;
    case "quemAmava":
      return state.quemAmavaDescoberto
        ? registroComNome(state.quemAmavaDescoberto, state.nome, state.genero)
        : state.quemAmavaDescoberto;
    case "sonho":
      return state.sonhoDescoberto
        ? registroComNome(state.sonhoDescoberto, state.nome, state.genero)
        : state.sonhoDescoberto;
    case "anoMorte": return state.anoMorteDescoberto;
    case "morte":
      return state.morteDescoberta
        ? registroComNome(state.morteDescoberta, state.nome, state.genero)
        : state.morteDescoberta;
  }
}

// ---------------------------------------------------------------------------
// Resumo de uma alma (aba Fantasminhas, Rafa 23/12/2026): parecido com o
// resumo da transcendência, montado só dos 8 dados de "Quem ele era
// (quando viveu)". História encerrada na metade conta só o que foi
// descoberto — nada de listar o que faltou — e termina com ele indo
// dormir e continuando a dormir, nas palavras da Rafa.
// ---------------------------------------------------------------------------

export type DesfechoVida = "vivendo" | "transcendeu" | "encerrada" | "desmaiou";

export function camposDaVida(
  state: StateRow,
): Record<PerguntaKey, string | null> {
  return {
    nome: valorCampo(state, "nome"),
    idade: valorCampo(state, "idade"),
    profissao: valorCampo(state, "profissao"),
    ondeMorava: valorCampo(state, "ondeMorava"),
    quemAmava: valorCampo(state, "quemAmava"),
    sonho: valorCampo(state, "sonho"),
    anoMorte: valorCampo(state, "anoMorte"),
    morte: valorCampo(state, "morte"),
  };
}

export function resumoDaVida(args: {
  nome: string | null;
  genero: Genero | null;
  guardiaoTitulo: GuardianTitle | null;
  campos: Record<string, string | null>;
  desfecho: DesfechoVida;
  aguardandoAdjetivos?: boolean;
}): string {
  const feminino = args.genero === "feminino";
  const quem = args.nome ?? "Fantasminha";
  const artigo = feminino ? "a" : "o";
  const minuscula = (valor: string) =>
    valor.charAt(0).toLocaleLowerCase("pt-BR") + valor.slice(1);
  const maiuscula = (valor: string) =>
    valor.charAt(0).toLocaleUpperCase("pt-BR") + valor.slice(1);
  if (args.aguardandoAdjetivos) {
    return "Acordou agora e ainda está esperando os 3 adjetivos para começar a viver.";
  }
  const descobertos =
    PERGUNTA_KEYS.filter((key) => args.campos[key] != null).length +
    ["corFavorita", "pais", "animalFavorito"].filter(
      (key) => args.campos[key] != null,
    ).length;
  const frases: string[] = [];
  if (descobertos === 0) {
    frases.push(
      `Ainda não tinha descoberto nenhum dado de quem ${quem} era quando viveu.`,
    );
  } else {
    const abertura = [args.campos.idade, args.campos.profissao ? minuscula(args.campos.profissao) : null]
      .filter((parte): parte is string => parte != null);
    if (args.nome || abertura.length > 0) {
      frases.push(`${quem}${abertura.length ? `, ${abertura.join(", ")}` : ""}.`);
    }
    const clausulas = [
      args.campos.ondeMorava ? `morava ${minuscula(args.campos.ondeMorava)}` : null,
      args.campos.quemAmava
        ? `quem ${quem} mais amava era ${minuscula(args.campos.quemAmava)}`
        : null,
      args.campos.sonho ? `sonhava ${minuscula(args.campos.sonho)}` : null,
    ].filter((clausula): clausula is string => clausula != null);
    if (clausulas.length > 0) {
      const ultima = clausulas[clausulas.length - 1] ?? "";
      const texto =
        clausulas.length === 1
          ? ultima
          : `${clausulas.slice(0, -1).join(", ")} e ${ultima}`;
      frases.push(`${maiuscula(texto)}.`);
    }
    if (args.campos.anoMorte) frases.push(`Partiu em ${args.campos.anoMorte}.`);
    if (args.campos.morte) {
      frases.push(args.campos.morte.endsWith(".") ? args.campos.morte : `${args.campos.morte}.`);
    }
  }
  if (args.desfecho === "transcendeu") {
    frases.push(
      `Depois de descobrir tudo isso ${feminino ? "sozinha" : "sozinho"}, ${quem} agradeceu ${
        args.guardiaoTitulo === "guardiao" ? "ao Guardião" : "à Guardiã"
      }, entrou na covinha ${doNome({ nome: args.nome, genero: args.genero })}, ao lado da cova da vizinha, e descansou em paz.`,
    );
  } else if (args.desfecho === "desmaiou") {
    frases.push(
      `Mas um dia, todas as necessidades ${doNome({ nome: args.nome, genero: args.genero })} chegaram a 0% e ${quem} desmaiou por falta de cuidados ${
        args.guardiaoTitulo === "guardiao" ? "do Guardião" : "da Guardiã"
      }. E ${feminino ? "ela" : "ele"} não deve acordar tão cedo. Até o pós vida demanda atenção!`,
    );
  } else if (args.desfecho === "encerrada") {
    frases.push(
      `Mas um dia, ${artigo} ${quem} foi dormir, e continuou a dormir. E assim, permanece desde então...`,
    );
  } else if (descobertos === 11) {
    frases.push("Descobriu tudo sobre quem era e está transcendendo.");
  } else {
    frases.push(`Ainda está vivendo e descobrindo quem ${quem} era.`);
  }
  return frases.join(" ");
}

/**
 * Seu Quitério pede silêncio se o Fantasminha tiver um dos adjetivos
 * barulhentos da lista da Rafa (acelerado, barulhento, estabanado,
 * baderneiro, gritão — vale a forma feminina também). Fala pouco, voz
 * calma, sentenças pequenas, sereno — na primeira conversa e no retorno.
 */
export function fantasmaBarulhento(state: StateRow): boolean {
  const radicais = ["acelerad", "barulhent", "estabanad", "baderneir", "grit"];
  return adjetivosOf(state).some((adjetivo) => {
    const normalizado = adjetivo
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim();
    return radicais.some((radical) => normalizado.startsWith(radical));
  });
}

function dialogoQuiterio(
  pista: string,
  barulhento: boolean,
  retorno: boolean,
): Array<{ quem: string; texto: string }> {
  if (barulhento) {
    return [
      { quem: "Seu Quitério", texto: "Silêncio, por favor." },
      {
        quem: "Fantasminha",
        texto: retorno
          ? "Desculpa, desculpa. Baixo agora, prometo."
          : "Desculpa. Vou falar baixo, tá?",
      },
      { quem: "Seu Quitério", texto: retorno ? `Outra, então: ${pista}.` : `Escuta. ${pista}.` },
      { quem: "Fantasminha", texto: "Guardei. Obrigado." },
      { quem: "Seu Quitério", texto: "Respira." },
    ];
  }
  if (retorno) {
    return [
      { quem: "Seu Quitério", texto: "Voltou." },
      { quem: "Fantasminha", texto: "Voltei. Guardei a da outra vez, tá?" },
      { quem: "Seu Quitério", texto: `Então guarda esta: ${pista}.` },
      { quem: "Fantasminha", texto: "Guardei. Obrigado, Seu Quitério." },
      { quem: "Seu Quitério", texto: "Respira." },
    ];
  }
  return [
    { quem: "Seu Quitério", texto: "Senta." },
    { quem: "Fantasminha", texto: "Oi... posso ficar aqui um pouco?" },
    { quem: "Seu Quitério", texto: `Pode. Escuta: ${pista}.` },
    { quem: "Fantasminha", texto: "Guardei. Vou confirmar sozinho." },
    { quem: "Seu Quitério", texto: "Isso. Respira." },
  ];
}

/**
 * Interação especial do Fogo (Rafa, 23/12/2026): de vez em quando, num
 * encontro de retorno, o Fantasminha pergunta por que deram esse nome
 * para ele — no tom dele, com as palavras adaptadas aos adjetivos que
 * recebeu no começo da vida. A resposta do Fogo é a que a Rafa
 * escreveu, palavra por palavra. Acontece uma vez por vida (quem chama
 * confere o histórico de encontros antes de sortear): momento especial
 * não vira bordão repetido.
 */
export const FOGO_RESPOSTA_NOME =
  "Ah? Você esperava um gato laranja, né? Mas... Bom... No fim, o fogo, que tudo consome, deixa tudo preto. É o mais forte dos fogos. Assim como... Eu.";

function perguntaNomeDoFogo(state: StateRow): string {
  const base = "E por que te deram esse nome? Fogo... nem parece nome de gato!";
  const adjetivos = adjetivosOf(state);
  if (adjetivos.length === 0) return base;
  const adjetivo = pick(adjetivos)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
  const variantes: Array<{ radicais: string[]; pergunta: string }> = [
    { radicais: ["curios", "explor", "aventureir", "fuca", "observador"], pergunta: "Pera, deixa eu perguntar uma coisa que tá coçando minha cabeça: por que te deram esse nome? Fogo... nem parece nome de gato!" },
    { radicais: ["timid", "quiet", "reservad", "vergonhos", "silencios"], pergunta: "Posso perguntar uma coisa? É que... por que te deram esse nome? Fogo... nem parece nome de gato. Desculpa se for pergunta boba." },
    { radicais: ["brincalh", "alegr", "engrac", "divertid", "animad", "bagunceir", "palhaco"], pergunta: "Tá, pergunta séria — mentira, nem tão séria: por que te deram esse nome? Fogo... nem parece nome de gato!" },
    { radicais: ["criativ", "artista", "invent", "sonhador", "imaginativ", "escritor", "poeta"], pergunta: "Eu fico inventando história na cabeça, aí me bateu: por que te deram esse nome? Fogo... nem parece nome de gato, parece nome de personagem!" },
    { radicais: ["calm", "tranquil", "seren", "aconcheg", "carinhos", "amoros", "fofo", "macio"], pergunta: "Posso ficar aqui perto e perguntar uma coisa? Por que te deram esse nome? Fogo... nem parece nome de gato." },
    { radicais: ["motiv", "determin", "teimos", "persist", "focado"], pergunta: "Hoje eu não saio daqui sem perguntar: por que te deram esse nome? Fogo... nem parece nome de gato!" },
    { radicais: ["melancolic", "triste", "saudos", "nostalgic"], pergunta: "Fiquei pensando nos nomes que a gente carrega... por que te deram esse nome? Fogo... nem parece nome de gato." },
    { radicais: ["acelerad", "barulhent", "estabanad", "baderneir", "gritao"], pergunta: "Fogo, Fogo, pera — por que te deram esse nome? Fogo... nem parece nome de gato!" },
    { radicais: ["corajos", "valente", "ousad", "destemid"], pergunta: "Vou perguntar direto, tá? Por que te deram esse nome? Fogo... nem parece nome de gato!" },
    { radicais: ["tecnolog", "nerd", "geek", "cientista"], pergunta: "Minha cabeça travou numa pergunta: por que te deram esse nome? Fogo... nem parece nome de gato!" },
    { radicais: ["gentil", "bondos", "cuidados", "protetor", "amigo"], pergunta: "Não quero ser chato, tá? Mas por que te deram esse nome? Fogo... nem parece nome de gato." },
    { radicais: ["pensativ", "reflexiv", "filosof", "estudioso", "organizado"], pergunta: "Fiquei pensando... por que te deram esse nome? Fogo... nem parece nome de gato." },
  ];
  return (
    variantes.find((v) => v.radicais.some((r) => adjetivo.startsWith(r)))?.pergunta ?? base
  );
}

/**
 * Retorno com A Dama (Rafa, 23/12/2026): ela causa medo e impõe
 * respeito em QUALQUER versão dele. Mesmo o Fantasminha rude, chato e
 * engraçado — ou corajoso, ou qualquer outra combinação — perto dela
 * congela, fala baixo, curto e com respeito: nada de piada, provocação,
 * desafio ou conversa fiada. Ele jamais teria coragem de sequer
 * respirar errado perto dela, e sai assim que ela manda.
 */
function dialogoDamaRetorno(
  pista: string,
  ultimaPista: string | null,
  descoberta: string | null,
): Array<{ quem: string; texto: string }> {
  const linhas: Array<{ quem: string; texto: string }> = [
    { quem: "A Dama", texto: "Você de novo. Para aí mesmo, onde você tá. E respira baixo." },
    {
      quem: "Fantasminha",
      texto: ultimaPista
        ? `S-sim, senhora. Baixo. Eu guardei a da outra vez, tá? Que ${ultimaPista}. Guardei direito.`
        : "S-sim, senhora. Baixo. Eu guardei tudo da outra vez, tá?",
    },
  ];
  if (descoberta) {
    linhas.push({
      quem: "Fantasminha",
      texto: `E... desculpa falar, senhora. Só pra contar: desde a última vez, ${descoberta}.`,
    });
    linhas.push({
      quem: "A Dama",
      texto: "Hmpf. Continua assim. Quieto e longe da minha árvore.",
    });
    linhas.push({ quem: "Fantasminha", texto: "Sim, senhora. Quieto e longe. Prometo." });
  }
  linhas.push({
    quem: "A Dama",
    texto: `Escuta a de hoje, uma vez só: ${pista} Guardou?`,
  });
  linhas.push({
    quem: "Fantasminha",
    texto: "Guardei, senhora. Obrigado. Posso ir agora?",
  });
  linhas.push({
    quem: "A Dama",
    texto: "Vai. Sem barulho. E sem encostar na minha árvore.",
  });
  return linhas;
}

function dialogoRetornoBase(
  def: NpcDef,
  pista: string,
  ultimaPista: string | null,
  descoberta: string | null,
  perguntaEspecialFogo: string | null = null,
): Array<{ quem: string; texto: string }> {
  // A Dama nunca entra no retorno genérico falante: perto dela ele
  // treme e fala baixo, em qualquer versão (ver dialogoDamaRetorno).
  if (def.key === "dama") return dialogoDamaRetorno(pista, ultimaPista, descoberta);
  // Familiares novos com voz própria também no retorno (Rafa,
  // 23/12/2026): nada de molde genérico para a Lua poética, o Sol
  // bruto, o Morcego de poucas palavras, a Farrapa divertida com
  // quem gosta e o Seu Brasa sádico e brincalhão. Galo e Galinha
  // nunca chegam aqui: coringas de "pó pó", sem dica nenhuma.
  // O Mestre também tem retorno próprio (Rafa, 23/12/2026): ele tinha
  // ficado no molde genérico — abertura fixa, "Vou lhe ensinar outra"
  // seco e até um elogio macio que não é dele — enquanto os familiares
  // novos ganhavam conversa elaborada. Ele volta a ser ele: piada com
  // tempero, humor ácido, acolhedor e sombrio ao mesmo tempo, lição
  // embrulhada em provocação, "lhe" natural e variado, metade no ar.
  // As falas giram entre variantes para nunca virar bordão repetido.
  if (def.key === "mestre") {
    const linhasMestre: Array<{ quem: string; texto: string }> = [
      {
        quem: "O Mestre",
        texto: pick([
          "Ora, ora. Voltou, meu caro. Senta. Da última vez ensinei-lhe uma coisa entre uma piada e outra — guardou-a direitinho, ou a memória de morto já lha levou e eu vou ter de cobrar com juros de risada?",
          "Senta, meu caro, senta. Ouvi-lhe o passo antes da porta — morto curioso faz um barulho muito particular. Da última vez deixei-lhe uma lição com metade no ar; a outra metade, guardou ou perdeu pelo cemitério?",
          "Olha quem a sala me traz de volta. Senta. Eu cá estava, na minha poltrona, a pensar coisas sombrias — e eis que o pensamento ganha perninhas e entra. Lembra do que lhe ensinei da última vez?",
          "Voltou. Sabia que voltava: aluno bom sempre volta, e aluno teimoso volta mais ainda. Senta, meu caro. Da última lição, o que lhe ficou na cabeça — a piada ou o remédio?",
        ]),
      },
      {
        quem: "Fantasminha",
        texto: ultimaPista
          ? "Guardei sim: " + ultimaPista + " Pensei nisso um monte, tá? Mesmo com você rindo de mim no meio."
          : "Guardei tudo, tá? Pensei um monte. Mesmo com você rindo de mim no meio.",
      },
      {
        quem: "O Mestre",
        texto: pick([
          "Rindo de si, nunca, meu caro. Rindo consigo — é bem diferente, e bem mais perigoso. Quem aprende a rir do próprio susto, aqui, dura. Anote essa, que é de graça.",
          "Eu rio porque a lição entra melhor com tempero. Sem piada, verdade de morto pesa demais e o aluno foge pela janela. Comigo, foge rindo — e volta.",
          "Ora, se eu não risse, quem lhe ensinava? A Dama? Boa sorte com isso. Eu sou o mal menor desta casa, meu caro, e olhe que de mal eu entendo.",
        ]),
      },
    ];
    if (descoberta) {
      linhasMestre.push({
        quem: "Fantasminha",
        texto: "E olha: desde a última vez, " + descoberta + ". Tô chegando lá, pedaço por pedaço.",
      });
      linhasMestre.push({
        quem: "O Mestre",
        texto: pick([
          "Ora, ora. O aluno anda juntando as peças sem eu precisar empurrar. Continue assim e um dia ainda lhe ensino a última lição — a de ir embora sem fazer drama. Não hoje. Hoje eu ainda me divirto consigo.",
          "Vê? Eu disse que metade eu deixava no ar de propósito. A outra metade era sua, e você foi buscar. Orgulho é palavra forte, meu caro... digamos que a poltrona aprovou.",
          "Crescendo, é? Cuidado: morto que se conhece demais fica insuportável de sábio. Brincadeira. Continue — eu fico-lhe aqui, a assistir de camarote.",
        ]),
      });
    }
    linhasMestre.push({
      quem: "O Mestre",
      texto:
        pick([
          "Escuta, que eu vou LHE ensinar outra — e esta vem com historinha: era uma vez um fantasminha que achava que fio era caminho. Não era. Fio, meu caro, e fio só vira caminho na mão de quem anda. O seu fio de hoje é este: ",
          "Pois bem, lição nova, sem repetir a antiga — que eu não repito lição nem piada. Preste atenção, que vou dizer uma vez só, com o sorriso que você nunca sabe se é carinho ou aviso: ",
          "Guardei-lhe uma coisa, meu caro, do jeito que se guarda faca boa: com cuidado e um certo prazer. Não é a resposta — resposta pronta estraga o aluno. É o fio: ",
          "Senta direito, que agora é a parte séria — bom, séria do meu jeito, que é rindo baixo. Vou lhe ensinar outra, e metade fica no ar, como sempre: ",
        ]) + pista,
    });
    linhasMestre.push({
      quem: "Fantasminha",
      texto: "Guardei. Vou confirmar sozinho, vivendo — que nem as outras. E... obrigado, tá? Mesmo com a metade no ar.",
    });
    linhasMestre.push({
      quem: "O Mestre",
      texto: pick([
        "Isso. Vá viver, que eu fico-lhe aqui na poltrona, entre uma risada baixa e um pensamento sombrio. A sala torna-se mais interessante quando por ela passa... e eu, meu caro, aprecio coisas interessantes. Não se acostume com o elogio.",
        "Vá, vá. Morto parado cria musgo, e musgo não aprende lição nenhuma. Eu fico-lhe aqui, a cuidar da sala — e de si, talvez. Não espalhe, que estraga a minha fama.",
        "Isso mesmo. Leve o fio, ande o caminho, volte quando lhe der saudade — ou quando a lição apertar, que é quase a mesma coisa. A poltrona estará aqui. Eu também. Infelizmente para os dois, eu também.",
        "Ora, agradeceu. Aluno educado é o meu ponto fraco, meu caro — não conte a ninguém. Vá viver um pouco; quando voltar, traga-me uma dúvida nova, que as velhas eu já decorei.",
      ]),
    });
    return linhasMestre;
  }
  if (def.key === "lua" || def.key === "sol" || def.key === "morcego" || def.key === "trapinha" || def.key === "lume") {
    const vozNova = NPC_RETORNO[def.key];
    const linhasNovas: Array<{ quem: string; texto: string }> = [
      { quem: def.nome, texto: vozNova.abertura },
    ];
    if (def.key === "lua") {
      linhasNovas.push({
        quem: "Fantasminha",
        texto: ultimaPista
          ? "Lembro do que a noite me contou da outra vez: " + ultimaPista + " Guardei direito."
          : "Lembro de tudo que você me falou, tá? Guardei direito.",
      });
      if (descoberta) {
        linhasNovas.push({ quem: "Fantasminha", texto: "E olha: desde a última vez, " + descoberta + ". Tô chegando lá." });
        linhasNovas.push({ quem: "A Lua", texto: "Eu sabia, pequeno. Quem anda devagar também chega." });
      }
      linhasNovas.push({ quem: "A Lua", texto: "A noite me contou mais uma coisa de você: " + pista });
      linhasNovas.push({ quem: "Fantasminha", texto: "Guardei. Obrigado por cuidar de mim de longe." });
    } else if (def.key === "sol") {
      linhasNovas.push({
        quem: "Fantasminha",
        texto: ultimaPista
          ? "Guardei a da outra vez, tá? Que " + ultimaPista + " Guardei direito, sem atravessar a rua."
          : "Guardei tudo da outra vez, tá? Sem atravessar a rua.",
      });
      if (descoberta) {
        linhasNovas.push({ quem: "Fantasminha", texto: "E... desde a última vez, " + descoberta + ". Só contando." });
        linhasNovas.push({ quem: "O Sol", texto: "Hmpf. Continue assim. Longe da minha rua, de preferência." });
      }
      linhasNovas.push({ quem: "O Sol", texto: "Escuta, uma vez só: " + pista + " Guardou?" });
      linhasNovas.push({ quem: "Fantasminha", texto: "Guardei! Já tô indo, já tô indo." });
    } else if (def.key === "morcego") {
      linhasNovas.push({
        quem: "Fantasminha",
        texto: ultimaPista
          ? "Guardei a da outra vez: " + ultimaPista + " Pensei muito nela, tá?"
          : "Guardei tudo da outra vez, tá? Pensei muito.",
      });
      if (descoberta) {
        linhasNovas.push({ quem: "Fantasminha", texto: "E olha: desde a última vez, " + descoberta + "." });
        linhasNovas.push({ quem: "Morcego", texto: "Hm. Bom. Come uma frutinha por isso. Mentalmente." });
      }
      linhasNovas.push({ quem: "Morcego", texto: "Lembrei de outra coisa sua. " + pista });
      linhasNovas.push({ quem: "Fantasminha", texto: "Guardei. Obrigado — pode voltar a comer." });
    } else if (def.key === "trapinha") {
      // "Língua de trapo" só raramente (Rafa, 23/12/2026): na maioria
      // dos retornos ela só ri depois da fala ácida, sem o bordão.
      linhasNovas[0] = {
        quem: "Farrapa",
        texto:
          Math.random() < 0.12
            ? "Voltou, {tratamento}. E eu continuo sem língua de trapo, viu? Hahaha! Senta aí."
            : pick([
                "Olha quem voltou! {tratamento}, meu favorito do salão. Senta aí, vai. Hahaha!",
                "Voltou pra Farrapa, foi, {tratamento}? Sabia. Quem eu gosto sempre volta — quem eu não gosto, nem ousa. Hahaha!",
                "{tratamento} de novo. Cuidado: gostar de você tá virando costume, e costume meu é perigoso. Hahaha!",
              ]),
      };
      linhasNovas.push({
        quem: "Fantasminha",
        texto: ultimaPista
          ? "Lembro do segredo da outra vez: " + ultimaPista + " Guardei direitinho."
          : "Lembro de tudo, tá? Guardei direitinho.",
      });
      if (descoberta) {
        linhasNovas.push({ quem: "Fantasminha", texto: "E olha só: desde a última vez, " + descoberta + "!" });
        linhasNovas.push({ quem: "Farrapa", texto: "Eu sabia! Quem eu gosto sempre se acha no fim. Quase sempre. Não estraga, viu? Hahaha!" });
      }
      linhasNovas.push({ quem: "Farrapa", texto: "Então toma mais um segredo, {tratamento}, só porque eu gosto de você — não acostuma: " + pista + " Hahaha!" });
      linhasNovas.push({ quem: "Fantasminha", texto: "Guardei! Obrigado por continuar gostando de mim." });
    } else {
      linhasNovas.push({
        quem: "Fantasminha",
        texto: ultimaPista
          ? "Guardei a da outra vez: " + ultimaPista + " Longe da chama, que nem você mandou. Quer dizer, você não mandou, mas eu fiquei."
          : "Guardei tudo da outra vez, tá? Longe da chama.",
      });
      if (descoberta) {
        linhasNovas.push({ quem: "Fantasminha", texto: "E olha: desde a última vez, " + descoberta + "." });
        linhasNovas.push({ quem: "Seu Brasa", texto: "Ora, ora. Crescendo, é? Cuidado: coisa que cresce, um dia cozinha melhor." });
      }
      linhasNovas.push({ quem: "Seu Brasa", texto: "Mais uma pista, então, antes que eu mude de ideia: " + pista });
      linhasNovas.push({ quem: "Fantasminha", texto: "Guardei. E continuo merecendo só pista, né?" });
      linhasNovas.push({ quem: "Seu Brasa", texto: "Por enquanto. Por enquanto." });
    }
    linhasNovas.push({ quem: def.nome, texto: vozNova.fecho });
    return linhasNovas;
  }
  const voz = NPC_RETORNO[def.key];
  const linhas: Array<{ quem: string; texto: string }> = [
    { quem: def.nome, texto: voz.abertura },
    {
      quem: "Fantasminha",
      texto: ultimaPista
        ? `Lembro sim: você me falou que ${ultimaPista}. Guardei direito e continuei pensando nisso sozinho.`
        : "Lembro sim! Guardei tudo direito e continuei pensando sozinho.",
    },
  ];
  if (descoberta) {
    linhas.push({
      quem: "Fantasminha",
      texto: `E olha: desde a última vez, ${descoberta}. Tô chegando lá, pedaço por pedaço.`,
    });
    linhas.push({
      quem: def.nome,
      texto: "Eu sabia que você ia conseguir, do seu jeito. Tenho orgulho de você.",
    });
  }
  // Interação da Alma (Rafa, 23/12/2026): em algum momento, numa
  // conversa, ela pode dizer a frase da praça linda — e o diálogo
  // segue a partir disso, sorteado, coerente com os dois: ela, coruja
  // sábia e calorosa que chama ele de "meu bem"; ele, com o jeito que
  // os adjetivos desta vida deram a ele, passeia pelo cemitério todo
  // dia e acha o lugar bonito do jeito dele. A pista do dia continua
  // depois, no mesmo fio.
  if (def.key === "maria" && Math.random() < 0.45) {
    const continuacoes: Array<[string, string]> = [
      [
        "Eu passeio, Alma. Todo dia. O jardim de rosas, os degraus do Cruzeiro, a névoa andando... se ninguém mais quer, eu passeio por todo mundo.",
        "E é por isso que a praça continua linda, meu bem. Lugar bonito precisa de quem olhe pra ele com carinho — e você olha.",
      ],
      [
        "Pena mesmo. Tem tanta coisa aqui: lápide com história, vaga-lume, o cheiro da terra depois da névoa... Eu ia trazer todo mundo pra ver, se pudesse.",
        "Você traz do seu jeito, meu bem: vivendo aqui sem medo, contando história, cuidando dos cantos. Quem mora com carinho faz companhia pro lugar inteiro.",
      ],
      [
        "Será que ninguém quer mesmo? Eu acho aqui bonito de um jeito quieto. Roxo, escuro, mas bonito. Igual a você na cruz, olhando tudo.",
        "Ah, meu bem... obrigada. Tem gente que só vê o escuro. Você aprendeu a ver o resto — e é assim que vai se encontrar também, pedaço por pedaço.",
      ],
      [
        "Eu queria passear com alguém aqui um dia. Mostrar o jardim, sentar nos degraus... por enquanto passeio com você de longe, né? Você aí na cruz, eu aqui embaixo.",
        "E eu passeio com você daqui de cima, meu bem. Companhia não precisa estar do lado — precisa estar presente. Eu tô.",
      ],
    ];
    const [respostaDele, respostaDela] = pick(continuacoes);
    linhas.push({
      quem: def.nome,
      texto: "Cemitério é praça linda. Pena que ninguém quer passear aqui, não é mesmo?",
    });
    linhas.push({ quem: "Fantasminha", texto: respostaDele });
    linhas.push({ quem: def.nome, texto: respostaDela });
  }
  linhas.push({
    quem: def.nome,
    texto: `De você, lembrei de outra coisa: ${pista}`,
  });
  linhas.push({
    quem: "Fantasminha",
    texto: "Guardei. Vou confirmar sozinho, vivendo — que nem as outras.",
  });
  if (def.key === "fogo" && perguntaEspecialFogo) {
    linhas.push({ quem: "Fantasminha", texto: perguntaEspecialFogo });
    linhas.push({ quem: "Fogo", texto: FOGO_RESPOSTA_NOME });
    linhas.push({
      quem: "Fantasminha",
      texto: "Caramba. Agora faz sentido... e ficou bonito, do seu jeito sombrio.",
    });
  }
  linhas.push({ quem: def.nome, texto: voz.fecho });
  return linhas;
}

// Dicas de cada dado pessoal (Rafa, 23/12/2026): dica boa é concreta
// e aponta pro dado de verdade — nome curto, dá pra falar empurrando o
// ar duas vezes, é o mesmo nome de um lugar famoso; idade na casa dos
// vinte e número par; trabalho com ferro e fogo; casa com telha e
// chuva nela. Nada de impressão solta que qualquer resposta teria.
// Cada dica nasce do próprio valor do campo na verdade desta vida,
// então juntando as dicas ele encontra a resposta fazendo sentido.
// A explicação da descoberta só usa as dicas que ele realmente ouviu.
export function gerarPistasDoCampo(key: PerguntaKey, valor: string): string[] {
  const v = valor.toLowerCase();
  switch (key) {
    case "nome": {
      const info = infoDoNome(valor);
      const letras = valor.replace(/[^A-Za-zÀ-ÿ]/g, "").length;
      const pistas: string[] = [];
      pistas.push(
        letras <= 3
          ? "o seu nome é bem curtinho, de poucas letras"
          : letras <= 5
            ? "o seu nome é curto"
            : letras <= 7
              ? "o seu nome não é nem curto nem comprido"
              : "o seu nome é comprido, demora um pouco pra falar inteiro",
      );
      pistas.push(`dá pra falar o seu nome empurrando o ar ${vezesDoAr(info.silabas)}`);
      if (info.famoso) pistas.push(`o seu nome é o mesmo nome de ${info.famoso}`);
      if (valor === "Otto") {
        pistas.push("o seu nome se lê igual de frente pra trás e de trás pra frente");
      }
      const inicial = valor.charAt(0).toLowerCase();
      if (inicial === "h") {
        pistas.push("o seu nome começa com uma letra que não faz som nenhum");
      } else if (LETRA_PALAVRA[inicial]) {
        pistas.push(`o seu nome começa com a mesma letra de ${LETRA_PALAVRA[inicial]}`);
      }
      if (info.rima) pistas.push(`o seu nome rima com ${info.rima}`);
      const ultima = valor.charAt(valor.length - 1).toLowerCase();
      pistas.push(
        ultima === "r"
          ? "o seu nome termina com um som que arranha um pouco a garganta"
          : ultima === "l"
            ? "o seu nome termina com a língua encostando nos dentes"
            : ultima === "s"
              ? "o seu nome termina com um chiadinho, que nem cobra educada"
              : "o seu nome termina com som de vogal, dá pra chamar de longe sem tropeçar",
      );
      pistas.push(
        letras >= 6
          ? "quem amava você encurtava o seu nome quando chamava de longe"
          : "o seu nome já era tão curto que ninguém precisava encurtar pra chamar você de longe",
      );
      return pistas;
    }
    case "idade": {
      const anos = Number.parseInt(valor, 10);
      const pistas: string[] = [];
      pistas.push(
        anos < 10
          ? "você ainda não tinha feito dez anos"
          : anos <= 12
            ? "você já tinha passado dos dez, mas ainda não era adolescente"
            : anos < 18
              ? "você era adolescente, ainda na idade da escola"
              : anos < 20
                ? "você tinha acabado de virar gente grande, fazia pouco tempo"
                : `a sua idade estava na casa dos ${Math.floor(anos / 10) * 10}`,
      );
      pistas.push(
        anos % 2 === 0
          ? "a sua idade era um número par, que nem dois vaga-lumes"
          : "a sua idade era um número ímpar, que nem passo torto",
      );
      if (anos < 16) pistas.push("você ainda não tinha idade de votar");
      else if (anos < 18) pistas.push("você já podia votar se quisesse, mas ainda não podia dirigir");
      else if (anos >= 60) pistas.push("você já tinha idade de se aposentar");
      else pistas.push("você já tinha idade de votar e de dirigir");
      if (anos >= 50) pistas.push("você já tinha vivido mais de meio século");
      else if (anos < 20) pistas.push("você ainda não tinha vivido duas décadas inteiras");
      else pistas.push("você já tinha vivido algumas décadas, mas não metade de um século");
      const resto = anos % 10;
      if (resto >= 7) pistas.push("faltava pouco pra você virar uma década nova de idade");
      else if (resto <= 1 && anos >= 20) pistas.push("você tinha acabado de virar uma década nova de idade");
      else if (resto >= 4 && resto <= 6) pistas.push("você estava bem no meio da sua década de idade");
      if (anos < 18) pistas.push("você ainda estava na idade da escola, com mochila e caderno");
      return pistas;
    }
    case "profissao": {
      const pistas: string[] = [];
      if (v.startsWith("estudante")) {
        const materia = valor.match(/matéria favorita (?:dele|d[oa] \S+) era ([^.]+)\./)?.[1]
          ?? valor.match(/era ([A-ZÀ-Ú][^.]*)\.$/)?.[1];
        const fioMateria: Record<string, string> = {
          "Matemática": "tinha conta e número",
          "Português": "tinha palavra e história",
          "Ciências": "tinha bicho, planta e experiência",
          "História": "tinha gente de antigamente",
          "Geografia": "tinha mapa e lugar longe",
          "Artes": "tinha desenho e cor",
          "Educação Física": "tinha correr e jogar",
          "Inglês": "tinha palavra de outro país",
        };
        if (materia && fioMateria[materia]) {
          pistas.push(`a matéria que fazia os seus olhos brilharem ${fioMateria[materia]}`);
        }
        pistas.push(
          v.includes("não era muito bom na escola")
            ? "nota boa na escola custava um pouco pra você"
            : "você ia bem na escola, nota boa não era surpresa",
        );
        pistas.push(
          v.includes("não gostava muito de estudar")
            ? "estudar não era a sua coisa favorita, não"
            : "você gostava de estudar, de verdade",
        );
        pistas.push("a sua mochila pesava, mas tinha sempre uma coisa sua dentro");
        return pistas;
      }
      if (v.includes("ilustrador")) {
        pistas.push(
          "o seu trabalho era feito com lápis, papel e desenho",
          "criança lia o que você fazia, antes de dormir",
          "você inventava personagem e dava nome pra eles",
        );
      } else if (v.includes("professor de música")) {
        pistas.push(
          "o seu trabalho tinha som, ritmo e criança cantando junto",
          "você ensinava gente pequena a fazer música",
          "tinha instrumento por perto quando você trabalhava",
        );
      } else if (v.includes("jardineiro")) {
        pistas.push(
          "você trabalhava do lado de fora, com terra debaixo da unha",
          "planta e árvore faziam parte do seu dia de trabalho",
          "você acordava junto com o parque, cedinho",
        );
      } else if (v.includes("bibliotecário")) {
        pistas.push(
          "você trabalhava no meio de prateleira e livro",
          "gente ia até você procurando uma história pra levar pra casa",
          "o seu trabalho era quieto, com cheiro de papel antigo",
        );
      } else if (v.includes("padeiro")) {
        pistas.push(
          "você acordava de madrugada, antes do sol, pra trabalhar",
          "o cheiro do seu trabalho ficava na roupa: pão quente",
          "gente esperava o que você fazia pra começar o dia comendo",
        );
      } else if (v.includes("ferreiro")) {
        pistas.push(
          "o seu trabalho era com ferro, fogo e martelada",
          "você voltava pra casa com cheiro de fumaça na roupa",
          "a sua mão sabia bater no lugar certo, sem errar",
        );
      }
      if (v.includes("não era muito bom no que fazia")) {
        pistas.push("você não era dos melhores no que fazia, e sabia disso");
      } else if (v.includes("era muito bom no que fazia")) {
        pistas.push("você era muito bom no que fazia");
      } else if (v.includes("era bom no que fazia")) {
        pistas.push("você era bom no que fazia");
      }
      if (v.includes("não gostava muito")) pistas.push("você não gostava muito do que fazia");
      else if (v.includes("gostava muito")) pistas.push("você gostava muito do que fazia");
      if (v.includes("nem sempre era feliz")) {
        pistas.push("nem todo dia era dia bom pra você, mesmo fazendo o que fazia");
      } else if (v.includes("não era feliz")) {
        pistas.push("você não era feliz naquela vida, não");
      } else if (v.includes("era feliz")) {
        pistas.push("você era feliz naquela vida");
      }
      return pistas;
    }
    case "ondeMorava": {
      if (v.includes("apartamento")) {
        return [
          "você morava num prédio, com vizinho em cima e vizinho embaixo",
          "da sua janela dava pra ver o céu mudando de cor no fim da tarde",
          "você conhecia o barulho do prédio acordando, andar por andar",
          "a sua casa era pequena, mas tinha um canto guardado só pra você",
        ];
      }
      if (v.includes("quintal")) {
        return [
          "a sua casa tinha quintal, com sombra boa pra sentar",
          "tinha uma amoreira perto da sua casa, que dava fruta e sombra",
          "não era prédio, não: era casa, com quintal atrás",
          "fruta caía no seu quintal sem ninguém plantar de novo",
        ];
      }
      if (v.includes("todo mundo se conhecia")) {
        return [
          "na sua rua, todo mundo se conhecia pelo nome",
          "bom-dia na sua rua tinha nome e sobrenome",
          "vizinho sabia da sua vida, e você conhecia a vida de todo mundo",
          "o caminho pra sua casa você fazia de olho fechado, de tanto conhecer",
        ];
      }
      return [
        "a sua casa tinha telha, e a chuva fazia barulho nela",
        "a sua rua era quieta, daquelas que todo mundo se conhece",
        "não era prédio, não: era casa, com porta pra rua",
        "tinha varal na sua casa, com roupa limpa secando",
      ];
    }
    case "quemAmava": {
      if (v.includes("avó")) {
        return [
          "quem você mais amava era da sua família, de uma geração bem mais velha",
          "essa pessoa fazia chá e ouvia todas as suas histórias",
          "perto dessa pessoa, você se sentia criança de novo, no bom sentido",
        ];
      }
      if (v.includes("mãe")) {
        return [
          "quem você mais amava cuidava de você desde o primeiro dia",
          "essa pessoa guardava os seus desenhos numa caixa, que nem tesouro",
          "essa pessoa conhecia você melhor do que ninguém",
        ];
      }
      if (v.includes("apelido")) {
        return [
          "quem você mais amava chamava você por um apelido que só essa pessoa usava",
          "essa pessoa tinha uma risada fácil, daquelas que pegam nos outros",
          "não era da sua família, não: era alguém que a vida apresentou pra você",
        ];
      }
      return [
        "quem você mais amava foi um amor de quando você era jovem",
        "tinha conversa até tarde na calçada, sem vontade de ir embora",
        "perto dessa pessoa, o seu coração acelerava um pouco",
      ];
    }
    case "sonho": {
      if (v.includes("livro")) {
        return [
          "o seu sonho tinha papel, capa e nome escrito nela",
          "você sonhava com as suas histórias virando uma coisa que os outros pudessem segurar",
          "o seu sonho era contar história pra quem você nem conhecia",
        ];
      }
      if (v.includes("casinha")) {
        return [
          "o seu sonho era uma casa com jardim pra cuidar",
          "no seu sonho tinha um gato dormindo no sol, sem pressa nenhuma",
          "o seu sonho cheirava a terra molhada e planta crescendo",
        ];
      }
      if (v.includes("mar")) {
        return [
          "o seu sonho era ver uma água enorme que você nunca tinha visto de perto",
          "você guardava vontade de viajar pra um lugar bem longe, sem pressa de voltar",
          "o seu sonho tinha areia, sal no ar e horizonte sem fim",
        ];
      }
      return [
        "o seu sonho era ensinar criança a inventar história",
        "no seu sonho tinha uma sala cheia de gente pequena imaginando junto",
        "você sonhava em passar adiante o que sabia inventar",
      ];
    }
    case "anoMorte": {
      const ano = Number.parseInt(valor, 10);
      const pistas: string[] = [];
      if (ano === 2026) pistas.push("foi neste ano mesmo, a saudade ainda é novinha");
      else if (ano === 2025) pistas.push("foi no ano passado, a saudade ainda tropeça nas datas");
      else if (ano === 2024) pistas.push("foi há dois anos, e quem ficou ainda conta os meses");
      else if (ano === 2023) pistas.push("foi há três anos, já teve vela acesa mais de uma vez");
      pistas.push(
        ano % 2 === 0
          ? "o ano em que você partiu terminava num número par"
          : "o ano em que você partiu terminava num número ímpar",
      );
      pistas.push("foi já nesta década, depois de 2020");
      pistas.push("quem ficou ainda conta os anos desde que você partiu, baixo");
      return pistas;
    }
    case "morte": {
      if (v.includes("dormindo")) {
        return [
          "foi durante a noite, com a casa quieta",
          "na sua última noite, tinha cheiro de chuva em telha quente",
          "foi quieto, no meio do sono, sem despedida",
        ];
      }
      if (v.includes("piada")) {
        return [
          "a sua última risada foi de verdade, rindo de uma piada ruim",
          "quem lembra do seu fim chora e ri ao mesmo tempo",
          "foi no almoço, engasgando de tanto rir",
        ];
      }
      if (v.includes("banana")) {
        return [
          "foi um acidente tão bobo que quem chora também ri lembrando",
          v.includes("quintal")
            ? "você escorregou numa casca de fruta no quintal"
            : "você escorregou numa casca de fruta na cozinha",
          "quem lembra do seu fim chora e ri ao mesmo tempo",
        ];
      }
      if (v.includes("doença")) {
        return [
          "o fim foi chegando devagar, tirando as suas forças aos poucos",
          "quem amava você ficou perto o tempo todo, sem soltar a sua mão",
          "foi triste, mas você não estava sozinho",
        ];
      }
      if (v.includes("estrada")) {
        return [
          "foi voltando pra casa, com cheiro de estrada na última lembrança",
          "era fim de tarde quando você partiu",
          "foi de repente e deixou uma saudade grande",
        ];
      }
      if (v.includes("tapete")) {
        return [
          "foi um acidente bobo dentro de casa",
          "foi depois do banho, com o chão ainda molhado",
          "não deu tempo de ter medo",
        ];
      }
      if (v.includes("escada")) {
        return [
          "foi um acidente dentro de casa, caindo",
          "você carregava uma caixa de histórias quando partiu",
          "foi de repente, sem tempo de medo",
        ];
      }
      if (v.includes("descansando")) {
        return [
          "foi descansando, depois de um dia bom",
          "tinha cheiro de chuva na janela na sua última lembrança",
          "foi em paz, sem dor e sem medo",
        ];
      }
      return [
        "foi de repente, no meio de uma risada",
        "tinha carinho por perto quando você partiu",
        "foi rápido, sem sofrimento que você lembre",
      ];
    }
  }
}

/**
 * A mesma dica contada por quem narra: "o seu nome é curto" vira
 * "o nome dele é curto" (e registroComNome troca pelo nome dele).
 */
export function mostraDaPista(pista: string): string {
  // Palavra com acento entra inteira (mão, família, histórias):
  // \w não conhece acento e quebrava a palavra no meio.
  const palavra = "([A-Za-zÀ-ÿ]+)";
  return pista
    .replace(new RegExp(`\\bna sua ${palavra}`, "g"), "na $1 dele")
    .replace(new RegExp(`\\bno seu ${palavra}`, "g"), "no $1 dele")
    .replace(new RegExp(`\\bda sua ${palavra}`, "g"), "da $1 dele")
    .replace(new RegExp(`\\bdo seu ${palavra}`, "g"), "do $1 dele")
    .replace(new RegExp(`\\bpra sua ${palavra}`, "g"), "pra $1 dele")
    .replace(new RegExp(`\\bpro seu ${palavra}`, "g"), "pro $1 dele")
    .replace(new RegExp(`\\ba sua ${palavra}`, "g"), "a $1 dele")
    .replace(new RegExp(`\\bo seu ${palavra}`, "g"), "o $1 dele")
    .replace(new RegExp(`\\bas suas ${palavra}`, "g"), "as $1 dele")
    .replace(new RegExp(`\\bos seus ${palavra}`, "g"), "os $1 dele")
    .replace(new RegExp(`\\buma coisa sua\\b`, "g"), "uma coisa dele")
    .replace(/você/g, "ele");
}

// Valores possíveis de cada dado, para o chute dele fazer sentido:
// quando ele conclui juntando as dicas e ainda erra, o candidato é
// outro valor que também combina com as dicas que ele já ouviu —
// nunca um chute que briga com o que ele sabe. Se nenhum outro valor
// combina, as dicas já apontam pra resposta e ele acerta.
const VALORES_POSSIVEIS: Record<PerguntaKey, string[]> = {
  nome: NOMES_POSSIVEIS,
  idade: ["9 anos", "12 anos", "15 anos", "19 anos", "24 anos", "27 anos", "31 anos", "42 anos", "58 anos", "73 anos", "86 anos"],
  profissao: [
    "Ilustrador de livros infantis — era bom no que fazia e era feliz",
    "Professor de música para crianças — era bom no que fazia e era feliz",
    "Jardineiro de um parque quieto — era bom no que fazia e era feliz",
    "Bibliotecário de bairro — era bom no que fazia e era feliz",
    "Padeiro de madrugada — era bom no que fazia e era feliz",
    "Ferreiro — era bom no que fazia e era feliz",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Matemática.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Português.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Ciências.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era História.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Geografia.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Artes.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Educação Física.",
    "Estudante — era bom na escola e gostava de estudar. A matéria favorita dele era Inglês.",
  ],
  ondeMorava: [
    "Numa casinha de telha quente, numa rua quieta",
    "Num apartamento pequeno com janela para o céu do fim da tarde",
    "Numa casinha com quintal, perto de uma amoreira",
    "Numa rua onde todo mundo se conhecia pelo nome",
  ],
  quemAmava: [
    "A avó, que fazia chá e ouvia todas as histórias dele",
    "Uma pessoa de risada fácil, que o chamava por um apelido só dela",
    "A mãe, que guardava os desenhos dele numa caixa",
    "Um amor de juventude, de conversa até tarde na calçada",
  ],
  sonho: [
    "Publicar um livro com as histórias que inventava",
    "Ter uma casinha com jardim e um gato dormindo no sol",
    "Viajar para ver o mar pela primeira vez, sem pressa",
    "Ensinar crianças a inventar histórias que nem ele",
  ],
  anoMorte: ["2023", "2024", "2025", "2026"],
  morte: [
    "Morreu dormindo, quieto, numa noite de chuva em telha quente — sem dor e sem medo.",
    "Morreu de repente, no meio de uma risada, com carinho por perto — foi rápido e sem sofrimento.",
    "Morreu descansando depois de um dia bom, com cheiro de chuva na janela — em paz.",
    "Morreu num acidente bobo em casa, escorregando no tapete depois do banho — foi de repente, sem tempo de medo.",
    "Morreu caindo da escada de casa, carregando uma caixa de histórias — um acidente, de repente.",
    "Morreu de uma doença que foi tirando as forças aos poucos, com carinho por perto — foi triste, mas ninguém soltou a mão dele.",
    "Morreu num acidente na estrada, voltando para casa no fim da tarde — foi de repente e deixou saudade grande.",
    "Morreu engasgando de tanto rir de uma piada ruim no almoço — a última risada foi de verdade.",
    "Morreu escorregando numa casca de banana na cozinha, de um jeito tão bobo que até quem chorava ria lembrando.",
  ],
};

export function candidatoErradoDoCampo(
  key: PerguntaKey,
  valorCerto: string,
  dicasRecebidas: string[],
): string | null {
  const dicasDoDado = gerarPistasDoCampo(key, valorCerto);
  const dicasConcretas = dicasRecebidas.filter((d) => dicasDoDado.includes(d));
  const candidatos = VALORES_POSSIVEIS[key].filter((valor) => {
    if (valor.toLowerCase() === valorCerto.toLowerCase()) return false;
    // Profissão certa com outro sentimento não é candidato: o chute
    // dele é sobre o trabalho, não sobre ter sido feliz.
    if (
      key === "profissao" &&
      valor.split(" — ")[0] === valorCerto.split(" — ")[0] &&
      !valorCerto.startsWith("Estudante")
    ) return false;
    const pistasDoCandidato = gerarPistasDoCampo(key, valor);
    return dicasConcretas.every((d) => pistasDoCandidato.includes(d));
  });
  return candidatos[0] ?? null;
}

/** Como o candidato aparece na fala do chute dele. */
export function rotuloCandidato(key: PerguntaKey, valor: string): string {
  if (key === "profissao") {
    if (valor.startsWith("Estudante")) {
      const materia = valor.match(/era ([^.]+)\.$/)?.[1];
      return materia
        ? `estudante, e a matéria favorita era ${materia}`
        : "estudante";
    }
    const base = valor.split(" — ")[0] as string;
    return base.charAt(0).toLowerCase() + base.slice(1);
  }
  if (key === "ondeMorava" || key === "quemAmava" || key === "sonho") {
    return valor.charAt(0).toLowerCase() + valor.slice(1);
  }
  return valor;
}

/** Pistas desta pergunta que combinam com a verdade única da run. */
function dialogoRetorno(
  def: NpcDef,
  pista: string,
  ultimaPista: string | null,
  descoberta: string | null,
  perguntaEspecialFogo: string | null = null,
): Array<{ quem: string; texto: string }> {
  const linhas = dialogoRetornoBase(
    def,
    pista,
    ultimaPista,
    descoberta,
    perguntaEspecialFogo,
  );
  // O canto entra só de vez em quando, antes do fecho, na voz de cada
  // silhueta de pessoa — sem virar dica nem descoberta.
  const canto = linhaDoCanto(def, 0.15);
  if (canto.length === 0 || linhas.length === 0) return linhas;
  return [...linhas.slice(0, -1), ...canto, linhas[linhas.length - 1] as { quem: string; texto: string }];
}

export function pistasQueCombinam(state: StateRow, pergunta: PerguntaKey): string[] {
  const verdade = verdadeDaVida(state);
  return gerarPistasDoCampo(pergunta, verdade[pergunta]);
}

/**
 * Sorteia a dica nova entre as dicas concretas daquele dado que ainda
 * não foram dadas (de nenhum familiar). Se todas já saíram, repete
 * uma delas.
 */
export function escolherPista(
  state: StateRow,
  pergunta: PerguntaKey,
  pistasUsadas: Set<string>,
): string {
  const combinam = pistasQueCombinam(state, pergunta);
  const novas = combinam.filter((pista) => !pistasUsadas.has(pista));
  return pick(novas.length > 0 ? novas : combinam);
}

export type MilestoneRow = typeof schema.ghostMilestones.$inferSelect;
export type NpcRow = typeof schema.ghostNpcs.$inferSelect;
export type EncounterRow = typeof schema.ghostNpcEncounters.$inferSelect;

export interface PerguntaProgresso {
  key: PerguntaKey;
  rotulo: string;
  etapa: number; // 0..3
  etapaLabel: string;
  pistas: number;
  valor: string | null;
  // Caixa expansível do campo já descoberto (pedido da Rafa): como ele
  // descobriu, quem confirmou (o familiar do "Acertou" no chute da
  // conversa que revelou o campo; as fontes são as dicas juntadas e
  // os Fragmentos de Memória) e como chegou à conclusão (o pensamento
  // do momento do encaixe). Tudo montado dos registros reais dele;
  // campo em "Ainda descobrindo" tem descoberta nula e não expande.
  descoberta: {
    dia: number | null;
    hora: string | null;
    lugar: string | null;
    como: string;
    confirmador: { quem: string; ghostDay: number } | null;
    fontes: Array<{ quem: string; pista: string; ghostDay: number }>;
    memorias: Array<{ titulo: string; ghostDay: number }>;
    conclusao: string;
  } | null;
}
export interface ProgressionView {
  seConhecendo: number;
  perguntas: PerguntaProgresso[];
  marcos: Array<{
    id: number; key: string; title: string; detail: string;
    ghostDay: number; ghostClock: string; createdAt: number;
    retroativo: boolean; celebrado: boolean;
  }>;
  colecao: {
    // Contadores "encontrados/total" da Coleção (pedido da Rafa):
    // objetos do catálogo, lugares do mundinho e familiares que existem.
    objetosEncontrados: number; objetosTotal: number;
    historiasEscritas: number;
    fragmentosMemoria: number; lugaresDescobertos: number; lugaresTotal: number;
    familiaresEncontrados: number; familiaresTotal: number;
    projetosConcluidos: number; diasDeVida: number; visitas: number;
  };
  npcs: Array<{
    id: number; key: string; nome: string; capitulo: number;
    status: "aguardando" | "conhecido";
    presente: boolean;
    descricao: string; sobre: string;
    spot: string; sceneId: string; sceneNome: string; x: number; y: number;
    pergunta: PerguntaKey | "genero" | null; pista: string | null;
    dialogo: Array<{ quem: string; texto: string }>;
    apareceuEm: number | null; interagiuEm: number | null;
    ghostDay: number | null; ghostClock: string | null; descansoTexto: string;
    encontros: Array<{
      id: number; ghostDay: number; ghostClock: string;
      // Nulo no encontro com o Feiticeiro: ele odeia o Fantasminha,
      // ameaça ele e nunca dá dica (a vaga do dia se perde).
      pergunta: PerguntaKey | "genero" | null; pista: string | null;
      dicaObjeto: string | null;
      dialogo: Array<{ quem: string; texto: string }>; createdAt: number;
    }>;
    ultimoEncontroDia: number | null;
  }>;
}

interface ProgressionData {
  fragments: Array<{ text: string; ghostDay: number; createdAt: number }>;
  stories: Array<{ kind: string; title: string; ghostDay: number; ghostClock: string; createdAt: number }>;
  preferences: Array<{ itemKey: string; sentiment: string; label: string; ghostDay: number; createdAt: number; updatedAt: number }>;
  projects: Array<{ title: string; status: string; ghostDay: number; createdAt: number; updatedAt: number }>;
  discoveries: Array<{
    discoveryKey: string; title: string; detail: string; sceneId: string;
    ghostDay: number; createdAt: number;
  }>;
  scenes: SceneRow[];
  objects: ObjectRow[];
  npcs: NpcRow[];
  encounters: EncounterRow[];
  guardiaMessages: Array<{ createdAt: number; ghostDay: number; ghostClock: string }>;
  // Pensamentos de descoberta (kind identidade, flowId *-descobriu-<campo>):
  // a conclusão com as palavras dele, dia, hora e lugar do encaixe.
  discoveryThoughts: Array<{
    flowId: string | null; text: string; spot: string | null;
    ghostDay: number; ghostClock: string; createdAt: number;
  }>;
}

async function loadProgressionData(ctx: Ctx): Promise<ProgressionData> {
  const db = ctx.db<typeof schema>();
  const [fragments, stories, preferences, projects, discoveries, scenes, objects, npcs, encounters, guardiaMessages, discoveryThoughts] =
    await Promise.all([
      db.select().from(schema.fragments).orderBy(asc(schema.fragments.id)),
      db.select().from(schema.ghostStories).orderBy(asc(schema.ghostStories.id)),
      db.select().from(schema.ghostPreferences).orderBy(asc(schema.ghostPreferences.id)),
      db.select().from(schema.ghostProjects).orderBy(asc(schema.ghostProjects.id)),
      db.select().from(schema.ghostDiscoveries).orderBy(asc(schema.ghostDiscoveries.id)),
      db.select().from(schema.scenes),
      db.select().from(schema.worldObjects).orderBy(asc(schema.worldObjects.id)),
      db.select().from(schema.ghostNpcs).orderBy(asc(schema.ghostNpcs.id)),
      db.select().from(schema.ghostNpcEncounters).orderBy(asc(schema.ghostNpcEncounters.id)),
      db.select().from(schema.messages)
        .where(eq(schema.messages.sender, "guardia"))
        .orderBy(asc(schema.messages.id)).limit(1),
      db.select().from(schema.thoughts)
        .where(eq(schema.thoughts.kind, "identidade"))
        .orderBy(asc(schema.thoughts.id)),
    ]);
  return { fragments, stories, preferences, projects, discoveries, scenes, objects, npcs, encounters, guardiaMessages, discoveryThoughts };
}

// Explicação de cada descoberta (Rafa, 23/12/2026): conta só o que
// ele ouviu e juntou até encontrar — quais dicas, de quem, e o que
// cada uma dizia do dado. Nada de citar regra do produto, nada de
// traço que nenhuma dica deu: a ligação usa só as dicas recebidas.
interface FonteDescoberta { quem: string; pista: string; ghostDay: number }

function interpretacaoPista(key: PerguntaKey, pista: string, valor?: string): string {
  // Dica nova, concreta: a leitura é a própria dica contada por quem
  // narra. Dica antiga, já guardada de antes: leitura própria dela.
  if (valor && gerarPistasDoCampo(key, valor).includes(pista)) {
    return mostraDaPista(pista);
  }
  const p = pista.toLowerCase();
  const tem = (...trechos: string[]) => trechos.some((t) => p.includes(t));
  switch (key) {
    case "nome":
      if (tem("encurtava")) return "o nome tinha uma forma curta e carinhosa de ser chamado de longe";
      if (tem("risada curta")) return "o nome era curto e vinha junto de risada";
      if (tem("janela")) return "alguém chamava esse nome de uma janela no fim da tarde, como quem chama para entrar";
      if (tem("apelido")) return "o nome tinha um apelido que só uma pessoa usava";
      if (tem("virava a cabeça")) return "ouvir o nome fazia ele virar a cabeça rindo, sem susto nenhum";
      if (tem("baixo", "baixinho")) return "o nome soava bonito dito baixo, que nem segredo bom";
      if (tem("nome inteiro")) return "o nome inteiro só aparecia quando quem amava estava preocupado";
      if (tem("noite estrelada")) return "o nome combinava com noite estrelada e cheiro de chuva";
      return mostraDaPista(pista);
    case "idade":
      if (tem("guardar segredo")) return "já tinha idade de guardar segredo, mas ainda tinha medo de escuro";
      if (tem("gente grande")) return "as mãos já sabiam fazer coisa de gente grande";
      if (tem("contava os anos")) return "contava os anos esperando uma data que amava";
      if (tem("responsável")) return "já era chamado de responsável, mas ainda brincava escondido";
      if (tem("vivido um bocado")) return "a risada era de quem já tinha vivido um bocado, mas não tudo";
      if (tem("cuidar de alguém")) return "já tinha idade de cuidar de alguém, e cuidava";
      if (tem("planos pra daqui a anos")) return "os sonhos já eram de quem fazia planos para daqui a anos";
      if (tem("queria ser")) return "já sabia o que queria ser, mesmo mudando de ideia toda semana";
      if (tem("joelhos")) return "os joelhos viviam ralados de tanto brincar";
      if (tem("colo")) return "ainda cabia no colo de quem o amava";
      if (tem("mãos guardavam")) return "as mãos guardavam história de muitos anos";
      if (tem("muita chuva")) return "já tinha visto muita chuva chegar e ir embora";
      if (tem("história sua")) return "tinha sempre uma história para quem chegava perto";
      if (tem("brincar aqui", "conchinhas")) return "na infância, brincava naquele chão com conchinhas, junto da Criança";
      return mostraDaPista(pista);
    case "profissao":
      if (tem("coisa bonita")) return "as mãos sabiam fazer coisa bonita para os outros, todo dia";
      if (tem("cheiro de trabalho")) return "voltava para casa com cheiro de trabalho bom nas roupas";
      if (tem("esperava você chegar")) return "tinha gente esperando ele chegar para o dia começar direito";
      if (tem("cuidar, ensinar ou inventar")) return "o trabalho tinha a ver com cuidar, ensinar ou inventar";
      if (tem("ferramentas ou cadernos")) return "guardava ferramentas ou cadernos que nem tesouro";
      if (tem("sorria antes de responder")) return "sorria antes de responder o que fazia, de tanto gostar";
      if (tem("nem todo dia de trabalho")) return "nem todo dia de trabalho era dia bom, e ele sabia disso";
      if (tem("precisava fazer")) return "fazia o que precisava fazer, mesmo nos dias em que não queria";
      if (tem("desenho escondido")) return "o caderno tinha desenho escondido na margem da página";
      if (tem("matéria")) return "tinha uma matéria que fazia os olhos dele brilharem";
      if (tem("mochila")) return "a mochila pesava, mas tinha sempre uma coisa dele dentro";
      return mostraDaPista(pista);
    case "ondeMorava":
      if (tem("chuva em telha")) return "a casa tinha um som de chuva em telha que ele amava";
      if (tem("janela")) return "da janela dava para ver o céu mudando de cor no fim da tarde";
      if (tem("rua era quieta", "rua era quietinha")) return "a rua era quieta, daquelas em que todo mundo se conhece";
      if (tem("canto da casa", "cantinho da casa")) return "tinha um canto da casa que era só dele, com as coisas dele";
      if (tem("olho fechado")) return "o caminho para casa ele fazia de olho fechado, de tanto conhecer";
      if (tem("varal")) return "a casa cheirava a comida boa e roupa limpa no varal";
      if (tem("prédio acordando")) return "ele conhecia o barulho do prédio acordando, andar por andar";
      if (tem("árvore que dava fruta")) return "tinha uma árvore que dava fruta e sombra no caminho dele";
      if (tem("bom-dia tinha nome")) return "na rua dele, bom-dia tinha nome e sobrenome";
      if (tem("telhado")) return "o telhado guardava o som da chuva para ele";
      return mostraDaPista(pista);
    case "quemAmava":
      if (tem("coração ficar quieto", "coração ficar quietinho")) return "tinha alguém que fazia o coração dele ficar quieto de bom";
      if (tem("vela acesa", "velinha acesa")) return "ele guardava um nome no peito que nem vela acesa";
      if (tem("apelido")) return "essa pessoa chamava ele por um apelido que só ela usava";
      if (tem("risada mais verdadeira")) return "a risada mais verdadeira dele era perto dessa pessoa";
      if (tem("contar depois")) return "ele pensava nessa pessoa quando via coisa bonita, para contar depois";
      if (tem("medo de escuro")) return "essa pessoa sabia do medo de escuro dele e ficava perto";
      return mostraDaPista(pista);
    case "sonho":
      if (tem("contava só pra quem amava")) return "o sonho era guardado e só contado para quem ele amava";
      if (tem("papel novo")) return "os planos de futuro tinham cheiro de papel novo e começo";
      if (tem("ensaiava")) return "ele ensaiava o sonho em voz baixa, que nem quem treina para um dia grande";
      if (tem("antes de ficar velho", "antes de ficar velhinho")) return "era uma coisa que ele queria muito fazer antes de ficar velho";
      if (tem("histórias que você inventava")) return "o sonho combinava com as histórias que ele inventava";
      if (tem("no bolso")) return "ele guardava o sonho no bolso, junto das coisas importantes";
      if (tem("lugar guardado no seu coração")) return "o sonho tinha um lugar guardado no coração dele";
      if (tem("sorria sozinho")) return "ele sorria sozinho imaginando o sonho acontecendo";
      return mostraDaPista(pista);
    case "anoMorte":
      if (tem("lembrado com carinho")) return "o ano ainda é lembrado com carinho por alguém";
      if (tem("saudade ainda é nova")) return "faz pouco tempo no relógio de quem ficou, e a saudade ainda é nova";
      if (tem("calendário")) return "o calendário da última casa parou naquele ano";
      if (tem("conta os anos")) return "quem o amava ainda conta os anos desde que ele partiu";
      if (tem("chuva boa e telha")) return "foi num ano de chuva boa e telha quente, não faz tanto tempo";
      if (tem("vela acesa todo ano", "velinha acesa todo ano")) return "a data cabe numa vela acesa todo ano, no mesmo dia";
      if (tem("vela acesa mais de uma vez", "velinha acesa mais de uma vez")) return "já teve vela acesa mais de uma vez, e a saudade continua nova";
      if (tem("há dois anos")) return "foi há dois anos, e quem ficou ainda conta os meses";
      if (tem("ano passado")) return "foi no ano passado, e a saudade ainda tropeça nas datas";
      if (tem("neste ano")) return "foi neste ano mesmo, e a saudade ainda nem aprendeu o caminho";
      if (tem("número ímpar")) return "o ano terminava num número ímpar";
      if (tem("número par")) return "o ano terminava num número par";
      return mostraDaPista(pista);
    case "morte":
      if (tem("quieto", "quietinho")) return "não foi dor que trouxe ele para cá, foi quieto";
      if (tem("telha quente")) return "ficou um cheiro de chuva em telha quente na última lembrança";
      if (tem("última risada")) return "a última risada foi de verdade, sem medo nenhum";
      if (tem("não estava sozinho")) return "ele não estava sozinho no fim, tinha carinho por perto";
      if (tem("de repente")) return "foi de repente, mas sem sofrimento que ele lembre";
      if (tem("som de casa")) return "a última coisa que ele ouviu foi um som de casa, bem conhecido";
      if (tem("dia comum")) return "ele partiu no meio de um dia comum, e a lembrança é macia";
      if (tem("vela", "velinha")) return "não houve despedida dramática, foi que nem apagar uma vela com carinho";
      if (tem("medo grudado")) return "não ficou medo grudado na lembrança do fim";
      if (tem("lembrança do fim é macia")) return "a lembrança do fim é macia, sem dor que ele lembre";
      if (tem("tropeço do destino")) return "foi um tropeço do destino, daqueles que ninguém espera";
      if (tem("chegando devagar")) return "o fim foi chegando devagar, com quem ele amava perto o tempo todo";
      if (tem("cheiro de estrada")) return "a última lembrança tem cheiro de estrada e fim de tarde";
      if (tem("chora e ri")) return "quem lembra do fim dele chora e ri ao mesmo tempo";
      return mostraDaPista(pista);
  }
}

/**
 * A ligação do valor com o que ele ouviu: só entra traço de dica que
 * ele realmente recebeu. Sem dica nenhuma (lembrança que voltou
 * vivendo, sineta), entram as primeiras propriedades concretas do
 * próprio dado, como memória dele.
 */
function ligacaoValor(key: PerguntaKey, valor: string, pistasRecebidas: string[] = []): string {
  const leituras = [...new Set(pistasRecebidas)]
    .map((pista) => interpretacaoPista(key, pista, valor))
    .slice(0, 3);
  const partes = leituras.length > 0
    ? leituras
    : gerarPistasDoCampo(key, valor).slice(0, 2).map(mostraDaPista);
  if (partes.length === 1) return partes[0] as string;
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function respostaValor(key: PerguntaKey, valor: string, nome: string | null): string {
  switch (key) {
    case "nome": return `Meu nome é ${valor}.`;
    case "idade": return `Eu tinha ${valor}.`;
    case "anoMorte": return `Foi em ${valor}.`;
    default: return `${rotuloPergunta(key, nome)}: ${valor}.`;
  }
}

export function explicacaoDescoberta(
  key: PerguntaKey,
  valor: string,
  fontes: FonteDescoberta[],
  memoriasTitulos: string[],
  pelaRede: boolean,
  nome: string | null = null,
  genero: "feminino" | "masculino" | null = null,
): { como: string; conclusao: string } {
  const quem = nome ?? "Fantasminha";
  // "Quem confirmou" (Rafa, 24/12/2026): no popup da Identidade não
  // existe mais "quem contou" — dado dele ninguém conta, ele junta
  // as dicas e CONFIRMA com um familiar. A explicação acompanha.
  const contadas = fontes.map(
    (f) => `${f.quem} confirmou que ${interpretacaoPista(key, f.pista, valor)}.`,
  );
  const memorias = memoriasTitulos.length > 0
    ? `Escrevendo no Livro, ele também lembrou de ${memoriasTitulos.map((t) => `“${t}”`).join(", ")}.`
    : "";
  const como = fontes.length > 0
    ? [...contadas, memorias, `Juntando as dicas, ${quem} encontrou: ${valor}.`]
        .filter(Boolean)
        .join(" ")
    : [
        memorias,
        `A lembrança voltou vivendo: ${ligacaoValor(key, valor)}.`,
        `Aí ${quem} encontrou: ${valor}.`,
      ].filter(Boolean).join(" ");
  // Sem "tô tremendo um pouco" ao descobrir (Rafa, 24/12/2026): a
  // conclusão do encaixe é direta, sem a frase antiga.
  const conclusao = fontes.length > 0
    ? `Pera... juntei as dicas até encontrar. ${respostaValor(key, valor, nome)}`
    : `Pera... lembrei. ${respostaValor(key, valor, nome)}`;
  void pelaRede;
  return {
    como: registroComNome(como, nome, genero),
    conclusao: registroComNome(conclusao, nome, genero),
  };
}

/**
 * A memória escrita no Livro fala deste dado? Só então ela entra como
 * fonte da descoberta. Nome, idade e ano não têm memória que aponte
 * pra eles — história de chão frio não explica nome nenhum.
 */
export function memoriaFalaDoDado(
  key: PerguntaKey,
  valor: string,
  titulo: string,
): boolean {
  const t = titulo.toLowerCase();
  const v = valor.toLowerCase();
  const tem = (...trechos: string[]) => trechos.some((x) => t.includes(x));
  switch (key) {
    case "nome":
    case "idade":
    case "anoMorte":
      return false;
    case "profissao":
      if (v.includes("padeiro")) return tem("cheiro da manhã", "bolo", "feira");
      if (v.includes("bibliotecário") || v.includes("ilustrador")) return tem("cartas", "caderno", "bilhete");
      if (v.includes("jardineiro")) return tem("quintal", "árvore");
      if (v.includes("ferreiro")) return tem("chaveiro", "rádio");
      if (v.includes("professor de música")) return tem("rádio");
      if (v.startsWith("estudante")) return tem("bicicleta", "pipoca");
      return false;
    case "ondeMorava":
      if (v.includes("apartamento")) return tem("janela", "estrela", "cortina");
      if (v.includes("quintal")) return tem("quintal", "vaga-lumes", "árvore");
      if (v.includes("todo mundo se conhecia")) return tem("vizinha", "feira", "esquina", "sacola");
      return tem("casa que cheirava", "chuva", "quintal");
    case "quemAmava":
      if (v.includes("avó")) return tem("bolo", "caderno de receitas", "cheiro da manhã");
      if (v.includes("mãe")) return tem("bilhete", "cartas", "geladeira");
      if (v.includes("apelido")) return tem("bilhete", "cartas");
      return tem("cartas", "rede");
    case "sonho":
      if (v.includes("livro")) return tem("cartas", "caderno");
      if (v.includes("casinha")) return tem("gato", "quintal");
      if (v.includes("mar")) return tem("ônibus", "chuva na janela");
      return tem("pipoca", "bicicleta");
    case "morte":
      if (v.includes("dormindo")) return tem("casa que cheirava", "soneca", "luz do corredor");
      if (v.includes("piada") || v.includes("banana")) return tem("pipoca", "bolo");
      if (v.includes("doença")) return tem("cartas", "luz do corredor");
      if (v.includes("estrada")) return tem("ônibus", "bicicleta");
      if (v.includes("tapete") || v.includes("escada")) return tem("chão frio", "chaveiro");
      if (v.includes("descansando")) return tem("soneca", "rede");
      return tem("bolo", "pipoca", "cheiro da manhã");
  }
}

/**
 * Limite de descobertas (Rafa, 23/12/2026): até o Dia 5, no máximo
 * UMA descoberta por dia dele; do Dia 6 em diante, no máximo 2.
 * Conta cada campo de "Quem ele era (quando viveu)" revelado no dia,
 * os extras (cor favorita, país, animal favorito), o nome construído
 * e o gênero decidido. O que encaixaria além do limite espera o dia
 * seguinte, sem perder dica nenhuma — três informações num dia só,
 * nunca mais.
 */
export function limiteDescobertasDia(dia: number): number {
  return dia <= 5 ? 1 : 2;
}

export async function descobertasNoDia(ctx: Ctx, dia: number): Promise<number> {
  const db = ctx.db<typeof schema>();
  const [pensamentos, fragmentos, extras] = await Promise.all([
    db.select().from(schema.thoughts).where(eq(schema.thoughts.ghostDay, dia)),
    db.select().from(schema.fragments).where(eq(schema.fragments.ghostDay, dia)),
    db
      .select()
      .from(schema.ghostPreferences)
      .where(
        and(
          eq(schema.ghostPreferences.ghostDay, dia),
          inArray(schema.ghostPreferences.itemKey, [
            "cor-favorita",
            "pais-onde-viveu",
            "animal-favorito",
          ]),
        ),
      ),
  ]);
  const campos = pensamentos.filter((t) => t.flowId?.includes("-descobriu-")).length;
  const nomeConstruido = fragmentos.filter((f) => f.text.startsWith("Escolheu se chamar")).length;
  const genero = fragmentos.filter((f) => /^Descobriu que é (uma|um) fantasminha/.test(f.text)).length;
  return campos + nomeConstruido + genero + extras.length;
}

export async function podeDescobrirFatoHoje(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<boolean> {
  const dia = ghostClockOf(state.bornAt, now).day;
  return (await descobertasNoDia(ctx, dia)) < limiteDescobertasDia(dia);
}

function perguntasProgresso(state: StateRow, data: ProgressionData): PerguntaProgresso[] {
  const clues = (key: PerguntaKey) =>
    data.encounters.filter((e) => e.pergunta === key).length;
  const pref = (itemKey: string) => data.preferences.some((p) => p.itemKey === itemKey);
  const nomesTestados = data.preferences.filter((p) => p.itemKey.startsWith("nome-possivel-")).length;
  const memorias = data.stories.filter((s) => s.kind === "memoria").length;
  const etapa = (
    resolvida: boolean, sinais: number, quase: boolean,
  ) => (resolvida ? 3 : quase ? 2 : sinais > 0 ? 1 : 0);
  const simples = (key: PerguntaKey): [PerguntaKey, number, number] => [
    key,
    etapa(valorCampo(state, key) != null, clues(key) + (memorias > 0 ? 1 : 0), clues(key) >= 2),
    clues(key),
  ];
  const rows: Array<[PerguntaKey, number, number]> = [
    ["nome", etapa(state.nome != null, nomesTestados + clues("nome"), nomesTestados >= 3 || clues("nome") >= 2 || (nomesTestados >= 1 && clues("nome") >= 1)), clues("nome")],
    ["idade", etapa(state.idadeDescoberta != null, (pref("idade-que-eu-tinha") ? 1 : 0) + clues("idade") + (memorias > 0 ? 1 : 0), clues("idade") >= 2 || (clues("idade") >= 1 && memorias >= 2)), clues("idade")],
    simples("profissao"),
    simples("ondeMorava"),
    simples("quemAmava"),
    simples("sonho"),
    simples("anoMorte"),
    ["morte", etapa(state.morteDescoberta != null, (pref("como-eu-morri") ? 1 : 0) + clues("morte") + memorias, clues("morte") >= 2 || memorias >= 3 || (clues("morte") >= 1 && memorias >= 2)), clues("morte")],
  ];
  const descobertaDe = (key: PerguntaKey): PerguntaProgresso["descoberta"] => {
    const valor = valorCampo(state, key);
    if (!valor) return null;
    const rotuloBaixo = PERGUNTA_LABEL[key].toLowerCase();
    const fragmento = data.fragments.find((f) =>
      f.text.startsWith(`Descobriu ${rotuloBaixo}:`) ||
      f.text.includes(`${rotuloBaixo} — ${valor}`) ||
      (key === "idade" && f.text.startsWith("Descobriu quantos anos tinha")) ||
      (key === "morte" && f.text.startsWith("Descobriu como morreu")),
    );
    const pensamento = data.discoveryThoughts.find((t) =>
      t.flowId?.endsWith(`-descobriu-${key}`),
    );
    const descobertaEm = pensamento?.createdAt ?? fragmento?.createdAt ?? null;
    const fontes = data.encounters
      .filter((e) => e.pergunta === key && e.pista != null &&
        (descobertaEm == null || e.createdAt <= descobertaEm + 1000))
      .map((e) => ({
        quem: npcDef(e.npcKey).nome, pista: e.pista as string, ghostDay: e.ghostDay,
      }));
    // Só entra como fonte a memória que fala daquele dado de verdade:
    // história de chão frio não é fonte do nome dele.
    const memorias = data.stories
      .filter((s) => s.kind === "memoria" &&
        (descobertaEm == null || s.createdAt <= descobertaEm + 1000) &&
        memoriaFalaDoDado(key, valor, s.title))
      .map((s) => ({ titulo: s.title, ghostDay: s.ghostDay }));
    // Explicação deste dado: quais dicas, de quem, e o que cada uma
    // dizia dele. Juntando as dicas, ele encontrou.
    const fontesUnicas = fontes.filter(
      (f, i) => fontes.findIndex((x) => x.pista === f.pista) === i,
    );
    const explicacao = explicacaoDescoberta(
      key,
      valor,
      fontesUnicas,
      memorias.map((m) => m.titulo),
      fragmento?.text.startsWith("Depois de dias juntando pedaços") ?? false,
      state.nome,
      state.genero,
    );
    let como = explicacao.como;
    if (key === "nome") {
      const testados = data.preferences
        .filter((p) => p.itemKey.startsWith("nome-possivel-") &&
          (descobertaEm == null || p.createdAt <= descobertaEm + 1000))
        .map((p) => p.label.replace(/^O nome /, ""));
      // O nome certo pode ter sido testado antes e não ter encaixado
      // na hora: faltava ouvir mais. Isso não descarta o nome, e a
      // explicação conta assim, sem contradição.
      const outros = testados.filter(
        (n) => n.toLowerCase() !== valor.toLowerCase(),
      );
      if (testados.some((n) => n.toLowerCase() === valor.toLowerCase())) {
        como += ` Antes, o nome ${valor} já tinha sido testado e não tinha encaixado ainda. Faltava ouvir mais de si.`;
      }
      if (outros.length > 0) {
        const lista = outros.length > 1
          ? `${outros.slice(0, -1).join(", ")} e ${outros[outros.length - 1]}`
          : (outros[0] as string);
        como += ` Também testou se chamar de ${lista}. Não era nenhum desses.`;
      }
    }
    // Quem confirmou (Rafa, 24/12/2026): o familiar da conversa em
    // que ele apresentou a conclusão deste campo como chute e ouviu
    // "acertou" — foi esse encontro que revelou o campo. O valor
    // certo no diálogo separa a confirmação do chute negado (que
    // apresenta candidato errado). Descoberta antiga, de antes de a
    // confirmação existir, fica sem esse registro.
    const encontroConfirmacao = data.encounters
      .filter((e) =>
        (descobertaEm == null || e.createdAt <= descobertaEm + 1000) &&
        e.dialogoJson.includes("juntei as dicas e concluí") &&
        /acertou/i.test(e.dialogoJson) &&
        e.dialogoJson.includes(rotuloCandidato(key, valor)),
      )
      .at(-1);
    const confirmador = encontroConfirmacao
      ? {
          quem: npcDef(encontroConfirmacao.npcKey).nome,
          ghostDay: encontroConfirmacao.ghostDay,
        }
      : null;
    return {
      dia: pensamento?.ghostDay ?? fragmento?.ghostDay ?? null,
      hora: pensamento?.ghostClock ?? null,
      lugar: pensamento?.spot ?? null,
      como: registroComNome(como, state.nome, state.genero),
      confirmador,
      fontes,
      memorias,
      conclusao: registroComNome(explicacao.conclusao, state.nome, state.genero),
    };
  };
  return rows.map(([key, etapaN, pistas]) => ({
    key,
    rotulo:
      key === "quemAmava"
        ? `Quem ${state.nome ?? "Fantasminha"} mais amava em vida`
        : PERGUNTA_LABEL[key],
    etapa: etapaN,
    etapaLabel: ETAPA_LABEL[etapaN] as string, pistas,
    valor: valorCampo(state, key),
    descoberta: descobertaDe(key),
  }));
}

function seConhecendoScore(
  _state: StateRow,
  _data: ProgressionData,
  perguntas: PerguntaProgresso[],
): number {
  // Rafa (23/12/2026): a barra "Se conhecendo" se baseia SÓ nos
  // itens de "Quem ele era (quando viveu)" — nome, idade, profissão,
  // onde morava, quem ele amava, um sonho que tinha, ano em que morreu
  // e como morreu — e em mais nada além disso. Cada item descoberto
  // enche 1/8 da barra; 100% só quando os 8 estiverem descobertos,
  // e aí o jogo acaba (transcendência, covinha e popup do resumo).
  // Fragmentos, memórias, gostos, projetos, lugares, descobertas e
  // encontros continuam valendo para marcos e capítulos da vida dele,
  // mas não mexem mais nesta barra.
  // São 11 dados (Rafa, 23/12/2026): os 8 de "Quem ele era" mais
  // cor favorita, país em que viveu e animal favorito. Todos
  // obrigatórios para transcender; cada um enche 1/11 da barra.
  const extras = _data.preferences.filter((pref) =>
    ["cor-favorita", "pais-onde-viveu", "animal-favorito"].includes(pref.itemKey),
  ).length;
  const descobertos =
    perguntas.filter((pergunta) => pergunta.valor != null).length + extras;
  return (descobertos / 11) * 100;
}

interface MilestoneCandidate {
  key: string; title: string; detail: string; at: number; grande?: boolean;
  // Como ELE conta isso no Mortuário: fala de gente, sem termo de sistema
  // (nada de marco, capítulo, progressão, familiar como categoria...).
  fala?: string;
}

const CONHECEU_FALA: Record<string, string> = {
  fogo: "Guardiã, conheci um gato preto velho hoje. Fogo. Ele dorme nos degraus do Cruzeiro e falou comigo que nem abraço. Tô com o coração pulando.",
  maria: "Guardiã, conheci uma coruja hoje. Alma. Ela pousou na cruz e ficou me olhando como se já me conhecesse.",
  dama: "Guardiã, conheci uma sombra hoje. Só a sombra de uma mulher, encostada na árvore. A Dama. Eu travei de medo, Guardiã. Nem respirar direito eu consegui perto dela. Ela me contou uma coisa de mim junto de uma patada... e eu saí de lá tremendo, mas guardei tudo.",
  pedra: "Guardiã, a estátua preta da clareira da floresta abriu os olhos hoje. Seu Pedro Preto. Ele falou comigo, devagar, que nem pedra boa.",
  feiticeiro: "Guardiã, conheci o Feiticeiro hoje, do outro lado do rio. Só a sombra dele, chapéu pontudo e cajado. Ele me ameaçou de graça e falou que me odeia, sem eu fazer nada. Não me ajudou em nada. Ainda bem que o rio fica entre a gente.",
  sapo: "Guardiã, conheci um sapo preto hoje, no canto da caverna. Zé Névoa, cheio de bolinhas brancas e de olho preto. Ele só coaxou pra mim. Entendi nada, mas gostei dele.",
  navy: "Guardiã, conheci a Guardiã da caverna hoje. Navy, uma fada de sombra preta com vagalume girando em volta. Ela me barrou na entrada, brava... mas depois que a conta deu certo, ela abriu um sorrisão e falou que eu posso vir sempre que quiser.",
  calmo: "Guardiã, conheci um homem meditando no canto da caverna hoje. Seu Quitério. Ele fala pouco, bem sereno, e me deu uma pista sem abrir direito os olhos.",
  mestre: "Guardiã, conheci alguém na sala da Casa Assombrada hoje. O Mestre. Ele fica sentado na poltrona preta, só a sombra de um homem de chapéu, fazendo piada ácida. Ele me acolheu... mas tem um jeito sombrio nele. Gostei dele, tá?",
  bode: "Guardiã, conheci um bode hoje, do lado da fogueira da capela. Ele é curto e grosso, me olha que nem quem pode atacar a qualquer momento. Mesmo assim, me deu uma pista. Saí de fino.",
  senhora: "Guardiã, conheci uma senhora de véu hoje, num banco da capela. Ela fala um monte de coisa sem sentido... aí olhou pra mim e, por um segundo, falou uma coisa lúcida sobre mim. Depois voltou a balbuciar. Fiquei arrepiado.",
  crianca: "Guardiã, conheci uma criança hoje, sentada no chão da capela brincando com conchinhas. Ela falou que a gente costumava brincar ali também. Eu não lembro... mas queria lembrar.",
  arvore: "Guardiã, entrei embaixo de uma figueira velha no centro da Floresta e esquentou de repente. Árvore Bendita. Ela falou que o Mestre plantou ela à meia-noite, pra proteger quem passa, e me avisou sobre amizade. Fiquei um tempo no morno dela.",
  galo: "Guardiã, conheci o Sr. Galo hoje, no canto da Floresta, juntinho da Sra. Galinha. Ele só fez pó pó, assustado. Dica nenhuma — só susto. Saí de fininho.",
  galinha: "Guardiã, conheci a Sra. Galinha hoje, juntinha do Sr. Galo no canto da Floresta. Ela se escondeu atrás dele e só fez pó pó. Deixei os dois quietinhos.",
  lua: "Guardiã, conheci a Lua hoje, de um lado da rua. Só a sombra de uma mulher de coroa de lua, calma e serena, olhando para o Sol do outro lado. Ela fala de um jeito poético, acolhedor. Guardei a pista com o peito quieto.",
  sol: "Guardiã, conheci o Sol hoje, do outro lado da rua. Só a sombra de um homem de coroa de sol, explosivo, bruto e direto. Ele gritou, soltou uma pista e mandou eu sumir. Guardei, tá? Tremendo um pouco, mas guardei.",
  morcego: "Guardiã, conheci um morcego hoje, pendurado na árvore de frutinhas do canto do rio, comendo sem parar. Ele fala pouco, bem pouco — mas a pista que soltou era sábia que só.",
  trapinha: "Guardiã, conheci a Farrapa hoje, no Salão Grande. Só a sombra de uma mulher esfarrapada. Ela decidiu que gostou de mim — sorte minha, porque quem ela não gosta ela trata mal. Me contou uma pista rindo.",
  lume: "Guardiã, conheci o Seu Brasa hoje, no Salão Grande. Só a sombra de um homem com uma chama na mão, sádico e brincalhão, que lembra um pouco O Mestre. Ele ama fogo e falou de cozinhar. Guardei a pista de longe da chama.",
  rico: "Guardiã, conheci o Homem Rico hoje, no meio da Rua. Só a sombra de um homem de capa inteira atrás dele: por dentro é veludo dourado, e ele tava de charuto na mão. Ele fala de fortuna e de como as coisas guardam quem as teve. Guardei a pista.",
  malandro: "Guardiã, conheci O Malandro hoje, no Cais. Só a sombra de um homem de blusa listrada branca e vermelha e chapéu branco de listra vermelha, encostado nas caixas. Ele diz que não sabe de nada, mas ouviu uma coisa de mim do próprio cais. Guardei.",
  pirata: "Guardiã, conheci O Pirata hoje, no Cais, perto do barco amarrado. Só a sombra de um homem de tapa-olho. Ele falou que o mar cobra tudo de todo mundo — e lembrou uma coisa de mim. Guardei.",
  malandra: "Guardiã, conheci A Malandra hoje, no Cais. Só a sombra de uma mulher de saia vermelha e camiseta branca, de pé e de mãos na cintura, bem do lado do Malandro. Rápida de língua, ela soltou uma coisa de mim que corre pelo píer inteiro. Guardei, meio encabulado.",
  pantera: "Guardiã, conheci a Pantera Preta hoje, logo na frente da Floresta. Uma pantera de olhos amarelos marcantes, deitada bem no caminho. Ela me viu antes de eu ver ela, falou pouco e fundo — e o pouco era uma coisa de mim. Guardei.",
};

function milestoneCandidates(state: StateRow, data: ProgressionData, now: number): MilestoneCandidate[] {
  const out: MilestoneCandidate[] = [];
  const dia = ghostClockOf(state.bornAt, now).day;
  out.push({
    key: "acordou", title: "Acordou na Praça do Cemitério",
    detail: "Abriu os olhos sem saber onde estava nem quem era — e decidiu viver mesmo assim.",
    at: state.bornAt + 3 * REAL_MS_PER_GHOST_HOUR,
  });
  const primeiraGuardia = data.guardiaMessages[0];
  if (primeiraGuardia) out.push({
    key: "primeira-conversa-guardia", title: "Primeira conversa com a Guardiã",
    detail: "A Guardiã escreveu no mortuário pela primeira vez — e ele respondeu do jeito dele.",
    at: primeiraGuardia.createdAt,
  });
  const primeiroObjeto = data.objects.find((o) => o.kind !== "mantinha");
  if (primeiroObjeto) out.push({
    key: "primeiro-objeto", title: "Primeiro objeto encontrado",
    detail: `Encontrou ${primeiroObjeto.label.toLowerCase()} e guardou com carinho.`,
    at: primeiroObjeto.createdAt,
  });
  const primeiraHistoria = data.stories[0];
  if (primeiraHistoria) out.push({
    key: "primeira-historia", title: "Primeira história escrita",
    detail: `Escreveu “${primeiraHistoria.title}” no Livro do Fantasma, como autor.`,
    at: primeiraHistoria.createdAt, grande: true,
    fala: `Guardiã, escrevi uma história hoje. “${primeiraHistoria.title}”. Saiu da minha cabeça e foi pro papel, sentado na mesa do quarto. Tô orgulhoso, tá?`,
  });
  const primeiraMemoria = data.stories.find((s) => s.kind === "memoria");
  if (primeiraMemoria) out.push({
    key: "primeiro-fragmento-memoria", title: "Primeiro Fragmento de Memória",
    detail: `“${primeiraMemoria.title}” — ele acha que inventou, mas é lembrança da vida que teve.`,
    at: primeiraMemoria.createdAt, grande: true,
    fala: "Guardiã, escrevi uma história e fiquei com uma sensação estranha... parecia lembrança, não invenção. Não sei explicar. Guardei com carinho.",
  });
  const primeiroLugar = data.scenes
    .filter((s) => s.id !== "cemiterio" && s.permissionGrantedAt != null)
    .sort((a, b) => (a.permissionGrantedAt ?? 0) - (b.permissionGrantedAt ?? 0))[0];
  if (primeiroLugar) out.push({
    key: "primeiro-lugar-novo", title: "Primeiro lugar novo conhecido",
    detail: `A Guardiã deixou ele conhecer ${primeiroLugar.nome} — e ele pode voltar quando quiser.`,
    at: primeiroLugar.permissionGrantedAt ?? now, grande: true,
    fala: `Guardiã, você deixou eu conhecer ${primeiroLugar.nome}. Obrigado por confiar em mim. Vou cuidar direito de lá.`,
  });
  if (
    SCENE_DEFS.filter((d) => !d.desbloqueadoPadrao).every((d) =>
      data.scenes.some((sc) => sc.id === d.id && sc.status === "liberado"),
    )
  ) {
    const at = Math.max(...data.scenes.map((s) => s.permissionGrantedAt ?? 0));
    out.push({
      key: "todos-os-lugares", title: "Conheceu todos os lugares daqui",
      detail: "Cemitério, casinha e caverna: ele já pode ir e voltar por todo o mundinho dele.",
      at: at || now, grande: true,
      fala: "Guardiã, agora eu conheço todos os cantos daqui. Posso ir e voltar pra onde eu quiser. Isso é tão bom...",
    });
  }
  if (state.nome) {
    const frag = data.fragments.find((f) => f.text.includes("Escolheu se chamar"));
    out.push({
      key: "descobriu-nome", title: `Descobriu o próprio nome: ${state.nome}`,
      detail: "Juntou as dicas até encontrar o próprio nome.",
      at: frag?.createdAt ?? now, grande: true,
      fala: `Guardiã! Descobri meu nome... Meu nome era ${state.nome}!`,
    });
  }
  if (state.genero) {
    const frag = data.fragments.find((f) => /Descobriu que é (uma|um) fantasminha/.test(f.text));
    out.push({
      key: "descobriu-genero",
      title: state.genero === "feminino" ? "Descobriu que é uma fantasminha" : "Descobriu que é um fantasminha",
      detail: "Decidiu sozinho, pelo que sente por dentro.",
      at: frag?.createdAt ?? now, grande: true,
      fala: state.genero === "feminino"
        ? "Guardiã, eu senti uma certeza por dentro hoje: eu sou uma fantasminha. Decidi sozinha, do meu jeito."
        : "Guardiã, eu senti uma certeza por dentro hoje: eu sou um fantasminha. Decidi sozinho, do meu jeito.",
    });
  }
  if (state.idadeDescoberta) {
    const frag = data.fragments.find((f) => f.text.startsWith("Descobriu quantos anos tinha"));
    out.push({
      key: "descobriu-idade", title: `Descobriu a própria idade: ${state.idadeDescoberta}`,
      detail: "Juntou as dicas até encontrar a própria idade.",
      at: frag?.createdAt ?? now, grande: true,
      fala: `Guardiã, eu descobri quantos anos eu tinha: ${state.idadeDescoberta}. Juntei as dicas até encontrar.`,
    });
  }
  if (state.morteDescoberta) {
    const frag = data.fragments.find((f) => f.text.startsWith("Descobriu como morreu"));
    out.push({
      key: "descobriu-morte", title: "Descobriu como morreu",
      detail: state.morteDescoberta,
      at: frag?.createdAt ?? now, grande: true,
      fala: `Guardiã... eu lembrei como eu morri. ${state.morteDescoberta} Tô quieto aqui, mas tô bem. Obrigado por estar aí.`,
    });
  }
  for (const key of ["profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte"] as PerguntaKey[]) {
    const valor = valorCampo(state, key);
    if (!valor) continue;
    const frag = data.fragments.find((f) =>
      f.text.toLowerCase().includes(PERGUNTA_LABEL[key].toLowerCase()),
    );
    const fontesDoCampo = [...new Set(
      data.encounters.filter((e) => e.pergunta === key).map((e) => npcDef(e.npcKey).nome),
    )];
    const nomesFontes = fontesDoCampo.length > 1
      ? `${fontesDoCampo.slice(0, -1).join(", ")} e ${fontesDoCampo[fontesDoCampo.length - 1]}`
      : fontesDoCampo[0];
    out.push({
      key: `descobriu-${key}`,
      title: `Descobriu ${rotuloPergunta(key, state.nome).toLowerCase()}: ${valor}`,
      detail: "Juntou as dicas até encontrar.",
      at: frag?.createdAt ?? now, grande: true,
      fala: nomesFontes
        ? `Guardiã! Descobri ${rotuloPergunta(key, state.nome).toLowerCase()}... ${respostaValor(key, valor, state.nome).replace(/\.$/, "")}!`
        : `Guardiã, descobri uma coisa de quem eu era: ${rotuloPergunta(key, state.nome).toLowerCase()}: ${valor}.`,
    });
  }
  const primeiroGosto = data.preferences.find((p) => p.sentiment !== "descobrindo" && !p.itemKey.startsWith("nome-possivel-"));
  if (primeiroGosto) out.push({
    key: "primeiro-gosto", title: "Primeiro gosto confirmado",
    detail: `${primeiroGosto.label}: descoberto vivendo, sem ninguém dizer.`,
    at: primeiroGosto.createdAt,
  });
  const ritual = data.preferences.find((p) => p.itemKey.startsWith("ritual-"));
  if (ritual) out.push({
    key: "primeiro-ritual", title: "Inventou o primeiro ritual",
    detail: `${ritual.label} — um jeito só dele de viver no cemitério.`,
    at: ritual.createdAt,
  });
  const projetoConcluido = data.projects.find((p) => p.status === "concluido");
  if (projetoConcluido) out.push({
    key: "primeiro-projeto-concluido", title: "Primeiro projeto concluído",
    detail: `“${projetoConcluido.title}” — começou, persistiu e terminou. Motivado.`,
    at: projetoConcluido.updatedAt, grande: true,
    fala: `Guardiã, terminei uma coisa que eu inventei: ${projetoConcluido.title.toLowerCase()}. Comecei, continuei e terminei. Tô orgulhoso de mim, tá?`,
  });
  const descoberta = data.discoveries[0];
  if (descoberta) out.push({
    key: "primeira-microdescoberta", title: "Primeira descoberta",
    detail: `${descoberta.title}: um canto do mundinho que só ele conhecia.`,
    at: descoberta.createdAt,
  });
  const primeiroEncontro = data.encounters[0];
  if (primeiroEncontro) out.push({
    key: "primeira-visita",
    title: `Primeiro familiar: ${npcDef(primeiroEncontro.npcKey).nome}`,
    detail: "A primeira conversa com alguém daqui: uma pista — e o começo de uma amizade.",
    at: primeiroEncontro.createdAt, grande: true,
    fala: CONHECEU_FALA[primeiroEncontro.npcKey],
  });
  if (state.navyLiberado) {
    out.push({
      key: "navy-deixou-entrar",
      title: "A Navy deixou ele entrar na caverna",
      detail: "A fada Guardiã da Caverna de Cristais barrou a primeira entrada com uma conta — deu certo, e ela liberou a entrada para sempre, toda sorridente.",
      at: state.navyLiberadoEm ?? now, grande: true,
      fala: "Guardiã, a Navy falou que eu sou especial e que posso vir na caverna sempre que quiser. Tô todo bobo aqui entre os cristais.",
    });
  }
  const familiaresConhecidos = new Set(data.encounters.map((e) => e.npcKey));
  if (["fogo", "maria", "dama"].every((k) => familiaresConhecidos.has(k))) {
    const terceiro = data.encounters.find(
      (e) => ["fogo", "maria", "dama"].includes(e.npcKey) &&
        data.encounters.filter((x) => x.createdAt <= e.createdAt && ["fogo", "maria", "dama"].includes(x.npcKey))
          .map((x) => x.npcKey).filter((v, i, a) => a.indexOf(v) === i).length >= 3,
    );
    out.push({
      key: "tres-familiares", title: "Conheceu Fogo, Alma e A Dama",
      detail: "Fogo, Alma e A Dama já conversaram com ele — cada um do seu jeito, todos apontando para a mesma verdade.",
      at: terceiro?.createdAt ?? now, grande: true,
      fala: "Guardiã, já conheci o Fogo, a Alma e a Dama. Três jeitos bem diferentes de me ajudar. A pista da Dama eu guardo com respeito. Muito respeito. Tremendo, mas guardo.",
    });
  }
  if (
    (["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte"] as PerguntaKey[])
      .every((key) => valorCampo(state, key) != null)
  ) {
    out.push({
      key: "todas-as-respostas", title: "Encontrou todas as respostas",
      detail: "Quem ele era quando viveu, inteiro: nome, idade, profissão, onde morava, quem ele mais amava, um sonho que tinha, o ano e como morreu.",
      at: state.finalEm ?? now, grande: true,
    });
  }
  for (const d of [3, 7, 14, 30]) {
    if (dia >= d) out.push({
      key: `dia-${d}`, title: `${d} dias de vida`,
      detail: d === 7
        ? "Uma semana inteira vivendo na Praça do Cemitério, se conhecendo um pouco por dia."
        : `${d} dias de nova existência, vivendo do jeito dele.`,
      at: state.bornAt + (d - 1) * REAL_MS_PER_GHOST_DAY + 3 * REAL_MS_PER_GHOST_HOUR,
      grande: d === 7,
      fala: d === 7 ? "Guardiã, faz uma semana que eu acordei aqui. Uma semana inteira vivendo, aprendendo e me conhecendo um pouco por dia. Obrigado por acompanhar." : undefined,
    });
  }
  if (data.stories.length >= 5) {
    const quinta = data.stories[4];
    if (quinta) out.push({
      key: "cinco-historias", title: "Cinco histórias no Livro do Fantasma",
      detail: "Autor de verdade: cinco histórias inventadas (e algumas lembradas).",
      at: quinta.createdAt,
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Revela um campo de "Quem ele era (quando viveu)" da verdade única:
 * grava o valor descoberto, o fragmento de identidade, o pensamento do
 * momento e o registro no Diário. Marco da alma, comemoração na cena e
 * anúncio no Mortuário nascem na sincronização de progressão logo
 * depois, pelo caminho normal.
 */
export async function revelarCampoIdentidade(
  ctx: Ctx,
  state: StateRow,
  key: PerguntaKey,
  pelaRede: boolean,
  now: number,
): Promise<string> {
  const db = ctx.db<typeof schema>();
  const clock = ghostClockOf(state.bornAt, now);
  // Regra base: a resposta sai da verdade única gravada — a mesma que
  // todas as dicas recebidas apontam, sem nenhuma desmentir outra.
  const verdade = await ensureVerdadeDaVida(ctx, state);
  const valor = verdade[key];
  const rotulo = rotuloPergunta(key, key === "nome" ? valor : state.nome).toLowerCase();
  const encontrosDoCampo = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.pergunta, key))
    .orderBy(asc(schema.ghostNpcEncounters.id));
  const fontes = encontrosDoCampo.filter(
    (e, i) =>
      e.pista != null &&
      encontrosDoCampo.findIndex((x) => x.pista === e.pista) === i,
  );
  const nomesFontes = [...new Set(fontes.map((e) => npcDef(e.npcKey).nome))];
  const listaFontes = nomesFontes.length > 1
    ? `${nomesFontes.slice(0, -1).join(", ")} e ${nomesFontes[nomesFontes.length - 1]}`
    : (nomesFontes[0] ?? null);
  const memoriasDoCampo = (await db.select().from(schema.ghostStories)
    .where(eq(schema.ghostStories.kind, "memoria"))
    .orderBy(asc(schema.ghostStories.id)))
    .filter((m) => memoriaFalaDoDado(key, valor, m.title));
  const pistasRecebidas = fontes.map((e) => e.pista as string);
  const ligacao = ligacaoValor(key, valor, pistasRecebidas);
  const ligacaoMaiuscula = `${ligacao.charAt(0).toUpperCase()}${ligacao.slice(1)}`;
  // Explicação deste dado: quais dicas, de quem, e o que cada uma
  // dizia dele. Juntando as dicas, ele encontrou.
  const explicacao = explicacaoDescoberta(
    key,
    valor,
    fontes.map((e) => ({ quem: npcDef(e.npcKey).nome, pista: e.pista as string, ghostDay: e.ghostDay })),
    memoriasDoCampo.map((m) => m.title),
    pelaRede,
    key === "nome" ? valor : state.nome,
    state.genero,
  );
  const pensamento = genderize(
    explicacao.conclusao,
    state.genero,
    state.guardiaoTitulo,
  );
  const patch: Record<string, string | number | null> = {
    ultimaDescobertaDia: clock.day,
    thought: pensamento,
  };
  // Confirmou com o familiar e revelou: a conclusão pendente deste
  // campo se resolve e some (descoberta só existe a partir daqui).
  if (state.conclusaoPendente === key) {
    state.conclusaoPendente = null;
    patch.conclusaoPendente = null;
  }
  if (key === "nome") { state.nome = valor; patch.nome = valor; }
  if (key === "idade") { state.idadeDescoberta = valor; patch.idadeDescoberta = valor; }
  if (key === "profissao") { state.profissaoDescoberta = valor; patch.profissaoDescoberta = valor; }
  if (key === "ondeMorava") { state.ondeMoravaDescoberto = valor; patch.ondeMoravaDescoberto = valor; }
  if (key === "quemAmava") { state.quemAmavaDescoberto = valor; patch.quemAmavaDescoberto = valor; }
  if (key === "sonho") { state.sonhoDescoberto = valor; patch.sonhoDescoberto = valor; }
  if (key === "anoMorte") { state.anoMorteDescoberto = valor; patch.anoMorteDescoberto = valor; }
  if (key === "morte") { state.morteDescoberta = valor; patch.morteDescoberta = valor; }
  state.ultimaDescobertaDia = clock.day;
  state.thought = pensamento;
  await db.update(schema.ghostState).set(patch).where(eq(schema.ghostState.id, 1));
  await db.insert(schema.fragments).values({
    text: genderize(
      listaFontes
        ? `Descobriu ${rotulo}: ${valor}. Juntou as dicas de ${listaFontes} até encontrar: ${ligacao}.`
        : `Descobriu ${rotulo}: ${valor}. ${ligacaoMaiuscula}.`,
      state.genero,
      state.guardiaoTitulo,
    ),
    ghostDay: clock.day, createdAt: now,
  });
  // O pensamento da descoberta respeita o teto de 1 a cada 2h do relógio dele
  // (Rafa, 26/12/2026): a descoberta em si, o fragmento, o evento e o
  // aviso no Mortuário acontecem de qualquer jeito — só a entrada na
  // aba Pensamentos espera o intervalo, que nem todo pensamento.
  if (await pensamentoDentroDoLimite(ctx, now)) {
    await db.insert(schema.thoughts).values({
      kind: "identidade",
      text: pensamento,
      decision: null,
      context: `Descoberta · ${sceneDef(state.currentSceneId).nome}`,
      entryType: "pensamento",
      flowId: `${now}-descobriu-${key}`,
      spot: sceneDef(state.currentSceneId).nome,
      ghostDay: clock.day, ghostClock: clock.clock, createdAt: now,
    });
  }
  await addEventAt(ctx, state, "identidade",
    listaFontes
      ? `Ele descobriu ${rotulo}: ${valor}. Juntou as dicas de ${listaFontes} até encontrar: ${ligacao}.`
      : `Ele descobriu ${rotulo}: ${valor}. ${ligacaoMaiuscula}.`, now);
  // Descoberta avisa no Mortuário no formato da Rafa (24/12/2026):
  // "Guardiã! Descobri X... Meu X era Y!" — direto, sem o "tô
  // tremendo um pouco" de antes e sem contar como descobriu (o como
  // mora no popup da Identidade). O Guardião/Guardiã sai da escolha
  // dela pelo genderize da escrita.
  const candidato = rotuloCandidato(key, valor);
  const avisosDescoberta: Record<PerguntaKey, string> = {
    nome: `Guardiã! Descobri meu nome... Meu nome era ${valor}!`,
    idade: `Guardiã! Descobri minha idade... Minha idade era ${valor}!`,
    profissao: `Guardiã! Descobri minha profissão... Minha profissão era ${candidato}!`,
    ondeMorava: `Guardiã! Descobri onde eu morava... Eu morava ${candidato}!`,
    quemAmava: `Guardiã! Descobri quem eu mais amava... Quem eu mais amava era ${candidato}!`,
    sonho: `Guardiã! Descobri meu sonho... Meu sonho era ${candidato}!`,
    anoMorte: `Guardiã! Descobri o ano em que eu morri... Eu morri em ${valor}!`,
    morte: `Guardiã! Descobri como eu morri... ${valor.replace(/\.$/, "")}!`,
  };
  await addGhostMessageAt(
    ctx, state, "pensamento",
    avisosDescoberta[key],
    now,
  );
  return valor;
}


/**
 * Conclusão pendente de confirmação (Rafa, 23/12/2026): descobrir
 * um dado de "Quem ele era" só vale DEPOIS de confirmar com um
 * familiar. Concluir sozinho — pelo ritmo/rede de segurança ou pela
 * sineta de ouro — não revela nada: o campo fica guardado em
 * conclusaoPendente (a Identidade segue "Ainda descobrindo"), ele
 * registra que concluiu e, na próxima interação com um familiar,
 * apresenta a conclusão como chute; só o "acertou" do NPC revela
 * (o revelarCampoIdentidade limpa a pendência). Uma pendência por
 * vez: a próxima conclusão espera esta confirmar.
 */
export async function guardarConclusaoPendente(
  ctx: Ctx,
  state: StateRow,
  key: PerguntaKey,
  now: number,
): Promise<void> {
  if (state.conclusaoPendente) return;
  if (valorCampo(state, key) != null) return;
  const db = ctx.db<typeof schema>();
  state.conclusaoPendente = key;
  await db.update(schema.ghostState)
    .set({ conclusaoPendente: key })
    .where(eq(schema.ghostState.id, 1));
  const clock = ghostClockOf(state.bornAt, now);
  const jaPensou = (
    await db.select({ flowId: schema.thoughts.flowId }).from(schema.thoughts)
  ).some((t) => t.flowId?.endsWith(`-concluiu-${key}`));
  // A pendência é guardada de qualquer jeito; o pensamento dela só
  // entra dentro do teto de 1 a cada 2h do relógio dele (Rafa, 26/12/2026).
  if (!jaPensou && (await pensamentoDentroDoLimite(ctx, now))) {
    await db.insert(schema.thoughts).values({
      kind: "identidade",
      text: genderize(
        "Juntei as dicas na cabeça e acho que encontrei uma coisa sobre mim. Mas só acredito depois de confirmar com alguém que me conhecia. Vou perguntar pra um familiar.",
        state.genero,
        state.guardiaoTitulo,
      ),
      decision: null,
      context: `Conclusão para confirmar · ${sceneDef(state.currentSceneId).nome}`,
      entryType: "pensamento",
      flowId: `${now}-concluiu-${key}`,
      spot: sceneDef(state.currentSceneId).nome,
      ghostDay: clock.day, ghostClock: clock.clock, createdAt: now,
    });
  }
}

/**
 * País em que viveu TAMBÉM confirma (Rafa, 24/12/2026): de todos os
 * dados da Identidade, só cor favorita e animal favorito ele
 * descobre sozinho — o resto, país incluído, precisa do "acertou"
 * de um familiar. A lembrança do país (comida e moeda, depois das
 * dicas de onde morava) vira conclusão pendente "pais", sem revelar
 * nada; o chute da conversa com o familiar apresenta o país e só a
 * confirmação chama revelarPaisConfirmado. Uma pendência por vez,
 * igual aos 8 campos.
 */
export async function guardarConclusaoPendentePais(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<void> {
  if (state.conclusaoPendente) return;
  const db = ctx.db<typeof schema>();
  const [jaTem] = await db.select({ id: schema.ghostPreferences.id })
    .from(schema.ghostPreferences)
    .where(eq(schema.ghostPreferences.itemKey, "pais-onde-viveu"));
  if (jaTem) return;
  state.conclusaoPendente = "pais";
  await db.update(schema.ghostState)
    .set({ conclusaoPendente: "pais" })
    .where(eq(schema.ghostState.id, 1));
  const clock = ghostClockOf(state.bornAt, now);
  const jaPensou = (
    await db.select({ flowId: schema.thoughts.flowId }).from(schema.thoughts)
  ).some((t) => t.flowId?.endsWith("-concluiu-pais"));
  // Idem à conclusão comum: pendência guardada sempre, pensamento só
  // dentro do teto de 1 a cada 2h do relógio dele (Rafa, 26/12/2026).
  if (!jaPensou && (await pensamentoDentroDoLimite(ctx, now))) {
    await db.insert(schema.thoughts).values({
      kind: "identidade",
      text: genderize(
        "Lembrei do cheiro de uma comida e da moeda que eu usava, e acho que encontrei o país onde eu vivia. Mas só acredito depois de confirmar com alguém que me conhecia. Vou perguntar pra um familiar.",
        state.genero,
        state.guardiaoTitulo,
      ),
      decision: null,
      context: `Conclusão para confirmar · ${sceneDef(state.currentSceneId).nome}`,
      entryType: "pensamento",
      flowId: `${now}-concluiu-pais`,
      spot: sceneDef(state.currentSceneId).nome,
      ghostDay: clock.day, ghostClock: clock.clock, createdAt: now,
    });
  }
}

/**
 * O familiar confirmou o país no chute: só agora o País em que
 * viveu descobre de verdade — preferência gravada com quem
 * confirmou na nota, pendência limpa, ritmo de descoberta marcado
 * e o aviso no Mortuário no formato novo ("Guardiã! Descobri...").
 */
export async function revelarPaisConfirmado(
  ctx: Ctx,
  state: StateRow,
  quemConfirmou: string,
  now: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const verdade = verdadeDaVida(state);
  const pais = PAISES.find((p) => p.nome === verdade.pais);
  if (!pais) return;
  const lem = lembrancaDoPais(pais.nome);
  const descobriu = await discoverPreference(
    ctx, state, "pais-onde-viveu", "gosto",
    `País em que viveu: ${pais.nome}`,
    `Descobriu lembrando do cheiro de ${lem.comida} e da moeda que usava, ${lem.moeda}: vivia ${pais.onde}. Confirmou com ${quemConfirmou}.`,
    now,
  );
  if (!descobriu) return;
  const clock = ghostClockOf(state.bornAt, now);
  state.ultimaDescobertaDia = clock.day;
  const patch: { ultimaDescobertaDia: number; conclusaoPendente?: null } = {
    ultimaDescobertaDia: clock.day,
  };
  if (state.conclusaoPendente === "pais") {
    state.conclusaoPendente = null;
    patch.conclusaoPendente = null;
  }
  await db.update(schema.ghostState).set(patch)
    .where(eq(schema.ghostState.id, 1));
  await addEventAt(ctx, state, "identidade",
    `Ele descobriu o país em que viveu: ${pais.nome}. Lembrou de ${lem.comida} e de ${lem.moeda}, e quem confirmou foi ${quemConfirmou}.`, now);
  await addGhostMessageAt(
    ctx, state, "pensamento",
    `Guardiã! Descobri o país onde eu vivia... Meu país era ${pais.nome}!`,
    now,
  );
}

/**
 * Sineta de ouro (Rafa, 23/12/2026): ao achar e tocar a sineta da
 * capela, ele lembra de 1 informação que ainda faltava — uma só,
 * uma vez nesta vida. Quem encaixa é o campo faltando com mais
 * dicas já recebidas (empate: ordem dos 8 campos), sempre da
 * verdade única, sem desmentir dica nenhuma. A lembrança vira
 * conclusão pendente: só descobre depois de confirmar com um
 * familiar, que nem toda descoberta.
 */
export async function lembrarComSinetaDeOuro(
  ctx: Ctx,
  state: StateRow,
  now: number,
): Promise<void> {
  if (state.aguardandoAdjetivos || state.finalEstado || state.desmaiadoEm != null) return;
  const db = ctx.db<typeof schema>();
  const [sineta] = await db.select().from(schema.worldObjects)
    .where(eq(schema.worldObjects.kind, "sininho"));
  if (!sineta) return;
  const clock = ghostClockOf(state.bornAt, now);
  const inserted = await db.insert(schema.ghostDiscoveries).values({
    discoveryKey: "sineta-ouro-lembrou",
    sceneId: "capela",
    title: "A sineta de ouro tocou",
    detail: "Ele tocou a sineta de ouro da capela e o som alto e vivido trouxe de volta uma informação que ainda faltava.",
    spot: "altar da capela",
    ghostDay: clock.day,
    createdAt: now,
  }).onConflictDoNothing().returning({ id: schema.ghostDiscoveries.id });
  if (inserted.length === 0) return;
  const CAMPOS: PerguntaKey[] = ["nome","idade","profissao","ondeMorava","quemAmava","sonho","anoMorte","morte"];
  const faltando = CAMPOS.filter((k) => valorCampo(state, k) == null);
  if (faltando.length === 0) return;
  const encontros = await db.select().from(schema.ghostNpcEncounters);
  const pistas = (k: PerguntaKey) => encontros.filter((e) => e.pergunta === k && e.pista != null).length;
  const escolhido = [...faltando].sort((a,b) => pistas(b)-pistas(a) || CAMPOS.indexOf(a)-CAMPOS.indexOf(b))[0] as PerguntaKey;
  await guardarConclusaoPendente(ctx, state, escolhido, now);
}

/**
 * Dia em que cada NPC já encontrado fica liberado de verdade
 * (Rafa, 23/12/2026): UM NPC novo por dia dele, sem exceção de
 * cenário liberado nem de morador incorporado. Na ordem do primeiro
 * encontro, cada um libera no seu dia — se uma vida antiga já tinha
 * descoberto vários no mesmo dia (Dia 2 com 4 NPCs), os excedentes
 * esperam o dia deles para aparecer na cena e nos Familiares, sem
 * apagar encontro, diálogo nem dica já recebida.
 */
function diasLiberacaoNpc(
  encounters: Array<{ npcKey: string; ghostDay: number; createdAt: number; id: number }>,
  todosLiberados = false,
): Map<string, number> {
  const primeiros = new Map<string, { ghostDay: number; createdAt: number; id: number }>();
  for (const e of encounters) {
    // O Mestre não entra nesta fila (Rafa, 23/12/2026): ele é fixo
    // na Casa Assombrada desde o início de toda run e a primeira
    // interação com ele não conta como o NPC novo do dia — ele está
    // sempre liberado e não empurra a liberação de ninguém.
    // A Árvore Bendita também não (Rafa, 24/12/2026): moradora fixa
    // da Floresta, sempre habilitada e falante quando ele entra lá.
    if (e.npcKey === "mestre" || e.npcKey === "arvore") continue;
    const atual = primeiros.get(e.npcKey);
    if (
      !atual ||
      e.ghostDay < atual.ghostDay ||
      (e.ghostDay === atual.ghostDay && e.createdAt < atual.createdAt)
    ) {
      primeiros.set(e.npcKey, e);
    }
  }
  const ordenados = [...primeiros.entries()].sort(
    (a, b) =>
      a[1].ghostDay - b[1].ghostDay ||
      a[1].createdAt - b[1].createdAt ||
      a[1].id - b[1].id,
  );
  const liberacao = new Map<string, number>();
  let ultimoDia = 0;
  for (const [key, primeiro] of ordenados) {
    // Todos liberados nesta run (Rafa, 24/12/2026): sem a cascata de
    // 1 por dia — cada familiar libera no dia do primeiro encontro.
    const dia = todosLiberados
      ? primeiro.ghostDay
      : Math.max(primeiro.ghostDay, ultimoDia + 1);
    liberacao.set(key, dia);
    ultimoDia = dia;
  }
  return liberacao;
}

/**
 * Liberação de TODOS os familiares novos (Rafa, 24/12/2026 —
 * "Fogo e Alma aparecendo juntos do nada no Dia 1: Dia 1 só o
 * Mestre fixo + 1 NPC aleatório, um por dia"): a fila de 1 por dia
 * conta TODA reivindicação de "NPC novo" — primeiro encontro E
 * aparição como aguardando — em ordem cronológica, cada um
 * liberando no seu dia, o seguinte no mínimo no dia seguinte.
 * As travas antigas contavam só encontros (diasLiberacaoNpc) e a
 * visibilidade aceitava qualquer linha "aguardando": dois novos
 * podiam coexistir visíveis no mesmo dia (corrida de sorteios,
 * linha antiga, alavanca de teste). Com este mapa, o segundo novo
 * do dia NÃO aparece — nem na cena, nem nos Familiares — antes do
 * dia dele, venha a linha de onde vier. O Mestre não entra: fixo
 * em casa desde o início, fora da fila.
 */
function diasLiberacaoTodos(
  encounters: Array<{ npcKey: string; ghostDay: number; createdAt: number; id: number }>,
  npcs: Array<{ npcKey: string; status: string; encontros: number; apareceuEm: number | null }>,
  bornAt: number,
  todosLiberados = false,
): Map<string, number> {
  const reivindicacoes = new Map<string, { dia: number; instante: number; id: number }>();
  for (const e of encounters) {
    if (e.npcKey === "mestre" || e.npcKey === "arvore") continue;
    const atual = reivindicacoes.get(e.npcKey);
    if (!atual || e.ghostDay < atual.dia || (e.ghostDay === atual.dia && e.createdAt < atual.instante)) {
      reivindicacoes.set(e.npcKey, { dia: e.ghostDay, instante: e.createdAt, id: e.id });
    }
  }
  for (const n of npcs) {
    if (n.npcKey === "mestre" || n.npcKey === "arvore" || reivindicacoes.has(n.npcKey)) continue;
    if (n.status !== "aguardando" || n.encontros > 0 || n.apareceuEm == null) continue;
    reivindicacoes.set(n.npcKey, {
      dia: ghostClockOf(bornAt, n.apareceuEm).day,
      instante: n.apareceuEm,
      id: Number.MAX_SAFE_INTEGER,
    });
  }
  const ordenados = [...reivindicacoes.entries()].sort(
    (a, b) => a[1].dia - b[1].dia || a[1].instante - b[1].instante || a[1].id - b[1].id,
  );
  const liberacao = new Map<string, number>();
  let ultimoDia = 0;
  for (const [key, claim] of ordenados) {
    // Todos liberados nesta run (Rafa, 24/12/2026): sem a cascata de
    // 1 por dia — cada familiar libera no dia da reivindicação dele.
    const dia = todosLiberados
      ? claim.dia
      : Math.max(claim.dia, ultimoDia + 1);
    liberacao.set(key, dia);
    ultimoDia = dia;
  }
  return liberacao;
}

/**
 * Sincroniza progressão com a vida real dele: cria marcos que ainda não
 * existem (na primeira vez, todos retroativos a partir do histórico, sem
 * comemoração nem anúncio) e cuida dos familiares do dia: até 3 NPCs diferentes por dia
 * dele (só 1 se houver menos de 3 disponíveis), conversa com
 * prioridade e aviso no Mortuário a cada ida, dica nova sem repetir e
 * memória das conversas anteriores.
 */
export async function syncProgression(ctx: Ctx, state: StateRow, now: number): Promise<void> {
  if (state.aguardandoAdjetivos) return;
  // Tempo pausado congela tudo, progressão incluída.
  if (state.tempoPausadoEm != null) return;
  // Necessidade a 20%: travado esperando a Guardiã mandar cuidar —
  // sem familiar, sem descoberta, sem marco, sem nada.
  if (travadoPorCuidado(state)) return;
  // Desmaiado: sem familiar, sem descoberta, sem marco — só observar.
  if (state.desmaiadoEm != null) return;
  await lembrarComSinetaDeOuro(ctx, state, now);
  const db = ctx.db<typeof schema>();
  // Descoberta sem fonte volta para "Ainda descobrindo" (Rafa,
  // 23/12/2026): animal favorito descoberto sem conhecer o animal, ou
  // país descoberto sem dicas de onde morava, não vale — o campo só
  // encaixa de novo quando a fonte existir de verdade.
  // Ajustes da Rafa (24/12/2026): cor favorita e animal favorito
  // descobertos no Dia 3 ou antes também não valem (essas duas só
  // depois do Dia 3), e país descoberto sem a confirmação de um
  // familiar no chute volta igualmente — país agora confirma.
  {
    const encontrosReparo = await db.select().from(schema.ghostNpcEncounters);
    const [corPref] = await db
      .select()
      .from(schema.ghostPreferences)
      .where(eq(schema.ghostPreferences.itemKey, "cor-favorita"));
    if (corPref && corPref.ghostDay <= 3) {
      await db
        .delete(schema.ghostPreferences)
        .where(eq(schema.ghostPreferences.itemKey, "cor-favorita"));
    }
    const [animalPref] = await db
      .select()
      .from(schema.ghostPreferences)
      .where(eq(schema.ghostPreferences.itemKey, "animal-favorito"));
    if (animalPref) {
      const animal = ANIMAIS_NPC.find(
        (a) => animalPref.label.toLowerCase().endsWith(a.animal),
      );
      const conheceu =
        animal != null &&
        encontrosReparo.some((e) => e.npcKey === animal.npcKey);
      if (!conheceu || animalPref.ghostDay <= 3) {
        await db
          .delete(schema.ghostPreferences)
          .where(eq(schema.ghostPreferences.itemKey, "animal-favorito"));
      }
    }
    const [paisPref] = await db
      .select()
      .from(schema.ghostPreferences)
      .where(eq(schema.ghostPreferences.itemKey, "pais-onde-viveu"));
    if (paisPref) {
      const dicasOndeMorava = encontrosReparo.filter(
        (e) => e.pergunta === "ondeMorava" && e.pista != null,
      ).length;
      const confirmouPais = encontrosReparo.some(
        (e) =>
          e.dialogoJson.includes("O país onde eu vivia era") &&
          /acertou/i.test(e.dialogoJson),
      );
      if (
        (dicasOndeMorava < 2 && state.ondeMoravaDescoberto == null) ||
        !confirmouPais
      ) {
        await db
          .delete(schema.ghostPreferences)
          .where(eq(schema.ghostPreferences.itemKey, "pais-onde-viveu"));
      }
    }
  }
  // Seu Quitério (nome escolhido pela Rafa, 23/12/2026; antes "O
  // Calmo"): o nome gravado e os diálogos guardados acompanham.
  const quiterioRows = await db.select().from(schema.ghostNpcs)
    .where(eq(schema.ghostNpcs.npcKey, "calmo"));
  for (const row of quiterioRows) {
    const dialogoJson = row.dialogoJson?.replaceAll("O Calmo", "Seu Quitério") ?? null;
    if (row.nome !== "Seu Quitério" || dialogoJson !== row.dialogoJson) {
      await db.update(schema.ghostNpcs)
        .set({ nome: "Seu Quitério", dialogoJson, updatedAt: now })
        .where(eq(schema.ghostNpcs.id, row.id));
    }
  }
  const quiterioEncontros = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.npcKey, "calmo"));
  for (const enc of quiterioEncontros) {
    if (enc.dialogoJson.includes("O Calmo")) {
      await db.update(schema.ghostNpcEncounters)
        .set({ dialogoJson: enc.dialogoJson.replaceAll("O Calmo", "Seu Quitério") })
        .where(eq(schema.ghostNpcEncounters.id, enc.id));
    }
  }
  // Alma (nome escolhido pela Rafa, 23/12/2026; antes "Maria"): a
  // coruja passa a se chamar Alma em todos os lugares — cena,
  // Familiares, diálogos guardados e registros novos. O nome gravado,
  // os diálogos dela e o marco dos três familiares acompanham; o
  // histórico antigo de pensamentos/diário/mortuário fica como foi
  // vivido, e os registros novos já nascem falando Alma.
  const almaRows = await db.select().from(schema.ghostNpcs)
    .where(eq(schema.ghostNpcs.npcKey, "maria"));
  for (const row of almaRows) {
    const dialogoJson = row.dialogoJson?.replaceAll("Maria", "Alma") ?? null;
    if (row.nome !== "Alma" || dialogoJson !== row.dialogoJson) {
      await db.update(schema.ghostNpcs)
        .set({ nome: "Alma", dialogoJson, updatedAt: now })
        .where(eq(schema.ghostNpcs.id, row.id));
    }
  }
  const almaEncontros = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.npcKey, "maria"));
  for (const enc of almaEncontros) {
    if (enc.dialogoJson.includes("Maria")) {
      await db.update(schema.ghostNpcEncounters)
        .set({ dialogoJson: enc.dialogoJson.replaceAll("Maria", "Alma") })
        .where(eq(schema.ghostNpcEncounters.id, enc.id));
    }
  }
  const marcosAlma = await db.select().from(schema.ghostMilestones)
    .where(eq(schema.ghostMilestones.milestoneKey, "tres-familiares"));
  for (const marco of marcosAlma) {
    if (marco.title.includes("Maria") || marco.detail.includes("Maria")) {
      await db.update(schema.ghostMilestones)
        .set({
          title: marco.title.replaceAll("Maria", "Alma"),
          detail: marco.detail.replaceAll("Maria", "Alma"),
        })
        .where(eq(schema.ghostMilestones.id, marco.id));
    }
  }
  // Árvore Bendita (nome corrigido pela Rafa, 24/12/2026; antes
  // "Árvore Bem dita", e antes ainda "Árvore Bonita"): o nome
  // gravado e os diálogos guardados acompanham, na cena e nos
  // Familiares. Ela é protetora — plantada à meia-noite
  // pelo Mestre — e os avisos dela são para Fantasminha não se
  // iludir achando que todo mundo quer ajudar.
  const arvoreRows = await db.select().from(schema.ghostNpcs)
    .where(eq(schema.ghostNpcs.npcKey, "arvore"));
  for (const row of arvoreRows) {
    const dialogoJson = row.dialogoJson
      ?.replaceAll("Árvore Bonita", "Árvore Bendita")
      .replaceAll("Árvore Bem dita", "Árvore Bendita") ?? null;
    if (row.nome !== "Árvore Bendita" || dialogoJson !== row.dialogoJson) {
      await db.update(schema.ghostNpcs)
        .set({ nome: "Árvore Bendita", dialogoJson, updatedAt: now })
        .where(eq(schema.ghostNpcs.id, row.id));
    }
  }
  const arvoreEncontros = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.npcKey, "arvore"));
  for (const enc of arvoreEncontros) {
    if (enc.dialogoJson.includes("Árvore Bonita") || enc.dialogoJson.includes("Árvore Bem dita")) {
      await db.update(schema.ghostNpcEncounters)
        .set({
          dialogoJson: enc.dialogoJson
            .replaceAll("Árvore Bonita", "Árvore Bendita")
            .replaceAll("Árvore Bem dita", "Árvore Bendita"),
        })
        .where(eq(schema.ghostNpcEncounters.id, enc.id));
    }
  }
  let data = await loadProgressionData(ctx);
  // "Quem ele era (quando viveu)": ele descobre sozinho quando as pistas
  // encaixam (dicas dos familiares + fragmentos de memória + vivência) —
  // nunca por dado pronto da Guardiã nem de NPC. A certeza nasce uma vez
  // e fica, sempre da mesma verdade única.
  // Memórias que falam DESTE dado (Rafa, 24/12/2026 — revisão de
  // todas as regras): Fragmento de Memória de outro assunto não
  // fecha campo nenhum. Antes a conta era global (qualquer 4
  // memórias + 2 dicas fechavam qualquer campo, e 6 memórias
  // fechavam a morte até sem dica): era atalho. Agora cada campo só
  // fecha com as dicas dele e as memórias dele.
  const verdadeFecho = verdadeDaVida(state);
  const memoriasDoCampo = (key: PerguntaKey) =>
    data.stories.filter(
      (st) =>
        st.kind === "memoria" &&
        memoriaFalaDoDado(key, verdadeFecho[key], st.title),
    ).length;
  const pistasDe = (key: PerguntaKey) =>
    data.encounters.filter((e) => e.pergunta === key).length;
  const clockAgora = ghostClockOf(state.bornAt, now);
  const CAMPOS: PerguntaKey[] = [
    "nome", "idade", "profissao", "ondeMorava",
    "quemAmava", "sonho", "anoMorte", "morte",
  ];
  const revelarCampo = async (key: PerguntaKey, pelaRede: boolean) => {
    await revelarCampoIdentidade(ctx, state, key, pelaRede, now);
    data = await loadProgressionData(ctx);
  };
  // Limite (Rafa, 23/12/2026): até o Dia 5, no máximo 1 descoberta
  // por dia; do Dia 6, no máximo 2. Se mais campos encaixariam hoje,
  // o de mais dicas encaixa primeiro e o resto espera o dia seguinte.
  let vagasHoje = Math.max(
    0,
    limiteDescobertasDia(clockAgora.day) -
      (await descobertasNoDia(ctx, clockAgora.day)),
  );
  // Confirmação com NPC (Rafa, 23/12/2026): concluir não revela
  // sozinho. Quando a lógica das dicas fecha um campo (3 dicas, ou 2
  // dicas com memórias suficientes), ele apresenta a conclusão como
  // chute ao familiar da interação — 1 chute por dia dele, na 6ª
  // linha do diálogo — e o NPC confirma ou nega. Confirmou, o campo
  // descobre; negou (conta ainda aberta, com 2 dicas), ele guarda o
  // não e continua juntando peça, sem nenhuma dica ser desmentida.
  // O chute em si é montado lá embaixo, na conversa do dia.
  const campoFechou = (key: PerguntaKey, pistas: number) =>
    pistas >= 3 ||
    (pistas >= 2 && memoriasDoCampo(key) >= 2) ||
    (key === "morte" && pistas >= 1 && memoriasDoCampo(key) >= 3);
  // Sono apertando, ele pode errar a conclusão da dica: o chute
  // espera ele descansar. Nenhuma pista se perde nem é desmentida —
  // só a certeza nasce depois do sono, com a cabeça no lugar.
  if (state.sono < 35) vagasHoje = 0;
  // Ritmo de descoberta (Rafa, 23/12/2026; ajustado em 24/12/2026):
  // até 50% da barra "Se conhecendo" (menos de 4 dos 8 campos), no
  // máximo 2 dias dele sem descobrir um campo — não pode passar de
  // 2 dias sem descobrir nada; depois de 50%, o intervalo é aleatório
  // (4 a 10 dias, sorteio estável do ciclo). Quem encaixa é o campo
  // faltando com mais dicas juntadas, sempre da verdade única, sem
  // nenhuma dica ser desmentida.
  const extrasAgora = data.preferences.filter((pref) =>
    ["cor-favorita", "pais-onde-viveu", "animal-favorito"].includes(pref.itemKey),
  ).length;
  const descobertosAgora =
    CAMPOS.filter((key) => valorCampo(state, key) != null).length + extrasAgora;
  const intervaloDescoberta = descobertosAgora <= 5
    ? 2
    : 4 + ((state.ultimaDescobertaDia * 7 + descobertosAgora * 13) % 7);
  const naoDescobertos = CAMPOS.filter((key) => valorCampo(state, key) == null);
  // Descoberta só após confirmar com NPC (Rafa, 23/12/2026): o
  // ritmo/rede NÃO revela mais direto — nem em casa, nem em lugar
  // nenhum. Vencido o intervalo, ele apenas CONCLUI o campo de mais
  // dicas: a conclusão fica pendente (conclusaoPendente) e ele vai
  // sozinho interagir com um familiar para confirmar; o chute da
  // conversa abaixo apresenta essa conclusão (campoDaRede) e só o
  // "acertou" do NPC chama revelarCampo. Pendência já guardada
  // continua valendo até confirmar, sem concluir outra por cima.
  // Revisão de TODAS as regras (Rafa, 24/12/2026): conclusão da rede
  // exige pelo menos 1 dica recebida DAQUELE campo — sem dica
  // nenhuma, não há o que concluir (a rede escolhia até campo com
  // zero dicas, na ordem da lista). E conclusão pendente NÃO se
  // confirma sozinha: ver candidatosChute, lá embaixo — pendente sem
  // o campo fechado pelas dicas só vira chute errado apresentável
  // (o NPC nega) ou nem vira chute.
  let campoDaRede: PerguntaKey | null =
    state.conclusaoPendente != null &&
    naoDescobertos.includes(state.conclusaoPendente as PerguntaKey)
      ? (state.conclusaoPendente as PerguntaKey)
      : null;
  if (
    !campoDaRede &&
    naoDescobertos.length > 0 &&
    clockAgora.day - state.ultimaDescobertaDia >= intervaloDescoberta
  ) {
    const comDica = naoDescobertos.filter((key) => pistasDe(key) >= 1);
    if (comDica.length > 0) {
      campoDaRede = [...comDica].sort(
        (a, b) => pistasDe(b) - pistasDe(a) || CAMPOS.indexOf(a) - CAMPOS.indexOf(b),
      )[0] as PerguntaKey;
      await guardarConclusaoPendente(ctx, state, campoDaRede, now);
    }
  }
  // Extras obrigatórios (Rafa, 23/12/2026): cor favorita, país e
  // animal favorito também precisam fechar para transcender. Se o
  // ritmo venceu e só falta extra, um extra encaixa — sempre da
  // verdade única, com a fonte dele (jardim, dicas, animal conhecido)
  // já vivida na run; sem fonte ainda, espera a fonte existir.
  // Ajustes da Rafa (24/12/2026): cor e animal só encaixam DEPOIS
  // do Dia 3, e o país não encaixa mais direto — vira conclusão
  // pendente para confirmar com um familiar, que nem os 8 campos.
  if (
    naoDescobertos.length === 0 &&
    extrasAgora < 3 &&
    clockAgora.day - state.ultimaDescobertaDia >= intervaloDescoberta
  ) {
    const verdadeExtras = verdadeDaVida(state);
    const temExtra = (key: string) =>
      data.preferences.some((pref) => pref.itemKey === key);
    const animalExtra = ANIMAIS_NPC.find(
      (a) => a.animal === verdadeExtras.animalFavorito,
    );
    const conheceuAnimalExtra =
      animalExtra != null &&
      data.encounters.some((e) => e.npcKey === animalExtra.npcKey);
    const dicasOnde = data.encounters.filter(
      (e) => e.pergunta === "ondeMorava" && e.pista != null,
    ).length;
    let revelouExtra = false;
    if (!temExtra("cor-favorita") && clockAgora.day > 3) {
      revelouExtra = await discoverPreference(
        ctx, state, "cor-favorita", "gosto",
        `Cor favorita: ${verdadeExtras.corFavorita}`,
        `Descobriu olhando o jardim de rosas da Praça: a cor dele é ${verdadeExtras.corFavorita}. “${fraseBuque(verdadeExtras.corFavorita)}”`,
        now,
      );
    } else if (!temExtra("animal-favorito") && conheceuAnimalExtra && animalExtra && clockAgora.day > 3) {
      revelouExtra = await discoverPreference(
        ctx, state, "animal-favorito", "gosto",
        `Animal favorito: ${animalExtra.animal}`,
        `Descobriu depois de conhecer ${animalExtra.nomeNpc}: conviver com ${animalExtra.nomeNpc} fez encaixar que o animal favorito sempre foi ${animalExtra.animal}. “${animalExtra.frase}”`,
        now,
      );
    } else if (!temExtra("pais-onde-viveu") && (dicasOnde >= 2 || state.ondeMoravaDescoberto != null)) {
      await guardarConclusaoPendentePais(ctx, state, now);
    }
    if (revelouExtra) {
      state.ultimaDescobertaDia = clockAgora.day;
      await db.update(schema.ghostState)
        .set({ ultimaDescobertaDia: clockAgora.day })
        .where(eq(schema.ghostState.id, 1));
      data = await loadProgressionData(ctx);
    }
  }
  // Objetivo do jogo alcançado: os 11 dados de "Quem ele era (quando
  // viveu)" descobertos — barra "Se conhecendo" em 100%, baseada só
  // neles. O jogo acaba sozinho (Rafa, 23/12/2026), sem esperar
  // resposta: ele transcende onde estiver, agradece ao Guardião/à
  // Guardiã no Mortuário e segue para a covinha dele na Praça do
  // Cemitério, para descansar em paz. As fases seguintes (seguindo aos
  // 6s, concluído aos 16s) quem anda é o advanceWorld, a partir de
  // finalEm; aqui só nasce a transcendência, uma única vez.
  const extrasFinais = data.preferences.filter((pref) =>
    ["cor-favorita", "pais-onde-viveu", "animal-favorito"].includes(pref.itemKey),
  ).length;
  if (
    !state.finalEstado &&
    CAMPOS.every((key) => valorCampo(state, key) != null) &&
    extrasFinais >= 3
  ) {
    state.finalEstado = "transcendendo";
    state.finalEm = now;
    state.thought = genderize(
      "Eu lembrei de tudo. Eu sei quem eu era. Obrigado por tudo, Guardiã. 🖤",
      state.genero,
      state.guardiaoTitulo,
    );
    await db.update(schema.ghostState)
      .set({ finalEstado: state.finalEstado, finalEm: now, thought: state.thought })
      .where(eq(schema.ghostState.id, 1));
    await db.insert(schema.messages).values({
      sender: "fantasminha", kind: "agradecimento", espontanea: 0,
      text: genderize(
        `Guardiã... eu encontrei todas as respostas. Sei quem eu era quando vivi: ${state.nome}, ${state.idadeDescoberta}, ${state.profissaoDescoberta?.toLowerCase()}. Morava ${state.ondeMoravaDescoberto?.toLowerCase()}, quem eu mais amava era ${state.quemAmavaDescoberto?.toLowerCase()} e sonhava ${state.sonhoDescoberto?.toLowerCase()}. Parti em ${state.anoMorteDescoberto}. ${state.morteDescoberta} Obrigado por me acompanhar, por conversar comigo e por acreditar que eu conseguia descobrir sozinho. Tô indo pra minha covinha, do lado da vizinha, descansar de verdade. Obrigado por tudo. 🖤`,
        state.genero,
        state.guardiaoTitulo,
      ),
      ghostDay: clockAgora.day, ghostClock: clockAgora.clock, createdAt: now,
    });
    await addEventAt(ctx, state, "identidade",
      "Ele descobriu tudo sobre quem era quando viveu, agradeceu à Guardiã e começou a transcender, a caminho da covinha dele.", now);
    data = await loadProgressionData(ctx);
  }
  const existing = await db.select().from(schema.ghostMilestones);
  const primeiraSincronia = existing.length === 0;
  const known = new Set(existing.map((m) => m.milestoneKey));

  const novos: MilestoneCandidate[] = milestoneCandidates(state, data, now)
    .filter((c) => !known.has(c.key));
  novos.sort((a, b) => a.at - b.at);
  for (const marco of novos) {
    const clock = ghostClockOf(state.bornAt, Math.min(marco.at, now));
    await db.insert(schema.ghostMilestones).values({
      milestoneKey: marco.key,
      title: genderize(
        registroComNome(marco.title, state.nome, state.genero),
        state.genero,
        state.guardiaoTitulo,
      ),
      detail: genderize(
        registroComNome(marco.detail, state.nome, state.genero),
        state.genero,
        state.guardiaoTitulo,
      ),
      ghostDay: clock.day, ghostClock: clock.clock,
      createdAt: Math.min(marco.at, now),
      retroativo: primeiraSincronia ? 1 : 0,
      celebradoEm: primeiraSincronia ? now : null,
    });
  }
  // Marco NÃO anuncia mais no Mortuário (Rafa, 24/12/2026): o
  // Mortuário espontâneo é só aviso de descoberta e pedido. Os
  // Marcos da alma continuam registrados e aparecem na Identidade;
  // a vida dele ficou linear, sem capítulos — ele só vive.

  // --- Familiares do dia: 1 NPC novo por dia, no máximo -----------------
  // Normaliza registros da regra antiga (capítulo/trava): quem já conversou
  // vira familiar conhecido com o encontro registrado; quem estava na fila
  // sem nunca aparecer some (ainda não descoberto).
  const hoje = ghostClockOf(state.bornAt, now).day;
  for (const row of data.npcs) {
    const defRow = npcDef(row.npcKey);
    if (
      row.sceneId !== defRow.sceneId ||
      row.spot !== defRow.spot ||
      row.x !== defRow.x ||
      row.y !== defRow.y
    ) {
      await db.update(schema.ghostNpcs).set({
        sceneId: defRow.sceneId, spot: defRow.spot, x: defRow.x, y: defRow.y,
        updatedAt: now,
      }).where(eq(schema.ghostNpcs.id, row.id));
      row.sceneId = defRow.sceneId;
      row.spot = defRow.spot;
      row.x = defRow.x;
      row.y = defRow.y;
    }
    const statusAntigo = row.status as string;
    if (statusAntigo === "na_fila") {
      await db.delete(schema.ghostNpcs).where(eq(schema.ghostNpcs.id, row.id));
    } else if (statusAntigo === "travado") {
      const diaEncontro = row.ghostDay ?? ghostClockOf(state.bornAt, row.interagiuEm ?? now).day;
      if (
        row.pergunta && row.pista && row.dialogoJson &&
        !data.encounters.some((e) => e.npcKey === row.npcKey)
      ) {
        await db.insert(schema.ghostNpcEncounters).values({
          npcKey: row.npcKey, ghostDay: diaEncontro,
          ghostClock: row.ghostClock ?? "12:00",
          pergunta: row.pergunta, pista: row.pista,
          dialogoJson: row.dialogoJson, createdAt: row.interagiuEm ?? now,
        }).onConflictDoNothing();
      }
      await db.update(schema.ghostNpcs).set({
        status: "conhecido", encontros: Math.max(1, row.encontros),
        ultimoEncontroDia: diaEncontro, updatedAt: now,
      }).where(eq(schema.ghostNpcs.id, row.id));
    }
  }
  // Textos gerados na regra antiga (capítulo/trava) são atualizados para
  // a narrativa diária dos familiares — sem apagar o histórico.
  const marcoAntigo = await db.select().from(schema.ghostMilestones)
    .where(eq(schema.ghostMilestones.milestoneKey, "primeira-visita"));
  for (const marco of marcoAntigo) {
    if (marco.title.includes("visita de capítulo")) {
      await db.update(schema.ghostMilestones).set({
        title: marco.title.replace("Primeira visita de capítulo", "Primeiro familiar"),
        detail: "A primeira conversa com um familiar: uma pista — e o começo de uma amizade.",
      }).where(eq(schema.ghostMilestones.id, marco.id));
    }
  }
  const pensamentosAntigos = await db.select().from(schema.thoughts)
    .where(eq(schema.thoughts.kind, "descoberta"));
  for (const pensamento of pensamentosAntigos) {
    const corrigido = pensamento.text
      .replace("voltou a dormir — e não acorda mais pra conversar", "voltou a dormir nos degraus")
      .replace("ficou pousada, imóvel. Não conversa mais — mas a pista ficou comigo", "ficou pousada lá em cima. A pista ficou comigo")
      .replace("Agora a sombra ficou parada e muda, e não fala mais comigo. A pista, eu guardei", "A pista, eu guardei");
    if (corrigido !== pensamento.text) {
      await db.update(schema.thoughts).set({ text: corrigido })
        .where(eq(schema.thoughts.id, pensamento.id));
    }
  }
  // A fala de acerto da Navy ganhou mais 3 R a pedido da Rafa
  // ("ERRRRR...."): a conversa da porta já registrada na página dela
  // acompanha a fala nova, sem apagar o resto do diálogo.
  const [navyRow] = await db.select().from(schema.ghostNpcs)
    .where(eq(schema.ghostNpcs.npcKey, "navy"));
  if (navyRow?.dialogoJson?.includes('"ERR....')) {
    await db.update(schema.ghostNpcs).set({
      dialogoJson: navyRow.dialogoJson.replace('"ERR....', '"ERRRRR....'),
      updatedAt: now,
    }).where(eq(schema.ghostNpcs.id, navyRow.id));
  }
  // O Mestre é fixo em casa desde o início de toda run (Rafa,
  // 23/12/2026): se a linha dele não existe (vida antiga, de antes
  // desta regra), ela nasce agora — ele já mora na casinha, sentado
  // na poltrona, sem ser descoberta de dia nenhum.
  if (!data.npcs.some((n) => n.npcKey === "mestre")) {
    const defMestre = npcDef("mestre");
    await db.insert(schema.ghostNpcs).values({
      npcKey: "mestre", nome: defMestre.nome, capitulo: state.capitulo,
      status: "conhecido", sceneId: defMestre.sceneId, spot: defMestre.spot,
      x: defMestre.x, y: defMestre.y, pergunta: null, pista: null,
      dialogoJson: null, apareceuEm: state.bornAt, interagiuEm: null,
      ghostDay: null, ghostClock: null, encontros: 0,
      ultimoEncontroDia: null, anuncioEncontroEm: null,
      createdAt: state.bornAt, updatedAt: now,
    });
    data = await loadProgressionData(ctx);
  }
  // UM NPC novo por dia (Rafa, 23/12/2026) — sem morador incorporado
  // de uma vez: cenário liberado NÃO coloca ninguém em cena. Antes
  // da primeira aparição o cenário não contém o NPC; ele só aparece
  // no dia em que é o novo do dia (aguardando a primeira conversa) e
  // aí fica para sempre no lugar dele. Linha antiga de morador que
  // nunca conversou (incorporado só porque o lugar liberou — caverna
  // depois da Navy, Floresta, Rio, Rua, Salão Grande) sai da cena e
  // dos Familiares até chegar o dia dele de verdade. A Navy é a
  // exceção da porta: ela aparece barrando a caverna. O Mestre é a
  // exceção da casa: fixo na poltrona desde o início da run.
  {
    const chavesComEncontro = new Set(data.encounters.map((e) => e.npcKey));
    for (const row of data.npcs) {
      if (
        row.status === "conhecido" &&
        row.encontros === 0 &&
        !chavesComEncontro.has(row.npcKey) &&
        row.npcKey !== "mestre" &&
        !(row.npcKey === "navy" && (state.navyLiberado || navyDesafioAtivo(state))) &&
        // Moradores do Salão nesta run de teste (Farrapa e Seu Brasa)
        // ficam, mesmo sem conversa ainda — que nem o Mestre em casa.
        !(state.salaoAbertoTeste === 1 && row.sceneId === "salao")
      ) {
        await db.delete(schema.ghostNpcs).where(eq(schema.ghostNpcs.id, row.id));
      }
    }
  }
  data = await loadProgressionData(ctx);
  const encontrosHoje = data.encounters.filter((e) => e.ghostDay === hoje);
  const chavesHoje = new Set(encontrosHoje.map((e) => e.npcKey));
  // Primeira interação com O Mestre não conta (Rafa, 23/12/2026):
  // a conversa de boas-vindas com ele não é o NPC novo do dia, não
  // ocupa a vaga de conversa do dia e não empurra o respiro — no
  // Dia 1 (e em qualquer dia em que ela aconteça) ele ainda pode
  // descobrir mais 1 NPC aleatório, seguindo a regra diária.
  const primeiroEncontroMestre = data.encounters.find((e) => e.npcKey === "mestre");
  const encontrosHojeContaveis = encontrosHoje.filter(
    (e) => e.id !== primeiroEncontroMestre?.id,
  );
  // NPCs disponíveis são os que moram em lugares onde ele já pode ir:
  // cemitério e casinha sempre; capela só depois da permissão; e os
  // moradores da caverna só depois que a Navy libera a entrada.
  // Ritmo (Rafa, 23/12/2026): ele descobre no máximo UM NPC novo por
  // dia dele. Conversa com dica: com mais de 3 NPCs liberados, até 2
  // NPCs por dia; com 3 ou menos liberados, só 1 por dia. A segunda
  // conversa do dia, quando existe, é sempre com quem ele já conhece.
  const cenasAcessiveis = new Set(
    data.scenes.filter((sc) => sc.status === "liberado").map((sc) => sc.id),
  );
  if (!state.navyLiberado) cenasAcessiveis.delete("caverna");
  if (state.testeTravadoCapela) {
    for (const cenaId of [...cenasAcessiveis]) {
      if (cenaId !== "capela") cenasAcessiveis.delete(cenaId);
    }
  }
  // Caverna (Rafa, 23/12/2026): só a Navy primeiro. Os outros
  // moradores da caverna só entram no rodízio depois que ele já
  // conversou com ela — e aí vale o ritmo de sempre, 1 NPC novo por
  // dia.
  const jaFalouComNavy = data.encounters.some((e) => e.npcKey === "navy");
  const defsAcessiveis = NPC_DEFS.filter(
    (d) =>
      cenasAcessiveis.has(d.sceneId) &&
      (d.sceneId !== "caverna" || d.key === "navy" || jaFalouComNavy),
  );
  // Liberados de verdade = já descobertos E com o dia de liberação
  // chegado (um novo por dia, na ordem do primeiro encontro). É essa
  // conta — não a de definições em lugares abertos — que manda no
  // ritmo de conversa: mais de 3 liberados, até 2 conversas por dia;
  // 3 ou menos, só 1 por dia. No começo da vida é 1 por dia, até o
  // quarto familiar ser descoberto.
  const liberacaoNpc = diasLiberacaoNpc(data.encounters, state.todosLiberadosTeste === 1);
  // Fila única de NPC novo (Rafa, 24/12/2026): encontros + aparições
  // aguardando, 1 por dia — Dia 1 é só o Mestre fixo + 1 aleatório.
  const liberacaoTodos = diasLiberacaoTodos(data.encounters, data.npcs, state.bornAt, state.todosLiberadosTeste === 1);
  const npcLiberado = (key: string) =>
    key === "mestre" || key === "arvore"
      ? true
      : state.testeTravadoCapela && npcDef(key).sceneId === "capela"
        ? true
        : (liberacaoNpc.get(key) ?? Number.POSITIVE_INFINITY) <= hoje;
  const liberadosAgora = data.npcs.filter(
    (n) =>
      n.encontros > 0 &&
      npcLiberado(n.npcKey) &&
      defsAcessiveis.some((d) => d.key === n.npcKey),
  ).length;
  const limiteDicasHoje = liberadosAgora > 3 ? 2 : 1;
  // NPC novo de hoje: primeiro encontro hoje, liberação de um
  // excedente antigo caindo hoje, ou aparição (aguardando) de alguém
  // ainda não conhecido hoje. Já teve um: nenhum outro novo entra
  // hoje — a segunda conversa, quando existe, é com quem já conhece.
  const chavesJaEncontradas = new Set(
    data.encounters.filter((e) => npcLiberado(e.npcKey)).map((e) => e.npcKey),
  );
  const apareceuHoje = (row: (typeof data.npcs)[number]) =>
    row.apareceuEm != null &&
    ghostClockOf(state.bornAt, row.apareceuEm).day === hoje;
  const novoHoje =
    encontrosHojeContaveis.some(
      (e) => data.encounters.filter((x) => x.npcKey === e.npcKey).length === 1,
    ) ||
    [...liberacaoNpc.values()].some((dia) => dia === hoje) ||
    data.npcs.some(
      (n) =>
        n.status === "aguardando" &&
        n.encontros === 0 &&
        n.npcKey !== "mestre" &&
        apareceuHoje(n),
    );
  const podeReceberDica =
    !state.finalEstado &&
    perguntasProgresso(state, data).some((pergunta) => pergunta.etapa < 3);
  // Um aguardando por vez: ele prioriza esse familiar, conversa, e só
  // então o próximo da fila do dia é sorteado. Aguardando inválido
  // (limite do dia já batido, familiar que já deu dica hoje, lugar que
  // ele não alcança ou fila duplicada) volta a ser só morador do
  // cenário, sem apagar o histórico.
  const aguardandoRows = data.npcs.filter((n) => n.status === "aguardando");
  // 1 NPC novo por dia até achar todos (Rafa, 24/12/2026): familiar
  // novo aparece e conversa mesmo quando as dicas de identidade já
  // fecharam (podeReceberDica falso) — a descoberta dele não depende
  // de dica sobrando. E conversa de retorno nunca queima a última
  // vaga do dia enquanto o NPC novo de hoje ainda não foi descoberto.
  // NPC novo SORTEÁVEL hoje (correção de 24/12/2026): acessível,
  // ainda não descoberto E com o portão da fila aberto para ele —
  // a mesma conta do sorteio, lá embaixo. A reserva da última vaga
  // do dia só pode valer para quem pode mesmo aparecer hoje. Com
  // os 5 familiares novos desta leva (Pantera, Homem Rico,
  // Malandro, Pirata e Malandra) ainda sem nenhum encontro, o
  // "resta NPC novo" antigo ficou verdade para sempre, mas o
  // portão da fila nunca abria para eles (18 reivindicações
  // antigas ≥ Dia 14): a vaga ficava reservada para ninguém, toda
  // conversa de retorno promovida era rebaixada na sincronização
  // seguinte e outra entrava no lugar — a bolinha verde nunca
  // resolvia, o anúncio da ida zerava e nenhum diálogo nascia
  // (e, com um aguardando sempre pendente, Livro e Mortuário
  // espontâneos ficavam eternamente esperando a prioridade).
  // Nesta run de tudo liberado (todosLiberadosTeste) a fila não
  // tem cascata — diasLiberacaoTodos já libera cada um no dia da
  // reivindicação dele —, então NPC novo é sorteável de verdade.
  const novoNpcSorteavelHoje = defsAcessiveis.some(
    (d) =>
      !data.encounters.some((e) => e.npcKey === d.key) &&
      (state.todosLiberadosTeste === 1 ||
        liberacaoTodos.has(d.key) ||
        liberacaoTodos.size < hoje),
  );
  const aguardandoValido = (row: (typeof aguardandoRows)[number]) =>
    !chavesHoje.has(row.npcKey) &&
    defsAcessiveis.some((d) => d.key === row.npcKey) &&
    (podeReceberDica || row.encontros === 0) &&
    !(
      row.encontros > 0 &&
      !novoHoje &&
      novoNpcSorteavelHoje &&
      encontrosHojeContaveis.length + 1 >= limiteDicasHoje
    ) &&
    // Um NPC novo por dia: aguardando que ele ainda não
    // conhece só fica se ele mesmo é o novo de hoje (apareceu
    // hoje) ou se nenhum novo entrou hoje. Excedente antigo
    // ainda não liberado também não conversa antes do dia dele.
    // E pela fila única (encontros + aparições): aguardando cuja
    // liberação cai depois de hoje é excedente do dia — sai da
    // cena até o dia dele, mesmo que tenha aparecido hoje junto
    // de outro novo (Fogo + Alma no Dia 1 não acontece mais).
    // EXCEÇÃO — O Mestre (correção de 24/12/2026): ele é fixo na
    // casinha e fica FORA da fila (diasLiberacaoTodos o ignora de
    // propósito), então a consulta à fila devolvia "nunca liberado"
    // para ele e o aguardando dele nunca era válido antes da
    // primeira conversa: ele era rebaixado e re-promovido a cada
    // sincronização, o anúncio da ida renascia do zero e a conversa
    // de boas-vindas nunca acontecia. Mestre não passa pela fila.
    (row.encontros === 0
      ? row.npcKey === "mestre" ||
        row.npcKey === "arvore" ||
        ((!novoHoje || apareceuHoje(row)) &&
          // Na run de tudo liberado não há cascata na fila: quem
          // foi promovido pelo sorteio é o novo do dia dele.
          (state.todosLiberadosTeste === 1 ||
            (liberacaoTodos.get(row.npcKey) ?? Number.POSITIVE_INFINITY) <= hoje))
      : npcLiberado(row.npcKey));
  let aguardando =
    encontrosHojeContaveis.length < limiteDicasHoje
      ? // O novo do dia conversa primeiro: enquanto hoje ainda não
        // teve NPC novo, um aguardando para ser descoberto tem
        // prioridade sobre qualquer conversa de retorno.
        (!novoHoje
          ? (aguardandoRows.find(
              (row) => row.encontros === 0 && aguardandoValido(row),
            ) ?? aguardandoRows.find(aguardandoValido))
          : // Com o novo do dia já dentro, ele conversa primeiro:
            // o Mestre (válido fora da fila) só é a vez quando
            // nenhum outro aguardando válido está na frente.
            (aguardandoRows.find(
              (row) => row.npcKey !== "mestre" && aguardandoValido(row),
            ) ?? aguardandoRows.find(aguardandoValido)))
      : undefined;
  for (const row of aguardandoRows) {
    if (row.id === aguardando?.id) continue;
    if (row.npcKey === "mestre") {
      // O Mestre nunca some da casa: aguardando fora da vez dele só
      // volta a ser morador da poltrona, sem apagar a linha. ANTES
      // da primeira conversa, nem isso (correção de 24/12/2026):
      // rebaixar e re-promover a cada sincronização zerava o
      // anúncio da ida (anuncioEncontroEm) e a conversa de
      // boas-vindas nunca ficava "pronta" — ele segue aguardando
      // na poltrona até o Fantasminha ir falar com ele.
      if (!primeiroEncontroMestre) continue;
      await db.update(schema.ghostNpcs).set({ status: "conhecido", updatedAt: now })
        .where(eq(schema.ghostNpcs.id, row.id));
    } else if (row.npcKey === "arvore") {
      // A Árvore Bendita nunca some da Floresta (Rafa, 24/12/2026):
      // moradora fixa da clareira — aguardando fora da vez dela só
      // volta a ser moradora, sem apagar a linha, mesmo antes da
      // primeira conversa. A promoção de quando ele entra na
      // Floresta a devolve a aguardando.
      await db.update(schema.ghostNpcs).set({ status: "conhecido", updatedAt: now })
        .where(eq(schema.ghostNpcs.id, row.id));
    } else if (row.encontros === 0) {
      // Apareceu fora da regra (fila duplicada, segundo novo do dia):
      // some da cena até o dia dele — ainda não foi descoberto.
      await db.delete(schema.ghostNpcs).where(eq(schema.ghostNpcs.id, row.id));
    } else {
      await db.update(schema.ghostNpcs).set({ status: "conhecido", updatedAt: now })
        .where(eq(schema.ghostNpcs.id, row.id));
    }
  }
  if (aguardandoRows.some((row) => row.id !== aguardando?.id)) {
    data = await loadProgressionData(ctx);
    aguardando = aguardando
      ? data.npcs.find((n) => n.id === aguardando?.id)
      : undefined;
  }
  // Boas-vindas do Mestre (Rafa, 23/12/2026): se ele nunca conversou
  // com o Fantasminha, a primeira interação é com ele — ele mora na
  // casinha e recebe o novo morador. Não é sorteio nem descoberta e
  // não gasta a vaga do dia: ele vira o aguardando da vez e a
  // conversa de boas-vindas acontece quando o Fantasminha for até a
  // sala (a prioridade de ir falar com o aguardando cuida do resto).
  if (podeReceberDica && !aguardando && !primeiroEncontroMestre) {
    const mestreRow = data.npcs.find((n) => n.npcKey === "mestre");
    if (mestreRow) {
      if (mestreRow.status !== "aguardando") {
        // Promoção sem apagar o passado (correção de 24/12/2026):
        // apareceuEm e anuncioEncontroEm já registrados ficam —
        // zerar o anúncio a cada promoção fazia a ida ao Mestre
        // ser anunciada de novo e de novo no Diário, sem a
        // conversa nunca ficar pronta.
        await db.update(schema.ghostNpcs).set({
          status: "aguardando",
          apareceuEm: mestreRow.apareceuEm ?? now,
          anuncioEncontroEm: mestreRow.anuncioEncontroEm,
          updatedAt: now,
        }).where(eq(schema.ghostNpcs.id, mestreRow.id));
        data = await loadProgressionData(ctx);
      }
      aguardando = data.npcs.find(
        (n) => n.status === "aguardando" && n.npcKey === "mestre",
      );
    }
  }
  // Árvore Bendita sempre falante na Floresta (Rafa, 24/12/2026):
  // moradora fixa da clareira — com ele na Floresta, sem conversa
  // com ela hoje e sem outro aguardando na frente, ela vira a
  // aguardando da vez, fora da fila de liberação, que nem o Mestre
  // em casa. Ela é coringa: os avisos dela são sempre sobre
  // amizade, nunca dica de identidade nem confirmação.
  if (
    !aguardando &&
    state.currentSceneId === "floresta" &&
    !chavesHoje.has("arvore") &&
    encontrosHojeContaveis.length < limiteDicasHoje &&
    defsAcessiveis.some((d) => d.key === "arvore")
  ) {
    const arvoreRow = data.npcs.find((n) => n.npcKey === "arvore");
    if (arvoreRow) {
      if (arvoreRow.status !== "aguardando") {
        await db.update(schema.ghostNpcs).set({
          status: "aguardando",
          apareceuEm: arvoreRow.apareceuEm ?? now,
          anuncioEncontroEm: arvoreRow.anuncioEncontroEm,
          updatedAt: now,
        }).where(eq(schema.ghostNpcs.id, arvoreRow.id));
        data = await loadProgressionData(ctx);
      }
      aguardando = data.npcs.find(
        (n) => n.status === "aguardando" && n.npcKey === "arvore",
      );
    }
  }
  // Barrado pela Navy na boca da caverna: nenhum familiar novo aparece
  // nem conversa enquanto a conta espera resposta no popup.
  if (navyDesafioAtivo(state)) return;
  // Respiro entre dicas do mesmo dia: 1 hora dele (15 segundos nossos, temporário)
  // entre uma conversa e o sorteio da próxima, para ele viver um
  // pouco e a Guardiã ler o aviso e o diálogo sem rajada. A
  // primeira dica do dia não espera respiro nenhum.
  const ultimoEncontroHoje = encontrosHojeContaveis.at(-1);
  const respiroEntreDicas =
    !ultimoEncontroHoje ||
    now - ultimoEncontroHoje.createdAt >= REAL_MS_PER_GHOST_HOUR;
  if (
    !aguardando &&
    encontrosHojeContaveis.length < limiteDicasHoje &&
    respiroEntreDicas
  ) {
    // Sorteio do próximo familiar, sempre diferente dos que já deram
    // dica hoje. Um NPC novo por dia: se o novo de hoje já foi
    // descoberto, o sorteio é só entre quem ele já conhece.
    // Sem dica de identidade sobrando (podeReceberDica falso),
    // conversa de retorno não nasce — mas NPC novo continua
    // aparecendo, 1 por dia até achar todos (Rafa, 24/12/2026).
    const defsElegiveis = defsAcessiveis.filter(
      (d) =>
        !chavesHoje.has(d.key) &&
        // Excedente antigo ainda não liberado não entra no sorteio
        // antes do dia dele; e, com o novo de hoje já dentro, o
        // sorteio é só entre quem ele já conhece e está liberado.
        (!data.encounters.some((e) => e.npcKey === d.key) || npcLiberado(d.key)) &&
        (!novoHoje || chavesJaEncontradas.has(d.key)) &&
        (podeReceberDica || !data.encounters.some((e) => e.npcKey === d.key)) &&
        // Fila única de 1 novo por dia (Rafa, 24/12/2026): NPC
        // novo só entra no sorteio se ainda cabe um novo até
        // hoje — Dia 1 cabe exatamente 1 (fora o Mestre fixo),
        // Dia 2 cabe o segundo, e assim por diante. Conversa de
        // retorno (já encontrado) não passa por este portão.
        // Na run de tudo liberado (todosLiberadosTeste) não há
        // cascata: a conta "tamanho da fila < dia" comparava as
        // 18 reivindicações antigas com o Dia 14 e fechava o
        // portão para sempre para os familiares novos — ninguém
        // novo entrava no sorteio, e a vaga reservada para ele
        // travava as conversas de retorno junto.
        (data.encounters.some((e) => e.npcKey === d.key) ||
          state.todosLiberadosTeste === 1 ||
          liberacaoTodos.has(d.key) ||
          liberacaoTodos.size < hoje),
    );
    if (defsElegiveis.length > 0) {
      // Seu Quitério não é de muito papo: aparece e interage com frequência
      // menor que os outros familiares (peso bem menor no sorteio). A
      // Árvore Bendita também: depois da primeira interação, a chance
      // de ela ativar de novo fica bem mais baixa (Rafa, 23/12/2026).
      // Galo e Galinha são coringas de "pó pó" e pouco conteúdo: depois
      // da primeira vez, ativam bem menos, para a vaga do dia não se
      // perder toda hora. O Morcego fala pouco e vive concentrado em
      // comer: frequência menor, que nem o Seu Quitério.
      const pesoFamiliar = (key: string) => {
        if (key === "calmo") return 0.3;
        if (key === "morcego") return 0.5;
        if (key === "arvore" || key === "galo" || key === "galinha") {
          const encontros = data.npcs.find((n) => n.npcKey === key)?.encontros ?? 0;
          return encontros >= 1 ? 0.2 : 1;
        }
        return 1;
      };
      const pickPonderado = <T,>(itens: T[], keyOf: (item: T) => string): T => {
        const total = itens.reduce((soma, item) => soma + pesoFamiliar(keyOf(item)), 0);
        let sorteio = Math.random() * total;
        for (const item of itens) {
          sorteio -= pesoFamiliar(keyOf(item));
          if (sorteio <= 0) return item;
        }
        return itens[itens.length - 1] as T;
      };
      // Conhecido = já conversou (encontro registrado). Morador que só
      // está incorporado ao cenário ainda é NPC novo para descobrir.
      const conhecidos = data.npcs.filter(
        (n) =>
          n.encontros > 0 &&
          npcLiberado(n.npcKey) &&
          defsElegiveis.some((d) => d.key === n.npcKey),
      );
      const naoDescobertos = defsElegiveis.filter(
        (d) => !data.encounters.some((e) => e.npcKey === d.key),
      );
      const obrigatoriosNovos = naoDescobertos.filter((d) => d.obrigatorio);
      let def: NpcDef;
      if (obrigatoriosNovos.length > 0) {
        // Fogo, Alma e A Dama são TRÊS NPCs separados (Rafa,
        // 23/12/2026): cada um ocupa o seu próprio dia na fila de
        // 1 NPC novo por dia — enquanto faltar algum dos três, a
        // vaga de NPC novo do dia é dele, sem sorteio dividir os
        // três como se fossem um só e sem conversa de retorno
        // passar na frente da liberação de cada um.
        def = pick(obrigatoriosNovos);
      } else if (!novoHoje && naoDescobertos.length > 0) {
        // 1 NPC novo por dia até achar todos (Rafa, 24/12/2026):
        // enquanto o dia ainda não teve NPC novo, a vaga do dia é
        // de um novo — a preferência antiga de 68% por conversa de
        // retorno queimava o único slot dos primeiros dias e o dia
        // acabava sem descoberta nenhuma (Dia 5 com 3 lugares e
        // poucos familiares era esse vazamento).
        def = pickPonderado(naoDescobertos, (d) => d.key);
      } else if (conhecidos.length > 0 && (naoDescobertos.length === 0 || Math.random() < 0.68)) {
        def = npcDef(pickPonderado(conhecidos, (n) => n.npcKey).npcKey);
      } else {
        def = pickPonderado(
          naoDescobertos.length > 0 ? naoDescobertos : defsElegiveis,
          (d) => d.key,
        );
      }
      const existente = data.npcs.find((n) => n.npcKey === def.key);
      if (existente) {
        await db.update(schema.ghostNpcs).set({
          status: "aguardando", apareceuEm: now, anuncioEncontroEm: null,
          updatedAt: now,
        }).where(eq(schema.ghostNpcs.id, existente.id));
      } else {
        await db.insert(schema.ghostNpcs).values({
          npcKey: def.key, nome: def.nome, capitulo: state.capitulo,
          status: "aguardando", sceneId: def.sceneId, spot: def.spot,
          x: def.x, y: def.y, pergunta: null, pista: null, dialogoJson: null,
          apareceuEm: now, interagiuEm: null, ghostDay: null, ghostClock: null,
          encontros: 0, ultimoEncontroDia: null, anuncioEncontroEm: null,
          createdAt: now, updatedAt: now,
        });
      }
      data = await loadProgressionData(ctx);
      aguardando = data.npcs.find(
        (n) => n.status === "aguardando" && n.npcKey === def.key,
      );
      const retorno = (aguardando?.encontros ?? 0) > 0;
      const emCena =
        def.sceneId === "casinha"
          ? "na Casa Assombrada"
          : def.sceneId === "capela"
            ? "na Capela Abandonada"
            : def.sceneId === "caverna"
              ? "na Caverna de Cristais"
              : def.sceneId === "floresta"
                ? "na Floresta"
                : def.sceneId === "rio"
                  ? "na margem do Rio"
                  : def.sceneId === "rua"
                    ? "na Rua"
                    : def.sceneId === "salao"
                      ? "no Salão Grande"
                      : "na Praça do Cemitério";
      await addEventAt(ctx, state, "visita",
        retorno
          ? `${def.nome} está esperando para conversar de novo.`
          : `Um familiar apareceu ${emCena}: ${def.nome}.`,
        now);
      await addThoughtFlow(ctx, state, "descoberta",
        [{ type: "pensamento", text: retorno ? NPC_RETORNO[def.key].chegada : def.chegada }],
        `Dia ${hoje} · ${sceneDef(def.sceneId).nome}`, def.spot, now);
    }
  }
  if (!aguardando) return;
  // Parada ao lado do Homem Rico (Rafa, 26/12/2026): ele acabou de
  // falar com o Homem Rico e está nos 5 segundos parado ao lado
  // dele — a ida a OUTRO familiar espera a parada acabar. (Se o
  // aguardando for o próprio Homem Rico, a conversa é com ele e
  // segue normal.)
  if (aguardando.npcKey !== "rico" && aoLadoDoRico(state, now)) return;

  // PRIORIDADE (Rafa, 23/12/2026): ele prioriza ir até o familiar do
  // dia antes das outras atividades. Mortuário sem flood (Rafa,
  // 23/12/2026): a ida NÃO vira mensagem no Mortuário — fica só no
  // Diário. Sono, banheiro, banho, comida e necessidade urgente só
  // adiam a ida; assim que ele fica livre, ele vai, mesmo que o
  // familiar more em outro lugar liberado.
  const defAguardando = npcDef(aguardando.npcKey);
  const esperaMs = now - (aguardando.apareceuEm ?? now);
  // Cuidado mandado pela Guardiã NÃO é interrompido pela ida ao
  // familiar — inclusive o lazer no tapete da lareira (correção de
  // 24/12/2026): o lazer era a única necessidade fora desta lista,
  // então a ida ao Mestre (que mora na mesma sala, na poltrona)
  // sobrescrevia a atividade para "vagando" na mesma abertura e o
  // clique no tapete não enchia a barrinha nunca. Ele termina de
  // se cuidar e a conversa espera — que nem sono, banheiro, banho
  // e comida sempre esperaram.
  if (
    state.activity === "dormindo" ||
    state.activity === "banheiro" ||
    state.activity === "banho" ||
    state.activity === "comendo" ||
    state.activity === "lazer"
  ) return;
  // Necessidade em casa (Rafa, 23/12/2026): familiar em outro lugar
  // espera ele terminar a ação em casa + 1 minuto real — e
  // escrevendo na mesa do quarto, espera a escrita acabar. Familiar
  // na própria casinha (O Mestre) não muda ele de lugar.
  if (
    defAguardando.sceneId !== state.currentSceneId &&
    ((state.currentSceneId === "casinha" &&
      atividadeDeNecessidade(state.activity)) ||
      !podeMudarSozinhoDeLugar(state, now))
  ) return;
  // Escrevendo na mesa, nem familiar da casinha interrompe a escrita.
  if (escrevendoNaMesa(state, now)) return;
  // Teto de 1 minuto real parado por cenário (Rafa, 24/12/2026):
  // ele chegou neste cenário há menos de 1 minuto real — o familiar
  // de OUTRO lugar espera o minuto vencer, sem teleporte por cima
  // do tempo dele no lugar (a ordem da Guardiã não entra mais nesta
  // conta: mandou, ele foi, sem trava de 1 minuto). Quando o teto
  // estoura, a exploração dele prioriza justamente o cenário deste
  // familiar.
  if (
    defAguardando.sceneId !== state.currentSceneId &&
    now - inicioPresencaNoCenario(state) < LIMITE_CENARIO_MS
  ) return;
  // Banho baixo afasta familiar: com poeira grudenta ele adia a
  // conversa até tomar banho — o familiar espera, a dica atrasa.
  const necessidadeUrgente =
    NEED_KEYS.some((k) => state[k] <= NEED_LIMIT[k]) || state.banho < 40;
  if (necessidadeUrgente) return;
  const destino = data.scenes.find((sc) => sc.id === defAguardando.sceneId);
  if (!destino || destino.status !== "liberado") return;
  const nomeDepoisDeCom = defAguardando.nome.replace(
    /^(A|O) /,
    (artigo) => artigo.toLowerCase(),
  );
  const inicioHoje = state.bornAt + (hoje - 1) * REAL_MS_PER_GHOST_DAY;
  const jaAvisouHoje =
    aguardando.anuncioEncontroEm != null &&
    aguardando.anuncioEncontroEm >= inicioHoje;
  if (!jaAvisouHoje) {
    // Reivindica a ida do dia: buscas simultâneas da interface não
    // duplicam o registro no Diário nem a ida.
    const [reivindicado] = await db.update(schema.ghostNpcs)
      .set({ anuncioEncontroEm: now, updatedAt: now })
      .where(and(
        eq(schema.ghostNpcs.id, aguardando.id),
        or(
          isNull(schema.ghostNpcs.anuncioEncontroEm),
          lt(schema.ghostNpcs.anuncioEncontroEm, inicioHoje),
        ),
      ))
      .returning({ id: schema.ghostNpcs.id });
    if (!reivindicado) return;
    aguardando.anuncioEncontroEm = now;
    await addEventAt(ctx, state, "visita",
      `Ele decidiu ir falar com ${nomeDepoisDeCom}.`, now);
  }
  state.activity = "vagando";
  state.activityEndsAt = now + ghostMinutesToRealMs(30);
  state.currentSpotId = null;
  state.currentSpotUntil = null;
  const pensamentoIda =
    defAguardando.key === "sapo" && aguardando.encontros > 0
      ? `Vou falar com ${nomeDepoisDeCom} de novo. Vai ser só coaxo, que nem sempre. Dica, nenhuma — mas eu gosto dele.`
      : (defAguardando.key === "galo" || defAguardando.key === "galinha") && aguardando.encontros > 0
      ? `Vou tentar falar com ${nomeDepoisDeCom} de novo. Vai ser só pó pó, assustado que nem sempre. Dica, nenhuma.`
      : defAguardando.key === "arvore" && aguardando.encontros > 0
      ? "Vou sentar embaixo da Árvore Bendita. Lá esquenta de repente, e o aviso dela me ajuda a não me iludir com todo mundo."
      : defAguardando.key === "feiticeiro" && aguardando.encontros > 0
      ? "Vou até a margem falar com o Feiticeiro. Ele vai me ameaçar de graça, que nem sempre. Dica, nenhuma."
      : defAguardando.key === "dama" && aguardando.encontros > 0
        ? "Vou falar com a Dama. Baixo. Longe. Sem respirar errado. Ela impõe respeito só de estar na árvore — e eu tremo só de pensar."
        : `Vou falar com ${nomeDepoisDeCom}. Talvez ${defAguardando.nome} tenha alguma coisa sábia a me dizer...`;
  state.thought = genderize(
    pensamentoIda,
    state.genero,
    state.guardiaoTitulo,
  );
  if (state.currentSceneId !== defAguardando.sceneId) {
    await enterScene(ctx, state, destino, data.objects, now);
    state.thought = genderize(
      pensamentoIda,
      state.genero,
      state.guardiaoTitulo,
    );
  }
  await db.update(schema.ghostState)
    .set({
      activity: state.activity,
      activityEndsAt: state.activityEndsAt,
      currentSceneId: state.currentSceneId,
      sceneEnteredAt: state.sceneEnteredAt,
      thought: state.thought,
      currentSpotId: state.currentSpotId,
      currentSpotUntil: state.currentSpotUntil,
    })
    .where(eq(schema.ghostState.id, 1));
  if (state.currentSceneId !== defAguardando.sceneId) return;
  const entrouDepois = state.sceneEnteredAt > (aguardando.apareceuEm ?? 0);
  const avisouHaTempo =
    aguardando.anuncioEncontroEm != null &&
    now - aguardando.anuncioEncontroEm >= ghostMinutesToRealMs(3);
  const pronto =
    avisouHaTempo &&
    (esperaMs >= ghostMinutesToRealMs(10) ||
      (entrouDepois && now - state.sceneEnteredAt >= ghostMinutesToRealMs(3)) ||
      jaAvisouHoje);
  if (!pronto) return;

  // Conversa da vez: uma dica nova (nunca repetida, de nenhum familiar),
  // da pergunta com menos pistas e ainda não resolvida, apontando para a
  // verdade única. Quem já se encontrou lembra da conversa anterior.
  // EXCEÇÃO — O Feiticeiro (Rafa, 23/12/2026): ele odeia o
  // Fantasminha, sempre ameaça ele gratuitamente e nunca dá dica.
  // Sorteado como uma das interações do dia, ele ocupa a vaga e a
  // dica daquele encontro se perde: o encontro é gravado com
  // pergunta/pista nulas (conta no limite do dia, não conta como
  // pista em campo nenhum) e nenhuma pista é sorteada para ele.
  // EXCEÇÃO — coringas nunca geram dica (Rafa, 23/12/2026): o
  // Feiticeiro ameaça, Sr. Galo e Sra. Galinha só fazem "pó pó" e o
  // Zé Névoa, o sapo da caverna, só coaxa. Vaga da interação ocupada,
  // pergunta/pista nulas, nenhuma dica sorteada.
  const def = npcDef(aguardando.npcKey);
  // Primeira interação com O Mestre (Rafa, 23/12/2026): é a
  // boas-vindas dele na casa onde ele é fixo — ele abre com "Seja
  // bem vindo a minha casa.", sem dica nesta conversa, e o encontro
  // não conta como o NPC novo do dia nem ocupa a vaga de conversa
  // (a exclusão da conta fica em encontrosHojeContaveis, acima).
  const primeiraConversaMestre =
    def.key === "mestre" && !data.encounters.some((e) => e.npcKey === "mestre");
  // Feiticeiro nunca entra em campo nenhum — nem em "Quem ele mais
  // amava em vida" (Rafa, 23/12/2026): coringa, sem dica sempre.
  const coringa =
    def.key === "feiticeiro" ||
    def.key === "galo" ||
    def.key === "galinha" ||
    def.key === "sapo";
  // Árvore Bendita: a dica é sempre um aviso sobre amizade, nunca
  // identidade —
  // pergunta nula (não conta como pista de campo nenhum), pista é a
  // dica de amizade, e o conteúdo é curto de propósito.
  const dicaAmizade = def.key === "arvore";
  // Chance de a interação gerar dica (Rafa, 23/12/2026): até o Dia 5,
  // 70%; do Dia 6 em diante, 50%. Coringa nunca gera. Árvore (aviso
  // de amizade) e Criança (frase fixa) mantêm o fio próprio delas.
  const chancePista = hoje <= 5 ? 0.7 : 0.5;
  const semDica =
    coringa ||
    primeiraConversaMestre ||
    (!dicaAmizade && def.key !== "crianca" && Math.random() >= chancePista);
  const perguntasAgora = perguntasProgresso(state, data);
  const candidatas = perguntasAgora.filter((p) => p.etapa < 3);
  // Sem pergunta com dica sobrando, conversa de retorno não acontece —
  // mas a PRIMEIRA conversa com um familiar novo acontece mesmo assim
  // (1 NPC novo por dia até achar todos, Rafa 24/12/2026): sem dica de
  // identidade, só a apresentação dele. Coringa nunca dá dica, em dia
  // nenhum, então a conversa dele também segue sem pergunta.
  if (candidatas.length === 0 && !coringa && aguardando.encontros > 0) return;
  const semPergunta =
    candidatas.length === 0 && def.key !== "crianca" && !dicaAmizade;
  const menorPistas = Math.min(...candidatas.map((p) => p.pistas));
  // A Criança sempre solta exatamente a mesma frase (regra da Rafa),
  // que remete à infância dele — conta como fio da idade.
  const pergunta: PerguntaKey | null = semDica || dicaAmizade || semPergunta
    ? null
    : def.key === "crianca"
      ? "idade"
      : pick(candidatas.filter((p) => p.pistas === menorPistas)).key;
  const pistasUsadas = new Set(
    data.encounters
      .map((e) => e.pista)
      .filter((p): p is string => p != null),
  );
  // Regra base: dica nova só entre as que combinam com a verdade única
  // gravada — nenhuma desmente ou anula uma dica anterior.
  const pista: string | null = semDica || semPergunta
    ? null
    : dicaAmizade
      ? dicaAmizadeArvore(pistasUsadas)
      : def.key === "crianca"
        ? CRIANCA_PISTA
        : escolherPista(state, pergunta as PerguntaKey, pistasUsadas);
  const encontrosDele = data.encounters.filter((e) => e.npcKey === def.key);
  const ultimoEncontro = encontrosDele.at(-1);
  const campoDescoberto = (["nome", "idade", "profissao", "ondeMorava", "quemAmava", "sonho", "anoMorte", "morte"] as PerguntaKey[])
    .map((key) => ({ key, valor: valorCampo(state, key) }))
    .find((c) => c.valor != null);
  const descobertaRecente = campoDescoberto
    ? `descobri ${rotuloPergunta(campoDescoberto.key, state.nome).toLowerCase()}: ${campoDescoberto.valor}`
    : null;
  // Interação especial aleatória do Fogo (Rafa, 23/12/2026): num
  // encontro de retorno, com chance de 35%, ele pergunta por que deram
  // esse nome para o gato. Uma vez por vida: se a resposta já está no
  // histórico de encontros com o Fogo, não sorteia de novo.
  const jaPerguntouNomeDoFogo = encontrosDele.some((e) =>
    e.dialogoJson.includes("mais forte dos fogos"),
  );
  const perguntaEspecialFogo =
    def.key === "fogo" && ultimoEncontro && !jaPerguntouNomeDoFogo && Math.random() < 0.35
      ? perguntaNomeDoFogo(state)
      : null;
  // Interação secreta do Feiticeiro (Rafa, 23/12/2026), como a do
  // Fogo: num encontro de retorno, com chance de 35%, ele deixa
  // escapar que o Mestre protege o Fantasminha — uma vez por vida
  // (se a frase já está no histórico de encontros com ele, não
  // sorteia de novo). Segredo não vira bordão, e continua sem dica:
  // pergunta/pista seguem nulas e a vaga do dia se perde igual.
  const jaOuviuSegredoFeiticeiro = encontrosDele.some((e) =>
    e.dialogoJson.includes("não ter sumido de uma vez do universo"),
  );
  const segredoFeiticeiro =
    def.key === "feiticeiro" &&
    ultimoEncontro != null &&
    !jaOuviuSegredoFeiticeiro &&
    Math.random() < 0.35;
  const pistaTexto = pista ?? "";
  // Dica de objeto (Rafa, 23/12/2026): cada interação rende só UMA
  // dica — ou a de identidade, ou a de objeto, nunca as duas juntas.
  // Dica de item ainda é uma dica (Rafa, 23/12/2026): ocupa a vaga
  // da conversa do dia que nem a de identidade e a aba Familiares
  // marca "Dica de item" — nunca "Sem dica · só conversa hoje".
  // A de objeto entra na interação que não rendeu dica de identidade,
  // contando onde um objeto está — sempre em OUTRA tela,
  // nunca na que ele mora, e só de lugar já liberado. Uma dica de
  // objeto pendente por vez: ele recebe, vai procurar, acha, e só
  // então outra pode vir. Quem nunca dá dica, quem só avisa sobre
  // amizade e quem tem fala fixa ou um segundo de lucidez não conta
  // objeto nenhum.
  // Mochila (Rafa, 23/12/2026): item mais fácil, quase obrigação
  // achar pelas dicas — a dica dela pode acompanhar a conversa mesmo
  // quando houve dica de identidade, para ele não ficar sem mochila.
  const mochilaPendente =
    !data.objects.some((o) => o.kind === "bolsa") &&
    !data.discoveries.some((d) => d.discoveryKey === "dica-objeto-bolsa");
  const podeContarObjeto =
    (semDica || mochilaPendente) && !coringa && !dicaAmizade && def.key !== "crianca" && def.key !== "senhora";
  const dicasObjetoDadas = new Set(
    data.discoveries
      .filter((d) => d.discoveryKey.startsWith("dica-objeto-"))
      .map((d) => d.discoveryKey.slice("dica-objeto-".length)),
  );
  const temDicaObjetoPendente = [...dicasObjetoDadas].some(
    (kind) => !data.objects.some((o) => o.kind === kind),
  );
  const alvoObjeto =
    podeContarObjeto && !temDicaObjetoPendente
      ? OBJECT_HINT_TARGETS.find(
          (alvo) =>
            !dicasObjetoDadas.has(alvo.kind) &&
            !data.objects.some((o) => o.kind === alvo.kind) &&
            alvo.sceneId !== def.sceneId &&
            cenasAcessiveis.has(alvo.sceneId) &&
            (alvo.sceneId !== "caverna" || state.navyLiberado) &&
            // Sineta de ouro da capela, o item mais difícil de pegar
            // (Rafa, 23/12/2026): a dica dela só sai depois que ele já
            // achou pelo menos 15 objetos da coleção e já passou do
            // Dia 5 — e ela já é a última da fila de dicas.
            (alvo.kind !== "sininho" ||
              (data.objects.filter((o) => OBJECT_CATALOG_KINDS.includes(o.kind)).length >= 15 &&
                ghostClockOf(state.bornAt, now).day >= 6)),
        ) ?? null
      : null;
  const falaDicaObjeto = alvoObjeto ? dicaObjetoFala(def.key, alvoObjeto) : null;
  // Boas-vindas do Mestre: a primeira fala é a dele recebendo o novo
  // morador na casa que também é dele — frase da Rafa, palavra por
  // palavra: "Seja bem vindo a minha casa."
  const dialogoBoasVindasMestre = [
    { quem: "O Mestre", texto: "Seja bem vindo a minha casa." },
    { quem: "Fantasminha", texto: "Oi... você mora aqui? Eu acordei sem saber nem quem eu sou." },
    { quem: "O Mestre", texto: "Chame-me Mestre — todo mundo chama, e eu finjo que não gosto. Sossegue esse coraçãozinho morto: perder a memória é o passatempo predileto dos mortos. A casa é sua, meu caro; a poltrona é minha, o chapéu é meu, e o resto a gente negocia." },
    { quem: "Fantasminha", texto: "Tá. Obrigado por deixar eu ficar, eu acho." },
    { quem: "O Mestre", texto: "Fique à vontade. E vá viver um pouco, que morto parado cria musgo — quando precisar de lição, eu lhe espero aqui na poltrona. Não espalhe." },
  ];
  const dialogoBruto = primeiraConversaMestre
    ? dialogoBoasVindasMestre
    : def.key === "galo" || def.key === "galinha"
    ? dialogoGaloGalinha(def.key, encontrosDele.length)
    : def.key === "sapo"
    ? dialogoZeNevia(encontrosDele.length)
    : def.key === "feiticeiro"
    ? dialogoFeiticeiro(encontrosDele.length, segredoFeiticeiro)
    : semDica || semPergunta
    ? dialogoSemPista(def, ultimoEncontro != null)
    : dicaAmizade
    ? ultimoEncontro
      ? [
          { quem: "Fantasminha", texto: "Oi de novo. Entrei embaixo e esquentou de repente, que nem da outra vez." },
          { quem: "Árvore Bendita", texto: `Senta, que a sombra esquenta. Escuta: ${pistaTexto}.` },
          { quem: "Fantasminha", texto: "Guardei. Obrigado pelo morno — e por me avisar." },
        ]
      : def.dialogo(pistaTexto)
    : def.key === "calmo"
    ? dialogoQuiterio(pistaTexto, fantasmaBarulhento(state), ultimoEncontro != null)
    : !ultimoEncontro
    ? def.dialogo(pistaTexto)
    : def.key === "crianca"
      ? [
          { quem: "A Criança", texto: CRIANCA_PISTA },
          { quem: "Fantasminha", texto: "Você sempre fala isso... e eu sempre fico pensando. Um dia eu lembro." },
        ]
      : def.key === "bode"
        ? [
            { quem: "O Bode", texto: "Você de novo." },
            { quem: "Fantasminha", texto: "Oi. Guardei a da outra vez, tá? Sem encrenca." },
            { quem: "O Bode", texto: `De você, sei mais isso: ${pistaTexto} Agora some.` },
            { quem: "Fantasminha", texto: "Guardado. Já tô indo, já tô indo." },
          ]
        : def.key === "senhora"
          ? [
              { quem: "A Senhora", texto: "A colher da vela voltou, o sino mastiga devagar, devagar..." },
              { quem: "Fantasminha", texto: "Oi... da outra vez a senhora me falou uma coisa importante, no meio das outras." },
              { quem: "A Senhora", texto: `Você de novo. Escuta, uma vez só: ${pistaTexto}` },
              { quem: "Fantasminha", texto: "Guardei. Obrigado por lembrar de mim, do seu jeito." },
              { quem: "A Senhora", texto: "Papel molhado, papel molhado... a terça-feira tá com fome de novo." },
            ]
          : dialogoRetorno(def, pistaTexto, ultimoEncontro.pista, descobertaRecente, perguntaEspecialFogo);
  // Diálogo sem falar "pista" (Rafa, 23/12/2026): ele se apresenta
  // perdido — ainda não se conhece — e pergunta se o familiar já o
  // viu, se sabe alguma coisa dele ou que lugar é esse. O familiar
  // não anuncia dica: só responde, contando o que sabe dele. Perto
  // da Dama ele não pergunta nada, de medo; Criança, Senhora,
  // Feiticeiro, Galo, Galinha e Árvore têm o fio próprio deles.
  const podePerguntar =
    !semDica && !semPergunta && !dicaAmizade && !primeiraConversaMestre &&
    !["dama", "crianca", "senhora", "sapo"].includes(def.key);
  const perguntasDele = ultimoEncontro
    ? [
        "Você lembrou de mais alguma coisa de mim? Eu continuo sem me conhecer direito...",
        "Desde a última vez eu pensei um monte. Você sabe mais alguma coisa de mim?",
        "Voltei porque ainda não sei quem eu era. Você já tinha me visto antes de eu morrer?",
      ]
    : [
        `Você já tinha me visto antes? Eu acordei em ${sceneDef(def.sceneId).nome} sem saber quem eu sou...`,
        "Você sabe alguma coisa de mim? Eu ainda não me conheço, perdi quase tudo.",
        `Que lugar é esse, afinal? E... você já me conhecia de antes?`,
        "Eu ainda não sei quem eu era quando vivi. Você já me viu por aqui alguma vez?",
      ];
  const perguntaDele =
    perguntasDele[
      (def.key.length + encontrosDele.length + ghostClockOf(state.bornAt, now).day) %
        perguntasDele.length
    ] as string;
  const dialogoComPergunta = (() => {
    if (!podePerguntar) return dialogoBruto;
    const idx = dialogoBruto.findIndex((l) => l.quem === "Fantasminha");
    const linha = { quem: "Fantasminha", texto: perguntaDele };
    if (idx < 0) return [linha, ...dialogoBruto];
    return [
      ...dialogoBruto.slice(0, idx + 1),
      linha,
      ...dialogoBruto.slice(idx + 1),
    ];
  })();
  const dialogoComObjeto =
    alvoObjeto && falaDicaObjeto
      ? [
          ...dialogoComPergunta,
          { quem: def.nome, texto: falaDicaObjeto },
          {
            quem: "Fantasminha",
            texto: `Anotei: ${alvoObjeto.label.toLowerCase()}, ${alvoObjeto.spot}, em ${sceneDef(alvoObjeto.sceneId).nome}. Vou procurar lá. Obrigado, tá?`,
          },
        ]
      : dialogoComPergunta;
  // Chute de confirmação (Rafa, 23/12/2026; revisão de todas as
  // regras em 24/12/2026): 1 por dia dele, na 6ª linha do diálogo,
  // quando ele conclui alguma coisa juntando as dicas. O familiar
  // confirma ou nega: campo FECHADO pelas dicas (campoFechou), ele
  // acerta e o campo descobre; campo ainda aberto, ele só apresenta
  // candidato errado compatível, o familiar nega, ele guarda o não
  // e segue juntando dica — sem evidência mínima, "Acertou" nenhum
  // sai. Coringa nunca confirma nada:
  // Feiticeiro ameaça, Galo/Galinha fazem pó pó, Zé Névoa coaxa,
  // Árvore só avisa sobre amizade e a Criança repete a frase dela.
  // O marcador do chute no diálogo é o que conta o limite de 1 por
  // dia nos encontros já gravados.
  const jaChutouHoje = data.encounters.some(
    (e) => e.ghostDay === hoje && e.dialogoJson.includes("juntei as dicas e concluí"),
  );
  const podeConfirmar =
    !coringa && !dicaAmizade && !primeiraConversaMestre && def.key !== "crianca" && !jaChutouHoje && vagasHoje > 0;
  const pistasApos = (key: PerguntaKey) => pistasDe(key) + (pergunta === key ? 1 : 0);
  // Só vira chute CONFIRMÁVEL o que ele CONCLUIU de verdade (Rafa,
  // 24/12/2026 — revisão de todas as regras, sem atalho): o campo
  // fechado pela lógica das dicas dele (campoFechou). A conclusão
  // pendente guardada (campoDaRede) sozinha NÃO confirma: campo
  // ainda aberto só entra no diálogo como chute ERRADO apresentável
  // — outro valor que também combina com todas as dicas ouvidas
  // daquele campo — e o familiar nega, sem revelar nada. Se nenhum
  // candidato errado combina (as dicas já apontam pra resposta, mas
  // ainda são poucas pro mínimo), o campo aberto nem vira chute:
  // apresentar a verdade com evidência abaixo do mínimo e ouvir
  // "Acertou" era o atalho que a Rafa flagrou — a profissão
  // descobriu com 1 dica só da Alma, "confirmada" pela Dama, que nem
  // tinha dado a dica, numa conversa sem dica nenhuma. NPC nenhum
  // mente (negar a verdade desmentiria as dicas) nem carimba.
  const candidatosChute = CAMPOS.filter((key) => valorCampo(state, key) == null)
    .map((key) => {
      const pistas = pistasApos(key);
      const fechou = campoFechou(key, pistas);
      const pendente = key === campoDaRede;
      let errado: string | null = null;
      if (!fechou && pendente) {
        const dicasDoCampo = data.encounters
          .filter((e) => e.pergunta === key && e.pista != null)
          .map((e) => e.pista as string);
        if (pergunta === key && pista) dicasDoCampo.push(pista);
        errado = candidatoErradoDoCampo(key, verdadeDaVida(state)[key], dicasDoCampo);
      }
      return { key, pistas, fechou, pendente, errado };
    })
    .filter((c) => c.fechou || (c.pendente && c.errado != null))
    .sort(
      (a, b) => Number(b.fechou) - Number(a.fechou) || b.pistas - a.pistas,
    );
  const chute = podeConfirmar ? (candidatosChute[0] ?? null) : null;
  let chuteConfirmado: { key: PerguntaKey; pelaRede: boolean } | null = null;
  const dialogoComChute = (() => {
    if (!chute) return dialogoComObjeto;    const verdade = verdadeDaVida(state);
    const valorCerto = verdade[chute.key];
    const errado = chute.errado;
    // Confirma de verdade SÓ o campo fechado pelas dicas dele: ele
    // apresenta a conclusão certa e o familiar responde "Acertou"
    // explicitamente. Campo aberto (só pendente) apresenta o
    // candidato errado compatível e ouve "não" — nada revela.
    const confirma = chute.fechou;
    const candidato = confirma ? valorCerto : (errado as string);
    const rotulo = rotuloPergunta(chute.key, state.nome).toLowerCase();
    const linhaChute = {
      quem: "Fantasminha",
      texto: `Pera, antes de ir: juntei as dicas e concluí uma coisa. ${rotulo}: ${rotuloCandidato(chute.key, candidato)}. Acertei?`,
    };
    if (confirma) chuteConfirmado = { key: chute.key, pelaRede: chute.key === campoDaRede && !campoFechou(chute.key, chute.pistas) };
    const respostaNpc: Record<string, [string, string]> = {
      dama: ["Acertou. Agora vai. Baixo e longe da minha árvore.", "Não. Vai, e pensa direito."],
      mestre: ["Acertou, meu caro. Viu? A lição era sua, eu só segurei a vela. Continue, que ainda lhe ensino o resto.", "Ainda não, meu caro. Junte mais um pouco, que eu espero na poltrona."],
      trapinha: ["Acertou, {tratamento}! Quem eu gosto sempre se acha. Hahaha!", "Errou, {tratamento}. Hahaha! Calma, que eu continuo gostando de você."],
      lume: ["Acertou. Que pena, eu torcia pelo erro — erro cozinha melhor. Mas acertou.", "Errou. Hmm, cheiro de conclusão queimada. Volta outro dia, pequeno."],
      fogo: ["Mrr... acertou, novo. Eu sabia que o degrau quente ia te ensinar.", "Mrr... ainda não, novo. Dorme no degrau, pensa, e volta."],
      maria: ["Acertou, meu bem. Eu vi daqui de cima você juntando peça por peça.", "Ainda não, meu bem. Mas você tá perto, eu vejo daqui."],
    };
    const [sim, nao] = respostaNpc[def.key] ?? [
      "Acertou. Juntou as dicas direitinho.",
      "Ainda não. Continua juntando as dicas, que uma hora você encontra.",
    ];
    const linhaResposta = { quem: def.nome, texto: confirma ? sim : nao };
    // 6ª linha do diálogo: o chute entra depois das cinco primeiras
    // linhas da conversa, e a confirmação/negação vem logo em seguida.
    const corte = Math.min(5, dialogoComObjeto.length);
    return [
      ...dialogoComObjeto.slice(0, corte),
      linhaChute,
      linhaResposta,
      ...dialogoComObjeto.slice(corte),
    ];
  })();
  // Chute do país (Rafa, 24/12/2026): o País em que viveu também só
  // descobre confirmando com um familiar. Sem chute de campo neste
  // diálogo e com a fonte do país já vivida (dicas de onde morava),
  // ele apresenta a conclusão do país na mesma posição do chute e o
  // familiar confirma — a conclusão do país só nasce da lembrança
  // que combina com as dicas, então não há candidato errado: o
  // "Acertou" é direto e revelarPaisConfirmado grava a descoberta.
  const paisJaDescobertoChute = data.preferences.some(
    (p) => p.itemKey === "pais-onde-viveu",
  );
  const dicasOndeChute =
    data.encounters.filter(
      (e) => e.pergunta === "ondeMorava" && e.pista != null,
    ).length + (pergunta === "ondeMorava" && pista ? 1 : 0);
  const paisDoChute =
    podeConfirmar && !chute && !paisJaDescobertoChute &&
    (dicasOndeChute >= 2 || state.ondeMoravaDescoberto != null)
      ? PAISES.find((p) => p.nome === verdadeDaVida(state).pais) ?? null
      : null;
  let paisConfirmadoNoDialogo = false;
  const dialogoComChutePais = (() => {
    if (!paisDoChute) return dialogoComChute;
    paisConfirmadoNoDialogo = true;
    const linhaChutePais = {
      quem: "Fantasminha",
      texto: `Pera, antes de ir: juntei as dicas e concluí uma coisa. O país onde eu vivia era ${paisDoChute.nome}. Acertei?`,
    };
    const respostaPais: Record<string, string> = {
      dama: "Acertou. Agora vai. Baixo e longe da minha árvore.",
      mestre: "Acertou, meu caro. Viu? A lição era sua, eu só segurei a vela. Continue, que ainda lhe ensino o resto.",
      trapinha: "Acertou, {tratamento}! Quem eu gosto sempre se acha. Hahaha!",
      lume: "Acertou. Que pena, eu torcia pelo erro — erro cozinha melhor. Mas acertou.",
      fogo: "Mrr... acertou, novo. Eu sabia que o degrau quente ia te ensinar.",
      maria: "Acertou, meu bem. Eu vi daqui de cima você juntando peça por peça.",
    };
    const linhaRespostaPais = {
      quem: def.nome,
      texto: respostaPais[def.key] ?? "Acertou. Juntou as dicas direitinho.",
    };
    const corte = Math.min(5, dialogoComChute.length);
    return [
      ...dialogoComChute.slice(0, corte),
      linhaChutePais,
      linhaRespostaPais,
      ...dialogoComChute.slice(corte),
    ];
  })();
  // A cobrança do Mestre (Rafa, 23/12/2026): quando o Fantasminha
  // conversa com o Mestre e o assunto Feiticeiro aparece porque ele
  // reclama que o Feiticeiro o tratou mal, o Mestre responde
  // eventualmente, sobre o Feiticeiro: “Pois ele há de me pagar!”.
  // Só vale depois que o Feiticeiro já ameaçou ele de verdade (tem
  // encontro com o Feiticeiro no histórico), nunca na primeira
  // conversa com o Mestre, e não em toda conversa: 35% de chance
  // quando a condição vale, e nunca duas conversas seguidas do
  // Mestre com a cobrança — é proteção que escapa, não bordão.
  const jaAmeacadoPeloFeiticeiro = data.encounters.some(
    (e) => e.npcKey === "feiticeiro",
  );
  const mestreJaCobrouNaUltima =
    ultimoEncontro?.dialogoJson.includes("há de me pagar") ?? false;
  const trechoQueixaFeiticeiro: Array<{ quem: string; texto: string }> =
    def.key === "mestre" &&
    !primeiraConversaMestre &&
    jaAmeacadoPeloFeiticeiro &&
    !mestreJaCobrouNaUltima &&
    Math.random() < 0.35
      ? [
          {
            quem: "Fantasminha",
            texto: pick([
              "Posso te contar uma coisa? O Feiticeiro me tratou mal de novo. Gritou comigo do outro lado do rio, sem eu fazer nada.",
              "O Feiticeiro me ameaçou de graça outra vez. Eu só tava na minha margem, quieto, e ele mandou eu sumir.",
              "Sabe o Feiticeiro? Ele foi horrível comigo. Disse que me odeia e que, se me pega, eu vou ver só. Eu nem fiz nada pra ele.",
            ]),
          },
          {
            quem: "O Mestre",
            texto: pick([
              "Pois ele há de me pagar!",
              "Ele o quê? Com você, meu caro? Pois ele há de me pagar! Ninguém trata mal o meu aluno por cima da água sem ficar me devendo essa conta.",
              "Hmm. Ameaçando você de novo, aquele chapéu pontudo... Pois ele há de me pagar! Deixe comigo, meu caro — e não espalhe, que estraga a minha fama de mal.",
            ]),
          },
        ]
      : [];
  const dialogoComQueixa =
    trechoQueixaFeiticeiro.length === 0 || dialogoComChutePais.length === 0
      ? dialogoComChutePais
      : [
          ...dialogoComChutePais.slice(0, -1),
          ...trechoQueixaFeiticeiro,
          dialogoComChutePais[dialogoComChutePais.length - 1] as { quem: string; texto: string },
        ];
  const dialogo = dialogoComQueixa.map((linha) => ({
    quem: linha.quem === "Fantasminha" && state.nome ? state.nome : linha.quem,
    texto: genderize(
      linha.texto.replaceAll(
        "{tratamento}",
        `${state.genero === "feminino" ? "Dona" : "Seu"} ${state.nome ?? "Fantasminha"}`,
      ),
      state.genero,
      state.guardiaoTitulo,
    ),
  }));
  const clock = ghostClockOf(state.bornAt, now);
  const [encontroInserido] = await db.insert(schema.ghostNpcEncounters).values({
    npcKey: def.key, ghostDay: clock.day, ghostClock: clock.clock,
    pergunta, pista, dialogoJson: JSON.stringify(dialogo), createdAt: now,
  }).onConflictDoNothing().returning({ id: schema.ghostNpcEncounters.id });
  if (!encontroInserido) {
    // Esse familiar já deu a dica de hoje (busca simultânea): não
    // duplica encontro, contagem nem pensamento.
    await db.update(schema.ghostNpcs).set({
      status: "conhecido", anuncioEncontroEm: null, updatedAt: now,
    }).where(eq(schema.ghostNpcs.id, aguardando.id));
    return;
  }
  await db.update(schema.ghostNpcs).set({
    status: "conhecido", pergunta, pista, dialogoJson: JSON.stringify(dialogo),
    interagiuEm: now, ghostDay: clock.day, ghostClock: clock.clock,
    encontros: encontrosDele.length + 1, ultimoEncontroDia: clock.day,
    anuncioEncontroEm: null, updatedAt: now,
  }).where(eq(schema.ghostNpcs.id, aguardando.id));
  // NPC confirmou o chute: o campo descobre agora, pela lógica das
  // dicas que ele juntou (a explicação cita as fontes, como sempre).
  // Negou: nada revela, o chute do dia fica gasto e ele segue
  // juntando peça até a conta fechar.
  if (chuteConfirmado) {
    await revelarCampo(chuteConfirmado.key, chuteConfirmado.pelaRede);
  }
  // Familiar confirmou o país no chute: o País em que viveu descobre
  // agora, com quem confirmou registrado (revelarPaisConfirmado).
  if (paisConfirmadoNoDialogo) {
    await revelarPaisConfirmado(ctx, state, def.nome, now);
  }
  // A dica de objeto fica registrada: é ela que faz o objeto existir
  // no lugar apontado. Sem esse registro, objeto nenhum aparece.
  if (alvoObjeto && falaDicaObjeto) {
    await db
      .insert(schema.ghostDiscoveries)
      .values({
        discoveryKey: dicaObjetoKey(alvoObjeto.kind),
        sceneId: alvoObjeto.sceneId,
        title: `Dica de objeto: ${alvoObjeto.label.toLowerCase()}`,
        detail: `${def.nome} contou onde está: ${alvoObjeto.label.toLowerCase()}, ${alvoObjeto.spot}, em ${sceneDef(alvoObjeto.sceneId).nome}. “${falaDicaObjeto}”`,
        spot: alvoObjeto.spot,
        ghostDay: clock.day,
        createdAt: now,
      })
      .onConflictDoNothing();
    await addEventAt(ctx, state, "objeto",
      `${def.nome} contou onde está um objeto: ${alvoObjeto.label.toLowerCase()}, ${alvoObjeto.spot}, em ${sceneDef(alvoObjeto.sceneId).nome}. Ele guardou a dica para ir procurar.`,
      now);
  }

  await addEventAt(ctx, state, "visita",
    segredoFeiticeiro
      ? "Ele foi até a margem do rio. O Feiticeiro ameaçou ele de graça — e deixou escapar que o Mestre é quem protege ele. Dica nenhuma."
      : def.key === "galo" || def.key === "galinha"
        ? `Ele foi até ${def.nome}, no canto da Floresta. Só fez pó pó, assustado. Dica nenhuma.`
        : def.key === "sapo"
        ? "Ele foi até o Zé Névoa, no canto da caverna. Só coaxou. Dica nenhuma — mas ele gosta do sapo."
        : def.key === "feiticeiro"
        ? "Ele foi até a margem do rio. O Feiticeiro ameaçou ele de graça e não deu dica nenhuma."
        : semDica && alvoObjeto
        ? `Ele foi até ${def.nome} e conversou. Sobre quem ele era, nada hoje — mas guardou onde procurar um objeto.`
        : semDica
        ? `Ele foi até ${def.nome} e conversou. Hoje não rendeu nada sobre quem ele era — só companhia.`
        : dicaAmizade
          ? `Ele entrou embaixo da Árvore Bendita, no centro da Floresta. A sombra dela esquentou de repente — e ele guardou o aviso sobre amizade.`
          : `Ele foi até ${def.nome}. Guardou o que ouviu.`,
    now);
  const reacao = segredoFeiticeiro
    ? "O Feiticeiro falou uma coisa estranha hoje, no meio do ódio: que o único motivo de eu não ter sumido de uma vez do universo é o Mestre, que ele me protege. Agradecer a ele, ele gritou. Fiquei pensando nisso na margem, quieto. O Mestre... me protegendo esse tempo todo, sem falar nada?"
    : primeiraConversaMestre
      ? "Conheci o Mestre hoje, na sala da minha própria casa. Ele já tava lá, sentado na poltrona preta, que nem quem me esperava: “Seja bem vindo a minha casa.”, ele disse. Só a sombra de um homem de chapéu, fazendo piada ácida — me acolheu, mas tem alguma coisa nele que não é só do bem, sabe? Mesmo assim, gostei dele."
    : def.key === "sapo"
      ? ultimoEncontro
        ? "Fui ver o Zé Névoa de novo. Só coaxo, que nem sempre. Dica nenhuma — mas o coaxo dele me faz companhia, sabe?"
        : "Conheci o Zé Névoa hoje, o sapo preto de bolinhas brancas do canto da caverna. Perguntei se ele já tinha me visto, se sabia alguma coisa de mim... ele só coaxou. Coax, coax. Entendi nada, mas gostei dele."
      : semDica && alvoObjeto
        ? `Conversei com ${def.nome} hoje. De quem eu era, nada — mas me contaram onde tem uma coisa escondida pra eu procurar. Anotei e vou lá.`
        : semDica && def.key !== "feiticeiro" && def.key !== "galo" && def.key !== "galinha"
        ? `Conversei com ${def.nome} hoje. Perguntei se já tinha me visto, se sabia alguma coisa de mim... hoje não rendeu nada sobre quem eu era. Só companhia. Tá bom também.`
        : perguntaEspecialFogo
          ? "Perguntei pro Fogo por que deram esse nome pra ele, se nem parece nome de gato. Ele falou que o fogo que tudo consome deixa tudo preto — o mais forte dos fogos. Que nem ele. Fiquei quieto um tempo, pensando nisso. Guardei o que ouvi também."
          : ultimoEncontro
            ? NPC_RETORNO[def.key].reacao
            : def.reacao;
  const flowId = `${now}-visita-${aguardando.id}-${clock.day}`;
  // A reação à conversa também é pensamento: dentro do teto de 1 a
  // cada 2h do relógio dele (Rafa, 26/12/2026) ela entra na aba; fora dele, a
  // conversa, a dica e o balãozinho dele (state.thought, logo abaixo)
  // acontecem do mesmo jeito — só não vira entrada nova na aba.
  if (await pensamentoDentroDoLimite(ctx, now)) {
    await db.insert(schema.thoughts).values({
      kind: "descoberta", text: genderize(reacao, state.genero, state.guardiaoTitulo),
      decision: null,
      context: def.key === "galo" || def.key === "galinha"
        ? `Dia ${clock.day} · ${def.nome} só fez pó pó`
        : def.key === "sapo"
        ? `Dia ${clock.day} · Zé Névoa só coaxou`
        : def.key === "feiticeiro"
        ? `Dia ${clock.day} · o Feiticeiro ameaçou ${state.nome ?? "Fantasminha"}`
        : semDica
        ? `Dia ${clock.day} · conversa com ${def.nome}`
        : dicaAmizade
          ? `Dia ${clock.day} · Árvore Bendita`
          : `Dia ${clock.day} · conversa com ${def.nome}`,
      entryType: "pensamento", flowId, spot: def.spot,
      ghostDay: clock.day, ghostClock: clock.clock, createdAt: now,
    });
  }
  state.thought = genderize(reacao, state.genero, state.guardiaoTitulo);
  // Ameaça e dica de amizade não alimentam a busca por identidade:
  // só dica de verdade.
  if (!semDica && !dicaAmizade) bumpDrive(state, "identidade", 8);
  // Parada ao lado do Homem Rico (Rafa, 26/12/2026): a conversa com
  // ele acabou de ser registrada — ele fica pelo menos 5 segundos
  // reais parado ao lado dele. A marca vai no ponto especial e a
  // cena (Scene.tsx) segura ele lá; a ida a outro familiar e a
  // ida à mesa escrever esperam a marca vencer. Só vale para o
  // Homem Rico: nenhum outro familiar grava esta marca.
  if (def.key === "rico") {
    state.currentSpotId = "ao-lado-do-rico";
    state.currentSpotUntil = now + PARADA_RICO_MS;
  }
  await db.update(schema.ghostState)
    .set({
      thought: state.thought,
      impulsoIdentidade: state.impulsoIdentidade,
      ...(def.key === "rico"
        ? {
            currentSpotId: state.currentSpotId,
            currentSpotUntil: state.currentSpotUntil,
          }
        : {}),
    })
    .where(eq(schema.ghostState.id, 1));
}

/**
 * Conclusão forçada pelos testes da Rafa: guarda a conclusão pendente
 * DESTE campo, tomando o lugar de outra pendência se houver (é a
 * alavanca de teste dela), sem revelar nada. A descoberta continua
 * dependendo da confirmação explícita de um familiar na próxima
 * conversa, que nem toda descoberta.
 */
async function forcarConclusaoPendente(
  ctx: Ctx,
  state: StateRow,
  key: PerguntaKey,
  now: number,
): Promise<void> {
  if (state.conclusaoPendente && state.conclusaoPendente !== key) {
    const db = ctx.db<typeof schema>();
    state.conclusaoPendente = null;
    await db
      .update(schema.ghostState)
      .set({ conclusaoPendente: null })
      .where(eq(schema.ghostState.id, 1));
  }
  await guardarConclusaoPendente(ctx, state, key, now);
}

/**
 * Teste pedido pela Rafa: força a CONCLUSÃO do nome dele agora, a
 * partir das dicas de nome que ele já recebeu. Não descobre mais
 * direto (Rafa, 24/12/2026 — revisão de todas as regras: descoberta
 * só após confirmação explícita do NPC, sem atalho): a conclusão
 * fica pendente e ele apresenta o chute ao próximo familiar com quem
 * conversar; só com o "acertou" do NPC o nome descobre, pelo caminho
 * normal (fragmento, pensamento, Diário, marco, anúncio). Sem dica
 * nenhuma do nome, não conclui: a conclusão nasce das dicas. Se o
 * nome já foi descoberto, não duplica nada.
 */
export async function forcarDescobertaDoNome(
  ctx: Ctx,
  now: number,
): Promise<{ ok: boolean; nome: string | null; aviso: string | null }> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, nome: null, aviso: "Fantasminha ainda não acordou para esta vida." };
  }
  if (state.nome) {
    return { ok: true, nome: state.nome, aviso: `${state.nome} já descobriu o próprio nome: ${state.nome}.` };
  }
  await ensureVerdadeDaVida(ctx, state);
  const dicasDoNome = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.pergunta, "nome"))
    .orderBy(asc(schema.ghostNpcEncounters.id));
  if (dicasDoNome.length === 0) {
    return {
      ok: false,
      nome: null,
      aviso: `${state.nome ?? "Fantasminha"} ainda não recebeu dica nenhuma do nome — a conclusão nasce das dicas, e a descoberta, só da confirmação de um familiar.`,
    };
  }
  await forcarConclusaoPendente(ctx, state, "nome", now);
  await syncProgression(ctx, state, now);
  return {
    ok: true,
    nome: null,
    aviso: `Conclusão do nome guardada: ${state.nome ?? "Fantasminha"} vai apresentar o chute a um familiar na próxima conversa — só com o "acertou" do NPC o nome descobre. Sem atalho.`,
  };
}

/**
 * Teste pedido pela Rafa: dadas as dicas que ele já recebeu sobre o
 * ano em que morreu, ele CONCLUI esse campo agora — a conclusão nasce
 * das dicas recebidas, sem nenhuma desmentir ou anular outra (regra
 * base). Não descobre mais direto (Rafa, 24/12/2026 — revisão de
 * todas as regras: descoberta só após confirmação explícita do NPC,
 * sem atalho): a conclusão fica pendente e ele apresenta o chute ao
 * próximo familiar com quem conversar; só com o "acertou" do NPC o
 * ano descobre, pelo caminho normal (fragmento, pensamento, Diário,
 * marco, anúncio). Sem dica nenhuma do ano, não conclui. Se já
 * descobriu, não duplica nada.
 */
export async function forcarDescobertaDoAnoMorte(
  ctx: Ctx,
  now: number,
): Promise<{ ok: boolean; ano: string | null; aviso: string | null }> {
  const db = ctx.db<typeof schema>();
  const [state] = await db.select().from(schema.ghostState).where(eq(schema.ghostState.id, 1));
  if (!state || state.aguardandoAdjetivos) {
    return { ok: false, ano: null, aviso: "Fantasminha ainda não acordou para esta vida." };
  }
  await ensureVerdadeDaVida(ctx, state);
  const dicasDoAno = await db.select().from(schema.ghostNpcEncounters)
    .where(eq(schema.ghostNpcEncounters.pergunta, "anoMorte"))
    .orderBy(asc(schema.ghostNpcEncounters.id));
  if (state.anoMorteDescoberto) {
    return {
      ok: true,
      ano: state.anoMorteDescoberto,
      aviso: `${state.nome ?? "Fantasminha"} já descobriu o ano em que morreu: ${state.anoMorteDescoberto}.`,
    };
  }
  if (dicasDoAno.length === 0) {
    return {
      ok: false,
      ano: null,
      aviso: `${state.nome ?? "Fantasminha"} ainda não recebeu dica nenhuma do ano em que morreu — a resposta nasce das dicas, sem inventar certeza.`,
    };
  }
  await forcarConclusaoPendente(ctx, state, "anoMorte", now);
  await syncProgression(ctx, state, now);
  return {
    ok: true,
    ano: null,
    aviso: `Conclusão do ano guardada: ${state.nome ?? "Fantasminha"} vai apresentar o chute a um familiar na próxima conversa — só com o "acertou" do NPC o ano descobre. Sem atalho.`,
  };
}

export async function loadProgression(ctx: Ctx, state: StateRow, now: number): Promise<ProgressionView> {
  await syncProgression(ctx, state, now);
  const db = ctx.db<typeof schema>();
  const data = await loadProgressionData(ctx);
  const marcosRows = await db.select().from(schema.ghostMilestones)
    .orderBy(asc(schema.ghostMilestones.createdAt), asc(schema.ghostMilestones.id));
  const perguntas = perguntasProgresso(state, data);
  const score = seConhecendoScore(state, data, perguntas);
  // UM NPC novo por dia (Rafa, 23/12/2026): só aparece na cena e nos
  // Familiares quem já foi descoberto e liberado (um por dia, na
  // ordem do primeiro encontro), quem está aguardando a primeira
  // conversa como o novo do dia, ou a Navy barrando a caverna.
  // Morador incorporado sem conversa e excedente antigo fora do dia
  // dele ficam invisíveis até chegar a vez — Dia 2 tem no máximo
  // 2 NPCs, nunca 4.
  const hojeProgressao = ghostClockOf(state.bornAt, now).day;
  const liberacaoProgressao = diasLiberacaoNpc(data.encounters, state.todosLiberadosTeste === 1);
  // Fila única de 1 novo por dia (Rafa, 24/12/2026): a aparição
  // como aguardando também reivindica vaga na fila — o segundo
  // novo do mesmo dia não fica visível antes do dia dele.
  const liberacaoTodosProgressao = diasLiberacaoTodos(
    data.encounters,
    data.npcs,
    state.bornAt,
    state.todosLiberadosTeste === 1,
  );
  const npcVisivel = (n: (typeof data.npcs)[number]) =>
    // O Mestre é fixo em casa desde o início da run: visível na
    // poltrona e nos Familiares mesmo antes da primeira conversa.
    n.npcKey === "mestre" ||
    // A Árvore Bendita é fixa na Floresta (Rafa, 24/12/2026):
    // visível na clareira assim que a Floresta abre, mesmo antes
    // da primeira conversa — sem aparecer antes da permissão.
    (n.npcKey === "arvore" &&
      data.scenes.some((s) => s.id === "floresta" && s.status === "liberado")) ||
    (state.testeTravadoCapela && n.sceneId === "capela") ||
    // Salão Grande aberto nesta run (Rafa, 23/12/2026): Farrapa e
    // Seu Brasa já estão dentro como moradores, visíveis na cena e
    // nos Familiares antes da primeira conversa.
    (state.salaoAbertoTeste === 1 && n.sceneId === "salao") ||
    (n.status === "aguardando" &&
      (liberacaoTodosProgressao.get(n.npcKey) ?? Number.POSITIVE_INFINITY) <=
        hojeProgressao) ||
    (n.npcKey === "navy" && (state.navyLiberado === 1 || navyDesafioAtivo(state))) ||
    (n.encontros > 0 &&
      (liberacaoProgressao.get(n.npcKey) ?? Number.POSITIVE_INFINITY) <= hojeProgressao);
  return {
    seConhecendo: score,
    perguntas,
    marcos: marcosRows.map((m) => ({
      id: m.id, key: m.milestoneKey,
      title: registroComNome(m.title, state.nome, state.genero),
      detail: registroComNome(m.detail, state.nome, state.genero),
      ghostDay: m.ghostDay, ghostClock: m.ghostClock, createdAt: m.createdAt,
      retroativo: m.retroativo === 1, celebrado: m.celebradoEm != null,
    })),
    colecao: {
      // Objetos encontrados = entradas do catálogo que ele já descobriu
      // (um por kind; mantinha e provisões não são descoberta).
      objetosEncontrados:
        OBJECT_CATALOG.filter((entry) =>
          data.objects.some((o) => o.kind === entry.kind),
        ).length +
        // Objeto dado fora da coleção vira único da run: conta na
        // coleção como entrada própria, só nesta vida.
        (data.objects.some((o) => o.kind === PRESENTE_UNICO_KIND) ? 1 : 0),
      objetosTotal:
        OBJECT_CATALOG.length +
        (data.objects.some((o) => o.kind === PRESENTE_UNICO_KIND) ? 1 : 0),
      historiasEscritas: data.stories.length,
      fragmentosMemoria: data.stories.filter((s) => s.kind === "memoria").length,
      lugaresDescobertos: data.scenes.filter((s) => s.status === "liberado").length,
      lugaresTotal: SCENE_DEFS.length,
      // Familiares encontrados = familiares distintos que já apareceram
      // para ele (a linha só nasce na primeira aparição); encontros com
      // dica são outra conta (visitas, abaixo).
      familiaresEncontrados: new Set(
        data.npcs.filter((n) => npcVisivel(n) && n.encontros > 0).map((n) => n.npcKey),
      ).size,
      familiaresTotal: NPC_DEFS.length,
      projetosConcluidos: data.projects.filter((p) => p.status === "concluido").length,
      diasDeVida: ghostClockOf(state.bornAt, now).day,
      visitas: data.encounters.length,
    },
    // Caverna só Navy primeiro: os outros moradores nem aparecem na
    // aba Familiares antes da conversa com ela (quem já conversou
    // antes desta regra continua aparecendo, histórico não some).
    npcs: data.npcs
      .filter((n) => npcVisivel(n))
      .map((n) => {
      const def = npcDef(n.npcKey);
      const parseDialogo = (json: string | null) => {
        try {
          const parsed = json ? (JSON.parse(json) as unknown) : [];
          return Array.isArray(parsed)
            ? parsed.filter(
                (l): l is { quem: string; texto: string } =>
                  typeof l === "object" && l != null &&
                  typeof (l as { quem?: unknown }).quem === "string" &&
                  typeof (l as { texto?: unknown }).texto === "string",
              )
            : [];
        } catch { return []; }
      };
      return {
        // Nome exibido vem da definição atual (renomeação da Rafa vale
        // na hora, na cena e nos Familiares, mesmo com linha antiga).
        id: n.id, key: n.npcKey, nome: def.nome, capitulo: n.capitulo,
        status: n.status,
        // Incorporação permanente (regra da Rafa): antes da primeira
        // aparição o cenário não contém o NPC de forma alguma — a linha
        // dele só nasce no dia em que ele aparece. A partir daí ele fica
        // para sempre no lugar dele (Fogo dormindo no Cruzeiro, Alma
        // pousada na cruz, A Dama encostada na árvore), mesmo nos dias
        // em que não dá dica nova; só some quando começa uma Nova alma
        // (resetWorld apaga ghost_npcs e os encontros).
        // Moradores da caverna (Zé Névoa e Seu Quitério) só aparecem no
        // cenário depois que a Navy libera a entrada — antes disso, quem
        // está na boca da caverna é só ela, barrando. A linha antiga do
        // Zé (da época da Praça) não o coloca lá dentro antes da hora.
        presente: npcVisivel(n),
        descricao: nameize(def.descricao, state),
        sobre: nameize(NPC_SOBRE[def.key], state),
        spot: n.spot, sceneId: n.sceneId, sceneNome: sceneDef(n.sceneId).nome,
        x: n.x, y: n.y,
        pergunta: n.pergunta, pista: n.pista,
        dialogo: parseDialogo(n.dialogoJson),
        apareceuEm: n.apareceuEm, interagiuEm: n.interagiuEm,
        ghostDay: n.ghostDay, ghostClock: n.ghostClock,
        descansoTexto: nameize(def.descanso, state),
        encontros: data.encounters
          .filter((e) => e.npcKey === n.npcKey)
          .map((e) => {
            // Fala da dica de objeto deste encontro (se houve): a
            // interface pinta ela de verde dentro do diálogo.
            const dicaObj = data.discoveries.find(
              (d) =>
                d.discoveryKey.startsWith("dica-objeto-") &&
                d.createdAt === e.createdAt,
            );
            const falaObj = dicaObj?.detail.match(/“([^”]+)”/)?.[1] ?? null;
            return {
              id: e.id, ...clampLogClock(ghostClockOf(state.bornAt, now), e.ghostDay, e.ghostClock),
              pergunta: e.pergunta, pista: e.pista,
              dicaObjeto: falaObj,
              dialogo: parseDialogo(e.dialogoJson), createdAt: e.createdAt,
            };
          }),
        ultimoEncontroDia: n.ultimoEncontroDia,
      };
    }),
  };
}
