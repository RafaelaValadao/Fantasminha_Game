import { useEffect, useRef, useState } from "react";

// DIRETRIZES INICIAIS ABSOLUTAS (salvas a pedido da Rafa — não descaracterizar):
// é um CEMITÉRIO em pixel art, majoritariamente ROXO, com cores vibrantes e
// aura fantasmagórica (névoa, vaga-lumes, brilho espectral). Nunca misturar
// com praia, areia ou faixa de água — exceção pedida pela Rafa
// (23/12/2026): a Praia e o Rio, na mesma vibe pós-vida
// roxa, escura, sombria e pesada (o Salão Grande é vermelho, num pique
// mais capela, bem luxuoso e bonito). Só ele e o cemitério: nenhum outro
// espírito, nenhum humano morando por perto — exceção: quem ele conhece
// por aqui (Fogo, Alma, A Dama, O Mestre na poltrona preta da sala e
// outros). Antes da primeira aparição o cenário
// não os contém; a partir do dia em que cada um aparece, ele fica para
// sempre no lugar dele; 1 NPC novo por dia, até 2 conversas por dia
// com mais de 3 liberados (só 1 com 3 ou menos), lembrando
// das conversas anteriores. O fantasminha acabou de morrer, está
// confuso, sem saber onde está nem quem é; vive sozinho, decide sozinho como
// sobreviver e constrói a própria identidade. Cemitério e casinha (sala,
// quarto, banheiro e cozinha) já são dele; a caverna dos cristais ele
// encontra e pede permissão para conhecer, no mesmo clima roxo.
// Objetos são interativos: cada decisão dele gera a animação correspondente
// (enrolado na mantinha, segurando/carregando, no chão onde deixou, usando),
// com transição animada quando a decisão muda e estado/lugar persistentes.
// Regra física das duas mãos: no máximo 1 objeto em cada mão (enrolado
// conta), mochila encontrada explorando vai nas costas com até 5 dentro, e
// ele só interage com objeto ao alcance — mãos cheias, guarda na mochila ou
// solta no chão antes de pegar o novo. Nunca um terceiro objeto na mão.
// Perspectiva: top-down ortográfico oblíquo estilo RPG 2D clássico ("3/4 de
// cima", referência de ângulo pedida pela Rafa) — chão em planta texturizado
// e orgânico, sem grade de tiles marcada (acabamento denso e detalhado no
// espírito do print do Idle PokeMoon que ela mandou de base: variação de
// tom, sujeiras, entulho, ossos, objetos grandes com sombreamento em
// camadas e partículas de atmosfera — só o acabamento, sem copiar assets,
// personagens, criaturas ou HUD de lá, e sem perder o roxo vibrante),
// objetos como recortes verticais em pé ancorados pela base com sombra
// suave, profundidade pela ordenação do Y da base (quem está mais ao sul
// desenha por cima), escala constante sem redução com a distância, sem
// horizonte/céu/ponto de fuga, sem isométrico e sem top-down puro de 90°.
// Mapa inteiro sempre visível, sem zoom nem câmera seguindo ele: a tela
// da cena é maior e redimensionável pelas bordas (na interface), e o mapa
// completo (320x200) cabe nela sem recorte. Ele continua pequenino em
// proporção coerente com porta, árvores, Cruzeiro de almas e lápides;
// destaque pela cor/aura, não por desproporção.
// Oclusão física: na frente de uma construção (base ao sul) o corpo dele
// tampa a construção; atrás (base ao norte), a construção tampa ele —
// ordenação de profundidade pela base/Y dele e de cada objeto alto, com
// colisão simples para contornar construções em vez de atravessá-las.

export type SceneActivity =
  | "dormindo"
  | "comendo"
  | "banheiro"
  | "banho"
  | "lazer"
  | "vagando"
  | "pensando";

// Coordenadas do mundo em unidades do mapa (320x200). Sem zoom: o canvas
// desenha o mapa inteiro, e a interface amplia a tela da cena para ele
// continuar bem visível com tudo cabendo de uma vez.
const W = 320;
const H = 200;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Ele pequenino, em proporção com o mundo, um pouco maior no desenho
// para seguir legível agora que o mapa inteiro aparece sem zoom: corpo
// de ~23x29 unidades do mapa — ainda menor que a porta da casinha
// (32x34), bem menor que árvores (copa ~60), Cruzeiro de almas (~52x84)
// e mausoléu (~80x76), e compatível com lápides (15x21), covinhas e
// tiles (20). A mesma escala relativa nos cenários; aura, sombra,
// objetos nas mãos/mochila e animações acompanham.
const GHOST_SCALE = 0.72;
// Base dele (pés/cauda) em unidades do mapa: é o Y que decide a
// oclusão frente/atrás contra a base de cada construção/objeto alto.
const GHOST_BASE_OFFSET = 15;

// Quão noite é no relógio dele (0 = dia claro, 1 = noite funda).
function nightnessOf(hour: number): number {
  if (hour < 5 || hour > 20) return 1;
  if (hour < 7) return 1 - (hour - 5) / 2;
  if (hour < 17) return 0;
  if (hour < 20) return (hour - 17) / 3;
  return 1;
}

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

export interface WorldObjectView {
  id: number;
  kind: string;
  label: string;
  state:
    | "usando"
    | "carregando"
    | "na_bolsa"
    | "nas_costas"
    | "no_chao"
    | "esperando"
    | "guardado"
    | "no_armario";
  carrySlot: "mao_esquerda" | "mao_direita" | "bolsa" | "costas" | null;
  sceneId: string;
  x: number;
  y: number;
}

// Transição animada de um objeto quando a decisão dele muda: pegar, enrolar,
// desenrolar, soltar no chão, guardar. O estado persistente vem do servidor;
// a animação é a leitura visual da decisão (ele vai até o objeto, pega,
// enrola, solta e se afasta), sem inventar estado novo.
export interface ObjectTransition {
  id: number;
  kind: string;
  from: string; // estado anterior ("novo" quando o objeto acabou de aparecer)
  to: string;
  carrySlot: WorldObjectView["carrySlot"];
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  start: number;
  duration: number;
}

// Animação de resposta a uma reação da Guardiã: ele para onde estiver e
// responde na cena — 🖤 👍 🤣 sorri e levanta o emoji acima da cabeça;
// 😭 chora (olhos marejados, lágrimas, corpo tremendo); 👎 fica só
// triste, sem chorar (mesma base do choro, sem lágrimas), levantando o
// joinha pra baixo acima da cabeça; 👻 põe óculos escuros, faz
// dança e tira o óculos no final. Depois retoma a vida de onde parou,
// sem mudar necessidades, decisões nem objetos.
export interface ReactionAnimation {
  id: number;
  emoji: string;
}

interface ReactionFx {
  emoji: string;
  elapsed: number; // ms desde o começo da animação
  duration: number; // ms
  reduced: boolean; // prefers-reduced-motion: pose suave, sem dança/tremida
}

interface SceneFx {
  transitions: ObjectTransition[];
  now: number;
  facing?: number; // direção que ele encara ao se deslocar (-1 esquerda, 1 direita)
  reaction?: ReactionFx | null;
  npcs?: NpcView[];
  // Navy já liberou a entrada na caverna: ela desenha sorridente e
  // energética; antes disso, brava, barrando a boca da caverna.
  navyLiberado?: boolean;
  currentSpotId?: string | null;
  spotActive?: boolean;
  celebration?: { elapsed: number; duration: number; reduced: boolean } | null;
  // Desmaio por falta de cuidados (Rafa, 23/12/2026): caído no chão
  // onde estiver, X nos olhos, carinha triste, sem levantar mais
  // nesta vida. Cenário igual, nada interativo, só observar.
  desmaiado?: boolean;
  // Final do jogo: transcendendo onde estiver (brilho subindo, olhos
  // fechados), seguindo para a covinha na Praça do Cemitério (no fim,
  // afundando nela e sumindo em brilhos) e concluído descansando em
  // paz — aí ele não desenha mais: a praça fica só com os vaga-lumes.
  // elapsed é ms desde o começo da transcendência (finalEm).
  final?: {
    estado: "transcendendo" | "seguindo" | "concluido";
    elapsed: number;
  } | null;
}

// Familiar na cena: só existe visualmente depois da primeira aparição —
// antes disso o cenário não o contém de forma alguma. A partir do dia em
// que aparece, fica para sempre no lugar dele (presente), descansando nos
// dias sem dica e aguardando quando é o próximo da fila do dia. Sólido,
// ocluindo como o resto; só some quando começa uma Nova alma.
export interface NpcView {
  id: number;
  key: string;
  nome: string;
  status: "aguardando" | "conhecido";
  presente: boolean;
  sceneId: string;
  x: number;
  y: number;
}

export interface CelebrationAnimation {
  id: number;
  title: string;
}
export const CELEBRATION_MS = 3600;

export function reactionDurationMs(emoji: string): number {
  return emoji === "👻" ? 3600 : emoji === "😭" || emoji === "👎" ? 2800 : 2600;
}

const EMPTY_FX: SceneFx = { transitions: [], now: 0 };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const progressOf = (tr: ObjectTransition, now: number) =>
  clamp01((now - tr.start) / tr.duration);
const isBlanketKind = (kind: string) => kind === "mantinha" || kind === "cobertor";

// ---------------------------------------------------------------------------
// Regra física única de todos os objetos sólidos (o "POO" do fantasminha):
// cada objeto sólido de cada cenário é registrado uma vez, com a área que
// ocupa no chão (footprint) e a profundidade (baseY, o pé dele no mapa).
// Ele e um objeto sólido nunca ocupam o mesmo espaço: ou ele está na
// frente (base dele ao sul da base do objeto, e o corpo tampa o objeto
// onde estiver), ou atrás (base ao norte, e o objeto esconde ele). O
// caminho dele é calculado contornando todas essas áreas; para interagir
// com um móvel da casinha (cama, privada, banheira, geladeira), ele chega
// pela frente e dá o passo final para ficar EM CIMA do objeto, nunca
// interagindo de longe nem atravessando parede/móvel no caminho.
// A ordenação de desenho usa a mesma baseY do registro para todo mundo —
// construções, árvores, lápides, móveis, objetos do mundinho no chão e ele
// (com objetos nas mãos/mochila na mesma camada dele) — inclusive durante
// animações de reação, dormir e pegar/soltar. Exceções, e só essas:
// objeto segurado na mão, dentro da mochila e a mantinha enrolada/cobrindo
// ele ao dormir. Chão plano (caminhos, covinhas em planta, tapete,
// travesseiro, flores) não é sólido: é o chão onde ele flutua.
// ---------------------------------------------------------------------------
interface SolidObject {
  id: string;
  label: string;
  // Área ocupada no chão (unidades do mapa).
  x: number;
  y: number;
  w: number;
  h: number;
  // Pé do objeto no mapa: decide frente/atrás na fila de profundidade.
  baseY: number;
}

const SOLIDS_BY_SCENE: Record<SceneId, SolidObject[]> = {
  cemiterio: [
    { id: "mausoleu", label: "Mausoléu", x: 222, y: 62, w: 80, h: 46, baseY: 108 },
    { id: "cruzeiro", label: "Cruzeiro de almas", x: 134, y: 88, w: 52, h: 30, baseY: 118 },
    // Velas acesas no pé do Cruzeiro (pretas, brancas e bicolores): parte
    // do cenário, não objeto de carregar. Dois grupos flanqueando o
    // centro, sólidos como todo o resto — ele contorna e para na frente
    // dos degraus, entre os grupos, sem atravessar vela nenhuma.
    { id: "velas-cruzeiro-oeste", label: "Velas do Cruzeiro", x: 138, y: 114, w: 18, h: 11, baseY: 125 },
    { id: "velas-cruzeiro-leste", label: "Velas do Cruzeiro", x: 164, y: 114, w: 18, h: 11, baseY: 125 },
    { id: "arvore-sudoeste", label: "Árvore roxa", x: 19, y: 168, w: 14, h: 16, baseY: 185 },
    { id: "arvore-oeste", label: "Árvore roxa", x: 27, y: 120, w: 14, h: 16, baseY: 137 },
    { id: "lapide-noroeste", label: "Lápide", x: 102, y: 60, w: 16, h: 8, baseY: 66 },
    { id: "lapide-cruz-oeste", label: "Lápide", x: 62, y: 144, w: 16, h: 8, baseY: 150 },
    { id: "lapide-pensar", label: "Lápide de pensar", x: 102, y: 154, w: 16, h: 8, baseY: 160 },
    { id: "lapide-leste", label: "Lápide", x: 222, y: 150, w: 16, h: 8, baseY: 156 },
    { id: "lapide-cruz-leste", label: "Lápide", x: 278, y: 134, w: 16, h: 8, baseY: 140 },
    { id: "lapide-fundo", label: "Lápide", x: 32, y: 60, w: 16, h: 8, baseY: 66 },
    { id: "pilastra-portao-oeste", label: "Pilastra do portão", x: 130, y: 172, w: 12, h: 14, baseY: 186 },
    { id: "pilastra-portao-leste", label: "Pilastra do portão", x: 178, y: 172, w: 12, h: 14, baseY: 186 },
    // Rochas facetadas, sólidas e ocluindo como todo o resto — ele
    // contorna. Troncos caídos saíram da Praça (Rafa, 23/12/2026):
    // vão para o cenário Floresta depois, que está no backlog.
    { id: "rochas-leste", label: "Rochas", x: 290, y: 92, w: 24, h: 18, baseY: 110 },
    // Jardim de rosas no fundo, colado na cerca por dentro, no canto
    // superior esquerdo, entre o começo da cerca e a estrada: sólido,
    // ele contorna o canteiro sem pisar nas rosas.
    { id: "jardim-rosas", label: "Jardim de rosas", x: 15, y: 27, w: 120, h: 37, baseY: 64 },
    // A cova da vizinha — a lápide com quem ele conversa a vida inteira —
    // e, ao lado dela, a covinha dele, esperando o dia de descansar.
    { id: "cova-vizinha", label: "Cova da vizinha", x: 200, y: 180, w: 16, h: 8, baseY: 188 },
    { id: "cova-dele", label: "Covinha dele", x: 226, y: 180, w: 16, h: 8, baseY: 188 },
  ],
  caverna: [
    { id: "cristais", label: "Cristais brilhantes", x: 80, y: 104, w: 72, h: 58, baseY: 162 },
    { id: "cristal-oeste", label: "Cristal", x: 36, y: 62, w: 16, h: 24, baseY: 86 },
    { id: "cristal-leste", label: "Cristal", x: 264, y: 44, w: 16, h: 22, baseY: 66 },
    { id: "laguinho", label: "Lago subterrâneo", x: 194, y: 92, w: 68, h: 44, baseY: 136 },
    { id: "cogumelos", label: "Cogumelos luminosos", x: 224, y: 146, w: 64, h: 36, baseY: 182 },
    { id: "pedra-grande", label: "Pedra grande", x: 272, y: 124, w: 44, h: 22, baseY: 146 },
    { id: "ninho-musgo", label: "Ninho de musgo", x: 34, y: 146, w: 68, h: 26, baseY: 172 },
    { id: "pedra-lisa", label: "Pedra lisa", x: 172, y: 130, w: 48, h: 20, baseY: 150 },
    { id: "estalagmites-oeste", label: "Estalagmites", x: 22, y: 96, w: 22, h: 30, baseY: 126 },
    { id: "rochas-nordeste-caverna", label: "Rochas", x: 286, y: 70, w: 26, h: 26, baseY: 96 },
    { id: "pedras-sul-caverna", label: "Pedras", x: 146, y: 176, w: 30, h: 14, baseY: 190 },
  ],
  casinha: [
    // Divisórias dos quatro cômodos, com portas largas o bastante para ele
    // passar contornando: quarto/sala, banheiro/cozinha, quarto/banheiro
    // e sala/cozinha. Parede também oclui pela base, como todo o resto.
    { id: "parede-quarto-banheiro-a", label: "Parede", x: 158, y: 34, w: 8, h: 32, baseY: 66 },
    { id: "parede-quarto-banheiro-b", label: "Parede", x: 158, y: 90, w: 8, h: 18, baseY: 108 },
    { id: "parede-sala-cozinha-a", label: "Parede", x: 158, y: 116, w: 8, h: 26, baseY: 142 },
    { id: "parede-sala-cozinha-b", label: "Parede", x: 158, y: 166, w: 8, h: 22, baseY: 188 },
    { id: "parede-quarto-sala-a", label: "Parede", x: 18, y: 108, w: 56, h: 8, baseY: 116 },
    { id: "parede-quarto-sala-b", label: "Parede", x: 102, y: 108, w: 56, h: 8, baseY: 116 },
    { id: "parede-banheiro-cozinha-a", label: "Parede", x: 166, y: 108, w: 56, h: 8, baseY: 116 },
    { id: "parede-banheiro-cozinha-b", label: "Parede", x: 250, y: 108, w: 52, h: 8, baseY: 116 },
    // Quarto: cama, armário e mesa (tapete é chão, sem colisão).
    { id: "cama-quarto", label: "Cama do quarto", x: 24, y: 46, w: 50, h: 36, baseY: 82 },
    { id: "armario-quarto", label: "Armário do quarto", x: 86, y: 38, w: 34, h: 26, baseY: 64 },
    { id: "mesinha-quarto", label: "Mesa do quarto", x: 116, y: 72, w: 32, h: 20, baseY: 92 },
    // Banheiro: privada, pia com espelho e banheira de cortina.
    { id: "privada-banheiro", label: "Privada do banheiro", x: 176, y: 46, w: 24, h: 28, baseY: 74 },
    { id: "pia-banheiro", label: "Pia do banheiro", x: 210, y: 40, w: 34, h: 24, baseY: 64 },
    { id: "banheira-banheiro", label: "Banheira do banheiro", x: 252, y: 44, w: 44, h: 52, baseY: 96 },
    // Sala: lareira e a poltrona preta do Mestre (tapete é chão).
    { id: "lareira-sala", label: "Lareira da sala", x: 28, y: 118, w: 42, h: 28, baseY: 146 },
    { id: "poltrona-preta", label: "Poltrona preta da sala", x: 112, y: 124, w: 38, h: 34, baseY: 160 },
    // Cozinha: geladeira interativa; mesa e bancada com pia decorativas.
    { id: "geladeira-cozinha", label: "Geladeira da cozinha", x: 176, y: 120, w: 34, h: 38, baseY: 158 },
    { id: "bancada-cozinha", label: "Bancada com pia da cozinha", x: 224, y: 124, w: 68, h: 20, baseY: 144 },
    { id: "mesa-cozinha", label: "Mesa da cozinha", x: 224, y: 154, w: 52, h: 28, baseY: 182 },
  ],
  capela: [
    // Capela escura de velas: fogueira em destaque no centro (no lugar
    // do altar), bancos, suportes de velas e caveiras/cruzes pequenas
    // pelo chão — tudo sólido e ocluindo, como o resto.
    { id: "fogueira-capela", label: "Fogueira da capela", x: 134, y: 36, w: 52, h: 40, baseY: 76 },
    { id: "velas-capela-oeste", label: "Velas da capela", x: 89, y: 56, w: 14, h: 20, baseY: 76 },
    { id: "velas-capela-leste", label: "Velas da capela", x: 217, y: 56, w: 14, h: 20, baseY: 76 },
    { id: "banco-capela-o1", label: "Banco da capela", x: 44, y: 92, w: 74, h: 16, baseY: 108 },
    { id: "banco-capela-o2", label: "Banco da capela", x: 44, y: 120, w: 74, h: 16, baseY: 136 },
    { id: "banco-capela-l1", label: "Banco da capela", x: 202, y: 92, w: 74, h: 16, baseY: 108 },
    { id: "banco-capela-l2", label: "Banco da capela", x: 202, y: 120, w: 74, h: 16, baseY: 136 },
    { id: "caveira-capela-1", label: "Caveira", x: 124, y: 150, w: 12, h: 10, baseY: 160 },
    { id: "cruz-capela-1", label: "Cruz", x: 188, y: 156, w: 10, h: 12, baseY: 168 },
    { id: "caveira-capela-2", label: "Caveira", x: 64, y: 148, w: 12, h: 10, baseY: 158 },
    { id: "cruz-capela-2", label: "Cruz", x: 252, y: 152, w: 10, h: 12, baseY: 164 },
    { id: "caveira-capela-3", label: "Caveira", x: 238, y: 66, w: 12, h: 10, baseY: 76 },
    { id: "cruz-capela-3", label: "Cruz", x: 84, y: 158, w: 10, h: 12, baseY: 170 },
  ],
  // Cenários do backlog (Rafa, 23/12/2026): Floresta (vaga-lumes da
  // Praça, Seu Pedro Preto e troncos caídos moram aqui), Salão Grande
  // vermelho e luxuoso, A Praia, A Rua e o Rio cortando o
  // mapa na horizontal — no Rio, ele fica sempre na margem de baixo e
  // o Feiticeiro na de cima; a água é a divisão.
  floresta: [
    { id: "arvore-floresta-1", label: "Árvore da floresta", x: 32, y: 56, w: 12, h: 16, baseY: 72 },
    { id: "arvore-floresta-2", label: "Árvore da floresta", x: 90, y: 40, w: 12, h: 16, baseY: 56 },
    { id: "arvore-floresta-3", label: "Árvore da floresta", x: 154, y: 38, w: 12, h: 16, baseY: 54 },
    { id: "arvore-floresta-4", label: "Árvore da floresta", x: 218, y: 42, w: 12, h: 16, baseY: 58 },
    { id: "arvore-floresta-5", label: "Árvore da floresta", x: 280, y: 58, w: 12, h: 16, baseY: 74 },
    { id: "arvore-floresta-6", label: "Árvore da floresta", x: 24, y: 118, w: 12, h: 16, baseY: 134 },
    { id: "arvore-floresta-7", label: "Árvore da floresta", x: 290, y: 92, w: 12, h: 14, baseY: 106 },
    { id: "arvore-bem-dita", label: "Árvore Bendita", x: 148, y: 118, w: 24, h: 14, baseY: 132 },
    { id: "tronco-floresta-1", label: "Tronco caído", x: 98, y: 162, w: 46, h: 12, baseY: 174 },
    { id: "tronco-floresta-2", label: "Tronco caído", x: 242, y: 100, w: 42, h: 12, baseY: 112 },
    { id: "rochas-floresta", label: "Rochas", x: 160, y: 88, w: 34, h: 16, baseY: 104 },
    { id: "pedestal-pedra", label: "Pedestal do Seu Pedro Preto", x: 242, y: 118, w: 20, h: 12, baseY: 130 },
  ],
  salao: [
    { id: "mesa-salao", label: "Mesa comprida do salão", x: 86, y: 64, w: 148, h: 28, baseY: 92 },
    { id: "coluna-salao-o1", label: "Coluna do salão", x: 28, y: 52, w: 16, h: 18, baseY: 70 },
    { id: "coluna-salao-o2", label: "Coluna do salão", x: 28, y: 116, w: 16, h: 18, baseY: 134 },
    { id: "coluna-salao-l1", label: "Coluna do salão", x: 276, y: 52, w: 16, h: 18, baseY: 70 },
    { id: "coluna-salao-l2", label: "Coluna do salão", x: 276, y: 116, w: 16, h: 18, baseY: 134 },
    { id: "cortina-salao", label: "Cortina do salão", x: 34, y: 76, w: 30, h: 14, baseY: 90 },
    { id: "poltrona-salao", label: "Poltrona do Salão Grande", x: 40, y: 138, w: 32, h: 24, baseY: 162 },
    { id: "candelabro-salao-o", label: "Candelabro do salão", x: 90, y: 114, w: 12, h: 12, baseY: 126 },
    { id: "candelabro-salao-l", label: "Candelabro do salão", x: 218, y: 114, w: 12, h: 12, baseY: 126 },
    { id: "vaso-salao", label: "Vaso do salão", x: 252, y: 150, w: 16, h: 16, baseY: 166 },
  ],
  praia: [
    { id: "lapide-praia-1", label: "Lápide da areia", x: 84, y: 128, w: 16, h: 8, baseY: 136 },
    { id: "lapide-praia-2", label: "Lápide da areia", x: 244, y: 132, w: 16, h: 8, baseY: 140 },
    { id: "lapide-praia-3", label: "Lápide da areia", x: 150, y: 108, w: 16, h: 8, baseY: 116 },
    { id: "cruz-praia", label: "Cruz da areia", x: 206, y: 118, w: 10, h: 10, baseY: 128 },
    { id: "barco-praia", label: "Barco quebrado", x: 26, y: 104, w: 44, h: 18, baseY: 122 },
    { id: "cerca-praia-leste", label: "Cerca torta", x: 296, y: 96, w: 14, h: 64, baseY: 160 },
    { id: "rochas-praia", label: "Rochas da beira do mar", x: 262, y: 82, w: 34, h: 14, baseY: 96 },
  ],
  rua: [
    { id: "poste-rua", label: "Poste de luz roxa", x: 210, y: 118, w: 12, h: 14, baseY: 132 },
    { id: "placa-rua", label: "Placa torta", x: 102, y: 124, w: 12, h: 12, baseY: 136 },
    { id: "cerca-rua-no", label: "Cerca quebrada", x: 20, y: 52, w: 64, h: 12, baseY: 64 },
    { id: "cerca-rua-se", label: "Cerca quebrada", x: 240, y: 140, w: 62, h: 12, baseY: 152 },
    { id: "arvore-rua-1", label: "Árvore morta", x: 44, y: 96, w: 12, h: 16, baseY: 112 },
    { id: "arvore-rua-2", label: "Árvore morta", x: 264, y: 56, w: 12, h: 16, baseY: 72 },
    { id: "pedras-rua", label: "Pedras da estrada", x: 96, y: 158, w: 30, h: 12, baseY: 170 },
  ],
  rio: [
    // Só sólidos da margem de baixo: a margem de cima é do Feiticeiro,
    // e a área de passeio nem chega na água.
    { id: "arvore-rio-oeste", label: "Árvore da margem", x: 28, y: 132, w: 12, h: 16, baseY: 148 },
    { id: "arvore-rio-leste", label: "Árvore da margem", x: 286, y: 126, w: 12, h: 16, baseY: 142 },
    { id: "pedras-rio", label: "Pedras da margem", x: 86, y: 134, w: 34, h: 14, baseY: 148 },
    { id: "tronco-rio", label: "Tronco caído", x: 228, y: 156, w: 44, h: 12, baseY: 168 },
    { id: "rochas-rio", label: "Rochas da margem", x: 40, y: 164, w: 30, h: 14, baseY: 178 },
  ],
  cais: [
    // O Cais sem NPCs (Rafa, 23/12/2026): só o píer, o barco vazio
    // amarrado na água e as coisas esquecidas nas tábuas.
    { id: "caixas-cais", label: "Caixas do cais", x: 28, y: 118, w: 44, h: 30, baseY: 148 },
    { id: "barris-cais", label: "Barris do cais", x: 248, y: 120, w: 44, h: 28, baseY: 148 },
    { id: "lamparina-cais-oeste", label: "Poste de lamparina", x: 92, y: 96, w: 12, h: 12, baseY: 108 },
    { id: "lamparina-cais-leste", label: "Poste de lamparina", x: 216, y: 96, w: 12, h: 12, baseY: 108 },
    { id: "ancora-cais", label: "Âncora enferrujada", x: 128, y: 156, w: 26, h: 14, baseY: 170 },
    { id: "corda-cais", label: "Corda enrolada", x: 186, y: 164, w: 24, h: 10, baseY: 174 },
    { id: "placa-cais", label: "Placa do cais", x: 272, y: 158, w: 14, h: 12, baseY: 170 },
    { id: "lapide-cais", label: "Lápide do cais", x: 36, y: 160, w: 16, h: 8, baseY: 168 },
  ],
  cidade: [
    // A Cidade sem NPC nenhum ainda (Rafa, 23/12/2026): abandonada,
    // mas luxuosa e inteira — fachadas acesas ao norte, calçada de
    // mármore, rua polida, fonte jorrando, banco e quiosque.
    { id: "predio-cidade-o1", label: "Prédio da Cidade", x: 6, y: 62, w: 62, h: 38, baseY: 100 },
    { id: "predio-cidade-o2", label: "Prédio da Cidade", x: 72, y: 62, w: 56, h: 38, baseY: 100 },
    { id: "torre-relogio-cidade", label: "Torre do relógio parado", x: 132, y: 62, w: 56, h: 38, baseY: 100 },
    { id: "predio-cidade-l1", label: "Prédio da Cidade", x: 192, y: 62, w: 60, h: 38, baseY: 100 },
    { id: "predio-cidade-l2", label: "Prédio da Cidade", x: 256, y: 62, w: 58, h: 38, baseY: 100 },
    { id: "lamparina-cidade-oeste", label: "Poste de lamparina", x: 82, y: 118, w: 12, h: 14, baseY: 132 },
    { id: "lamparina-cidade-leste", label: "Poste de lamparina", x: 226, y: 118, w: 12, h: 14, baseY: 132 },
    { id: "lamparina-cidade-canto-oeste", label: "Poste de lamparina", x: 12, y: 119, w: 12, h: 14, baseY: 133 },
    { id: "lamparina-cidade-canto-leste", label: "Poste de lamparina", x: 298, y: 119, w: 12, h: 14, baseY: 133 },
    { id: "banco-cidade", label: "Banco vazio da Cidade", x: 32, y: 142, w: 48, h: 14, baseY: 156 },
    { id: "fonte-cidade", label: "Fonte luminosa da Cidade", x: 138, y: 136, w: 44, h: 18, baseY: 154 },
    { id: "barraca-cidade", label: "Quiosque da Cidade", x: 248, y: 142, w: 44, h: 20, baseY: 162 },
    { id: "arvore-cidade", label: "Árvore ornamental da calçada", x: 106, y: 156, w: 12, h: 14, baseY: 170 },
    { id: "lapide-cidade", label: "Lápide da Cidade", x: 292, y: 172, w: 16, h: 8, baseY: 180 },
  ],
};

function solidBaseY(sceneId: SceneId, id: string): number {
  return SOLIDS_BY_SCENE[sceneId].find((s) => s.id === id)?.baseY ?? 0;
}

// Pontos de cada atividade: na casinha, EM CIMA do móvel da atividade
// (cama, geladeira, privada, banheira — ele chega pela frente e entra);
// nos outros cenários, ao lado/na frente do objeto, ao alcance dele. O
// banheiro fora da casinha é atrás da construção/pedra (base ao norte: o
// objeto esconde ele), no bolsão livre atrás da área ocupada.
const SPOTS_BY_SCENE: Record<SceneId, Record<SceneActivity, { x: number; y: number }>> = {
  cemiterio: {
    dormindo: { x: 50, y: 134 }, // ao lado da amoreira e do travesseiro
    comendo: { x: 104, y: 114 }, // na frente do arbusto de amoras
    banheiro: { x: 262, y: 50 }, // atrás do mausoléu: escondido por ele
    banho: { x: 120, y: 134 }, // banho de névoa e luar, ao lado do Cruzeiro
    lazer: { x: 160, y: 134 }, // na frente dos degraus do Cruzeiro de almas
    vagando: { x: 160, y: 150 },
    pensando: { x: 130, y: 152 }, // ao lado da lápide de pensar
  },
  caverna: {
    dormindo: { x: 68, y: 182 }, // na frente do ninho de musgo
    comendo: { x: 210, y: 164 }, // ao lado dos cogumelos luminosos
    banheiro: { x: 286, y: 112 }, // atrás da pedra grande: escondido por ela
    banho: { x: 180, y: 118 }, // ao lado do lago subterrâneo
    lazer: { x: 118, y: 176 }, // na frente dos cristais brilhantes
    vagando: { x: 168, y: 166 },
    pensando: { x: 196, y: 162 }, // na frente da pedra lisa
  },
  casinha: {
    // Pontos de interação dos cômodos (os mesmos do servidor): todos
    // EM CIMA do móvel — ele chega pela frente e dá o passo final
    // para deitar/sentar/entrar, nunca interagindo de longe.
    dormindo: { x: 49, y: 68 }, // deitado na cama do quarto
    comendo: { x: 193, y: 148 }, // em cima da geladeira da cozinha, comendo
    banheiro: { x: 188, y: 62 }, // sentado na privada (borrado!)
    banho: { x: 274, y: 74 }, // dentro da banheira, cortina fechada
    lazer: { x: 50, y: 157 }, // na frente da lareira da sala (Conforto)
    vagando: { x: 88, y: 150 }, // sala da casinha
    pensando: { x: 62, y: 170 }, // no tapete da sala
  },
  capela: {
    dormindo: { x: 80, y: 114 }, // encostado no banco da capela
    comendo: { x: 160, y: 168 }, // na porta da capela
    banheiro: { x: 52, y: 156 }, // canto escuro (privacidade!)
    banho: { x: 272, y: 84 }, // na luz das velas
    lazer: { x: 160, y: 104 }, // corredor da capela
    vagando: { x: 160, y: 134 },
    pensando: { x: 160, y: 92 }, // na frente da fogueira da capela
  },
  floresta: {
    dormindo: { x: 64, y: 150 }, // sob a árvore torta da floresta
    comendo: { x: 160, y: 144 }, // embaixo da Árvore Bendita, no centro da Floresta
    banheiro: { x: 262, y: 90 }, // atrás do tronco caído: escondido por ele
    banho: { x: 140, y: 142 }, // banho de névoa entre as árvores
    lazer: { x: 196, y: 150 }, // clareira dos vaga-lumes
    vagando: { x: 160, y: 158 },
    pensando: { x: 232, y: 140 }, // ao lado do Seu Pedro Preto
  },
  salao: {
    dormindo: { x: 56, y: 166 }, // na frente da poltrona do salão
    comendo: { x: 160, y: 168 }, // na porta do Salão Grande
    banheiro: { x: 49, y: 62 }, // atrás da cortina: escondido por ela
    banho: { x: 262, y: 100 }, // na luz das velas do salão
    lazer: { x: 160, y: 150 }, // tapete vermelho
    vagando: { x: 160, y: 158 },
    pensando: { x: 160, y: 112 }, // na frente da mesa comprida
  },
  praia: {
    dormindo: { x: 62, y: 158 }, // areia escura
    comendo: { x: 104, y: 148 }, // perto das lápides da areia
    banheiro: { x: 284, y: 140 }, // atrás da cerca torta (privacidade!)
    banho: { x: 196, y: 98 }, // beira do mar preto, água rasa
    lazer: { x: 160, y: 150 },
    vagando: { x: 160, y: 162 },
    pensando: { x: 232, y: 150 }, // ao lado da lápide da praia
  },
  rua: {
    dormindo: { x: 58, y: 156 }, // beira da estrada
    comendo: { x: 108, y: 146 }, // perto da placa torta
    banheiro: { x: 282, y: 128 }, // atrás da cerca quebrada (privacidade!)
    banho: { x: 140, y: 138 }, // névoa da encruzilhada
    lazer: { x: 160, y: 146 }, // meio da encruzilhada
    vagando: { x: 160, y: 160 },
    pensando: { x: 204, y: 142 }, // sob o poste de luz roxa
  },
  rio: {
    // Todos na margem de baixo: o rio corta o mapa na horizontal e é a
    // divisão — ele nunca passa da água, o Feiticeiro nunca desce.
    dormindo: { x: 62, y: 158 }, // grama da margem
    comendo: { x: 104, y: 156 }, // pedras da margem
    banheiro: { x: 272, y: 138 }, // atrás da árvore da margem (privacidade!)
    banho: { x: 196, y: 128 }, // beira do rio, do lado dele
    lazer: { x: 160, y: 152 },
    vagando: { x: 160, y: 164 },
    pensando: { x: 196, y: 138 }, // olhando o Feiticeiro por cima da água
  },
  cais: {
    dormindo: { x: 84, y: 156 }, // perto das caixas do cais
    comendo: { x: 238, y: 156 }, // perto dos barris do cais
    banheiro: { x: 40, y: 110 }, // atrás das caixas: escondido por elas
    banho: { x: 196, y: 100 }, // beira do cais, água rasa
    lazer: { x: 160, y: 148 },
    vagando: { x: 164, y: 162 },
    pensando: { x: 160, y: 102 }, // beira do cais, olhando a água
  },
  cidade: {
    dormindo: { x: 56, y: 164 }, // na frente do banco vazio
    comendo: { x: 214, y: 114 }, // calçada, em frente à vitrine acesa
    banheiro: { x: 270, y: 134 }, // atrás do quiosque: escondido por ele
    banho: { x: 160, y: 164 }, // na frente da fonte luminosa
    lazer: { x: 118, y: 150 }, // meio da rua, entre os paralelepípedos
    vagando: { x: 160, y: 176 },
    pensando: { x: 160, y: 114 }, // calçada, olhando a torre do relógio parado
  },
};

const ENTRANCES: Record<SceneId, { x: number; y: number; label: string }> = {
  cemiterio: { x: 160, y: 176, label: "Voltando à Praça do Cemitério…" },
  caverna: { x: 160, y: 66, label: "Entrando na Caverna de Cristais…" },
  casinha: { x: 42, y: 178, label: "Entrando na Casa Assombrada…" },
  capela: { x: 160, y: 178, label: "Entrando na Capela Abandonada…" },
  floresta: { x: 160, y: 178, label: "Entrando na Floresta…" },
  salao: { x: 160, y: 178, label: "Entrando no Salão Grande…" },
  praia: { x: 160, y: 182, label: "Indo para A Praia…" },
  rua: { x: 160, y: 182, label: "Indo para A Rua…" },
  rio: { x: 160, y: 178, label: "Indo para O Rio…" },
  cais: { x: 160, y: 182, label: "Indo para O Cais…" },
  cidade: { x: 160, y: 184, label: "Indo para a Cidade…" },
};

// Área onde ele pode flutuar em cada cenário (dentro da cerca/moldura/
// paredes). Os bolsões atrás do mausoléu, da pedra e da cortina ficam
// dentro dessa área; o acesso é contornando a área ocupada pelo lado.
const WALK_BOUNDS: Record<SceneId, { x: number; y: number; w: number; h: number }> = {
  cemiterio: { x: 22, y: 36, w: 276, h: 148 },
  caverna: { x: 26, y: 40, w: 268, h: 148 },
  casinha: { x: 18, y: 34, w: 284, h: 154 },
  capela: { x: 24, y: 36, w: 272, h: 152 },
  floresta: { x: 20, y: 40, w: 280, h: 148 },
  salao: { x: 22, y: 38, w: 276, h: 150 },
  praia: { x: 20, y: 86, w: 280, h: 104 },
  rua: { x: 20, y: 40, w: 280, h: 150 },
  // Rio: a área de passeio é SÓ a margem de baixo. A água (y 72–112)
  // e a margem de cima, onde mora o Feiticeiro, ficam fora do alcance
  // dele — a divisão é física, não só desenho.
  rio: { x: 20, y: 118, w: 280, h: 70 },
  // Cais: a área de passeio é só o píer de madeira; a água preta ao
  // norte, com o barco vazio amarrado, fica fora do alcance dele.
  cais: { x: 18, y: 94, w: 284, h: 96 },
  // Cidade: a área de passeio é a calçada e a rua; os prédios fechados
  // ao norte são parede — ele não entra em nenhum, por enquanto.
  cidade: { x: 16, y: 104, w: 288, h: 88 },
};

// Pontos especiais da casinha: mesa de escrever e armário de guardar,
// com o ponto de aproximação de cada interação dentro de móvel.
export const HOUSE_POINTS = {
  mesinhaQuarto: { x: 132, y: 100 },
  armarioQuarto: { x: 103, y: 72 },
  camaAproximacao: { x: 49, y: 92 },
  geladeiraAproximacao: { x: 193, y: 170 },
  privadaAproximacao: { x: 188, y: 86 },
  banheiraAproximacao: { x: 274, y: 102 },
} as const;

// O centro dele tem um raio de colisão: a área proibida é a área
// ocupada do objeto expandida por esse raio. O raio é pequeno de
// propósito: com raio grande, as áreas expandidas dos móveis e das
// paredes se sobrepunham nas portas da casinha e selavam o banheiro e a
// cozinha — ele tentava ir em linha reta, travava na parede e
// "interagia" com privada/banheira/geladeira de longe. Com este raio,
// toda porta tem passagem de verdade para o centro dele.
const GHOST_RADIUS_X = 3;
const GHOST_RADIUS_Y = 2;

interface FloorSolid {
  id: number;
  x: number;
  y: number;
}

// Objetos do mundinho deixados no chão também são sólidos: área ocupada
// ao redor do ponto onde ele deixou, profundidade pelo Y do objeto.
function floorSolids(objects: WorldObjectView[], sceneId: SceneId): FloorSolid[] {
  return objects
    .filter(
      (o) => o.sceneId === sceneId && (o.state === "no_chao" || o.state === "esperando"),
    )
    .map((o) => ({ id: o.id, x: o.x, y: o.y }));
}

function pointInRect(
  px: number,
  py: number,
  r: { x: number; y: number; w: number; h: number },
  inflateX = 0,
  inflateY = 0,
): boolean {
  return (
    px >= r.x - inflateX &&
    px <= r.x + r.w + inflateX &&
    py >= r.y - inflateY &&
    py <= r.y + r.h + inflateY
  );
}

/** Ele pode estar neste ponto? Fora de toda área ocupada (sólidos do
 * cenário + objetos no chão) e dentro da área de passeio. */
function isWalkablePoint(
  px: number,
  py: number,
  sceneId: SceneId,
  floor: FloorSolid[] = [],
  ignoreFloorId?: number,
): boolean {
  if (!pointInRect(px, py, WALK_BOUNDS[sceneId])) return false;
  for (const solid of SOLIDS_BY_SCENE[sceneId]) {
    if (pointInRect(px, py, solid, GHOST_RADIUS_X, GHOST_RADIUS_Y)) return false;
  }
  for (const obj of floor) {
    if (obj.id === ignoreFloorId) continue;
    // Objeto no chão: ~14x6 de área, expandida pelo raio dele.
    if (
      px >= obj.x - 7 - GHOST_RADIUS_X &&
      px <= obj.x + 7 + GHOST_RADIUS_X &&
      py >= obj.y - 3 - GHOST_RADIUS_Y &&
      py <= obj.y + 3 + GHOST_RADIUS_Y
    ) {
      return false;
    }
  }
  return true;
}

/** Ponto andável mais perto do desejado (alvo dentro de objeto sólido
 * vira o ponto livre mais próximo, ao lado dele). Varredura da área de
 * passeio inteira: a busca por anéis devolvia ponto do outro lado da
 * parede quando o anel anterior tinha qualquer ponto livre, mesmo com
 * um ponto livre bem mais perto no anel seguinte. */
function nearestWalkable(
  target: { x: number; y: number },
  sceneId: SceneId,
  floor: FloorSolid[] = [],
  ignoreFloorId?: number,
): { x: number; y: number } {
  const bounds = WALK_BOUNDS[sceneId];
  const cx = clamp(target.x, bounds.x, bounds.x + bounds.w);
  const cy = clamp(target.y, bounds.y, bounds.y + bounds.h);
  if (isWalkablePoint(cx, cy, sceneId, floor, ignoreFloorId)) return { x: cx, y: cy };
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (let py = bounds.y; py <= bounds.y + bounds.h; py += 2) {
    for (let px = bounds.x; px <= bounds.x + bounds.w; px += 2) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist >= bestDist) continue;
      if (!isWalkablePoint(px, py, sceneId, floor, ignoreFloorId)) continue;
      bestDist = dist;
      best = { x: px, y: py };
    }
  }
  if (best) {
    // Refino de 1 em 1 ao redor do melhor ponto da grade grossa.
    const coarse: { x: number; y: number } = best;
    for (let py: number = coarse.y - 2; py <= coarse.y + 2; py += 1) {
      for (let px: number = coarse.x - 2; px <= coarse.x + 2; px += 1) {
        const dist = Math.hypot(px - cx, py - cy);
        if (dist >= bestDist) continue;
        if (!isWalkablePoint(px, py, sceneId, floor, ignoreFloorId)) continue;
        bestDist = dist;
        best = { x: px, y: py };
      }
    }
    return best;
  }
  return { x: cx, y: cy };
}

/** Segmento reto livre de áreas ocupadas? (amostrado a cada 2 unidades) */
function segmentClear(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  sceneId: SceneId,
  floor: FloorSolid[] = [],
  ignoreFloorId?: number,
): boolean {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(dist / 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkablePoint(lerp(ax, bx, t), lerp(ay, by, t), sceneId, floor, ignoreFloorId)) {
      return false;
    }
  }
  return true;
}

/**
 * Caminho dele até o alvo contornando TODOS os objetos sólidos (A* numa
 * grade de 2 unidades sobre a área de passeio — fina o bastante para as
 * portas da casinha — com atalhos de linha de vista). Nunca atravessa
 * área ocupada: cada trecho do caminho é livre; se o alvo estiver
 * inalcançável (objeto no chão selando a porta, por exemplo), ele vai
 * até o ponto alcançável mais perto, em vez de tentar linha reta
 * atravessando parede e travar longe do objeto.
 */
function findPath(
  start: { x: number; y: number },
  rawTarget: { x: number; y: number },
  sceneId: SceneId,
  floor: FloorSolid[] = [],
  ignoreFloorId?: number,
): Array<{ x: number; y: number }> {
  const target = nearestWalkable(rawTarget, sceneId, floor, ignoreFloorId);
  if (segmentClear(start.x, start.y, target.x, target.y, sceneId, floor, ignoreFloorId)) {
    return [target];
  }
  const bounds = WALK_BOUNDS[sceneId];
  const CELL = 2;
  const cols = Math.floor(bounds.w / CELL) + 1;
  const rows = Math.floor(bounds.h / CELL) + 1;
  const nodeX = (c: number) => bounds.x + c * CELL;
  const nodeY = (r: number) => bounds.y + r * CELL;
  const walkable = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      walkable[r * cols + c] = isWalkablePoint(nodeX(c), nodeY(r), sceneId, floor, ignoreFloorId)
        ? 1
        : 0;
    }
  }
  const nearestNode = (p: { x: number; y: number }) => {
    let best = -1;
    let bestDist = Infinity;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!walkable[r * cols + c]) continue;
        const dist = Math.hypot(nodeX(c) - p.x, nodeY(r) - p.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = r * cols + c;
        }
      }
    }
    return best;
  };
  const startNode = nearestNode(start);
  const targetNode = nearestNode(target);
  if (startNode < 0 || targetNode < 0) return [target];

  const gScore = new Float64Array(cols * rows).fill(Infinity);
  const cameFrom = new Int32Array(cols * rows).fill(-1);
  const closed = new Uint8Array(cols * rows);
  const heuristic = (node: number) =>
    Math.hypot(nodeX(node % cols) - target.x, nodeY(Math.floor(node / cols)) - target.y);
  // Heap binário simples pela prioridade (g + heurística).
  const heap: Array<{ node: number; f: number }> = [{ node: startNode, f: heuristic(startNode) }];
  gScore[startNode] = 0;
  const heapPush = (item: { node: number; f: number }) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      const a = heap[i] as { node: number; f: number };
      const b = heap[parent] as { node: number; f: number };
      if (a.f >= b.f) break;
      heap[i] = b;
      heap[parent] = a;
      i = parent;
    }
  };
  const heapPop = () => {
    const top = heap[0] as { node: number; f: number };
    const last = heap.pop() as { node: number; f: number };
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && (heap[left] as { f: number }).f < (heap[smallest] as { f: number }).f) smallest = left;
        if (right < heap.length && (heap[right] as { f: number }).f < (heap[smallest] as { f: number }).f) smallest = right;
        if (smallest === i) break;
        const tmp = heap[i] as { node: number; f: number };
        heap[i] = heap[smallest] as { node: number; f: number };
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  };

  let found = false;
  let closestNode = startNode;
  let closestHeuristic = heuristic(startNode);
  while (heap.length > 0) {
    const { node } = heapPop();
    if (closed[node]) continue;
    closed[node] = 1;
    const h = heuristic(node);
    if (h < closestHeuristic) {
      closestHeuristic = h;
      closestNode = node;
    }
    if (node === targetNode) {
      found = true;
      break;
    }
    const c = node % cols;
    const r = Math.floor(node / cols);
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (dc === 0 && dr === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const next = nr * cols + nc;
        if (!walkable[next] || closed[next]) continue;
        // Sem cortar quina: diagonal só se os dois lados ortogonais são livres.
        if (dc !== 0 && dr !== 0 && (!walkable[r * cols + nc] || !walkable[nr * cols + c])) {
          continue;
        }
        const cost = (gScore[node] as number) + Math.hypot(dc, dr) * CELL;
        if (cost < (gScore[next] as number)) {
          gScore[next] = cost;
          cameFrom[next] = node;
          heapPush({ node: next, f: cost + heuristic(next) });
        }
      }
    }
  }
  const nodes: Array<{ x: number; y: number }> = [];
  let cursor = found ? targetNode : closestNode;
  while (cursor !== -1) {
    nodes.push({ x: nodeX(cursor % cols), y: nodeY(Math.floor(cursor / cols)) });
    cursor = cameFrom[cursor] as number;
  }
  nodes.reverse();
  if (found) nodes.push(target);
  // Atalhos: pula pontos intermediários quando a reta é livre.
  const path: Array<{ x: number; y: number }> = [];
  let anchor = start;
  let i = 0;
  while (i < nodes.length) {
    let j = nodes.length - 1;
    while (
      j > i &&
      !segmentClear(anchor.x, anchor.y, (nodes[j] as { x: number }).x, (nodes[j] as { y: number }).y, sceneId, floor, ignoreFloorId)
    ) {
      j--;
    }
    const next = nodes[j] as { x: number; y: number };
    path.push(next);
    anchor = next;
    i = j + 1;
  }
  return path;
}

/** Ponto ao lado de um objeto no chão, ao alcance para pegar/usar: o lado
 * livre mais perto de onde ele está. Ele chega do lado, nunca pisa dentro. */
function besideFloorObject(
  obj: { id: number; x: number; y: number },
  from: { x: number; y: number },
  sceneId: SceneId,
  floor: FloorSolid[],
): { x: number; y: number } {
  const candidates = [
    { x: obj.x - 19, y: obj.y },
    { x: obj.x + 19, y: obj.y },
    { x: obj.x, y: obj.y + 13 },
    { x: obj.x, y: obj.y - 11 },
    { x: obj.x - 16, y: obj.y + 10 },
    { x: obj.x + 16, y: obj.y + 10 },
    { x: obj.x - 16, y: obj.y - 9 },
    { x: obj.x + 16, y: obj.y - 9 },
  ]
    .filter((p) => isWalkablePoint(p.x, p.y, sceneId, floor, obj.id))
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  return candidates[0] ?? nearestWalkable({ x: obj.x, y: obj.y + 14 }, sceneId, floor, obj.id);
}

// Exportado só para os testes de colisão/oclusão rodarem sobre o código
// de verdade (registro de sólidos, pontos andáveis e caminhos).
export const __collisionForTests = {
  SOLIDS_BY_SCENE,
  SPOTS_BY_SCENE,
  ENTRANCES,
  WALK_BOUNDS,
  isWalkablePoint,
  segmentClear,
  findPath,
  besideFloorObject,
  solidBaseY,
};

type Ctx2D = CanvasRenderingContext2D;

function rect(ctx: Ctx2D, x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function ellipse(ctx: Ctx2D, x: number, y: number, rx: number, ry: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  ctx.fill();
}
function poly(ctx: Ctx2D, pts: Array<[number, number]>, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}
function outlineEllipse(ctx: Ctx2D, x: number, y: number, rx: number, ry: number, c: string, w = 2) {
  ctx.strokeStyle = c;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
}
const INK = "#3b2160"; // contorno suave roxo-escuro de tudo

// Sombra de contato redonda sob tudo: gradiente radial achatado que
// nasce um pouco mais firme no miolo (ancora o desenho no chão e
// ajuda o olho a separar objeto de fundo) e some sem borda nenhuma —
// nada de elipse chapada com degrau visível. Deslocada um pouco
// para o leste, como a luz vindo do noroeste.
function groundShadow(ctx: Ctx2D, x: number, y: number, rx: number, alpha = 0.16) {
  const r = rx * 1.22;
  ctx.save();
  ctx.translate(x + rx * 0.07, y);
  ctx.scale(1, 0.3);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(24,10,52,${Math.min(0.5, alpha * 1.25)})`);
  g.addColorStop(0.45, `rgba(32,16,68,${alpha * 0.8})`);
  g.addColorStop(0.78, `rgba(36,18,74,${alpha * 0.32})`);
  g.addColorStop(1, "rgba(36,18,74,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Mancha de tom do chão com a borda dissolvida: mesmo gradiente radial
// achatado da sombra, para a variação de cor ler como terra/grama/pedra
// de verdade e não como elipse recortada colada no chão.
function softPatch(
  ctx: Ctx2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rgb: string,
  alpha: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, Math.max(0.08, ry / rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.62, `rgba(${rgb},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Aleatório determinístico (mesma sujeira em todo quadro, sem tremer).
const hash01 = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function polyStroke(
  ctx: Ctx2D,
  pts: Array<[number, number]>,
  fill: string,
  stroke = INK,
  width = 1.4,
) {
  poly(ctx, pts, fill);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

// Rachadura fina andando pelo chão/pedra, com um galho lateral.
function crackLine(ctx: Ctx2D, x: number, y: number, len: number, seed: number, color = "rgba(36,18,74,0.5)") {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  let cx = x;
  let cy = y;
  ctx.moveTo(cx, cy);
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    cx += (len / steps) * (0.7 + hash01(seed + i) * 0.6);
    cy += (hash01(seed + i * 3) - 0.5) * 5;
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + len * 0.45, y);
  ctx.lineTo(x + len * 0.62, y + 3.5 + hash01(seed + 9) * 3);
  ctx.stroke();
}

// Tufo de grama roxa/teal: lâminas finas em leque.
function grassTuft(ctx: Ctx2D, x: number, y: number, s: number, seed: number) {
  const colors = ["#6d3fd1", "#8452e8", "#2dd4bf", "#7c4de0"];
  for (let i = 0; i < 6; i++) {
    const lean = (i - 2.5) * 1.5 * s;
    const hgt = (4.5 + hash01(seed + i * 7) * 3.5) * s;
    ctx.strokeStyle = colors[(seed + i) % colors.length] as string;
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(x + (i - 2.5) * 1.1 * s, y);
    ctx.quadraticCurveTo(x + lean * 0.5, y - hgt * 0.6, x + lean, y - hgt);
    ctx.stroke();
  }
}

// Pedra solta no chão, com brilho e sombra própria.
function pebble(ctx: Ctx2D, x: number, y: number, r: number, seed: number) {
  softPatch(ctx, x + r * 0.25, y + r * 0.45, r * 1.25, r * 0.5, "36,18,74", 0.3);
  ellipse(ctx, x, y, r, r * 0.72, seed % 3 === 0 ? "#9d86d6" : "#7c63b8");
  ellipse(ctx, x - r * 0.3, y - r * 0.3, r * 0.45, r * 0.3, "rgba(216,204,247,0.8)");
}

// Osso deitado no chão (chão plano, ele flutua por cima): haste com
// as pontas arredondadas, sombreado lilás — entulho de cemitério.

// Textura de pedra dentro de um retângulo: pintas, riscos e
// musgo nos cantos, para degrau/pedestal/parede não lerem como
// bloco chapado. Recorta no retângulo para não vazar.
function stoneTexture(ctx: Ctx2D, x: number, y: number, w: number, h: number, seed: number, n = 26) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = 0; i < n; i++) {
    const px = x + hash01(seed + i * 13) * w;
    const py = y + hash01(seed + i * 29) * h;
    ellipse(ctx, px, py, 0.95, 0.8, i % 3 === 0 ? "rgba(237,233,254,0.38)" : "rgba(46,16,101,0.28)");
  }
  if (w > 18 && h > 10) crackLine(ctx, x + w * 0.18, y + h * 0.55, w * 0.4, seed + 5, "rgba(46,16,101,0.4)");
  ellipse(ctx, x + 3, y + h - 2, 5, 2.4, "rgba(20,184,166,0.4)");
  ellipse(ctx, x + w - 4, y + h - 1.6, 4, 2, "rgba(20,184,166,0.32)");
  ctx.restore();
}

// Pedregulho facetado: contorno irregular, face clara no noroeste, face
// escura no sudeste, rachadura e musgo na base — a rocha "grande e rica"
// do print, na paleta roxa do mundinho.
function drawBoulder(ctx: Ctx2D, x: number, y: number, r: number, seed: number) {
  const pts: Array<[number, number]> = [];
  const sides = 9;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const rr = r * (0.78 + hash01(seed + i * 11) * 0.34);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.82]);
  }
  polyStroke(ctx, pts, "#6d55a8", INK, 1.6);
  // Faceta clara (luz do noroeste) e faceta escura (sombra do sudeste).
  poly(ctx, [
    [x - r * 0.72, y - r * 0.18],
    [x - r * 0.3, y - r * 0.72],
    [x + r * 0.28, y - r * 0.55],
    [x + r * 0.05, y - r * 0.05],
    [x - r * 0.42, y + r * 0.12],
  ], "#9d86d6");
  poly(ctx, [
    [x + r * 0.28, y - r * 0.55],
    [x + r * 0.78, y - r * 0.1],
    [x + r * 0.6, y + r * 0.55],
    [x + r * 0.05, y + r * 0.62],
    [x + r * 0.05, y - r * 0.05],
  ], "#4a3577");
  ellipse(ctx, x - r * 0.38, y - r * 0.42, r * 0.3, r * 0.18, "rgba(237,233,254,0.65)");
  crackLine(ctx, x - r * 0.35, y + r * 0.05, r * 0.75, seed + 31, "rgba(36,18,74,0.55)");
  for (let i = 0; i < 7; i++) {
    rect(
      ctx,
      x - r * 0.6 + hash01(seed + i * 17) * r * 1.2,
      y - r * 0.55 + hash01(seed + i * 23) * r * 1.05,
      1.6, 1.6,
      i % 2 ? "rgba(216,204,247,0.55)" : "rgba(36,18,74,0.4)",
    );
  }
  ellipse(ctx, x - r * 0.45, y + r * 0.62, r * 0.34, r * 0.16, "rgba(20,184,166,0.5)");
  ellipse(ctx, x + r * 0.4, y + r * 0.68, r * 0.26, r * 0.13, "rgba(45,212,191,0.4)");
}

// Agrupamento de rochas grandes encostadas, com pedras e osso ao pé.
function drawRockCluster(ctx: Ctx2D, x: number, y: number, s: number, seed: number) {
  groundShadow(ctx, x, y + 8 * s, 20 * s, 0.24);
  drawBoulder(ctx, x - 11 * s, y - 2 * s, 11 * s, seed + 3);
  drawBoulder(ctx, x + 10 * s, y - 4 * s, 13 * s, seed + 41);
  drawBoulder(ctx, x + 1 * s, y + 3 * s, 9.5 * s, seed + 83);
  pebble(ctx, x - 18 * s, y + 8 * s, 2.6 * s, seed + 7);
  pebble(ctx, x + 18 * s, y + 7 * s, 2.1 * s, seed + 13);
  grassTuft(ctx, x - 15 * s, y + 9 * s, 0.9 * s, seed + 19);
  grassTuft(ctx, x + 15 * s, y + 10 * s, 0.8 * s, seed + 23);
}

// Tronco caído e podre: casca riscada, ponta cortada com anéis, galhos
// quebrados, musgo e cogumelos — entulho grande do cemitério.
export function drawFallenLog(ctx: Ctx2D, x: number, y: number, len: number, angle: number, seed: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  softPatch(ctx, 2, 6.5, len * 0.58, 5.5, "36,18,74", 0.34);
  const r = 6.4;
  rect(ctx, -len / 2, -r, len, r * 2, "#6b4423");
  ellipse(ctx, -len / 2, 0, r * 0.72, r, "#7a4a21");
  // Luz na parte de cima, sombra embaixo: volume cilíndrico.
  rect(ctx, -len / 2, -r, len, 3.6, "#96602c");
  rect(ctx, -len / 2, r - 3.4, len, 3.4, "#4a2c14");
  // Riscos da casca ao longo do tronco.
  for (let i = 0; i < 9; i++) {
    const ly = -r + 2 + hash01(seed + i * 7) * (r * 2 - 4);
    const lx = -len / 2 + 3 + hash01(seed + i * 13) * (len * 0.45);
    rect(ctx, lx, ly, len * (0.22 + hash01(seed + i * 19) * 0.3), 1.3, i % 2 ? "rgba(46,24,8,0.65)" : "rgba(181,122,58,0.7)");
  }
  // Nós da madeira.
  for (const nx of [-len * 0.28, len * 0.08]) {
    ellipse(ctx, nx, -1, 2.8, 2.2, "#4a2c14");
    ellipse(ctx, nx, -1, 1.5, 1.1, "#96602c");
  }
  // Ponta cortada com anéis de crescimento.
  ellipse(ctx, len / 2, 0, r * 0.78, r, "#c99a5b");
  outlineEllipse(ctx, len / 2, 0, r * 0.78, r, INK, 1.5);
  outlineEllipse(ctx, len / 2, 0, r * 0.52, r * 0.68, "rgba(122,74,33,0.8)", 1.2);
  outlineEllipse(ctx, len / 2, 0, r * 0.26, r * 0.36, "rgba(122,74,33,0.8)", 1.1);
  ellipse(ctx, len / 2, 0, 1.2, 1.4, "#7a4a21");
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-len / 2, -r);
  ctx.lineTo(len / 2, -r);
  ctx.moveTo(-len / 2, r);
  ctx.lineTo(len / 2, r);
  ctx.stroke();
  // Galhos quebrados espetados.
  for (const [bx, tilt] of [[-len * 0.34, -0.7], [len * 0.22, -0.45]] as Array<[number, number]>) {
    ctx.save();
    ctx.translate(bx, -r + 1.5);
    ctx.rotate(tilt);
    polyStroke(ctx, [[-2.2, 0], [2.2, 0], [0.8, -9], [-0.8, -9]], "#7a4a21", INK, 1.2);
    ctx.restore();
  }
  // Musgo na parte sombreada.
  ellipse(ctx, -len * 0.18, -r + 1.6, 8, 2.6, "rgba(20,184,166,0.55)");
  ellipse(ctx, len * 0.3, -r + 2, 6, 2.2, "rgba(45,212,191,0.45)");
  ctx.restore();
  grassTuft(ctx, x - len * 0.4, y + 8, 0.9, seed + 51);
}

// Estalagmites da caverna: cones facetados saindo do chão de pedra.
function drawStalagmites(ctx: Ctx2D, x: number, y: number, seed: number) {
  groundShadow(ctx, x, y + 3, 15, 0.24);
  const cone = (cx: number, baseY: number, h: number, w: number, sd: number) => {
    polyStroke(ctx, [[cx - w, baseY], [cx - w * 0.32, baseY - h * 0.55], [cx, baseY - h], [cx + w * 0.4, baseY - h * 0.5], [cx + w, baseY]], "#6d55a8", INK, 1.5);
    poly(ctx, [[cx - w, baseY], [cx - w * 0.32, baseY - h * 0.55], [cx, baseY - h], [cx - w * 0.08, baseY]], "#9d86d6");
    poly(ctx, [[cx, baseY - h], [cx + w * 0.4, baseY - h * 0.5], [cx + w, baseY], [cx + w * 0.18, baseY]], "#4a3577");
    for (let i = 0; i < 4; i++) {
      const ly = baseY - h * (0.25 + i * 0.18);
      rect(ctx, cx - w * (0.62 - i * 0.13), ly, w * (1.24 - i * 0.26), 1.2, "rgba(36,18,74,0.4)");
    }
    rect(ctx, cx - 1, baseY - h + 3, 1.8, h * 0.3, "rgba(237,233,254,0.7)");
    ellipse(ctx, cx - w * 0.5, baseY - 1.5, w * 0.42, 2, "rgba(20,184,166,0.45)");
    void sd;
  };
  cone(x - 8, y + 2, 24, 7, seed + 3);
  cone(x + 3, y + 4, 32, 8.4, seed + 17);
  cone(x + 11, y + 2, 17, 5.6, seed + 29);
  pebble(ctx, x - 14, y + 5, 2.4, seed + 37);
  pebble(ctx, x + 15, y + 6, 2, seed + 43);
}

// Planta em vaso de barro roxo, folhas em leque e flores.

// Caixote de madeira com livros espetados, tábuas e pregos.

// Entulho miúdo espalhado pelo chão (plano, ele flutua por cima):
// pedras, tufos, galhos, folhas e ossos — a densidade
// de sujeira do print, determinística para não tremer entre quadros.
function scatterGroundDebris(ctx: Ctx2D, style: "cemiterio" | "caverna", seedBase: number) {
  for (let i = 0; i < 86; i++) {
    const x = 14 + hash01(seedBase + i * 31) * (W - 28);
    const y = 30 + hash01(seedBase + i * 47) * (H - 44);
    const kind = i % 6;
    if (kind === 0) pebble(ctx, x, y, 1.7 + hash01(seedBase + i) * 1.8, seedBase + i);
    else if (kind === 1 && style === "cemiterio") grassTuft(ctx, x, y, 0.75, seedBase + i * 3);
    else if (kind === 2) {
      // Galho / risco de entulho.
      ctx.strokeStyle = style === "cemiterio" ? "rgba(74,44,20,0.75)" : "rgba(52,34,96,0.8)";
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      const a = hash01(seedBase + i * 7) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * 4.4, y - Math.sin(a) * 2.2);
      ctx.lineTo(x + Math.cos(a) * 4.4, y + Math.sin(a) * 2.2);
      ctx.stroke();
    } else if (kind === 3) {
      ellipse(ctx, x, y, 1.3, 1, "rgba(36,18,74,0.32)");
    } else if (kind === 4) {
      softPatch(ctx, x, y, 4.6, 2.4, style === "cemiterio" ? "109,63,209" : "20,184,166", style === "cemiterio" ? 0.42 : 0.3);
      ellipse(ctx, x - 1, y - 0.6, 1.5, 0.8, "rgba(196,181,253,0.32)");
    } else {
      ellipse(ctx, x, y, 1.25, 1, i % 2 ? "rgba(216,204,247,0.38)" : "rgba(36,18,74,0.36)");
    }
  }
}

type GroundStyle = "cemiterio" | "caverna" | "casinha";

// Chão texturizado e orgânico, sem grade de tiles marcada: manchas
// grandes de variação de tom, sujeira densa em dois tons, pedras,
// tufos e rachaduras. Na casinha, tábuas com veio, nós e pregos.
function dottedGround(
  ctx: Ctx2D,
  base: string,
  dotA: string,
  dotB: string,
  y0 = 0,
  y1 = H,
  style: GroundStyle = "cemiterio",
) {
  rect(ctx, 0, y0, W, y1 - y0, base);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, W, y1 - y0);
  ctx.clip();
  if (style === "casinha") {
    // Tábuas horizontais roxas/mauve, cada uma com tom próprio, junta
    // desencontrada, veio ondulado, nó e pregos nas pontas.
    const plankH = 18;
    const tones = ["#6649a3", "#5f439b", "#6d4fab", "#59408f", "#63458f"];
    let row = 0;
    for (let py = y0; py < y1; py += plankH, row++) {
      rect(ctx, 0, py, W, plankH, tones[row % tones.length] as string);
      rect(ctx, 0, py, W, 1.6, "rgba(216,204,247,0.22)");
      rect(ctx, 0, py + plankH - 1.8, W, 1.8, "rgba(24,10,52,0.55)");
      const joint = 40 + hash01(row * 37 + 5) * 220;
      rect(ctx, joint, py, 1.8, plankH, "rgba(24,10,52,0.5)");
      rect(ctx, (joint + 150) % W, py, 1.8, plankH, "rgba(24,10,52,0.4)");
      for (let g = 0; g < 5; g++) {
        const gy = py + 3.5 + hash01(row * 51 + g * 13) * (plankH - 7);
        const gx = hash01(row * 61 + g * 17) * 190;
        ctx.strokeStyle = g % 2 ? "rgba(46,16,101,0.4)" : "rgba(196,181,253,0.28)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 34, gy + (hash01(row + g) - 0.5) * 3.4, gx + 72, gy);
        ctx.stroke();
      }
      if (row % 2 === 0) {
        const kx = 26 + hash01(row * 71 + 9) * 268;
        const ky = py + plankH / 2;
        outlineEllipse(ctx, kx, ky, 3.6, 2.4, "rgba(46,16,101,0.55)", 1.2);
        outlineEllipse(ctx, kx, ky, 1.9, 1.3, "rgba(46,16,101,0.6)", 1.1);
        ellipse(ctx, kx, ky, 0.9, 0.7, "#341d63");
      }
      for (const nx of [joint - 5, joint + 6.5]) {
        ellipse(ctx, nx, py + 4.4, 1, 1, "rgba(24,10,52,0.7)");
        ellipse(ctx, nx, py + plankH - 4.4, 1, 1, "rgba(24,10,52,0.7)");
      }
    }
    // Manchas de desgaste e poeira sobre as tábuas, de borda dissolvida.
    for (let i = 0; i < 26; i++) {
      const px = hash01(i * 43 + 7) * W;
      const py = y0 + hash01(i * 59 + 11) * (y1 - y0);
      const rx = 14 + hash01(i * 67) * 22;
      softPatch(ctx, px, py, rx, rx * 0.3, i % 2 ? "216,204,247" : "24,10,52", i % 2 ? 0.09 : 0.12);
    }
  } else {
    // Manchas grandes de tom: terra/grama roxa no cemitério, pedra
    // lilás na caverna — nada de xadrez, nada de grade.
    const patchColors: Array<[string, number]> =
      style === "cemiterio"
        ? [["124,77,224", 0.34], ["61,34,114", 0.38], ["109,63,209", 0.3], ["74,44,20", 0.15], ["20,184,166", 0.1]]
        : [["124,99,184", 0.34], ["61,42,112", 0.4], ["109,85,168", 0.32], ["20,184,166", 0.1], ["52,34,96", 0.36]];
    for (let i = 0; i < 52; i++) {
      const px = hash01(i * 37 + 3) * W;
      const py = y0 + hash01(i * 53 + 7) * (y1 - y0);
      const rx = 19 + hash01(i * 61 + 11) * 38;
      const [rgb, alpha] = patchColors[i % patchColors.length] as [string, number];
      softPatch(ctx, px, py, rx, rx * (0.34 + hash01(i * 71) * 0.22), rgb, alpha);
    }
    if (style === "caverna") {
      // Lajes irregulares da pedra: contornos suaves e desencontrados.
      for (let i = 0; i < 30; i++) {
        const px = 18 + hash01(i * 83 + 13) * (W - 36);
        const py = 24 + hash01(i * 97 + 17) * (H - 40);
        outlineEllipse(ctx, px, py, 15 + hash01(i * 101) * 17, 7 + hash01(i * 103) * 6, "rgba(36,18,74,0.32)", 1.3);
      }
    }
  }
  // Sujeira densa: pontos REDONDOS, menores e com o contraste
  // abaixado, com jitter em todo o chão — a granulação continua lendo
  // como textura, mas sem aquele chiado quadrado que cansa o olho e
  // compete com os desenhos por cima.
  let n = 0;
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (let gy = y0 + 2; gy < y1; gy += 5) {
    for (let gx = 2; gx < W; gx += 5) {
      n += 1;
      const r = hash01(n * 3 + (style === "caverna" ? 500 : style === "casinha" ? 900 : 0));
      if (r < 0.36) continue;
      const jx = (hash01(n * 7) - 0.5) * 4;
      const jy = (hash01(n * 11) - 0.5) * 4;
      const sz = r > 0.86 ? 1.15 : 0.8;
      ellipse(ctx, gx + jx, gy + jy, sz, sz * 0.82, r > 0.62 ? dotA : dotB);
    }
  }
  ctx.restore();
  if (style !== "casinha") {
    for (let i = 0; i < 16; i++) {
      crackLine(
        ctx,
        16 + hash01(i * 107 + 19) * (W - 70),
        y0 + 14 + hash01(i * 109 + 23) * (y1 - y0 - 28),
        13 + hash01(i * 113) * 18,
        i * 29 + (style === "caverna" ? 700 : 0),
      );
    }
  }
  ctx.restore();
}

// Tinta de luz do relógio dele sobre a cena inteira + selo lua/sol.
function lightTint(ctx: Ctx2D, hour: number, t: number, badge = true) {
  const night = nightnessOf(hour);
  if (night > 0.02) {
    // Noite: véu roxo profundo sobre o Praça do Cemitério, sem apagar a leitura
    // do mapa nem o brilho espectral.
    rect(ctx, 0, 0, W, H, `rgba(30,14,74,${night * 0.2})`);
  } else if (hour >= 17 && hour < 20) {
    rect(ctx, 0, 0, W, H, "rgba(244,114,182,0.10)");
  }
  if (!badge) return;
  // Selo circular no canto, como o da referência: lua à noite, sol de dia.
  const bx = 296;
  const by = 52;
  ellipse(ctx, bx, by, 15, 15, night > 0.5 ? "rgba(43,26,102,0.85)" : "rgba(125,211,252,0.85)");
  outlineEllipse(ctx, bx, by, 15, 15, "rgba(59,33,96,0.55)", 1.6);
  if (night > 0.5) {
    ellipse(ctx, bx - 1, by, 7.5, 7.5, "#f3efff");
    ellipse(ctx, bx + 3, by - 2.4, 6.2, 6.2, "#2b1a66");
    rect(ctx, bx + 7, by + 5, 2, 2, "#fde68a");
    rect(ctx, bx - 10, by - 8, 1.8, 1.8, "#ede9fe");
  } else {
    const pulse = Math.sin(t / 900) * 0.8;
    ellipse(ctx, bx, by, 7 + pulse * 0.3, 7 + pulse * 0.3, "#fde68a");
    ellipse(ctx, bx - 2, by - 2, 4.4, 4.4, "#fef3c7");
  }
}

// Árvore de copa roxa arredondada e fofa, tronco marrom curto — com
// raízes, casca riscada, galhos, copa em camadas de folhas (sombra
// embaixo, brilho em cima), musgo pendurado e amoras brilhantes.
function drawRoundTree(
  ctx: Ctx2D,
  x: number,
  y: number,
  r: number,
  berries: boolean,
  t: number,
) {
  groundShadow(ctx, x, y + r * 0.58, r * 0.78, 0.22);
  const seed = Math.round(x * 3 + y);
  // Raízes abraçando o chão.
  for (const side of [-1, 1] as const) {
    poly(ctx, [
      [x + side * 2.4, y + r * 0.34],
      [x + side * r * 0.34, y + r * 0.62],
      [x + side * r * 0.42, y + r * 0.66],
      [x + side * 3.6, y + r * 0.48],
    ], "#5d3a1a");
  }
  // Tronco afunilado com casca: luz no oeste, sombra no leste, riscos.
  polyStroke(ctx, [
    [x - 4.6, y + r * 0.62],
    [x - 3.2, y + r * 0.05],
    [x + 3.2, y + r * 0.05],
    [x + 4.6, y + r * 0.62],
  ], "#7a4a21", INK, 1.5);
  poly(ctx, [
    [x - 4.6, y + r * 0.62],
    [x - 3.2, y + r * 0.05],
    [x - 0.6, y + r * 0.05],
    [x - 1.2, y + r * 0.62],
  ], "#96602c");
  for (let i = 0; i < 5; i++) {
    const lx = x - 2.6 + hash01(seed + i * 7) * 5.2;
    rect(ctx, lx, y + r * (0.14 + hash01(seed + i * 11) * 0.34), 1.2, r * 0.16, "rgba(46,24,8,0.6)");
  }
  ellipse(ctx, x + 1.4, y + r * 0.36, 1.7, 2.3, "#4a2c14");
  ellipse(ctx, x + 1.4, y + r * 0.36, 0.9, 1.3, "#96602c");
  // Galhos entrando na copa.
  ctx.strokeStyle = "#5d3a1a";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.12);
    ctx.quadraticCurveTo(x + side * r * 0.3, y - r * 0.12, x + side * r * 0.52, y - r * 0.3);
    ctx.stroke();
  }
  // Copa em camadas: base escura maior (contorno), miolo vibrante,
  // folhas miúdas por cima e brilho fofo no topo noroeste.
  const blobs: Array<[number, number, number, string]> = [
    [0, -r * 0.42, r * 0.66, "#5b21b6"],
    [-r * 0.52, -r * 0.08, r * 0.54, "#5b21b6"],
    [r * 0.52, -r * 0.08, r * 0.54, "#4c1d95"],
    [-r * 0.28, r * 0.24, r * 0.5, "#4c1d95"],
    [r * 0.28, r * 0.24, r * 0.5, "#3d1478"],
    [0, -r * 0.44, r * 0.58, "#8b5cf6"],
    [-r * 0.46, -r * 0.12, r * 0.45, "#7c4de0"],
    [r * 0.46, -r * 0.12, r * 0.45, "#6d3fd1"],
    [-r * 0.24, r * 0.16, r * 0.42, "#6d3fd1"],
    [r * 0.24, r * 0.16, r * 0.42, "#5f2fc4"],
    [0, r * 0.02, r * 0.5, "#8452e8"],
  ];
  for (const [dx, dy, br, c] of blobs) ellipse(ctx, x + dx, y + dy, br, br * 0.92, c);
  // Folhas: pontos claros e escuros espalhados pela copa.
  for (let i = 0; i < 46; i++) {
    const a = hash01(seed + i * 13) * Math.PI * 2;
    const rr = Math.sqrt(hash01(seed + i * 17)) * r * 0.92;
    const lx = x + Math.cos(a) * rr;
    const ly = y - r * 0.14 + Math.sin(a) * rr * 0.78;
    const lightSide = lx < x && ly < y;
    ellipse(ctx, lx, ly, 2.5, 1.9, lightSide ? "rgba(196,181,253,0.75)" : i % 3 === 0 ? "rgba(76,29,149,0.65)" : "rgba(139,92,246,0.8)");
  }
  ellipse(ctx, x - r * 0.24, y - r * 0.56, r * 0.3, r * 0.19, "rgba(221,214,254,0.8)");
  ellipse(ctx, x + r * 0.3, y - r * 0.34, r * 0.19, r * 0.13, "rgba(196,181,253,0.55)");
  // Musgo espectral pendurado nas bordas da copa, balançando devagar.
  for (let i = 0; i < 5; i++) {
    const mx = x + (i - 2) * r * 0.34;
    const my = y + r * (0.34 + (i % 2) * 0.08);
    const sway = Math.sin(t / 1100 + i * 1.6) * 1.4;
    ctx.strokeStyle = "rgba(45,212,191,0.55)";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(mx + sway, my + r * 0.16, mx + sway * 1.6, my + r * 0.3);
    ctx.stroke();
  }
  if (berries) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.4;
      const bx = x + Math.cos(a) * r * 0.64;
      const by = y - r * 0.14 + Math.sin(a) * r * 0.52;
      const tw = 0.7 + 0.3 * Math.sin(t / 520 + i * 1.4);
      ellipse(ctx, bx, by, 4.8, 4.8, `rgba(232,121,249,${0.28 * tw})`);
      ellipse(ctx, bx + 2.2, by - 2, 2.2, 1.4, "#14b8a6");
      ellipse(ctx, bx, by, 2.5, 2.5, i % 2 ? "#e879f9" : "#f472b6");
      ellipse(ctx, bx + 0.7, by + 0.8, 1.5, 1.5, "rgba(162,28,175,0.65)");
      rect(ctx, bx - 0.9, by - 1.3, 1.5, 1.5, "#ffffff");
    }
  }
  pebble(ctx, x - r * 0.52, y + r * 0.66, 2.4, seed + 91);
  grassTuft(ctx, x + r * 0.48, y + r * 0.68, 0.9, seed + 97);
}

// Lápide de pedra com volume: face clara, lateral sombreada, topo com
// musgo, rachadura, inscrição gasta e uma inclinada de cemitério
// antigo (cada uma torta para um lado, determinístico pela posição).
function drawTombstone(ctx: Ctx2D, x: number, y: number, s: number, cross: boolean) {
  const w = 15 * s;
  const h = 21 * s;
  const seed = Math.round(x * 5 + y * 3);
  const tilt = (((seed % 5) + 5) % 5 - 2) * 0.032;
  groundShadow(ctx, x, y + 2.4, w * 0.8, 0.22);
  // Monte de terra e pedras na base.
  softPatch(ctx, x, y + 1.6, w * 0.8, 3.8 * s, "61,34,114", 0.6);
  softPatch(ctx, x - w * 0.2, y + 0.8, w * 0.44, 2.4 * s, "109,63,209", 0.45);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  if (cross) {
    // Lateral sombreada (espessura da pedra) deslocada para o leste.
    rect(ctx, -2.6 * s + 2.2 * s, -h + 1.6 * s, 5.2 * s, h, "#7c63b8");
    rect(ctx, -7 * s + 2.2 * s, -h * 0.8 + 1.6 * s, 14 * s, 4.6 * s, "#7c63b8");
    rect(ctx, -2.6 * s, -h, 5.2 * s, h, "#b7a6e3");
    rect(ctx, -7 * s, -h * 0.8, 14 * s, 4.6 * s, "#c3b2ea");
    rect(ctx, -2.6 * s, -h, 1.9 * s, h, "#e2d9fb");
    rect(ctx, -7 * s, -h * 0.8, 14 * s, 1.5 * s, "#ede9fe");
    rect(ctx, 0.9 * s, -h, 1.7 * s, h, "rgba(124,99,184,0.65)");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-2.6 * s, -h, 5.2 * s, h);
    ctx.strokeRect(-7 * s, -h * 0.8, 14 * s, 4.6 * s);
    stoneTexture(ctx, -2.6 * s, -h, 5.2 * s, h, seed, 12);
    ellipse(ctx, 0, -h + 1, 3.4 * s, 1.7 * s, "rgba(20,184,166,0.55)");
    ellipse(ctx, -5.4 * s, -h * 0.8 + 1, 2.6 * s, 1.4 * s, "rgba(45,212,191,0.45)");
  } else {
    const stonePath = (dx: number, dy: number) => {
      const path = new Path2D();
      path.moveTo(-w / 2 + dx, dy);
      path.lineTo(-w / 2 + dx, -h * 0.66 + dy);
      path.quadraticCurveTo(-w / 2 + dx, -h + dy, dx, -h + dy);
      path.quadraticCurveTo(w / 2 + dx, -h + dy, w / 2 + dx, -h * 0.66 + dy);
      path.lineTo(w / 2 + dx, dy);
      path.closePath();
      return path;
    };
    // Espessura sombreada atrás, face clara na frente.
    ctx.fillStyle = "#7c63b8";
    ctx.fill(stonePath(2.4 * s, 1.6 * s));
    const face = stonePath(0, 0);
    ctx.fillStyle = "#c3b2ea";
    ctx.fill(face);
    ctx.save();
    ctx.clip(face);
    rect(ctx, w * 0.18, -h, w * 0.32, h, "rgba(124,99,184,0.55)");
    rect(ctx, -w / 2, -h, 2.6 * s, h, "#e2d9fb");
    for (let i = 0; i < 18; i++) {
      rect(
        ctx,
        -w / 2 + hash01(seed + i * 13) * w,
        -h + hash01(seed + i * 19) * h,
        1.5, 1.5,
        i % 3 === 0 ? "rgba(237,233,254,0.6)" : "rgba(76,52,143,0.4)",
      );
    }
    crackLine(ctx, -w * 0.28, -h * 0.3, w * 0.44, seed + 7, "rgba(76,52,143,0.55)");
    ellipse(ctx, -w * 0.3, -h * 0.92, 3.6 * s, 2 * s, "rgba(20,184,166,0.5)");
    ellipse(ctx, w * 0.34, -2.4 * s, 3 * s, 1.8 * s, "rgba(45,212,191,0.45)");
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke(face);
    // Inscrição gasta em duas linhas, com moldura.
    ctx.strokeStyle = "rgba(124,99,184,0.6)";
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-w * 0.32, -h * 0.72, w * 0.64, h * 0.44);
    rect(ctx, -w * 0.24, -h * 0.6, w * 0.48, 1.7 * s, "#7c63b8");
    rect(ctx, -w * 0.17, -h * 0.45, w * 0.34, 1.7 * s, "#7c63b8");
    rect(ctx, -w * 0.2, -h * 0.34, w * 0.4, 1.4 * s, "rgba(124,99,184,0.7)");
    ellipse(ctx, w * 0.3, -h * 0.82, 2 * s, 1.7 * s, "#f472b6");
    rect(ctx, w * 0.3 - 0.7 * s, -h * 0.82 - 0.7 * s, 1.4 * s, 1.4 * s, "#fde68a");
  }
  ctx.restore();
  pebble(ctx, x - w * 0.62, y + 2.6, 2 * s, seed + 41);
  grassTuft(ctx, x + w * 0.58, y + 3, 0.8 * s, seed + 43);
  ellipse(ctx, x, y + 1, w * 0.62, 2.6 * s, "rgba(109,63,209,0.3)");
}

// Objetos persistentes do mundo, cada um com visual próprio e simples.
// Desenhados no chão onde ele deixou, esperando, ou junto dele.
function drawObject(ctx: Ctx2D, kind: string, x: number, y: number, t: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  groundShadow(ctx, 0, 2, 10, 0.2);
  switch (kind) {
    case "mantinha":
    case "cobertor": {
      const main = kind === "mantinha" ? "#7c3aed" : "#db2777";
      const light = kind === "mantinha" ? "#a78bfa" : "#f9a8d4";
      // Mantinha dobrada no chão, vista de cima, com listras e franja.
      rect(ctx, -13, -7, 26, 13, main);
      rect(ctx, -13, -7, 26, 4, light);
      rect(ctx, -6, -7, 4, 13, "rgba(253,224,171,0.7)");
      rect(ctx, 4, -7, 4, 13, "rgba(253,224,171,0.7)");
      rect(ctx, -13, 2.6, 26, 3.4, "rgba(36,18,74,0.28)");
      for (let i = 0; i < 7; i++) rect(ctx, -11 + i * 3.6, -6, 1.1, 11, "rgba(255,255,255,0.18)");
      ellipse(ctx, -8.5, -4.6, 2.2, 1.7, "rgba(253,224,171,0.9)");
      ellipse(ctx, -7.6, -5.3, 1.7, 1.3, main);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-13, -7, 26, 13);
      for (let i = -3; i <= 3; i++) rect(ctx, i * 4 - 0.7, 6, 1.4, 2.6, light);
      break;
    }
    case "lanchinho": {
      ellipse(ctx, 0, 1, 8.4, 3.4, "#ffffff");
      outlineEllipse(ctx, 0, 1, 8.4, 3.4, INK, 1.4);
      poly(ctx, [[-5, 0], [5, 0], [3.4, -8], [-3.4, -8]], "#f59e0b");
      ellipse(ctx, 0, -8.6, 5.6, 3.8, "#f472b6");
      ellipse(ctx, -1.6, -10, 2, 1.4, "#fbcfe8");
      rect(ctx, -0.8, -13.6, 1.6, 2.6, "#4ade80");
      break;
    }
    case "espuminha": {
      rect(ctx, -3.6, -11, 7.2, 12, "#38bdf8");
      rect(ctx, -3.6, -11, 2.2, 12, "#a5f3fc");
      rect(ctx, -1.6, -14.4, 3.2, 3.4, "#ffffff");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-3.6, -11, 7.2, 12);
      for (let i = 0; i < 4; i++) {
        const bx = -5.4 + i * 3.6;
        const by = -13 - ((Math.floor(t / 300) + i * 2) % 5);
        ellipse(ctx, bx, by, 1.9, 1.9, "rgba(165,243,252,0.95)");
      }
      break;
    }
    case "brinquedo": {
      const bounce = Math.abs(Math.sin(t / 380)) * 2.6;
      ellipse(ctx, 0, -5 - bounce, 6.2, 6.2, "#f472b6");
      poly(ctx, [[-6.2, -5 - bounce], [6.2, -5 - bounce], [4, -1.4 - bounce], [-4, -1.4 - bounce]], "#5eead4");
      outlineEllipse(ctx, 0, -5 - bounce, 6.2, 6.2, INK, 1.4);
      ellipse(ctx, -2, -8.4 - bounce, 1.9, 1.5, "#ffffff");
      break;
    }
    case "livrinho": {
      poly(ctx, [[-7.4, 0], [0, -2.4], [0, -11], [-7.4, -8.6]], "#ffffff");
      poly(ctx, [[7.4, 0], [0, -2.4], [0, -11], [7.4, -8.6]], "#ede9fe");
      poly(ctx, [[-8.4, 1.2], [0, -1.2], [0, -12.4], [-8.4, -10]], "#7c3aed");
      poly(ctx, [[8.4, 1.2], [0, -1.2], [0, -12.4], [8.4, -10]], "#5b21b6");
      rect(ctx, -5.6, -8, 3.8, 1.2, "#a78bfa");
      rect(ctx, 1.8, -8, 3.8, 1.2, "#a78bfa");
      rect(ctx, -5.2, -5.8, 3.2, 1, "rgba(167,139,250,0.7)");
      rect(ctx, 2.2, -5.8, 3.2, 1, "rgba(167,139,250,0.7)");
      rect(ctx, -5.6, -3.6, 3.8, 1, "rgba(167,139,250,0.55)");
      rect(ctx, 1.8, -3.6, 3.8, 1, "rgba(167,139,250,0.55)");
      ellipse(ctx, 0, -9.8, 1.6, 1.3, "#fde68a");
      break;
    }
    case "lanterninha": {
      const flick = 0.78 + 0.22 * Math.sin(t / 200);
      ellipse(ctx, 0, -6, 12, 12, `rgba(253,224,71,${0.3 * flick})`);
      rect(ctx, -3.8, -12, 7.6, 12, "#4a3577");
      rect(ctx, -2.3, -10.4, 4.6, 8, `rgba(253,224,71,${flick})`);
      rect(ctx, -2.8, -14.8, 5.6, 2.8, "#6d55a8");
      rect(ctx, -0.7, -12, 1.4, 12, "rgba(52,29,99,0.75)");
      rect(ctx, -3.8, -6.6, 7.6, 1.3, "rgba(52,29,99,0.65)");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-3.8, -12, 7.6, 12);
      ctx.strokeStyle = "#4a3577";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -15.6, 2.7, Math.PI, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "cristalzinho": {
      const glow = 0.72 + 0.28 * Math.sin(t / 520);
      ellipse(ctx, 0, -6, 11, 11, `rgba(94,234,212,${0.26 * glow})`);
      poly(ctx, [[-3.6, 1], [0, -14], [3.6, 1]], "#5eead4");
      poly(ctx, [[0, -14], [3.6, 1], [0.8, 1]], "#14b8a6");
      poly(ctx, [[-7.4, 1], [-4.8, -8], [-1.6, 1]], "#f0abfc");
      rect(ctx, -0.8, -11, 1.6, 3.2, "#ffffff");
      break;
    }
    case "chavezinha": {
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-4.6, -5, 3.8, 0, Math.PI * 2);
      ctx.stroke();
      rect(ctx, -1.4, -6.2, 9.4, 2.4, "#f59e0b");
      rect(ctx, 4.8, -4, 2.1, 3.8, "#f59e0b");
      rect(ctx, 7.2, -4, 1.9, 3, "#f59e0b");
      break;
    }
    case "pedrinha": {
      // Pedra roxa em formato de coração, com brilho pulsando.
      const glow = 0.7 + 0.3 * Math.sin(t / 480);
      ellipse(ctx, 0, -5, 10, 9, `rgba(167,139,250,${0.24 * glow})`);
      ellipse(ctx, -3.4, -7.4, 3.6, 3.4, "#8b5cf6");
      ellipse(ctx, 3.4, -7.4, 3.6, 3.4, "#8b5cf6");
      poly(ctx, [[-6.6, -6.4], [6.6, -6.4], [0, 2.4]], "#7c3aed");
      ellipse(ctx, -2.6, -8.6, 1.6, 1.2, "#ddd6fe");
      break;
    }
    case "sininho": {
      const sway = Math.sin(t / 420) * 1.6;
      rect(ctx, -0.7, -15, 1.4, 3.4, "#a78bfa");
      poly(ctx, [[-5 + sway, -2], [5 + sway, -2], [3.2 + sway, -11.6], [-3.2 + sway, -11.6]], "#fbbf24");
      rect(ctx, -5.6 + sway, -3.4, 11.2, 2.2, "#d97706");
      ellipse(ctx, sway * 1.6, -0.6, 1.9, 1.9, "#92400e");
      ellipse(ctx, -1.8 + sway, -9, 1.4, 2.2, "#fde68a");
      break;
    }
    case "engrenagem": {
      const rot = t / 900;
      ctx.save();
      ctx.translate(0, -5.4);
      ctx.rotate(rot);
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i / 8) * Math.PI * 2);
        rect(ctx, -1.5, -8.6, 3, 3.6, "#94a3b8");
        ctx.restore();
      }
      ellipse(ctx, 0, 0, 6.4, 6.4, "#cbd5e1");
      outlineEllipse(ctx, 0, 0, 6.4, 6.4, INK, 1.2);
      ellipse(ctx, 0, 0, 2.4, 2.4, "#475569");
      ctx.restore();
      break;
    }
    case "peninha": {
      const sway = Math.sin(t / 560) * 0.14;
      ctx.save();
      ctx.translate(0, -3);
      ctx.rotate(0.5 + sway);
      ellipse(ctx, 0, -5, 3.4, 7.4, "#17102a");
      ellipse(ctx, -0.8, -6.4, 1.8, 5.2, "#3b2d5e");
      rect(ctx, -0.55, -11.4, 1.1, 13.4, "#c4b5fd");
      ctx.restore();
      break;
    }
    case "cogumelinho": {
      const glow = 0.72 + 0.28 * Math.sin(t / 620);
      ellipse(ctx, 0, -7, 11, 10, `rgba(94,234,212,${0.22 * glow})`);
      rect(ctx, -2.2, -6.4, 4.4, 7.4, "#ede9fe");
      ellipse(ctx, 0, -7.4, 7.6, 4.6, "#2dd4bf");
      ellipse(ctx, -3, -8.8, 1.7, 1.2, "#ccfbf1");
      ellipse(ctx, 3.4, -7.8, 1.3, 1, "#ccfbf1");
      ellipse(ctx, 0.4, -10, 1.2, 0.9, "#ffffff");
      break;
    }
    case "botao": {
      const shimmer = 0.5 + 0.5 * Math.sin(t / 700);
      ellipse(ctx, 0, -4.6, 6, 6, shimmer > 0.5 ? "#f5d0fe" : "#ddd6fe");
      outlineEllipse(ctx, 0, -4.6, 6, 6, INK, 1.3);
      outlineEllipse(ctx, 0, -4.6, 4.2, 4.2, "rgba(124,58,237,0.55)", 1.1);
      for (const [hx, hy] of [[-1.7, -6.3], [1.7, -6.3], [-1.7, -2.9], [1.7, -2.9]] as const) {
        ellipse(ctx, hx, hy, 0.85, 0.85, "#5b21b6");
      }
      break;
    }
    case "xicara": {
      poly(ctx, [[-6, -9.4], [6, -9.4], [4.6, -0.6], [-4.6, -0.6]], "#ffffff");
      ellipse(ctx, 0, -9.4, 6, 2.1, "#ede9fe");
      ellipse(ctx, 0, -9.4, 4.4, 1.4, "#7c3aed");
      ctx.strokeStyle = "#c4b5fd";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(7.6, -5.4, 3.1, -1.1, 1.1);
      ctx.stroke();
      // A trinca antiga, desenhada com carinho.
      ctx.strokeStyle = "rgba(91,33,182,0.65)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2.4, -9);
      ctx.lineTo(-1.2, -6);
      ctx.lineTo(-2.8, -3.4);
      ctx.stroke();
      break;
    }
    case "bolsa": {
      // Bolsa roxa de costas: corpo arredondado, bolso, fecho de lua
      // e alças — a mesma que ele usa nas costas quando encontra.
      const sway = Math.sin(t / 560) * 0.6;
      ctx.save();
      ctx.translate(sway, 0);
      poly(ctx, [[-8, 1], [-8.6, -9], [-4, -13], [4, -13], [8.6, -9], [8, 1]], "#7c3aed");
      poly(ctx, [[-8, 1], [-8.6, -9], [-4, -13], [0, -13], [0, 1]], "#8b5cf6");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, 1);
      ctx.lineTo(-8.6, -9);
      ctx.lineTo(-4, -13);
      ctx.lineTo(4, -13);
      ctx.lineTo(8.6, -9);
      ctx.lineTo(8, 1);
      ctx.closePath();
      ctx.stroke();
      rect(ctx, -5, -7.4, 10, 6.4, "#5b21b6");
      rect(ctx, -5, -7.4, 10, 1.8, "#a78bfa");
      ctx.strokeStyle = "rgba(253,224,171,0.75)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 1.8]);
      ctx.strokeRect(-4.1, -6.5, 8.2, 4.7);
      ctx.setLineDash([]);
      ellipse(ctx, 1.4, -10.6, 2.6, 2.6, "#fde68a");
      ellipse(ctx, 2.6, -11.4, 2.1, 2.1, "#7c3aed");
      ctx.strokeStyle = "#4c1d95";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-6.4, -8, 3.4, Math.PI * 0.4, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6.4, -8, 3.4, Math.PI * 1.5, Math.PI * 0.6);
      ctx.stroke();
      ctx.restore();
      break;
    }
    // Objetos do backlog (Rafa, 23/12/2026): molho de chaves do Rio,
    // caldeirão de ferro e colar de contas vermelho da Capela, prato e
    // copo de barro da Floresta.
    case "molho-de-chaves": {
      // Argola com 7 chaves diferentes, balançando em leque: tamanhos,
      // cores e dentes variados — nenhuma igual à outra.
      const sway = Math.sin(t / 520) * 0.16;
      const chaves: Array<[number, number, string]> = [
        [-0.78, 9.5, "#d97706"],
        [-0.52, 12, "#f59e0b"],
        [-0.27, 10.5, "#94a3b8"],
        [0, 13, "#fbbf24"],
        [0.27, 10, "#b45309"],
        [0.52, 12.5, "#cbd5e1"],
        [0.78, 9, "#92400e"],
      ];
      for (const [angulo, comprimento, cor] of chaves) {
        ctx.save();
        ctx.translate(0, -11);
        ctx.rotate(angulo + sway * (1 - Math.abs(angulo) * 0.5));
        ctx.strokeStyle = cor;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(0, 1.6, 1.9, 0, Math.PI * 2);
        ctx.stroke();
        rect(ctx, -0.85, 3.2, 1.7, comprimento - 3.2, cor);
        rect(ctx, 0.85, comprimento - 2.6, 2, 1.6, cor);
        rect(ctx, 0.85, comprimento - 0.9, 1.5, 1.4, cor);
        ctx.restore();
      }
      ctx.strokeStyle = "#a8a29e";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(0, -11.6, 3.6, 0, Math.PI * 2);
      ctx.stroke();
      ellipse(ctx, -1.4, -13.4, 1.1, 0.8, "#e7e5e4");
      break;
    }
    case "caldeirao-de-ferro": {
      // Caldeirão de ferro preto, barrigudo, de três pés, com alça e
      // um resto de brasa vermelha dentro — algo quente, muito quente.
      const glow = 0.7 + 0.3 * Math.sin(t / 460);
      ellipse(ctx, 0, -8, 12, 10, `rgba(239,68,68,${0.16 * glow})`);
      ctx.strokeStyle = "#292524";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -9.4, 8.6, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      for (const px of [-5.4, 0, 5.4]) {
        poly(ctx, [[px - 1.7, -1.6], [px + 1.7, -1.6], [px + 1.1, 1.6], [px - 1.1, 1.6]], "#1c1917");
      }
      ellipse(ctx, 0, -5.6, 9.6, 6.4, "#292524");
      ellipse(ctx, -3, -7.6, 4.6, 3.4, "#44403c");
      outlineEllipse(ctx, 0, -5.6, 9.6, 6.4, INK, 1.4);
      ellipse(ctx, 0, -10.6, 8.2, 2.9, "#1c1917");
      ellipse(ctx, 0, -10.6, 6.6, 2.1, `rgba(185,28,28,${0.55 + 0.3 * glow})`);
      ellipse(ctx, -2.2, -10.9, 2.6, 1, `rgba(249,115,22,${0.5 + 0.4 * glow})`);
      ellipse(ctx, 2.6, -10.3, 1.7, 0.8, `rgba(251,191,36,${0.45 + 0.4 * glow})`);
      outlineEllipse(ctx, 0, -10.6, 8.2, 2.9, INK, 1.3);
      // Fumaça fina subindo, lembrando o calor antigo.
      for (let i = 0; i < 3; i++) {
        const rise = ((t / 2100 + i / 3) % 1) * 9;
        ellipse(
          ctx,
          -3 + i * 3 + Math.sin(t / 640 + i * 2.2) * 1.4,
          -13.6 - rise,
          1.7 + rise * 0.16,
          1.2 + rise * 0.12,
          `rgba(216,204,247,${0.34 - rise / 30})`,
        );
      }
      break;
    }
    case "prato-de-barro": {
      // Prato de barro comum, feito a mão: borda um pouco torta de
      // propósito, argila terracota com faixa pintada.
      ellipse(ctx, 0, -2.2, 9.4, 4.6, "#9a3412");
      ellipse(ctx, 0.4, -3, 9.4, 4.7, "#c2410c");
      outlineEllipse(ctx, 0.4, -3, 9.4, 4.7, INK, 1.3);
      ellipse(ctx, 0.4, -3.2, 7.2, 3.4, "#ea580c");
      ellipse(ctx, 0.4, -3.4, 5, 2.2, "#f97316");
      outlineEllipse(ctx, 0.4, -3.2, 6.1, 2.8, "rgba(124,45,18,0.75)", 1.1);
      ellipse(ctx, -3.4, -4.6, 2.2, 0.9, "rgba(255,237,213,0.55)");
      break;
    }
    case "copo-de-barro": {
      // Copo de barro comum, par do prato: mesma argila, mesma faixa,
      // boca um pouco irregular de feito a mão.
      poly(ctx, [[-5.6, -10.6], [5.6, -10.6], [4.4, 0.6], [-4.4, 0.6]], "#c2410c");
      poly(ctx, [[-5.6, -10.6], [-1.4, -10.6], [-1.8, 0.6], [-4.4, 0.6]], "#ea580c");
      rect(ctx, -5.1, -6.8, 10.2, 2, "#9a3412");
      rect(ctx, -4.9, -5.4, 9.8, 0.9, "rgba(255,237,213,0.5)");
      ellipse(ctx, 0, -10.6, 5.6, 2, "#9a3412");
      ellipse(ctx, 0, -10.7, 4.2, 1.4, "#431407");
      outlineEllipse(ctx, 0, -10.6, 5.6, 2, INK, 1.2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-5.6, -10.6);
      ctx.lineTo(-4.4, 0.6);
      ctx.lineTo(4.4, 0.6);
      ctx.lineTo(5.6, -10.6);
      ctx.stroke();
      break;
    }
    case "colar-de-contas": {
      // Colar de contas vermelho, esquecido: volta de contas com uma
      // conta maior pendurada no meio, brilhando no roxo.
      const sway = Math.sin(t / 700) * 0.8;
      ctx.save();
      ctx.translate(sway, 0);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const bx = Math.cos(a) * 6.4;
        const by = -6.4 + Math.sin(a) * 6;
        ellipse(ctx, bx, by, 1.85, 1.85, i % 2 ? "#dc2626" : "#b91c1c");
        ellipse(ctx, bx - 0.6, by - 0.6, 0.6, 0.6, "#fecaca");
      }
      ellipse(ctx, 0, 1.2, 2.7, 2.7, "#ef4444");
      outlineEllipse(ctx, 0, 1.2, 2.7, 2.7, INK, 1.1);
      ellipse(ctx, -0.9, 0.3, 0.9, 0.9, "#fee2e2");
      ctx.restore();
      break;
    }
    case "presente-unico": {
      // Presente da Guardiã, único desta run: caixinha roxa com fita
      // rosa e estrela — não é da coleção, é só dele, nesta vida.
      rect(ctx, -8, -9, 16, 11, "#7c3aed");
      rect(ctx, -9.5, -12.5, 19, 4.5, "#a78bfa");
      rect(ctx, -1.6, -12.5, 3.2, 14.5, "#f472b6");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-8, -9, 16, 11);
      ctx.strokeRect(-9.5, -12.5, 19, 4.5);
      ellipse(ctx, -3.4, -14.6, 3, 1.9, "#f9a8d4");
      ellipse(ctx, 3.4, -14.6, 3, 1.9, "#f9a8d4");
      ellipse(ctx, 0, -14.2, 1.8, 1.8, "#f472b6");
      const tw = 0.6 + 0.4 * Math.sin(t / 320);
      rect(ctx, 6.6, -17.5, 1.4, 4.4 * tw, "#fde68a");
      rect(ctx, 5.1, -16, 4.4 * tw, 1.4, "#fde68a");
      break;
    }

    // Objetos novos (Rafa, 23/12/2026): sprite própria para cada um.
    case "sineta-de-prata": {
      const sway = Math.sin(t / 420) * 1.4;
      rect(ctx, -0.7, -15, 1.4, 3.4, "#a78bfa");
      poly(ctx, [[-5 + sway, -2], [5 + sway, -2], [3.2 + sway, -11.6], [-3.2 + sway, -11.6]], "#cbd5e1");
      rect(ctx, -5.6 + sway, -3.4, 11.2, 2.2, "#94a3b8");
      ellipse(ctx, sway * 1.6, -0.6, 1.9, 1.9, "#475569");
      ellipse(ctx, -1.8 + sway, -9, 1.4, 2.2, "#ffffff");
      break;
    }
    case "moeda-antiga": {
      ellipse(ctx, 0, -5, 6.4, 6.4, "#d97706");
      outlineEllipse(ctx, 0, -5, 6.4, 6.4, INK, 1.3);
      outlineEllipse(ctx, 0, -5, 4.4, 4.4, "#92400e", 1.1);
      ellipse(ctx, 0, -5, 1.8, 1.8, "#fbbf24");
      break;
    }
    case "botao-de-casaco": {
      ellipse(ctx, 0, -4.6, 6, 6, "#292524");
      outlineEllipse(ctx, 0, -4.6, 6, 6, INK, 1.3);
      for (const [hx, hy] of [[-1.7, -6.3], [1.7, -6.3], [-1.7, -2.9], [1.7, -2.9]] as const)
        ellipse(ctx, hx, hy, 0.85, 0.85, "#d6d3d1");
      break;
    }
    case "flor-roxa-seca": {
      rect(ctx, -0.7, -8, 1.4, 9, "#78716c");
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ellipse(ctx, Math.cos(a) * 3.6, -11 + Math.sin(a) * 3.2, 2.6, 2, "#7c3aed");
      }
      ellipse(ctx, 0, -11, 2, 2, "#c4b5fd");
      break;
    }
    case "foto-borrada": {
      rect(ctx, -7, -13, 14, 13, "#ede9fe");
      ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.strokeRect(-7, -13, 14, 13);
      ellipse(ctx, -2, -8, 2.6, 3.2, "rgba(124,58,237,0.55)");
      ellipse(ctx, 3, -7, 2.2, 2.8, "rgba(244,114,182,0.5)");
      rect(ctx, -5.5, -3.4, 11, 2.2, "rgba(167,139,250,0.6)");
      break;
    }
    case "livro-de-receitas": {
      rect(ctx, -7, -12, 14, 13, "#b91c1c");
      rect(ctx, -7, -12, 2.4, 13, "#7f1d1d");
      rect(ctx, -3, -9.6, 6.4, 1.6, "#fde68a");
      rect(ctx, -3, -6.8, 5, 1.2, "#fecaca");
      rect(ctx, -3, -4.6, 6, 1.2, "#fecaca");
      ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.strokeRect(-7, -12, 14, 13);
      break;
    }
    case "agulha-e-linha-roxa": {
      ellipse(ctx, -2, -4, 5.4, 5.4, "#7c3aed");
      outlineEllipse(ctx, -2, -4, 5.4, 5.4, INK, 1.2);
      outlineEllipse(ctx, -2, -4, 3.4, 3.4, "#a78bfa", 1.1);
      ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(1, -12); ctx.lineTo(8, -3); ctx.stroke();
      ellipse(ctx, 1.6, -11.2, 1.1, 1.7, "#e2e8f0");
      break;
    }
    case "concha":
    case "concha-fossilizada": {
      const fossil = kind === "concha-fossilizada";
      ellipse(ctx, 0, -5, 7.6, 6, fossil ? "#a8a29e" : "#fbcfe8");
      outlineEllipse(ctx, 0, -5, 7.6, 6, INK, 1.3);
      for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = fossil ? "#78716c" : "#f472b6"; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(0, 0.4); ctx.lineTo(i * 3, -10.4); ctx.stroke();
      }
      ellipse(ctx, 0, -1, 2.4, 1.8, fossil ? "#d6d3d1" : "#fff1f2");
      break;
    }
    case "vela-vermelha-curta": {
      const flick = 0.75 + 0.25 * Math.sin(t / 180);
      ellipse(ctx, 0, -11, 7, 7, `rgba(251,191,36,${0.28 * flick})`);
      rect(ctx, -3.4, -9, 6.8, 10, "#dc2626");
      rect(ctx, -3.4, -9, 2, 10, "#ef4444");
      ellipse(ctx, 0, -11.6, 1.9, 3 * flick, "#fbbf24");
      ellipse(ctx, 0, -10.8, 0.9, 1.7, "#fff7ed");
      break;
    }
    case "bilhete-queimado": {
      poly(ctx, [[-7, 0], [-6, -11], [3, -12.4], [7, -6], [5, 0]], "#e7e5e4");
      poly(ctx, [[3, -12.4], [7, -6], [4, -7.4]], "#292524");
      rect(ctx, -4.6, -8.6, 6, 1.2, "#78716c");
      rect(ctx, -4.6, -6, 7, 1.2, "#a8a29e");
      rect(ctx, -4.6, -3.4, 4.6, 1.2, "#78716c");
      break;
    }
    case "garrafa-de-areia-roxa": {
      poly(ctx, [[-3, 1], [-3.6, -6], [-1.4, -10], [-1.4, -13], [1.4, -13], [1.4, -10], [3.6, -6], [3, 1]], "rgba(196,181,253,0.85)");
      poly(ctx, [[-2.8, 0.6], [-3.2, -4.6], [3.2, -4.6], [2.8, 0.6]], "#7c3aed");
      rect(ctx, -1.8, -14.6, 3.6, 2, "#92400e");
      break;
    }
    case "mapa-desenhado": {
      rect(ctx, -8, -12, 16, 12, "#fde68a");
      ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.strokeRect(-8, -12, 16, 12);
      ctx.strokeStyle = "#b45309"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(-2, -7); ctx.lineTo(2, -5); ctx.lineTo(5, -9); ctx.stroke();
      rect(ctx, 4.4, -10.4, 2.6, 2.6, "#dc2626");
      ellipse(ctx, -5, -9.4, 1.6, 1.6, "#38bdf8");
      break;
    }
    case "galho-torto": {
      ctx.strokeStyle = "#57534e"; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-2, -6); ctx.lineTo(3, -7); ctx.lineTo(7, -13); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -6.6); ctx.lineTo(-3, -12); ctx.stroke();
      ellipse(ctx, 7.4, -13.6, 2, 1.4, "#4ade80");
      ellipse(ctx, -3.4, -12.6, 1.8, 1.3, "#22c55e");
      break;
    }
    case "fruta-roxa": {
      ellipse(ctx, 0, -5, 6.2, 6.6, "#7c3aed");
      ellipse(ctx, -2, -8, 2, 2.6, "#a78bfa");
      rect(ctx, -0.7, -13.4, 1.4, 3, "#57534e");
      ellipse(ctx, 3, -12.4, 2.8, 1.5, "#22c55e");
      break;
    }
    case "taca-de-vinho-cheia": {
      poly(ctx, [[-5.6, -13], [5.6, -13], [4.2, -5.6], [-4.2, -5.6]], "rgba(237,233,254,0.9)");
      poly(ctx, [[-5, -11.4], [5, -11.4], [4.2, -6.2], [-4.2, -6.2]], "#991b1b");
      ellipse(ctx, 0, -11.4, 5, 1.5, "#dc2626");
      rect(ctx, -0.8, -5.6, 1.6, 4.6, "#c4b5fd");
      ellipse(ctx, 0, -0.6, 4.6, 1.4, "#ede9fe");
      break;
    }
    case "lenco-de-renda": {
      poly(ctx, [[-8, -2], [0, -12], [8, -2], [4, 1], [-4, 1]], "#fdf2f8");
      outlineEllipse(ctx, 0, -5, 4.6, 3.4, "#f9a8d4", 1.1);
      for (let i = -3; i <= 3; i++) ellipse(ctx, i * 2.4, 0.6, 1.1, 1.1, "#fbcfe8");
      break;
    }
    case "chave-dourada": {
      ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(-5, -6, 4.2, 0, Math.PI * 2); ctx.stroke();
      rect(ctx, -1.6, -7.2, 10.4, 2.6, "#fbbf24");
      rect(ctx, 5.4, -5, 2.2, 4.2, "#f59e0b");
      rect(ctx, 8, -5, 2, 3.2, "#f59e0b");
      ellipse(ctx, -5, -6, 1.6, 1.6, "#fde68a");
      break;
    }
    case "espelho-pequeno": {
      ellipse(ctx, 0, -8, 5.6, 6.8, "#bae6fd");
      outlineEllipse(ctx, 0, -8, 5.6, 6.8, "#d97706", 2);
      poly(ctx, [[-3, -12], [0, -12], [-2.4, -4], [-4.4, -4]], "rgba(255,255,255,0.75)");
      rect(ctx, -1.1, -1.6, 2.2, 3.4, "#92400e");
      break;
    }
    case "leque-vermelho": {
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.12 + (i / 6) * 0.76);
        poly(ctx, [[0, 0], [Math.cos(a) * -11, -Math.sin(a) * 11], [Math.cos(a + 0.14) * -11, -Math.sin(a + 0.14) * 11]], i % 2 ? "#dc2626" : "#ef4444");
      }
      ellipse(ctx, 0, 0, 2, 2, "#92400e");
      break;
    }
    case "guarda-chuva-preto": {
      poly(ctx, [[-11, -7], [-6, -13], [0, -14.6], [6, -13], [11, -7], [6, -8.6], [0, -7.4], [-6, -8.6]], "#17102a");
      rect(ctx, -0.8, -15.4, 1.6, 13, "#57534e");
      ctx.strokeStyle = "#57534e"; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(2, -1.6, 2.4, 0, Math.PI); ctx.stroke();
      break;
    }
    case "turibulo": {
      for (let i = 0; i < 3; i++) {
        const rise = ((t / 2000 + i / 3) % 1) * 8;
        ellipse(ctx, -2.4 + i * 2.4 + Math.sin(t / 600 + i * 2) * 1.2, -14 - rise, 1.8 + rise * 0.14, 1.3, `rgba(216,204,247,${0.4 - rise / 26})`);
      }
      ctx.strokeStyle = "#a8a29e"; ctx.lineWidth = 1.1;
      for (const cx of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(cx, -8); ctx.stroke(); }
      ellipse(ctx, 0, -17, 1.8, 1.8, "#d6d3d1");
      poly(ctx, [[-6, -8], [6, -8], [3.6, -1], [-3.6, -1]], "#78716c");
      ellipse(ctx, 0, -8, 6, 2, "#44403c");
      ellipse(ctx, 0, -8.2, 4, 1.3, "#f97316");
      break;
    }
    case "pedra-de-rio": {
      ellipse(ctx, 0, -3.6, 8.4, 5, "#64748b");
      ellipse(ctx, -2.4, -5.4, 4.6, 2.8, "#94a3b8");
      outlineEllipse(ctx, 0, -3.6, 8.4, 5, INK, 1.2);
      break;
    }
    case "corda-enrolada": {
      outlineEllipse(ctx, 0, -4, 7.6, 5.6, "#b45309", 2.6);
      outlineEllipse(ctx, 0, -4, 5, 3.6, "#d97706", 2.2);
      outlineEllipse(ctx, 0, -4, 2.6, 1.9, "#92400e", 1.8);
      ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(6.6, -2); ctx.lineTo(10, 0.6); ctx.stroke();
      break;
    }
    case "bussola-quebrada": {
      ellipse(ctx, 0, -5.4, 7, 7, "#d97706");
      outlineEllipse(ctx, 0, -5.4, 7, 7, INK, 1.4);
      ellipse(ctx, 0, -5.4, 5.4, 5.4, "#fef3c7");
      poly(ctx, [[0, -5.4], [3.4, -9], [1, -4]], "#dc2626");
      poly(ctx, [[0, -5.4], [-3.2, -2.4], [-0.8, -6.6]], "#475569");
      ctx.strokeStyle = "rgba(41,37,36,0.8)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(-1, -6); ctx.lineTo(-3.4, -2.6); ctx.stroke();
      break;
    }
    case "rede-de-dormir": {
      ctx.strokeStyle = "#92400e"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-12, -13); ctx.lineTo(-12, 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, -13); ctx.lineTo(12, 1); ctx.stroke();
      poly(ctx, [[-12, -11], [12, -11], [7, -3.4], [-7, -3.4]], "#7c3aed");
      poly(ctx, [[-12, -11], [12, -11], [9, -6.4], [-9, -6.4]], "#a78bfa");
      for (let i = -3; i <= 3; i++) rect(ctx, i * 3 - 0.6, -10.6, 1.2, 6.4, "rgba(237,233,254,0.45)");
      break;
    }
    default: {
      ellipse(ctx, 0, -4, 5.2, 5.2, "#a78bfa");
      outlineEllipse(ctx, 0, -4, 5.2, 5.2, INK, 1.4);
      rect(ctx, -1, -6, 2, 2, "#ffffff");
    }
  }
  ctx.restore();
}


// Sprite de um objeto sozinha, para a aba Objetos: a MESMA arte da cena
// (drawObject), ampliada. Não descoberto = só a sombra da sprite
// (silhueta escura, sem cor nenhuma); descoberto = sprite colorida,
// com a animação própria dela. Sem movimento para quem prefere
// movimento reduzido.
export function ObjectSprite({
  kind,
  descoberto,
}: {
  kind: string;
  descoberto: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(2, 2);
      drawObject(ctx, kind, 42, 60, t, 2.4);
      ctx.restore();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(0);
      return;
    }
    let raf = 0;
    const loop = (t: number) => {
      draw(t);
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [kind]);
  return (
    <canvas
      ref={canvasRef}
      width={168}
      height={168}
      aria-hidden
      className="pixelated h-[84px] w-[84px]"
      style={
        descoberto
          ? undefined
          : { filter: "brightness(0) opacity(0.55)" }
      }
    />
  );
}

// Retrato de uma alma para a aba Fantasminhas (Rafa, 23/12/2026): o
// desenho dele com o objeto que mais segurou na run, na mesma arte da
// cena. customizacao é o JSON visual guardado daquela vida — quando
// existir alguma customização, ela entra aqui; por enquanto o desenho
// é o padrão dele, com a aura e o objeto na mão.
export function GhostPortrait({
  objetoKind,
  objetoLabel,
  customizacao,
}: {
  objetoKind: string | null;
  objetoLabel: string | null;
  customizacao: Record<string, unknown> | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const customizacaoKey = customizacao ? JSON.stringify(customizacao) : "";
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const attached: WorldObjectView[] = objetoKind
      ? [
          {
            id: 1,
            kind: objetoKind,
            label: objetoLabel ?? objetoKind,
            state:
              objetoKind === "mantinha" || objetoKind === "cobertor"
                ? "usando"
                : "carregando",
            carrySlot: "mao_direita",
            sceneId: "cemiterio",
            x: 0,
            y: 0,
          },
        ]
      : [];
    const draw = (t: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(2, 2);
      // Retrato da aba Fantasminhas não é a página inicial: ele
      // continua desenhado com o objeto que mais segurou na run.
      drawGhost(ctx, 42, 40, 0, "pensando", t, false, attached, undefined, true);
      ctx.restore();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(0);
      return;
    }
    let raf = 0;
    const loop = (t: number) => {
      draw(t);
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [objetoKind, objetoLabel, customizacaoKey]);
  return (
    <canvas
      ref={canvasRef}
      width={168}
      height={168}
      aria-hidden
      className="pixelated h-[84px] w-[84px] shrink-0"
    />
  );
}

// Brilhos espectrais ao redor de um objeto (pegar, soltar, usar).
function drawSparkles(ctx: Ctx2D, x: number, y: number, t: number, n = 5, color = "#fde68a") {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + t / 700;
    const r = 13 + Math.sin(t / 300 + i * 1.8) * 3;
    const sx = x + Math.cos(a) * r;
    const sy = y - 6 + Math.sin(a) * r * 0.6;
    if (Math.sin(t / 260 + i * 2.2) > -0.2) {
      rect(ctx, sx - 1.1, sy - 1.1, 2.2, 2.2, i % 2 ? color : "#e879f9");
    }
  }
}

// Mantinha/cobertor ENROLADO ao redor do corpo dele: cobre a parte de
// baixo, com listras, franja balançando e movimento de aconchego
// (respiração que aperta e solta). amount 0→1 é o ato de se enrolar.
// Dormindo coberto, a borda sobe até cobrir a boca, parando logo
// abaixo dos olhos fechados, sem cobrir o rosto todo.
function drawWrappedBlanket(
  ctx: Ctx2D,
  body: Path2D,
  kind: string,
  t: number,
  amount = 1,
  coverMouth = false,
) {
  const main = kind === "mantinha" ? "#7c3aed" : "#db2777";
  const light = kind === "mantinha" ? "#a78bfa" : "#f9a8d4";
  const breathe = Math.sin(t / 900) * 0.7;
  const halfW = lerp(9, 18.5, amount) + breathe * 0.4;
  // Dormindo coberto, a borda para abaixo dos olhos fechados e acima
  // da boca: cobre a boca, nunca os olhos.
  const topY = lerp(13, coverMouth ? 3.2 : 1.5, amount) + breathe * 0.25;
  const edgeLift = coverMouth ? 1 : 2.6;
  const sway = Math.sin(t / 620) * 1.1;
  ctx.save();
  ctx.clip(body);
  ctx.beginPath();
  ctx.moveTo(-halfW, topY + 2);
  ctx.quadraticCurveTo(0, topY - edgeLift + sway * 0.4, halfW, topY);
  ctx.lineTo(halfW, 21);
  ctx.lineTo(-halfW, 21);
  ctx.closePath();
  ctx.fillStyle = main;
  ctx.fill();
  // Faixa clara da borda enrolada, acompanhando a onda do topo.
  ctx.beginPath();
  ctx.moveTo(-halfW, topY + 2);
  ctx.quadraticCurveTo(0, topY - edgeLift + sway * 0.4, halfW, topY);
  ctx.lineTo(halfW, topY + 4.6);
  ctx.quadraticCurveTo(0, topY + 1.8 + sway * 0.4, -halfW, topY + 6.4);
  ctx.closePath();
  ctx.fillStyle = light;
  ctx.fill();
  // Listras douradas da mantinha.
  for (const sx of [-9.5, 4.5]) {
    poly(
      ctx,
      [
        [sx, topY + 3],
        [sx + 4.6, topY + 2.4],
        [sx + 4.6, 21],
        [sx, 21],
      ],
      "rgba(253,224,171,0.55)",
    );
  }
  ctx.restore();
  // Contorno da borda enrolada + franja balançando embaixo.
  ctx.strokeStyle = "rgba(46,16,101,0.75)";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-16, topY + 1.6);
  ctx.quadraticCurveTo(0, topY - 1.6 + sway * 0.4, 16, topY - 0.2);
  ctx.stroke();
  for (let i = -3; i <= 3; i++) {
    const fx = i * 4.4 + sway * (0.4 + Math.abs(i) * 0.12);
    rect(ctx, fx - 0.7, 17.6, 1.5, 3, light);
  }
}

// Objeto SEGURADO/carregado: vai à frente/ao lado dele, acompanhando o
// balanço do deslocamento, com o braço alcançando. A mantinha segurada é
// um pacote dobrado nos braços — diferente de enrolada ou no chão.
function drawHeldObject(ctx: Ctx2D, kind: string, x: number, y: number, t: number, seed = 0) {
  const sway = Math.sin(t / 480 + seed * 1.7) * 0.09;
  const bobY = Math.sin(t / 430 + seed * 1.7) * 1.7;
  ctx.save();
  ctx.translate(x, y + bobY);
  ctx.rotate(sway);
  if (isBlanketKind(kind)) {
    const main = kind === "mantinha" ? "#7c3aed" : "#db2777";
    const light = kind === "mantinha" ? "#a78bfa" : "#f9a8d4";
    groundShadow(ctx, 0, 9, 11, 0.14);
    // Pacote dobrado e abraçado.
    ctx.beginPath();
    ctx.moveTo(-11, -4);
    ctx.quadraticCurveTo(-11, -9, -5, -9.4);
    ctx.lineTo(7, -8.6);
    ctx.quadraticCurveTo(12, -8, 11.4, -2);
    ctx.lineTo(10.4, 6);
    ctx.quadraticCurveTo(10, 9.4, 5, 9.6);
    ctx.lineTo(-6, 9.2);
    ctx.quadraticCurveTo(-11, 8.6, -11, 3);
    ctx.closePath();
    ctx.fillStyle = main;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    rect(ctx, -11, -9.2, 22.6, 4.2, light);
    rect(ctx, -4.6, -9.2, 4, 18.4, "rgba(253,224,171,0.6)");
    rect(ctx, 3.6, -9.2, 4, 18.4, "rgba(253,224,171,0.6)");
    for (let i = -2; i <= 2; i++) {
      rect(ctx, i * 4.4 - 0.7 + Math.sin(t / 500 + i) * 0.7, 9.2, 1.5, 2.8, light);
    }
  } else {
    drawObject(ctx, kind, 0, 4, t, 1);
  }
  ctx.restore();
  // Braço segurando (por cima da borda do objeto).
  const armX = x + (x < 0 ? 9 : -9);
  ellipse(ctx, armX, y + bobY + 2, 4.6, 3.1, "#f3edff");
  ctx.strokeStyle = "rgba(109,70,190,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(armX, y + bobY + 2, 4.6, 3.1, x < 0 ? -0.4 : 0.4, 0, Math.PI * 2);
  ctx.stroke();
}

// Objeto em USO: animação própria de cada um nas mãos dele — cristal
// pulsando com anéis de luz, chave balançando, livro aberto com a
// página virando, lanterna pendurada balançando e brilhando.
function drawUsingObject(ctx: Ctx2D, kind: string, x: number, y: number, t: number) {
  const pulse = 1 + Math.sin(t / 340) * 0.07;
  if (kind === "cristalzinho" || kind === "lanterninha") {
    const ring = (Math.floor(t / 420) % 3) / 3;
    outlineEllipse(
      ctx,
      x,
      y - 4,
      10 + ring * 12,
      8 + ring * 9,
      `rgba(94,234,212,${0.5 * (1 - ring)})`,
      1.8,
    );
    drawSparkles(ctx, x, y, t, 6, kind === "cristalzinho" ? "#5eead4" : "#fde68a");
  }
  if (kind === "pedrinha" || kind === "cogumelinho" || kind === "botao") {
    drawSparkles(ctx, x, y, t, 5, kind === "cogumelinho" ? "#5eead4" : "#c4b5fd");
  }
  if (kind === "colar-de-contas") drawSparkles(ctx, x, y, t, 5, "#fca5a5");
  if (kind === "caldeirao-de-ferro") drawSparkles(ctx, x, y - 4, t, 4, "#fb923c");
  ctx.save();
  ctx.translate(x, y);
  if (kind === "chavezinha" || kind === "lanterninha" || kind === "sininho" || kind === "peninha" || kind === "molho-de-chaves" || kind === "colar-de-contas") {
    ctx.rotate(Math.sin(t / 520) * 0.32);
    ctx.translate(0, 5);
  } else {
    ctx.scale(pulse, pulse);
  }
  drawObject(ctx, kind, 0, 4, t, 1.08);
  if (kind === "livrinho") {
    const flip = Math.abs(Math.sin(t / 700));
    poly(ctx, [[0, 1.6], [7.4 * flip, -1], [7.4 * flip, -9.6], [0, -7]], "rgba(255,255,255,0.92)");
    drawSparkles(ctx, 0, -4, t, 4, "#c4b5fd");
  }
  if (kind === "brinquedo") drawSparkles(ctx, 0, -2, t, 4, "#f9a8d4");
  ctx.restore();
  ellipse(ctx, x, y + 7, 4.4, 2.9, "#f3edff");
  ctx.strokeStyle = "rgba(109,70,190,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + 7, 4.4, 2.9, 0, 0, Math.PI * 2);
  ctx.stroke();
}

// Um item da fila de profundidade: desenha na ordem da base/Y (sul por
// cima do norte). Construções, árvores, lápides, objetos no chão e o
// fantasminha (com mãos/mochila) entram todos na mesma fila — é isso que
// faz ele tampar a construção quando está na frente e sumir atrás dela
// quando está atrás, sem nunca ficar "embaixo da casa".
interface DepthDrawable {
  baseY: number;
  draw: () => void;
}

function drawByDepth(drawables: DepthDrawable[]) {
  [...drawables].sort((a, b) => a.baseY - b.baseY).forEach((d) => d.draw());
}

function floorDrawables(
  ctx: Ctx2D,
  objects: WorldObjectView[],
  sceneId: SceneId,
  t: number,
  fx: SceneFx = EMPTY_FX,
): DepthDrawable[] {
  const transitioning = new Map(fx.transitions.map((tr) => [tr.id, tr]));
  return objects
    .filter(
      (o) =>
        o.sceneId === sceneId && (o.state === "no_chao" || o.state === "esperando"),
    )
    .map((obj) => ({
      baseY: obj.y,
      draw: () => {
        const tr = transitioning.get(obj.id);
        if (tr && tr.to !== "esperando") return; // a transição desenha o objeto
        if (tr && tr.to === "esperando") {
          const p = progressOf(tr, fx.now);
          const pop = Math.max(0.05, easeOutBack(p));
          drawObject(ctx, obj.kind, obj.x, obj.y, t, 0.72 * pop);
          drawSparkles(ctx, obj.x, obj.y, t, 6);
          return;
        }
        // No chão: parado exatamente onde ele deixou (só o brilho próprio
        // de cristal/lanterna pulsa; a mantinha espera quieta).
        drawObject(ctx, obj.kind, obj.x, obj.y, t, 0.72);
        if (obj.state === "esperando" && Math.sin(t / 420 + obj.id) > 0.2) {
          rect(ctx, obj.x + 9, obj.y - 17, 2.2, 2.2, "#f59e0b");
          rect(ctx, obj.x - 11, obj.y - 13, 1.8, 1.8, "#e879f9");
        }
      },
    }));
}

function drawGhost(
  ctx: Ctx2D,
  cx: number,
  cy: number,
  tilt: number,
  activity: SceneActivity,
  t: number,
  worried: boolean,
  attached: WorldObjectView[] = [],
  fx: SceneFx = EMPTY_FX,
  // Objetos nas mãos e mochila nas costas FORA da cena da página
  // inicial (Rafa, 24/12/2026): ela mandou tirar os objetos e a
  // mochila do desenho dele na página inicial e jogar isso no
  // backlog. Os dados continuam existindo (mãos, mochila, armário e
  // a aba Coleção seguem iguais no servidor) — só o desenho na cena
  // está desligado, até voltar do backlog. A mantinha enrolada NÃO
  // é objeto do catálogo: continua, porque é ela que cobre a boca
  // dele dormindo. Só o retrato da aba Fantasminhas pede o desenho
  // completo (mostrarCarregados = true), com o objeto que ele mais
  // segurou na run.
  mostrarCarregados = false,
  // Pose do Conforto na lareira (Rafa, 25/12/2026): ele NA FRENTE
  // da lareira da sala, de mãozinhas esticadas para o fogo, olhos
  // fechados e sorrindo. Só a cena da casa passa true, quando ele
  // está no ponto da lareira com a atividade do Conforto.
  poseLareira = false,
) {
  // Descansando em paz na covinha: ele não aparece mais na cena. A
  // praça fica estável, só com os vaga-lumes vagando, até a Nova alma.
  const final = fx.final ?? null;
  if (final?.estado === "concluido") return;
  const desmaiado = fx.desmaiado === true;
  // Transcendência (0–6s): ele sobe um pouco, brilha e fica
  // translúcido. Ida à covinha: nos últimos segundos ele afunda nela,
  // encolhendo e sumindo em brilhos (12,5s–16s do final).
  const transcendeP =
    final?.estado === "transcendendo" ? clamp01(final.elapsed / 6000) : 0;
  const afundaP =
    final?.estado === "seguindo"
      ? clamp01((final.elapsed - 12500) / 3500)
      : 0;
  const finalAlpha = 1 - 0.32 * transcendeP - afundaP;
  const finalLiftY = -13 * easeInOut(transcendeP) + 11 * easeInOut(afundaP);
  const finalShrink = 1 - 0.28 * easeInOut(afundaP);
  const scale = GHOST_SCALE;
  const bob = desmaiado
    ? 0
    : activity === "dormindo"
      ? Math.sin(t / 900) * 1.2
      : Math.sin(t / 430) * 2.6;
  const lift = clamp(0.5 - bob / 6, 0.15, 0.85);
  groundShadow(
    ctx, cx, cy + 28 * scale,
    desmaiado ? 30 * scale : 18 * scale * (1.08 - lift * 0.3),
    (desmaiado ? 0.3 : 0.2 - lift * 0.06) * Math.max(0, finalAlpha),
  );

  ctx.save();
  ctx.globalAlpha = Math.max(0, finalAlpha);
  // Caído no chão: corpo tombado de lado, achatado, sem flutuar.
  ctx.translate(cx, cy + bob + finalLiftY + (desmaiado ? 12 * scale : 0));
  ctx.rotate(desmaiado ? -1.25 : tilt);
  ctx.scale(
    scale * finalShrink,
    scale * finalShrink * (desmaiado ? 0.82 : 1),
  );

  // Resposta a uma reação da Guardiã: ele já parou onde estava (o
  // movimento congela na cena) e o corpo inteiro responde — objetos
  // nas mãos/mochila acompanham, na mesma camada e oclusão dele.
  const reaction = desmaiado ? null : (fx.reaction ?? null);
  const reactionKind = reaction
    ? reaction.emoji === "👻"
      ? "danca"
      : reaction.emoji === "😭"
        ? "choro"
        : reaction.emoji === "👎"
          ? "triste"
          : "feliz"
    : null;
  const reactionP = reaction ? clamp01(reaction.elapsed / reaction.duration) : 0;
  const reactionEnv = reaction
    ? clamp01(reactionP / 0.1) * clamp01((1 - reactionP) / 0.14)
    : 0;
  if (reaction && !reaction.reduced) {
    if (reactionKind === "danca") {
      // Dança: balança de um lado para o outro pulando no lugar.
      ctx.translate(
        Math.sin(reaction.elapsed / 340) * 3.4 * reactionEnv,
        -Math.abs(Math.sin(reaction.elapsed / 210)) * 5.2 * reactionEnv,
      );
      ctx.rotate(Math.sin(reaction.elapsed / 260) * 0.17 * reactionEnv);
    } else if (reactionKind === "choro") {
      // Choro: corpo tremendo e caído.
      ctx.translate(Math.sin(reaction.elapsed / 42) * 0.9 * reactionEnv, 1.6 * reactionEnv);
      ctx.rotate(Math.sin(reaction.elapsed / 300) * 0.03 * reactionEnv);
    } else if (reactionKind === "triste") {
      // Triste sem chorar: mesma base caída do choro, mas sem a
      // tremida — só um balanço lento e murcho enquanto ele
      // levanta o joinha pra baixo.
      ctx.translate(Math.sin(reaction.elapsed / 420) * 0.7 * reactionEnv, 1.6 * reactionEnv);
      ctx.rotate(Math.sin(reaction.elapsed / 300) * 0.03 * reactionEnv);
    } else {
      // Feliz: pulo de alegria no começo e balanço contente.
      const hop = Math.sin(clamp01(reaction.elapsed / 620) * Math.PI) * 3.4;
      ctx.translate(0, -hop - Math.abs(Math.sin(reaction.elapsed / 300)) * 1.4 * reactionEnv);
      ctx.rotate(Math.sin(reaction.elapsed / 380) * 0.05 * reactionEnv);
    }
  }

  // Comemoração de Marco da alma: pulos com brilho, uma vez só.
  const celebration = desmaiado ? null : (fx.celebration ?? null);
  if (celebration && !reaction && !celebration.reduced) {
    const p = clamp01(celebration.elapsed / celebration.duration);
    const env = clamp01(p / 0.08) * clamp01((1 - p) / 0.16);
    const hop = Math.abs(Math.sin(celebration.elapsed / 240)) * 6.5 * env;
    ctx.translate(0, -hop);
    ctx.rotate(Math.sin(celebration.elapsed / 300) * 0.07 * env);
  }

  // Aura espectral suave ao redor dele (destaque sem poluir a cena).
  // Transcendendo (ou afundando na covinha), a aura cresce e clareia:
  // é a luz da despedida dele.
  const auraForca = desmaiado ? 0.3 : 1 + 1.6 * transcendeP + 1.2 * afundaP;
  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 33 * auraForca);
  aura.addColorStop(0, `rgba(220,252,231,${Math.min(0.85, 0.4 * auraForca)})`);
  aura.addColorStop(0.55, `rgba(94,234,212,${Math.min(0.5, 0.16 * auraForca)})`);
  aura.addColorStop(1, "rgba(94,234,212,0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 33 * auraForca, 0, Math.PI * 2);
  ctx.fill();
  if (transcendeP > 0 || afundaP > 0) {
    // Coluna de luz e brilhos verdes/dourados subindo ao
    // redor dele, cada vez mais conforme ele transcende ou afunda na
    // covinha — o mesmo verde dos contadores e do selo de memória.
    const forca = Math.max(transcendeP, afundaP);
    ellipse(ctx, 0, -6, 15 + 9 * forca, 34 + 16 * forca, `rgba(187,247,208,${0.1 + 0.14 * forca})`);
    for (let i = 0; i < 16; i++) {
      const phase = ((t / 1500 + i / 16) % 1 + 1) % 1;
      const sx = Math.sin(i * 2.7 + t / 900) * (13 + 10 * forca);
      const sy = 16 - phase * (44 + 18 * forca);
      ctx.save();
      ctx.globalAlpha = Math.max(0, finalAlpha) * (1 - phase) * (0.35 + 0.65 * forca);
      const sz = 1.8 + (i % 3) * 0.9;
      rect(ctx, sx - sz / 2, sy - sz / 2, sz, sz, i % 3 === 0 ? "#fde68a" : "#2ee66b");
      rect(ctx, sx - sz, sy - 0.6, sz * 2, 1.2, i % 3 === 0 ? "rgba(253,230,138,0.65)" : "rgba(46,230,107,0.65)");
      rect(ctx, sx - 0.6, sy - sz, 1.2, sz * 2, i % 3 === 0 ? "rgba(253,230,138,0.65)" : "rgba(46,230,107,0.65)");
      ctx.restore();
    }
  }
  for (let i = 0; !desmaiado && i < 8; i++) {
    const a = t / 950 + (i * Math.PI * 2) / 8;
    const sx = Math.cos(a) * (22 + Math.sin(t / 620 + i * 2.2) * 2.6);
    const sy = Math.sin(a) * 15.5 - 2;
    const tw = Math.sin(t / 380 + i * 1.7);
    if (tw > -0.1) {
      const sz = 1.7 + tw * 0.9;
      ellipse(ctx, sx, sy, sz * 1.9, sz * 1.9, i % 2 ? "rgba(103,232,249,0.3)" : "rgba(232,121,249,0.3)");
      rect(ctx, sx - sz / 2, sy - sz / 2, sz, sz, i % 2 ? "#67e8f9" : "#e879f9");
    }
  }

  if (celebration && !reaction) {
    // Brilhos dourados e verdes subindo ao redor dele.
    for (let i = 0; i < 10; i++) {
      const phase = ((celebration.elapsed / 900 + i / 10) % 1 + 1) % 1;
      const sx = Math.sin(i * 2.4) * 24;
      const sy = 12 - phase * 42;
      ctx.globalAlpha = (1 - phase) * 0.95;
      const sz = 2.2 + (i % 3);
      rect(ctx, sx - sz / 2, sy - sz / 2, sz, sz, i % 2 ? "#2ee66b" : "#fde68a");
      rect(ctx, sx - sz, sy - 0.7, sz * 2, 1.4, i % 2 ? "rgba(46,230,107,0.6)" : "rgba(253,230,138,0.6)");
    }
    ctx.globalAlpha = 1;
  }

  // Corpo fofo e arredondado, com cauda ondulada.
  const wave = desmaiado ? 0 : Math.sin(t / 300) * 1.6;
  const body = new Path2D();
  body.moveTo(-16, 12);
  body.bezierCurveTo(-17, -6, -11, -19, 0, -19);
  body.bezierCurveTo(11, -19, 17, -6, 16, 12);
  body.bezierCurveTo(13, 15 + wave, 10, 11, 7, 15 - wave);
  body.bezierCurveTo(4, 18 + wave, 1, 13, -2, 17 - wave);
  body.bezierCurveTo(-6, 20, -9, 14, -13, 16 + wave);
  body.bezierCurveTo(-15, 15, -16, 14, -16, 12);
  body.closePath();
// Bolsa nas costas: atrás do corpo, espiando dos lados e por cima
  // dos ombros, com alças na frente. Objetos dentro dela NÃO
  // aparecem nas mãos. Acompanha a mesma oclusão dele (mesma camada).
  // Na cena da página inicial só a mantinha passa (ver
  // mostrarCarregados acima): sem mochila nas costas e sem objeto
  // nenhum nas mãos dele.
  const attachedVisiveis = mostrarCarregados
    ? attached
    : attached.filter((o) => isBlanketKind(o.kind));
  const transitioningIds = new Set(
    fx.transitions
      .filter((tr) => mostrarCarregados || isBlanketKind(tr.kind))
      .map((tr) => tr.id),
  );
  const steady = attachedVisiveis.filter((o) => !transitioningIds.has(o.id));
  const bagOnBack = steady.find((o) => o.state === "nas_costas");
  const drawBackpack = (amount = 1) => {
    const sway = Math.sin(t / 520) * 1.1;
    ctx.save();
    ctx.translate(sway * amount, (1 - amount) * 6);
    ctx.scale(amount, amount);
    // Corpo da mochila atrás dele, mais largo que o corpo.
    poly(ctx, [[-19, 14], [-20, -6], [-13, -15], [13, -15], [20, -6], [19, 14]], "#7c3aed");
    poly(ctx, [[-19, 14], [-20, -6], [-13, -15], [0, -15], [0, 14]], "#8b5cf6");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-19, 14);
    ctx.lineTo(-20, -6);
    ctx.lineTo(-13, -15);
    ctx.lineTo(13, -15);
    ctx.lineTo(20, -6);
    ctx.lineTo(19, 14);
    ctx.closePath();
    ctx.stroke();
    // Bolso e fecho de lua espiando dos lados.
    rect(ctx, -19.5, 2, 6, 9, "#5b21b6");
    rect(ctx, 13.5, 2, 6, 9, "#5b21b6");
    ellipse(ctx, 15.5, -9, 3.2, 3.2, "#fde68a");
    ellipse(ctx, 17, -10, 2.6, 2.6, "#7c3aed");
    rect(ctx, -13, -15, 26, 4, "#a78bfa");
    ctx.restore();
  };
  if (bagOnBack) drawBackpack(1);

  // Corpo com volume: degradê do branco espectral ao lilás da cauda,
  // sombra no lado leste, brilho no noroeste e borda de luz teal.
  const bodyGrad = ctx.createLinearGradient(-16, -19, 14, 20);
  bodyGrad.addColorStop(0, "#ffffff");
  bodyGrad.addColorStop(0.45, "#fdfaff");
  bodyGrad.addColorStop(0.78, "#ede9fe");
  bodyGrad.addColorStop(1, "#d8ccf7");
  ctx.fillStyle = bodyGrad;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ellipse(ctx, 13.5, 3, 8.5, 19, "rgba(139,92,246,0.32)");
  ellipse(ctx, 15.5, 6, 5, 15, "rgba(109,63,209,0.28)");
  ellipse(ctx, -11, -9, 8, 12, "rgba(255,255,255,0.9)");
  ellipse(ctx, -7, -14.5, 5.5, 3.6, "rgba(255,255,255,0.95)");
  ellipse(ctx, 0, 17, 16, 6, "rgba(167,139,250,0.4)");
  // Pintas espectrais miúdas no corpo.
  for (let i = 0; i < 9; i++) {
    rect(
      ctx,
      -11 + hash01(i * 17 + 3) * 22,
      -13 + hash01(i * 23 + 5) * 27,
      1.5, 1.5,
      i % 2 ? "rgba(167,139,250,0.5)" : "rgba(94,234,212,0.45)",
    );
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke(body);
  // Borda de luz espectral no contorno noroeste.
  ctx.save();
  ctx.clip(body);
  ctx.strokeStyle = "rgba(94,234,212,0.75)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(-1, -1, 17.5, Math.PI * 0.95, Math.PI * 1.62);
  ctx.stroke();
  ctx.restore();
  if (bagOnBack) {
    // Alças da mochila sobre os ombros dele.
    ctx.strokeStyle = "#6d28d9";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-13, -11);
    ctx.quadraticCurveTo(-15, 2, -11, 13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(13, -11);
    ctx.quadraticCurveTo(15, 2, 11, 13);
    ctx.stroke();
    ctx.strokeStyle = "rgba(196,181,253,0.8)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-13, -11);
    ctx.quadraticCurveTo(-15, 2, -11, 13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(13, -11);
    ctx.quadraticCurveTo(15, 2, 11, 13);
    ctx.stroke();
  }

  // Objetos com ele — exatamente duas mãos, um objeto em cada uma:
  // ENROLADO (usando mantinha/cobertor) ocupa uma mão ao redor do corpo;
  // SEGURANDO (carregando) vai na mão do slot dele; USANDO (demais) tem
  // animação própria naquela mão. Nunca um terceiro objeto segurado.
  const handPos = (slot: WorldObjectView["carrySlot"]) =>
    slot === "mao_direita" ? { x: 23, y: 9 } : { x: -23, y: 9 };
  const handCandidates = steady.filter(
    (o) => o.state === "carregando" || o.state === "usando",
  );
  const wrapped = handCandidates.find(
    (o) => o.state === "usando" && isBlanketKind(o.kind),
  );
  // A mantinha enrolada nunca pode ficar fora do corte das duas mãos:
  // ela ocupa uma mão ao redor do corpo e tem prioridade visual.
  const handSteady = [
    ...(wrapped ? [wrapped] : []),
    ...handCandidates.filter((o) => o !== wrapped),
  ].slice(0, 2);
  if (wrapped) drawWrappedBlanket(ctx, body, wrapped.kind, t, 1, activity === "dormindo");
  for (const obj of handSteady) {
    if (obj === wrapped) continue;
    const pos = handPos(obj.carrySlot);
    if (obj.state === "carregando") {
      drawHeldObject(ctx, obj.kind, pos.x, pos.y, t, obj.carrySlot === "mao_direita" ? 1 : 0);
    } else {
      if (obj.kind === "lanchinho" && activity === "comendo") continue;
      drawUsingObject(ctx, obj.kind, pos.x, pos.y + 3, t);
    }
  }

  // Transições: a decisão acontecendo na frente da Guardiã, em sequência —
  // soltar/guardar na mochila primeiro, pegar o novo depois (o atraso de
  // cada transição é definido ao criá-la). Em transição, o desenho parado
  // daquele objeto é substituído até a decisão se completar.
  const toLocal = (absX: number, absY: number) => ({
    x: (absX - cx) / scale,
    y: (absY - (cy + bob)) / scale,
  });
  for (const tr of fx.transitions) {
    // Página inicial sem objetos/mochila (backlog): transição de
    // objeto ou da mochila não desenha — só a da mantinha.
    if (!mostrarCarregados && !isBlanketKind(tr.kind)) continue;
    if (tr.to === "esperando") continue;
    const p = progressOf(tr, fx.now);
    const e = easeInOut(p);
    const blanket = isBlanketKind(tr.kind);
    const heldPos = handPos(tr.carrySlot);
    const usingPos = { x: heldPos.x, y: heldPos.y + 3 };
    const backPos = { x: 0, y: -2 };
    if (tr.to === "nas_costas") {
      // EQUIPAR A BOLSA: sai do chão e vai para as costas dele.
      if (p < 0.55) {
        const from = toLocal(tr.fromX, tr.fromY);
        const q = easeInOut(p / 0.55);
        drawObject(
          ctx,
          tr.kind,
          lerp(from.x, backPos.x, q),
          lerp(from.y, backPos.y, q) - Math.sin(q * Math.PI) * 8,
          t,
          1.15,
        );
      } else {
        drawBackpack(clamp01(easeOutBack((p - 0.55) / 0.45)));
        if (p > 0.82) drawSparkles(ctx, 0, -6, t, 6, "#c4b5fd");
      }
    } else if (tr.to === "na_bolsa") {
      // GUARDAR NA MOCHILA: o objeto da mão some dentro da mochila.
      const shrink = Math.max(0.08, 1 - e * 0.85);
      const ox = lerp(heldPos.x, backPos.x, e);
      const oy = lerp(heldPos.y, backPos.y, e) - Math.sin(e * Math.PI) * 7;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(shrink, shrink);
      drawObject(ctx, tr.kind, 0, 4, t, 0.95);
      ctx.restore();
      if (p > 0.78) drawSparkles(ctx, backPos.x, backPos.y - 4, t, 5, "#c4b5fd");
    } else if (blanket && tr.to === "usando") {
      // ENROLAR: ele pega a mantinha (do chão, da mão ou da mochila) e se
      // enrola nela, cobrindo o corpo — ocupando uma mão.
      if (p < 0.42) {
        const from =
          tr.from === "carregando"
            ? heldPos
            : tr.from === "na_bolsa"
              ? backPos
              : toLocal(tr.fromX, tr.fromY);
        const q = easeInOut(p / 0.42);
        drawHeldObject(ctx, tr.kind, lerp(from.x, 0, q), lerp(from.y, 10, q) - Math.sin(q * Math.PI) * 5, t);
      } else {
        const amount = easeOutBack(clamp01((p - 0.42) / 0.58));
        drawWrappedBlanket(ctx, body, tr.kind, t, clamp01(amount), activity === "dormindo");
        if (p > 0.8) drawSparkles(ctx, 0, 8, t, 5, "#c4b5fd");
      }
    } else if (blanket && tr.from === "usando" && tr.to === "carregando") {
      // DESENROLAR E SEGURAR: a mantinha desenrola e vira pacote na mão.
      if (p < 0.5) {
        drawWrappedBlanket(ctx, body, tr.kind, t, 1 - easeInOut(p / 0.5), activity === "dormindo");
      } else {
        const q = easeInOut((p - 0.5) / 0.5);
        drawHeldObject(ctx, tr.kind, lerp(0, heldPos.x, q), lerp(10, heldPos.y, q), t);
      }
    } else if (tr.to === "no_armario") {
      // GUARDAR NO ARMÁRIO: o objeto vai da mão dele para dentro do
      // armário do quarto e some lá dentro, guardado.
      const wardrobePos = toLocal(tr.toX, tr.toY);
      if (blanket && tr.from === "usando" && p < 0.38) {
        drawWrappedBlanket(ctx, body, tr.kind, t, 1 - easeInOut(p / 0.38), activity === "dormindo");
      } else {
        const startP = blanket && tr.from === "usando" ? 0.38 : 0;
        const q = easeInOut(clamp01((p - startP) / (1 - startP)));
        const start =
          tr.from === "nas_costas" || tr.from === "na_bolsa" ? backPos : heldPos;
        const ox = lerp(start.x, wardrobePos.x, q);
        const oy = lerp(start.y, wardrobePos.y, q) - Math.sin(q * Math.PI) * 6;
        ctx.save();
        ctx.translate(ox, oy);
        const shrink = Math.max(0.12, 1 - q * 0.72);
        ctx.scale(shrink, shrink);
        drawObject(ctx, tr.kind, 0, 4, t, 0.95);
        ctx.restore();
        if (p > 0.82) drawSparkles(ctx, wardrobePos.x, wardrobePos.y, t, 5, "#c4b5fd");
      }
    } else if (tr.to === "no_chao") {
      // SOLTAR NO CHÃO: ele coloca o objeto no lugar e se afasta sem ele.
      const floorPos = toLocal(tr.toX, tr.toY);
      if (blanket && tr.from === "usando" && p < 0.38) {
        drawWrappedBlanket(ctx, body, tr.kind, t, 1 - easeInOut(p / 0.38), activity === "dormindo");
      } else {
        const startP = blanket && tr.from === "usando" ? 0.38 : 0;
        const q = easeInOut(clamp01((p - startP) / (1 - startP)));
        const start =
          tr.from === "nas_costas" ? backPos : tr.from === "na_bolsa" ? backPos : heldPos;
        const ox = lerp(start.x, floorPos.x, q);
        const oy = lerp(start.y, floorPos.y, q) - Math.sin(q * Math.PI) * 6;
        if (blanket) {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(lerp(1, 1.25, q), lerp(1, 0.72, q));
          drawObject(ctx, tr.kind, 0, 4, t, 0.95);
          ctx.restore();
        } else {
          drawObject(ctx, tr.kind, ox, oy + 4, t, lerp(0.95, 0.72 / scale, q));
        }
        if (p > 0.86) drawSparkles(ctx, floorPos.x, floorPos.y, t, 5, "#c4b5fd");
      }
    } else if (tr.to === "guardado") {
      const shrink = Math.max(0.05, 1 - e);
      ctx.save();
      ctx.translate(heldPos.x, heldPos.y - e * 8);
      ctx.scale(shrink, shrink);
      drawObject(ctx, tr.kind, 0, 4, t, 0.95);
      ctx.restore();
      drawSparkles(ctx, heldPos.x, heldPos.y - e * 8, t, 6);
    } else if (tr.to === "carregando" || tr.to === "usando") {
      // PEGAR: o objeto sai do chão (ou de dentro da mochila) e vem para a
      // mão livre dele — só depois de soltar/guardar o anterior.
      const from = tr.from === "na_bolsa" ? backPos : toLocal(tr.fromX, tr.fromY);
      const dest = tr.to === "carregando" ? heldPos : usingPos;
      const ox = lerp(from.x, dest.x, e);
      const oy = lerp(from.y, dest.y, e) - Math.sin(e * Math.PI) * 9;
      if (tr.to === "carregando") drawHeldObject(ctx, tr.kind, ox, oy, t);
      else drawUsingObject(ctx, tr.kind, ox, oy, t);
      if (p > 0.75) drawSparkles(ctx, dest.x, dest.y, t, 5);
    }
  }

  // Braços só das mãos livres (mão ocupada já tem o braço no objeto).
  // Na reação feliz e no joinha pra baixo triste, uma mão livre levanta o
  // emoji acima da cabeça (mãos ocupadas continuam segurando o que
  // seguram: o emoji flutua na aura dele). Na dança, os braços
  // livres balançam para cima; no choro caem caídos, e no triste o
  // braço que não levanta o joinha também fica caído.
  const occupiedSlots = new Set(handSteady.map((o) => o.carrySlot));
  const raisedSide =
    reactionKind === "feliz" || reactionKind === "triste"
      ? !occupiedSlots.has("mao_direita")
        ? 1
        : !occupiedSlots.has("mao_esquerda")
          ? -1
          : null
      : null;
  for (const slot of ["mao_esquerda", "mao_direita"] as const) {
    if (occupiedSlots.has(slot)) continue;
    const side = slot === "mao_direita" ? 1 : -1;
    let ax = side * 15;
    let ay = desmaiado ? 11 : 5 + Math.sin(t / 500 + side) * 1.2;
    if (reaction && side === raisedSide) {
      ax = side * 14;
      ay = lerp(5, -23, reactionEnv) + Math.sin(reaction.elapsed / 300) * 1.2;
    } else if (reactionKind === "danca" && reaction && !reaction.reduced) {
      ax = side * 17;
      ay = -12 + Math.sin(reaction.elapsed / 190 + side * 1.6) * 6 * reactionEnv;
    } else if (reactionKind === "choro" || reactionKind === "triste") {
      ay = lerp(ay, 11, reactionEnv);
    } else if (poseLareira) {
      // Mãozinhas esticadas na direção da lareira: as duas mãos
      // livres sobem à frente do corpo, alcançando o calor do
      // fogo, com um balancinho de quem está se aquecendo.
      ax = side * 10.5;
      ay = -6.5 + Math.sin(t / 550 + side * 1.3) * 1.4;
    }
    ellipse(ctx, ax, ay, 4.5, 3, "#f3edff");
    ctx.strokeStyle = "rgba(109,70,190,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(ax, ay, 4.5, 3, side * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dormindo coberto: a mantinha cobre a boca e as bochechas, e o
  // "zzzz" branco sai do lado da cabeça. Ao desenrolar, os dois somem
  // juntos conforme a mantinha desce; ao acordar, some na hora.
  let coveredAmount = wrapped ? 1 : 0;
  const blanketTransition = fx.transitions.find(
    (tr) => isBlanketKind(tr.kind) && (tr.to === "usando" || tr.from === "usando"),
  );
  if (blanketTransition) {
    const p = progressOf(blanketTransition, fx.now);
    if (blanketTransition.to === "usando") {
      coveredAmount =
        p < 0.42 ? 0 : clamp01(easeOutBack(clamp01((p - 0.42) / 0.58)));
    } else if (blanketTransition.to === "carregando") {
      coveredAmount = 1 - easeInOut(clamp01(p / 0.5));
    } else if (blanketTransition.to === "no_chao" || blanketTransition.to === "no_armario") {
      coveredAmount = 1 - easeInOut(clamp01(p / 0.38));
    }
  }
  const sleepingCovered =
    !desmaiado && activity === "dormindo" && coveredAmount > 0.72;

  // Bochechas (deslocam para a direção que ele encara ao flutuar)
  const facing = fx.facing ?? 1;
  const faceShift = facing * 1.6;
  if (!sleepingCovered) {
    const bochecha = desmaiado ? "rgba(249,168,212,0.25)" : "rgba(249,168,212,0.9)";
    ellipse(ctx, -10 + faceShift, 4, 3.6, 2.2, bochecha);
    ellipse(ctx, 10 + faceShift, 4, 3.6, 2.2, bochecha);
  }

  const ink = "#2e1065";
  if (desmaiado) {
    // X nos dois olhos e carinha triste: desmaiou e não levanta mais.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    for (const side of [-1, 1] as const) {
      const ex = side * 6.5 + faceShift;
      ctx.beginPath();
      ctx.moveTo(ex - 3, -5.5);
      ctx.lineTo(ex + 3, 0.5);
      ctx.moveTo(ex + 3, -5.5);
      ctx.lineTo(ex - 3, 0.5);
      ctx.stroke();
      // Sobrancelha caída de tristeza.
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(ex - side * 3.4, -8.8);
      ctx.lineTo(ex + side * 2.6, -10.4);
      ctx.stroke();
      ctx.lineWidth = 2.4;
    }
    // Boca virada para baixo, quieta.
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-3.4 + faceShift, 7);
    ctx.quadraticCurveTo(faceShift, 4.2, 3.4 + faceShift, 7);
    ctx.stroke();
  } else if (reaction && reactionKind === "feliz") {
    // Sorriso de quem foi reagido: olhos felizes fechados em arco e
    // boca aberta contente (🤣 ri de olhos apertados).
    const laughing = reaction.emoji === "🤣" && !worried;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1] as const) {
      const ex = side * 6.5 + faceShift;
      ctx.beginPath();
      if (laughing) {
        ctx.moveTo(ex - side * 3, -5);
        ctx.lineTo(ex + side * 2.6, -2.4);
        ctx.lineTo(ex - side * 3, 0.2);
      } else if (worried) {
        // Necessidade abaixo de 30%: sem sorrir, nem reagindo.
        ctx.arc(ex, -4.6, 3.1, 0.18 * Math.PI, 0.82 * Math.PI);
      } else {
        ctx.arc(ex, -0.6, 3.2, 1.12 * Math.PI, 1.88 * Math.PI);
      }
      ctx.stroke();
    }
    if (worried) {
      // Boca virada para baixo: carinha triste, sem sorriso.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-3.2 + faceShift, 6.4);
      ctx.quadraticCurveTo(faceShift, 4, 3.2 + faceShift, 6.4);
      ctx.stroke();
    } else {
      // Boca aberta sorrindo, com língua.
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(faceShift, 2.6, laughing ? 4.4 : 3.6, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ellipse(ctx, faceShift, laughing ? 6 : 5.2, 2, 1.2, "#f472b6");
    }
    // O emoji da reação levantado acima da cabeça, na mão livre
    // (ou flutuando na aura se as duas mãos estiverem ocupadas).
    const pop = Math.max(0.05, easeOutBack(clamp01(reaction.elapsed / 360)));
    const fade = clamp01((reaction.duration - reaction.elapsed) / 420);
    const emojiX = (raisedSide ?? 0) * 13;
    const emojiY = -31 + Math.sin(reaction.elapsed / 280) * 1.6;
    drawSparkles(ctx, emojiX, emojiY + 4, t, 6, "#f9a8d4");
    ctx.save();
    ctx.globalAlpha = Math.min(1, fade + 0.15);
    ctx.translate(emojiX, emojiY);
    ctx.scale(pop, pop);
    ctx.rotate(Math.sin(reaction.elapsed / 340) * 0.1);
    ctx.font = '25px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(reaction.emoji, 0, 0);
    ctx.restore();
  } else if (reaction && (reactionKind === "choro" || reactionKind === "triste")) {
    // Choro e triste compartilham a mesma base: olhos apertados,
    // sobrancelhas caídas e boca virada para baixo. A diferença é
    // que no 😭 as lágrimas escorrem e a boca treme, enquanto no 👎
    // ele só fica triste — sem lágrimas — levantando o joinha pra baixo
    // acima da cabeça, igual ao gesto das reações positivas.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.1;
    for (const side of [-1, 1] as const) {
      const ex = side * 6.5 + faceShift;
      ctx.beginPath();
      ctx.arc(ex, -4.6, 3.1, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      // Sobrancelha levantada no meio, de quem tá segurando o choro.
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(ex - side * 3.4, -8.6);
      ctx.lineTo(ex + side * 2.6, -10.2);
      ctx.stroke();
      ctx.lineWidth = 2.1;
    }
    // Lágrimas caindo em sequência dos dois olhos — só no choro 😭;
    // no triste 👎 não cai lágrima nenhuma.
    for (const side of reactionKind === "choro" ? ([-1, 1] as const) : []) {
      for (let i = 0; i < 3; i++) {
        const phase = ((reaction.elapsed / 760 + i / 3) % 1 + 1) % 1;
        const dx = side * (9.4 + phase * 2.6) + faceShift;
        const dy = 0.5 + phase * 15;
        ctx.save();
        ctx.globalAlpha = (1 - phase) * reactionEnv + 0.08;
        ellipse(ctx, dx, dy, 1.7, 2.4, "#38bdf8");
        poly(ctx, [[dx - 1.5, dy - 0.8], [dx + 1.5, dy - 0.8], [dx, dy - 4.2]], "#38bdf8");
        rect(ctx, dx - 0.7, dy - 0.6, 1.1, 1.4, "#e0f2fe");
        ctx.restore();
      }
    }
    // Boca virada para baixo: tremendo no choro, quieta e triste
    // no joinha pra baixo.
    const wobble =
      reactionKind === "choro" && !reaction.reduced
        ? Math.sin(reaction.elapsed / 55) * 0.7
        : 0;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-3.2 + faceShift, 6.4 + wobble);
    ctx.quadraticCurveTo(faceShift, 4 + wobble, 3.2 + faceShift, 6.4 - wobble);
    ctx.stroke();
    if (reactionKind === "triste") {
      // O 👎 levantado acima da cabeça, na mão livre (ou
      // flutuando na aura se as duas mãos estiverem ocupadas), com o
      // mesmo gesto das reações positivas — só o balanço é mais
      // lento e murcho, combinando com a tristeza.
      const pop = Math.max(0.05, easeOutBack(clamp01(reaction.elapsed / 360)));
      const fade = clamp01((reaction.duration - reaction.elapsed) / 420);
      const emojiX = (raisedSide ?? 0) * 13;
      const emojiY =
        -31 + (reaction.reduced ? 0 : Math.sin(reaction.elapsed / 460) * 1.2);
      ctx.save();
      ctx.globalAlpha = Math.min(1, fade + 0.15);
      ctx.translate(emojiX, emojiY);
      ctx.scale(pop, pop);
      ctx.rotate(reaction.reduced ? 0 : Math.sin(reaction.elapsed / 520) * 0.06);
      ctx.font = '25px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(reaction.emoji, 0, 0);
      ctx.restore();
    }
  } else if (reaction && reactionKind === "danca") {
    // Dança de óculos escuros tipo 😎: o óculos desce para o rosto
    // no começo, brilha durante a dança e sobe saindo no final — aí ele
    // desequipa e volta ao normal.
    const equip =
      reactionP < 0.12
        ? easeOutBack(clamp01(reactionP / 0.12))
        : reactionP > 0.84
          ? 1 - easeInOut(clamp01((reactionP - 0.84) / 0.16))
          : 1;
    const glassesY = lerp(-17, 0, clamp01(equip)) - 4.6;
    ctx.save();
    ctx.globalAlpha = clamp01(equip + 0.1);
    ctx.translate(faceShift, glassesY);
    ctx.rotate(reaction.reduced ? 0 : Math.sin(reaction.elapsed / 260) * 0.06);
    // Hastes para os lados da cabeça.
    rect(ctx, -17, -1.6, 4.6, 2.2, "#1e1038");
    rect(ctx, 12.4, -1.6, 4.6, 2.2, "#1e1038");
    // Lentes escuras arredondadas com ponte.
    for (const side of [-1, 1] as const) {
      const lx = side < 0 ? -13 : 1.4;
      ctx.fillStyle = "#1e1038";
      ctx.beginPath();
      ctx.moveTo(lx, -3.6);
      ctx.lineTo(lx + 11.6, -3.6);
      ctx.lineTo(lx + 10.4, 3.4);
      ctx.quadraticCurveTo(lx + 5.8, 5.4, lx + 1.2, 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(196,181,253,0.75)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // Brilho diagonal deslizando na lente.
      const shine = ((reaction.elapsed / 900 + (side < 0 ? 0 : 0.35)) % 1) * 13 - 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(lx + 0.6, -3.2, 10.4, 7.6);
      ctx.clip();
      poly(
        ctx,
        [
          [lx + shine, 4.4],
          [lx + shine + 3.4, -3.6],
          [lx + shine + 5.6, -3.6],
          [lx + shine + 2.2, 4.4],
        ],
        "rgba(165,243,252,0.55)",
      );
      ctx.restore();
    }
    rect(ctx, -1.8, -3.2, 3.6, 2, "#1e1038");
    ctx.restore();
    // Sorrisão confiante de quem tá dançando.
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(faceShift, 3.4, 3.8, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    rect(ctx, faceShift - 3, 3.6, 6, 1.7, "#ffffff");
    // Notas da dança.
    ctx.font = '17px "VT323", "Nunito", "Segoe UI Symbol", monospace';
    const notes = ["♪", "♫", "♪"];
    notes.forEach((note, i) => {
      const rise = ((reaction.elapsed / 620 + i / 3) % 1) * 15;
      ctx.save();
      ctx.globalAlpha = reactionEnv * (1 - rise / 18);
      ctx.fillStyle = i === 1 ? "#f472b6" : "#5eead4";
      ctx.fillText(note, (i - 1) * 17 + Math.sin(reaction.elapsed / 300 + i) * 2, -13 - rise);
      ctx.restore();
    });
  } else if (transcendeP > 0 || afundaP > 0) {
    // Em paz: olhos fechados em arco de alegria e sorriso sereno
    // de quem lembrou de tudo e agradeceu antes de descansar.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.arc(side * 6.5 + faceShift, -0.6, 3.2, 1.12 * Math.PI, 1.88 * Math.PI);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(faceShift, 2.2, 3.4, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  } else if (activity === "dormindo") {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-6.5 + faceShift, -2, 3, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6.5 + faceShift, -2, 3, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // Coberto, a boca fica debaixo da mantinha.
    if (!sleepingCovered) ellipse(ctx, 0, 4, 1.8, 1.4, ink);
  } else if (poseLareira) {
    // Conforto na lareira (Rafa, 25/12/2026): olhos FECHADOS em
    // arco de contentamento e um sorriso tranquilo, de quem está
    // se aquecendo. A pose MANDA no rosto mesmo com a barrinha
    // baixa (correção da Rafa, 26/12/2026 — "conforto não
    // funciona direito"): é justamente quando o Conforto está
    // baixo que ele é mandado para a lareira, e a regra antiga
    // (!worried) bloqueava os olhos fechados e o sorriso bem
    // nessa hora, sobrando só o rosto triste padrão.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.arc(side * 6.5 + faceShift, -0.6, 3.2, 1.12 * Math.PI, 1.88 * Math.PI);
      ctx.stroke();
    }
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(faceShift, 2.4, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    const blink = Math.floor(t / 3400) % 2 === 0 && t % 3400 > 3250;
    for (const ex of [-6.5 + faceShift, 6.5 + faceShift]) {
      if (blink) {
        rect(ctx, ex - 3, -3, 6, 1.6, ink);
      } else {
        ellipse(ctx, ex, -2.5, 3.8, worried ? 4.8 : 4.4, ink);
        ellipse(ctx, ex - 1, -4.2, 1.3, 1.6, "#ffffff");
        rect(ctx, ex + 1, -0.5, 1.4, 1.4, "#67e8f9");
      }
    }
    if (worried || activity === "pensando") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-10, -9);
      ctx.lineTo(-3.5, -7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(10, -9);
      ctx.lineTo(3.5, -7);
      ctx.stroke();
    }
    if (activity === "comendo") {
      ellipse(ctx, 0, 4.5, 2.6, 2.2, ink);
      ellipse(ctx, 0, 5.6, 1.6, 1, "#f472b6");
      ellipse(ctx, 17, 1, 5, 5, "rgba(232,121,249,0.35)");
      ellipse(ctx, 17, 1, 3.2, 3.2, "#c026d3");
      rect(ctx, 15.8, -0.4, 1.6, 1.6, "#f0abfc");
      rect(ctx, 17, -3.4, 1.6, 1.6, "#4ade80");
    } else if (worried) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-3, 6);
      ctx.quadraticCurveTo(0, 4.2, 3, 6);
      ctx.stroke();
      ellipse(ctx, -15, -11 + Math.sin(t / 400) * 1, 1.8, 2.6, "#38bdf8");
    } else {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(0, 2.8, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  if (sleepingCovered && !reaction) {
    // "zzzz" branco saindo do lado da cabeça: cada letra surge,
    // sobe flutuando e some em sequência, crescendo um pouco.
    const side = facing >= 0 ? 1 : -1;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 4; i++) {
      const phase = (((t / 3000 - i * 0.14) % 1) + 1) % 1;
      if (phase > 0.72) continue;
      const local = phase / 0.72;
      const alpha = Math.pow(Math.sin(Math.PI * local), 0.8);
      const size = 10 + i * 2.4 + local * 2;
      const zx = side * (19 + i * 7 + local * 3);
      const zy = -9 - i * 6 - local * 8;
      ctx.globalAlpha = alpha;
      ctx.font = `${size + 3}px "VT323", "Nunito", monospace`;
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = "rgba(46,16,101,0.55)";
      ctx.strokeText("z", zx, zy);
      ctx.fillStyle = "#ffffff";
      ctx.fillText("z", zx, zy);
    }
    ctx.restore();
  }
  if (!desmaiado && activity === "banho") {
    for (let i = 0; i < 8; i++) {
      const bx = -16 + ((i * 6 + Math.floor(t / 220)) % 34);
      const by = 13 - ((i * 4 + Math.floor(t / 170)) % 20);
      ellipse(ctx, bx, by, 2, 2, i % 2 ? "rgba(125,211,252,0.95)" : "rgba(240,171,252,0.9)");
      rect(ctx, bx - 0.7, by - 0.7, 1.2, 1.2, "#ffffff");
    }
  }
  if (!desmaiado && activity === "lazer" && poseLareira) {
    // Faíscas mornas subindo ao redor dele na lareira, no lugar
    // das notinhas de brincadeira.
    for (let i = 0; i < 6; i++) {
      const phase = ((t / 1500 + i / 6) % 1 + 1) % 1;
      const ex = -13 + i * 5.2 + Math.sin(t / 700 + i * 2.1) * 2.2;
      const ey = 8 - phase * 26;
      ctx.save();
      ctx.globalAlpha = (1 - phase) * 0.9;
      ellipse(ctx, ex, ey, 1.5, 1.9, i % 2 ? "#fb923c" : "#fbbf24");
      ctx.restore();
    }
  }
  if (!desmaiado && activity === "lazer" && !poseLareira) {
    const notes = ["♪", "♫", "✦"];
    ctx.font = "16px \"VT323\", \"Nunito\", \"Segoe UI Symbol\", monospace";
    notes.forEach((n, i) => {
      ctx.fillStyle = i === 2 ? "#db2777" : "#0d9488";
      const rise = (Math.floor(t / 240) + i * 5) % 16;
      ctx.fillText(n, 18 + i * 7, 4 - rise);
    });
  }
  if (!desmaiado && activity === "pensando" && !reaction) {
    ctx.font = "22px \"VT323\", \"Nunito\", monospace";
    ctx.fillStyle = "#d97706";
    ctx.fillText("?", 17, -11 + (Math.floor(t / 500) % 2) * 1.5);
  }
  ctx.restore();
}

// Vaga-lumes, esporos e névoa em camadas por cima da cena
// (identidade do mundinho): partículas em duas profundidades e faixas
// de névoa deslizando em ritmos diferentes.
function firefliesAndFog(ctx: Ctx2D, hour: number, t: number, comVagalumes = true) {
  const night = nightnessOf(hour);
  // Névoa baixa atrás dos vaga-lumes.
  for (let i = 0; i < 4; i++) {
    const fx = ((t / (170 + i * 45) + i * 131) % (W + 220)) - 110;
    const fy = 58 + i * 38;
    ellipse(ctx, fx, fy, 62, 7.5, `rgba(237,233,254,${0.05 + night * 0.05})`);
    ellipse(ctx, fx + 34, fy + 4, 42, 5.5, `rgba(196,181,253,${0.045 + night * 0.045})`);
  }
  // Os vaga-lumes moram na Floresta agora (Rafa, 23/12/2026): na Praça
  // fica só a névoa — menos no final, descansando em paz, quando eles
  // voltam para a praça ficar estável só com eles.
  for (let i = 0; comVagalumes && i < 22; i++) {
    const front = i % 3 === 0;
    const fx = 16 + ((i * 61) % 288) + Math.sin(t / (front ? 720 : 980) + i * 1.9) * (front ? 8 : 5.5);
    const fy = 40 + ((i * 37) % 142) + Math.cos(t / 720 + i * 2.3) * 4.5;
    const tw = Math.sin(t / 500 + i * 2.7);
    const a = (0.3 + (tw + 1) * 0.35) * (0.3 + night * 0.7);
    if (front) ellipse(ctx, fx, fy, 5.4, 5.4, `rgba(253,224,71,${a * 0.3})`);
    ellipse(ctx, fx, fy, front ? 3.6 : 2.8, front ? 3.6 : 2.8, `rgba(253,224,71,${a * 0.34})`);
    rect(ctx, fx - 1.1, fy - 1.1, front ? 2.5 : 2, front ? 2.5 : 2, `rgba(253,224,71,${a})`);
    if (i % 5 === 0) rect(ctx, fx + 5, fy - 4, 1.6, 1.6, `rgba(94,234,212,${a * 0.8})`);
  }
  // Névoa da frente, mais baixa e lenta.
  for (let i = 0; i < 3; i++) {
    const fx = ((t / 125 + i * 149) % (W + 200)) - 100;
    ellipse(ctx, fx, 166 + i * 12, 58, 6.5, `rgba(237,233,254,${0.09 + night * 0.08})`);
    ellipse(ctx, fx - 38, 170 + i * 12, 38, 5, `rgba(196,181,253,${0.07 + night * 0.06})`);
  }
}

// ---------------------------------------------------------------------------
// Praça do Cemitério em top-down oblíquo de RPG 2D (base absoluta do projeto):
// o chão é um MAPA de terra/grama roxa texturizada ocupando a cena inteira
// — sem horizonte, sem céu, sem faixa inclinada de vista lateral e sem
// grade de tiles marcada. Cerca de ferro no PERÍMETRO do mapa (norte,
// oeste, leste atrás; sul na frente, com portão), caminhos de pedras
// irregulares, covinhas em planta com monte de terra e a lápide em pé
// na cabeceira, rochas e troncos caídos sólidos, mausoléu com o TELHADO
// visto de cima e só
// uma faixa de parede na borda sul, Cruzeiro de almas em pé no centro
// do mapa sobre degraus de pedra, árvores com copa e tronco ancorados pela base. Fantasminha e objetos
// são sprites verticais em pé sobre o mapa; profundidade pela ordenação do
// Y da base (sul desenha por cima do norte), escala constante.
// Sem areia, sem praia, sem faixa de água: só ele e o Praça do Cemitério
// vibrante, com névoa, vaga-lumes e poças de luz espectral.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Familiares incorporados ao cenário (NPCs): cada um só entra em cena no
// dia da primeira aparição — antes disso não existe no cenário — e depois
// fica para sempre no lugar dele: Fogo, o gato preto idoso dormindo nos
// degraus do Cruzeiro; Alma, a coruja preta pousada na cruz; A Dama, só
// a sombra encostada na árvore; e os outros quietos. No dia da conversa
// (aguardando), têm vida (respiração, piscada, balanço, brilho de "quer
// conversar"); nos outros dias descansam no lugar — Fogo dormindo, Alma
// pousada serena, a sombra quieta — sem nova interação até o dia deles.
// ---------------------------------------------------------------------------
function npcNameTag(ctx: Ctx2D, x: number, y: number, nome: string, aguardando: boolean, t: number) {
  ctx.save();
  // Balão de nome um pouco menor e fonte 1px menor (Rafa, 24/12/2026).
  ctx.font = "7px VT323, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(nome).width + 7;
  ctx.fillStyle = "rgba(18,10,38,0.78)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 4.5, w, 9, 4.5);
  ctx.fill();
  ctx.strokeStyle = aguardando ? "rgba(46,230,107,0.85)" : "rgba(124,92,246,0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = aguardando ? "#bbf7d0" : "#c4b5fd";
  ctx.fillText(nome, x, y + 0.5);
  if (aguardando) {
    // Ponto verde pulsante: tem conversa esperando por ele.
    const pulse = 0.65 + 0.35 * Math.sin(t / 320);
    ellipse(ctx, x + w / 2 + 3, y - 3, 2.2, 2.2, `rgba(46,230,107,${pulse})`);
    rect(ctx, x + w / 2 + 2.3, y - 3.7, 1.3, 1.3, "#ecfdf5");
  }
  ctx.restore();
}

// REGRA DE SPRITE (Rafa, 23/12/2026): todo NPC/elemento de formato
// humano é SÓ UMA SOMBRA, como A Dama — silhueta escura translúcida
// (rgba(16,8,36,0.88) / rgba(30,16,64,0.82)), sem corpo, sem roupa
// colorida, sem acessório colorido; no máximo olhos/linhas de rosto
// discretos brilhando na sombra e névoa roxa na base. Vale para o
// Feiticeiro, o Mestre, a Senhora, a Criança, Seu Quitério, a Navy, a
// Lua, o Sol, a Farrapa, o Seu Brasa e para todo NPC humano que for
// criado daqui pra frente: nasce sombra.
function drawNpc(ctx: Ctx2D, npc: NpcView, t: number, fx: SceneFx = EMPTY_FX) {
  const aguardando = npc.status === "aguardando";
  const { x, y } = npc;

  if (npc.key === "fogo") {
    // Gato preto idoso enrolado dormindo nos degraus do Cruzeiro: corpo
    // redondo respirando devagar, rabo enrolado, orelhas, focinho
    // grisalho. Aguardando, abre um olho âmbar; travado, só o "zzz".
    const breath = aguardando ? Math.sin(t / 900) * 0.7 : Math.sin(t / 1400) * 0.45;
    groundShadow(ctx, x, y + 2, 13, 0.22);
    ellipse(ctx, x, y - 3 + breath * 0.3, 12.5, 7.6 + breath * 0.4, "#17102a");
    ellipse(ctx, x - 2, y - 5.5 + breath * 0.3, 9.5, 5.6, "#241a3d");
    ellipse(ctx, x - 5, y - 7.5, 5.5, 3, "rgba(139,92,246,0.35)");
    // Rabo enrolado ao redor do corpo, ponta balançando de leve.
    ctx.strokeStyle = "#17102a";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(x + 1, y - 2.5, 11.5, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
    ctx.strokeStyle = "#3b2d5e";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + 1, y - 3.2, 11.5, Math.PI * 0.2, Math.PI * 0.9);
    ctx.stroke();
    // Cabeça encostada nas patas, orelhas com pelo grisalho.
    const hx = x - 9.5;
    const hy = y - 6.5 + breath * 0.25;
    poly(ctx, [[hx - 4.6, hy - 3.4], [hx - 5.4, hy - 9], [hx - 0.6, hy - 5.6]], "#17102a");
    poly(ctx, [[hx + 1.2, hy - 5.8], [hx + 4.4, hy - 9.4], [hx + 5.2, hy - 3.6]], "#17102a");
    poly(ctx, [[hx - 4.2, hy - 4.6], [hx - 4.7, hy - 7.6], [hx - 1.8, hy - 5.4]], "#6b5a8f");
    poly(ctx, [[hx + 2.2, hy - 5.8], [hx + 4, hy - 7.9], [hx + 4.5, hy - 4.8]], "#6b5a8f");
    ellipse(ctx, hx, hy, 6.4, 5.6, "#1e1436");
    ellipse(ctx, hx - 1.6, hy - 2, 4, 2.6, "rgba(139,92,246,0.3)");
    // Focinho grisalho de gato velho e nariz rosa.
    ellipse(ctx, hx + 1.8, hy + 2.6, 3.4, 2.2, "#8d7fb3");
    ellipse(ctx, hx + 3.4, hy + 1.6, 1.15, 0.9, "#f472b6");
    ctx.strokeStyle = "rgba(237,233,254,0.75)";
    ctx.lineWidth = 0.8;
    for (const wy of [0.6, 1.8]) {
      ctx.beginPath();
      ctx.moveTo(hx + 3.6, hy + wy);
      ctx.lineTo(hx + 8.6, hy + wy - 0.7);
      ctx.stroke();
    }
    if (aguardando) {
      // Um olho âmbar aberto, sábio e acolhedor; o outro continua fechado.
      ellipse(ctx, hx - 1.4, hy - 0.6, 1.7, 2, "#fbbf24");
      ellipse(ctx, hx - 1.4, hy - 0.6, 0.65, 1.5, "#17102a");
      rect(ctx, hx - 2, hy - 1.6, 1, 1, "#ffffff");
      ctx.strokeStyle = "#0d0820";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(hx + 3.2, hy - 0.6, 1.7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    } else {
      // Já conversou hoje: dormindo, olhos fechados e "zzz" subindo.
      ctx.strokeStyle = "#0d0820";
      ctx.lineWidth = 1.1;
      for (const ex of [hx - 1.6, hx + 3.2]) {
        ctx.beginPath();
        ctx.arc(ex, hy - 0.8, 1.7, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.save();
      ctx.font = "9px VT323, monospace";
      ctx.fillStyle = "rgba(237,233,254,0.9)";
      const rise = ((t / 1600) % 1) * 7;
      ctx.globalAlpha = 1 - rise / 9;
      ctx.fillText("z", hx + 7, hy - 7 - rise);
      ctx.font = "12px VT323, monospace";
      ctx.fillText("z", hx + 11, hy - 12 - rise);
      ctx.restore();
    }
    // Patas da frente esticadas, com dedos.
    ellipse(ctx, hx + 5.5, y + 0.6, 4.6, 2, "#241a3d");
    ellipse(ctx, hx + 10.5, y + 1.2, 4.2, 1.8, "#1e1436");
    npcNameTag(ctx, x, y - 21, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "maria") {
    // Coruja preta pousada na cruz do Cruzeiro, na mesma paleta escura
    // dos outros familiares: corpo redondo, barriga cinza-lilás,
    // asas dobradas, olhões calorosos. Aguardando, pisca e inclina a
    // cabeça; travada, imóvel olhando o cemitério.
    const sway = aguardando ? Math.sin(t / 1100) * 0.8 : 0;
    const blink = Math.sin(t / 1900) > 0.96;
    // Um pouco menor (Rafa, 24/12/2026): a coruja inteira encolhe
    // em volta da base dela na cruz.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.88, 0.88);
    ctx.translate(-x, -y);
    groundShadow(ctx, x, y + 1.5, 8, 0.18);
    // Rabo e pés agarrando a cruz.
    poly(ctx, [[x - 4, y - 6], [x + 4, y - 6], [x + 2.6, y + 1], [x - 2.6, y + 1]], "#17102a");
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    for (const fx of [x - 3.4, x + 3.4]) {
      for (const toe of [-2, 0, 2]) {
        ctx.beginPath();
        ctx.moveTo(fx, y - 2.4);
        ctx.lineTo(fx + toe, y + 0.6);
        ctx.stroke();
      }
    }
    // Corpo preto em camadas, barriga cinza-lilás com pintas.
    ellipse(ctx, x + sway * 0.4, y - 11, 8.6, 10.5, "#17102a");
    ellipse(ctx, x + sway * 0.4 - 1.6, y - 13, 6.4, 8.4, "#241a3d");
    ellipse(ctx, x + sway * 0.4 - 2.4, y - 15, 4.2, 3, "rgba(139,92,246,0.35)");
    ellipse(ctx, x + sway * 0.4, y - 8, 5.2, 7, "#8d7fb3");
    for (let i = 0; i < 7; i++) {
      ellipse(ctx, x - 3 + (i % 3) * 3 + sway * 0.4, y - 12 + Math.floor(i / 3) * 4, 1.1, 1.5, "rgba(36,26,61,0.55)");
    }
    // Asas dobradas dos lados, com penas.
    for (const side of [-1, 1]) {
      poly(ctx, [
        [x + side * 6.4 + sway * 0.4, y - 17],
        [x + side * 10 + sway * 0.4, y - 10],
        [x + side * 7.4 + sway * 0.4, y - 3.4],
        [x + side * 4.6 + sway * 0.4, y - 8],
      ], "#120a26");
      ctx.strokeStyle = "rgba(196,181,253,0.45)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x + side * (6 + i) + sway * 0.4, y - 14 + i * 3);
        ctx.lineTo(x + side * (8.4 - i * 0.6) + sway * 0.4, y - 9 + i * 3);
        ctx.stroke();
      }
    }
    // Cabeça preta com discos faciais claros e tufos.
    const hx = x + sway;
    const hy = y - 21.5;
    poly(ctx, [[hx - 6.4, hy - 3], [hx - 8, hy - 8.6], [hx - 2.6, hy - 5.4]], "#17102a");
    poly(ctx, [[hx + 6.4, hy - 3], [hx + 8, hy - 8.6], [hx + 2.6, hy - 5.4]], "#17102a");
    ellipse(ctx, hx, hy, 8, 7, "#1e1436");
    ellipse(ctx, hx - 1.8, hy - 2.6, 4.6, 2.8, "rgba(139,92,246,0.3)");
    ellipse(ctx, hx - 3.1, hy - 0.4, 3.7, 3.9, "#ede9fe");
    ellipse(ctx, hx + 3.1, hy - 0.4, 3.7, 3.9, "#ede9fe");
    if (blink) {
      // Piscada serena (aguardando ou já conversou hoje).
      ctx.strokeStyle = "#0d0820";
      ctx.lineWidth = 1.5;
      for (const ex of [hx - 3.1, hx + 3.1]) {
        ctx.beginPath();
        ctx.arc(ex, hy - 1.2, 2.2, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    } else {
      for (const ex of [hx - 3.1, hx + 3.1]) {
        ellipse(ctx, ex, hy - 0.4, 2.5, 2.7, "#f59e0b");
        ellipse(ctx, ex, hy - 0.4, 1.45, 1.7, "#17102a");
        rect(ctx, ex - 1.1, hy - 1.7, 1.3, 1.3, "#ffffff");
      }
    }
    // Bico e bochechas rosadas de abraço quente.
    poly(ctx, [[hx - 1.7, hy + 2.2], [hx + 1.7, hy + 2.2], [hx, hy + 4.6]], "#d97706");
    ellipse(ctx, hx - 5.6, hy + 2.8, 1.9, 1.3, "rgba(244,114,182,0.55)");
    ellipse(ctx, hx + 5.6, hy + 2.8, 1.9, 1.3, "rgba(244,114,182,0.55)");
    ctx.restore();
    npcNameTag(ctx, x, y - 32, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "dama") {
    // A Dama: só a sombra de uma mulher encostada na árvore — silhueta
    // escura translúcida, vestido longo, cabelo comprido, braços cruzados.
    // Ela causa medo e impõe respeito (Rafa, 23/12/2026): maior e mais
    // escura que as outras sombras, quase imóvel — a imobilidade dela é
    // o que assusta. O rosto é NEUTRO (Rafa, 23/12/2026): sem
    // sobrancelhas bravas, só os olhos suaves brilhando na sombra.
    // Chapéu preto de aba larga com rosas pretas na faixa e véu
    // translúcido caindo dos lados, como na referência que ela mandou.
    // Aguardando, os olhos brilham mais; travada, parada e muda.
    const sway = aguardando ? Math.sin(t / 2400) * 0.45 : 0;
    ellipse(ctx, x + 3, y + 2, 14, 3.8, "rgba(6,3,18,0.68)");
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    ctx.scale(1.05, 1.08); // imponente, mas um pouco menor (Rafa, 24/12/2026)
    ctx.rotate(0.05 + sway * 0.006); // encostada, inclinada na árvore
    const shadow = "rgba(10,5,28,0.94)";
    const shadowSoft = "rgba(22,12,52,0.9)";
    // Véu de trás e dos lados: tule translúcido caindo da aba do
    // chapéu até abaixo dos ombros, atrás do cabelo e do vestido.
    poly(ctx, [
      [-9.4, -45.4], [9.4, -45.4], [8.2, -18], [5.4, -13.6], [2.2, -17.6],
      [-0.8, -13.8], [-3.4, -17.4], [-6.2, -14.2], [-8.6, -19],
    ], "rgba(16,9,36,0.4)");
    poly(ctx, [[-9.4, -45.4], [-5, -45.8], [-5.8, -19], [-8.8, -16.4]], "rgba(24,15,54,0.34)");
    poly(ctx, [[9.4, -45.4], [5, -45.8], [5.8, -19], [8.8, -16.4]], "rgba(24,15,54,0.34)");
    ctx.strokeStyle = "rgba(150,130,220,0.16)";
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-7.6, -44.6); ctx.lineTo(-7.2, -18.5);
    ctx.moveTo(7.6, -44.6); ctx.lineTo(7.2, -18.5);
    ctx.moveTo(-8.8, -44.2); ctx.lineTo(-8.4, -20);
    ctx.moveTo(8.8, -44.2); ctx.lineTo(8.4, -20);
    ctx.stroke();
    // Vestido longo até o chão, barra ondulando como névoa.
    poly(ctx, [
      [-3.4, -26], [3.4, -26], [6.8, -2], [4.6, 0.6], [1.8, -1.4],
      [-0.6, 0.8], [-3.2, -1.2], [-6.4, 0.4],
    ], shadow);
    poly(ctx, [[-3.4, -26], [0, -26], [1.2, -2], [-1.4, 0.4], [-5.6, 0.2]], shadowSoft);
    // Tronco e braços cruzados (postura arisca).
    poly(ctx, [[-3.6, -34], [3.6, -34], [3.4, -25], [-3.4, -25]], shadow);
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4.6, -32.5);
    ctx.lineTo(3.8, -27.5);
    ctx.moveTo(4.6, -32.5);
    ctx.lineTo(-3.8, -27.5);
    ctx.stroke();
    // Cabelo comprido caindo dos lados e cabeça sem rosto.
    poly(ctx, [[-4.8, -44], [4.8, -44], [6.2, -27], [3.4, -29], [3.8, -40], [-3.8, -40], [-3.4, -29], [-6.2, -27]], shadow);
    ellipse(ctx, 0, -40.5, 4.4, 5.2, shadowSoft);
    {
      // Rosto neutro (Rafa, 23/12/2026): dois olhos redondinhos e
      // suaves brilhando na sombra, sem sobrancelha nenhuma — nada de
      // cara de brava. O respeito dela vem da presença, do tamanho e
      // da imobilidade, não da expressão.
      const glow = aguardando ? 0.7 + 0.25 * Math.sin(t / 700) : 0.4;
      ellipse(ctx, -1.7, -40.6, 0.95, 1.15, `rgba(196,181,253,${glow})`);
      ellipse(ctx, 1.7, -40.6, 0.95, 1.15, `rgba(196,181,253,${glow})`);
    }
    // Chapéu preto de aba larga (referência da Rafa, 23/12/2026):
    // copa reta, faixa com rosas pretas e a aba cobrindo a testa.
    poly(ctx, [[-5.4, -46.2], [5.4, -46.2], [4.5, -52.4], [-4.5, -52.4]], "rgba(7,4,20,0.97)");
    ellipse(ctx, 0, -52.4, 4.5, 1.15, "rgba(7,4,20,0.97)");
    ellipse(ctx, 0, -46.1, 10.1, 2.3, "rgba(7,4,20,0.97)");
    ellipse(ctx, 0, -46.9, 10.1, 2.1, "rgba(26,16,56,0.55)");
    // Faixa do chapéu com três rosas pretas na frente.
    poly(ctx, [[-5.35, -46.4], [5.35, -46.4], [5.1, -48.1], [-5.1, -48.1]], "rgba(20,11,44,0.95)");
    for (const rx of [-3.3, 0, 3.3]) {
      ellipse(ctx, rx, -47.3, 1.55, 1.3, "rgba(4,2,12,0.98)");
      ctx.strokeStyle = "rgba(112,88,190,0.75)";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(rx, -47.3, 0.95, 0.5, 4.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, -47.3, 0.45, 2.2, 6.1);
      ctx.stroke();
      ellipse(ctx, rx - 1.7, -46.9, 0.8, 0.5, "rgba(4,2,12,0.9)");
      ellipse(ctx, rx + 1.7, -46.9, 0.8, 0.5, "rgba(4,2,12,0.9)");
    }
    // Fio de véu da frente: uma mecha translúcida fina caindo da aba
    // pelo lado direito do rosto, como na referência.
    poly(ctx, [[2.9, -46], [4.1, -46.1], [3.6, -31], [2.7, -31.5]], "rgba(20,12,46,0.3)");
    // Névoa roxa subindo pela barra do vestido.
    for (let i = 0; i < 4; i++) {
      const rise = aguardando ? ((t / 2200 + i / 4) % 1) * 9 : i * 2.2;
      ellipse(ctx, -4 + i * 2.7, -1 - rise, 3.2, 1.7, `rgba(124,92,246,${0.22 - rise * 0.016})`);
    }
    ctx.restore();
    npcNameTag(ctx, x, y - 61, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "pedra") {
    // Seu Pedro Preto (Rafa, 23/12/2026): sprite preta, mantendo o
    // jeito atual — estátua antiga rachada sobre pedestal, musgo nos
    // ombros, mesmo desenho de sempre, só que preta. Aguardando, os
    // olhos brilham abertos; travada, fechados.
    groundShadow(ctx, x, y + 2, 11, 0.22);
    rect(ctx, x - 8, y - 7, 16, 8, "#17102a");
    rect(ctx, x - 8, y - 7, 16, 2, "#2e2150");
    stoneTexture(ctx, x - 8, y - 7, 16, 8, 733, 12);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x - 8, y - 7, 16, 8);
    poly(ctx, [[x - 5.4, y - 7], [x - 4.2, y - 24], [x + 4.2, y - 24], [x + 5.4, y - 7]], "#1e1436");
    poly(ctx, [[x - 5.4, y - 7], [x - 4.2, y - 24], [x, y - 24], [x, y - 7]], "#2a1c4d");
    crackLine(ctx, x - 3.6, y - 16, 7, 741, "rgba(139,92,246,0.4)");
    ellipse(ctx, x - 4.4, y - 23.4, 3.4, 2, "rgba(20,184,166,0.5)");
    ellipse(ctx, x + 4.6, y - 12, 2.6, 1.8, "rgba(20,184,166,0.4)");
    ellipse(ctx, x, y - 29, 5.2, 6, "#241a3d");
    ellipse(ctx, x - 1.6, y - 31.4, 3.2, 2.6, "rgba(139,92,246,0.35)");
    if (aguardando) {
      const glow = 0.75 + 0.25 * Math.sin(t / 650);
      ellipse(ctx, x - 1.9, y - 29.6, 1.25, 1.55, `rgba(94,234,212,${glow})`);
      ellipse(ctx, x + 1.9, y - 29.6, 1.25, 1.55, `rgba(94,234,212,${glow})`);
    } else {
      ctx.strokeStyle = "rgba(196,181,253,0.55)";
      ctx.lineWidth = 1.2;
      for (const ex of [x - 1.9, x + 1.9]) {
        ctx.beginPath();
        ctx.arc(ex, y - 30.4, 1.6, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    }
    npcNameTag(ctx, x, y - 41, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "mestre") {
    // O Mestre: só a sombra de um homem de chapéu, sentado na poltrona
    // preta da sala. Acolhedor e sombrio ao mesmo tempo — olhos e um
    // sorriso discretos na sombra, pernas cruzadas, mão no queixo.
    // Aguardando, balança de leve e solta uma risada visual.
    const sway = aguardando ? Math.sin(t / 1300) * 0.9 : Math.sin(t / 2600) * 0.35;
    // Silhueta padronizada pelo estilo da Dama (pedido da Rafa).
    const shadow = "rgba(16,8,36,0.88)";
    const shadowSoft = "rgba(30,16,64,0.82)";
    groundShadow(ctx, x, y + 17, 17, 0.3);
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    ctx.rotate(sway * 0.006);
    // Pernas cruzadas de quem está muito à vontade.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 5.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.lineTo(10, 13);
    ctx.moveTo(7, 6);
    ctx.lineTo(-9, 14);
    ctx.stroke();
    ellipse(ctx, 11.5, 13.6, 3.6, 2, shadowSoft);
    ellipse(ctx, -10.5, 14.6, 3.6, 2, shadowSoft);
    // Tronco reclinado na poltrona, casaco escuro.
    poly(ctx, [[-8.5, 8], [-7, -13], [7, -13], [8.5, 8], [4, 10.5], [-4, 10.5]], shadow);
    poly(ctx, [[-7, -13], [0, -13], [0.8, 9], [-4, 10.5], [-8.5, 8]], shadowSoft);
    // Braços: um no braço da poltrona, outro com a mão no queixo.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(-12.5, 1);
    ctx.lineTo(-11, 7);
    ctx.moveTo(7, -10);
    ctx.lineTo(11.5, -2);
    ctx.lineTo(4.6, -16.5);
    ctx.stroke();
    ellipse(ctx, -11, 7.6, 2.6, 2.2, shadowSoft);
    ellipse(ctx, 4.2, -17, 2.5, 2.1, shadowSoft);
    // Cabeça sem rosto, só sombra — e o chapéu bem legível.
    ellipse(ctx, 0, -19.5, 6.2, 7, shadowSoft);
    ellipse(ctx, -1.8, -22, 3.6, 4.2, "rgba(76,52,143,0.55)");
    // Aba larga e copa do chapéu, tudo sombra.
    ellipse(ctx, 0, -25.2, 12.5, 3.4, shadow);
    poly(ctx, [[-6.4, -25.4], [-5.2, -34.5], [5.2, -34.5], [6.4, -25.4]], shadow);
    poly(ctx, [[-5.9, -28.6], [5.9, -28.6], [6.2, -25.6], [-6.2, -25.6]], shadowSoft);
    ellipse(ctx, 0, -34.5, 5.2, 1.7, shadowSoft);
    // Olhos e sorriso na sombra: querido, mas não só do bem.
    const glow = aguardando ? 0.75 + 0.25 * Math.sin(t / 620) : 0.45;
    ellipse(ctx, -2.3, -20.4, 1.15, 1.5, `rgba(196,181,253,${glow})`);
    ellipse(ctx, 2.3, -20.4, 1.15, 1.5, `rgba(196,181,253,${glow})`);
    ctx.strokeStyle = `rgba(237,233,254,${0.35 + glow * 0.4})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0.6, -16.8, 3.1, Math.PI * 0.18, Math.PI * 0.72);
    ctx.stroke();
    ctx.restore();
    if (aguardando) {
      // Risada visual discreta: ha, ha subindo da sombra.
      ctx.save();
      ctx.font = "9px VT323, monospace";
      ctx.fillStyle = "rgba(196,181,253,0.92)";
      const rise = ((t / 1800) % 1) * 8;
      ctx.globalAlpha = 1 - rise / 10;
      ctx.fillText("ha", x + 13, y - 27 - rise);
      ctx.font = "11px VT323, monospace";
      ctx.fillText("ha", x + 19, y - 33 - rise);
      ctx.restore();
      drawSparkles(ctx, x, y - 18, t, 4, "#2ee66b");
    }
    npcNameTag(ctx, x, y - 43, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "bode") {
    // O Bode: bode escuro ao lado da fogueira, astuto e curto e grosso —
    // chifres curvos, barba, olho amarelo na luz das velas e uma
    // pata raspando o chão, que nem quem pode atacar a qualquer hora.
    const paw = aguardando ? Math.abs(Math.sin(t / 420)) * 2.2 : 0;
    const headTilt = aguardando ? Math.sin(t / 900) * 0.05 : 0.02;
    ellipse(ctx, x + 2, y + 2, 14, 3.6, "rgba(10,5,26,0.55)");
    groundShadow(ctx, x, y + 2, 13, 0.28);
    // Pernas finas com cascos.
    ctx.strokeStyle = "rgba(16,8,36,0.92)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8); ctx.lineTo(x - 8.5, y + 1);
    ctx.moveTo(x + 7, y - 8); ctx.lineTo(x + 8.5, y + 1 - paw);
    ctx.moveTo(x - 3, y - 7); ctx.lineTo(x - 2.5, y + 1);
    ctx.moveTo(x + 11, y - 7); ctx.lineTo(x + 12, y + 1);
    ctx.stroke();
    // Corpo escuro, pelo arrepiado no lombo.
    ellipse(ctx, x + 1, y - 13, 14.5, 8.6, "rgba(16,8,36,0.92)");
    ellipse(ctx, x - 2, y - 16.5, 10.5, 5.6, "rgba(30,16,64,0.9)");
    for (let i = 0; i < 6; i++) {
      poly(ctx, [[x - 11 + i * 4.4, y - 19], [x - 9 + i * 4.4, y - 23.5], [x - 6.6 + i * 4.4, y - 19]], "rgba(16,8,36,0.92)");
    }
    // Rabo curto levantado.
    ctx.strokeStyle = "rgba(16,8,36,0.92)";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x + 14, y - 16);
    ctx.quadraticCurveTo(x + 18, y - 21, x + 17, y - 25);
    ctx.stroke();
    // Cabeça baixa, encarando: focinho, barba e chifres curvos.
    ctx.save();
    ctx.translate(x - 13, y - 18);
    ctx.rotate(0.32 + headTilt);
    ellipse(ctx, 0, 0, 7.6, 6.2, "rgba(16,8,36,0.94)");
    ellipse(ctx, -2.4, -2.2, 4.8, 3.4, "rgba(30,16,64,0.9)");
    poly(ctx, [[-7.4, 1.5], [-11.5, 4.4], [-6.8, 6.2]], "rgba(16,8,36,0.94)");
    poly(ctx, [[-4.5, 5.4], [-3.4, 11], [-1.6, 5.8]], "rgba(30,16,64,0.92)"); // barba
    // Orelha caída e chifres grandes curvados para trás.
    ellipse(ctx, 5.4, -1.5, 4.4, 2, "rgba(16,8,36,0.92)");
    ctx.strokeStyle = "#8d7fb3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(2.5, -6.5, 6.4, Math.PI * 0.95, Math.PI * 1.95);
    ctx.stroke();
    ctx.strokeStyle = "#b7a8e8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(2.5, -6.5, 6.4, Math.PI * 1.05, Math.PI * 1.8);
    ctx.stroke();
    ctx.strokeStyle = "#6b5a8f";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(6.5, -5.5, 5.2, Math.PI * 1.0, Math.PI * 2.0);
    ctx.stroke();
    // Olho amarelo aceso na sombra — astuto, sem piscar.
    const glow = aguardando ? 0.85 + 0.15 * Math.sin(t / 500) : 0.6;
    ellipse(ctx, -3.4, -0.8, 1.5, 1.15, `rgba(250,204,21,${glow})`);
    rect(ctx, -3.9, -1.5, 1, 1.4, "rgba(20,4,8,0.9)");
    ellipse(ctx, -9.6, 4.2, 0.9, 0.7, "rgba(196,181,253,0.5)");
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x - 6, y - 22, t, 4, "#2ee66b");
    npcNameTag(ctx, x, y - 36, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "senhora") {
    // A Senhora: só a sombra de uma senhora de véu, gorda e corcunda no banco
    // da capela — costas bem curvadas, barriga e quadril redondos,
    // cabeça baixa e para a frente, como uma senhora mesmo. Mesmo
    // estilo da Dama. Balbucia mexendo a cabeça; aguardando, de vez
    // em quando levanta o rosto e a cara acende lúcida.
    const sway = aguardando ? Math.sin(t / 1100) * 1.3 : Math.sin(t / 2400) * 0.5;
    const lucid = aguardando && Math.sin(t / 2600) > 0.72;
    ellipse(ctx, x + 3, y + 2, 13, 3.4, "rgba(10,5,26,0.55)");
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    const shadow = "rgba(16,8,36,0.88)";
    const shadowSoft = "rgba(30,16,64,0.82)";
    // Corpo redondo: união de elipses — quadril largo, barriga
    // saliente na frente e a corcunda arqueada atrás, mais alta que a
    // cabeça. Nada de reta: só curva de senhora.
    ellipse(ctx, 0, -8.5, 10.5, 9, shadow); // quadril e saia do vestido
    ellipse(ctx, 4, -12.5, 7.4, 7.6, shadow); // barriga para a frente
    ellipse(ctx, -3.8, -18.5, 8.2, 8, shadow); // corcunda: costas arqueadas
    ellipse(ctx, 1.2, -19.5, 7.6, 6.4, shadow); // ombros curvados
    ellipse(ctx, -5.5, -20.5, 5.6, 5.2, shadowSoft); // luz suave na corcunda
    ellipse(ctx, 2.4, -13.5, 5.4, 6.2, shadowSoft); // volume do colo/barriga
    // Barra do vestido ondulando como névoa (padrão Dama).
    for (let i = 0; i < 5; i++) {
      ellipse(ctx, -8 + i * 4.2, -0.4 + (i % 2) * 0.9, 3.1, 1.9, shadow);
    }
    // Braços curtos e gordos descendo para o colo, mãos
    // juntas mexendo um rosário de contas sobre a barriga.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(4.6, -19);
    ctx.quadraticCurveTo(9.2, -16, 8.6, -12.6);
    ctx.moveTo(-1.5, -18.5);
    ctx.quadraticCurveTo(4.5, -14.5, 7.2, -12.2);
    ctx.stroke();
    ellipse(ctx, 8.2, -12.2, 2.6, 2.2, shadowSoft);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.15 + i * 0.18) + (aguardando ? Math.sin(t / 700 + i) * 0.08 : 0);
      ellipse(ctx, 8.2 + Math.cos(a) * 3.6, -10 + Math.sin(a) * 4, 0.95, 0.95, "rgba(196,181,253,0.35)");
    }
    // Véu comprido cobrindo a cabeça baixa e adiantada, abaixo do
    // topo da corcunda. No rosto, a cara "^^": olhos fechados
    // em arco para cima e um sorriso embaixo.
    ctx.save();
    ctx.translate(6.2, -25.5);
    ctx.rotate(lucid ? -0.06 : 0.38 + sway * 0.02);
    ellipse(ctx, -0.8, 0.5, 6.6, 7.6, shadow); // véu redondo caindo nas costas
    poly(ctx, [[-6.4, 2], [5.8, 2], [7.4, 10.5], [3.6, 7.6], [-3.8, 7.6], [-7.2, 10.5]], shadow);
    ellipse(ctx, 0.6, -2, 4.6, 5.3, shadowSoft);
    const glow = lucid ? 0.95 : aguardando ? 0.62 + 0.2 * Math.sin(t / 800) : 0.55;
    ctx.strokeStyle = `rgba(221,207,255,${glow})`;
    ctx.lineWidth = 1.15;
    ctx.lineCap = "round";
    // Olhos fechados: dois arcos ∩ bem separados, o "^^" dela.
    for (const ex of [-1.5, 2.7]) {
      ctx.beginPath();
      ctx.arc(ex, -1.9, 1.25, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    // Sorriso: arco ∪ centrado abaixo dos olhos.
    ctx.beginPath();
    ctx.arc(0.6, 0.15, 1.8, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.restore();
    // Névoa roxa subindo pela barra do vestido (padrão Dama).
    for (let i = 0; i < 4; i++) {
      const rise = aguardando ? ((t / 2200 + i / 4) % 1) * 9 : i * 2.2;
      ellipse(ctx, -6.4 + i * 4.2, -1 - rise, 3.6, 1.8, `rgba(124,92,246,${0.22 - rise * 0.016})`);
    }
    ctx.restore();
    if (aguardando) {
      // Balbucios visuais: palavras tortas subindo e sumindo.
      ctx.save();
      ctx.font = "8px VT323, monospace";
      ctx.fillStyle = "rgba(196,181,253,0.8)";
      const rise = ((t / 2400) % 1) * 9;
      ctx.globalAlpha = 1 - rise / 11;
      ctx.fillText("o sino…", x + 13, y - 30 - rise);
      ctx.restore();
      drawSparkles(ctx, x, y - 22, t, 4, "#2ee66b");
    }
    npcNameTag(ctx, x, y - 42, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "crianca") {
    // A Criança: só a sombra pequenina sentada no chão da capela,
    // brincando com brinquedos que parecem búzios — só silhuetas de
    // brinquedos, discretíssimos. Mesmo estilo da Dama.
    const sway = aguardando ? Math.sin(t / 1500) * 0.8 : Math.sin(t / 2800) * 0.3;
    ellipse(ctx, x + 2, y + 2, 9, 2.8, "rgba(10,5,26,0.55)");
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    const shadow = "rgba(16,8,36,0.88)";
    const shadowSoft = "rgba(30,16,64,0.82)";
    // Vestido/roupa espalhada no chão, pernas cruzadas.
    poly(ctx, [
      [-3.2, -11], [3.2, -11], [7.6, -1.4], [4.8, 0.6], [1.6, -1.2],
      [-0.8, 0.7], [-3.6, -1.1], [-7.2, 0.4],
    ], shadow);
    poly(ctx, [[-3.2, -11], [0, -11], [1.2, -1.6], [-1.8, 0.4], [-6.2, 0.2]], shadowSoft);
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 2.7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-5.4, -1.6); ctx.lineTo(3.4, 0.8);
    ctx.moveTo(5.4, -1.6); ctx.lineTo(-3.4, 0.8);
    ctx.stroke();
    // Braços para a frente, mexendo nas conchinhas.
    const reach = aguardando ? Math.sin(t / 900) * 1.1 : 0;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-2.8, -12.5);
    ctx.lineTo(-5.6, -5.5 + reach * 0.4);
    ctx.moveTo(2.8, -12.5);
    ctx.lineTo(5.8, -5 - reach * 0.4);
    ctx.stroke();
    ellipse(ctx, -5.8, -5.2 + reach * 0.4, 1.7, 1.5, shadowSoft);
    ellipse(ctx, 6, -4.8 - reach * 0.4, 1.7, 1.5, shadowSoft);
    // Cabeça baixa, cabelo curto, sem rosto — olhos discretos.
    poly(ctx, [[-4.4, -21], [4.4, -21], [5.4, -13.5], [3.2, -15], [3.4, -19], [-3.4, -19], [-3.2, -15], [-5.4, -13.5]], shadow);
    ellipse(ctx, 0, -17.8, 3.9, 4.5, shadowSoft);
    const glow = aguardando ? 0.55 + 0.25 * Math.sin(t / 900) : 0.34;
    ellipse(ctx, -1.4, -16.6, 0.9, 1.15, `rgba(196,181,253,${glow})`);
    ellipse(ctx, 1.4, -16.6, 0.9, 1.15, `rgba(196,181,253,${glow})`);
    // Névoa roxa na barra (padrão Dama).
    for (let i = 0; i < 3; i++) {
      const rise = aguardando ? ((t / 2400 + i / 3) % 1) * 6 : i * 1.8;
      ellipse(ctx, -3.6 + i * 3.6, -0.6 - rise, 2.7, 1.4, `rgba(124,92,246,${0.2 - rise * 0.02})`);
    }
    ctx.restore();
    // Búzios no chão: conchinhas ovais claras, cada uma com a
    // fenda comprida no meio e os dentes dela — formato de
    // concha mesmo, nada de cogumelo.
    for (const [bx, by, s, rot] of [[-10, 2.5, 1, -0.4], [-6.5, 4.6, 0.8, 0.5], [8.6, 3.4, 0.9, 0.3], [12, 1.6, 0.75, -0.6], [2.5, 5.2, 0.85, 0.9]] as const) {
      ctx.save();
      ctx.translate(x + bx, y + by);
      ctx.rotate(rot);
      // Casca oval, uma ponta um pouco mais fina que a outra.
      ellipse(ctx, 0, 0, 3.1 * s, 2.1 * s, "rgba(233,226,247,0.92)");
      ellipse(ctx, -0.7 * s, -0.6 * s, 1.9 * s, 1.1 * s, "rgba(255,252,245,0.85)");
      ctx.strokeStyle = "rgba(76,52,143,0.65)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.1 * s, 2.1 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      // A fenda do búzio: linha comprida no sentido do oval, com
      // dentes atravessados dos dois lados.
      ctx.strokeStyle = "rgba(58,38,110,0.9)";
      ctx.lineWidth = 1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-2.2 * s, 0);
      ctx.quadraticCurveTo(0, 0.35 * s, 2.2 * s, 0);
      ctx.stroke();
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const tx = (-1.7 + i * 0.85) * s;
        ctx.moveTo(tx, -0.85 * s);
        ctx.lineTo(tx + 0.25 * s, 0.1 * s);
        ctx.moveTo(tx, 0.95 * s);
        ctx.lineTo(tx + 0.25 * s, 0.2 * s);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (aguardando) drawSparkles(ctx, x, y - 14, t, 4, "#2ee66b");
    npcNameTag(ctx, x, y - 29, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "navy") {
    // Navy: fada de sombra preta guardando a boca da caverna, com
    // vagalumes girando ao redor nas cores dos cristais (verde-água,
    // rosa, lilás e amarelo). Antes de liberar a entrada, brava:
    // sobrancelha franzida, braços cruzados e boca de bronca.
    // Depois da conta certa, energética e sorridente: braços para
    // cima, olho feliz e um balanço alegre no voo.
    const liberada = fx.navyLiberado === true;
    const bob = liberada
      ? Math.sin(t / (aguardando ? 520 : 780)) * 2.1
      : Math.sin(t / 900) * 1.1;
    const shadow = "rgba(16,8,36,0.92)";
    const shadowSoft = "rgba(30,16,64,0.88)";
    groundShadow(ctx, x, y + 3, 9, 0.24);
    // Vagalumes de trás, girando em volta dela.
    const firefly = (i: number, front: boolean) => {
      const angle = t / 950 + (i / 6) * Math.PI * 2;
      const isFront = Math.sin(angle) > 0;
      if (isFront !== front) return;
      const fxX = x + Math.cos(angle) * 16.5;
      const fxY = y - 17 + bob + Math.sin(angle) * 7.5;
      const colors = ["94,234,212", "240,171,252", "196,181,253", "253,230,138"];
      const color = colors[i % colors.length] as string;
      const pulse = 0.65 + 0.35 * Math.sin(t / 420 + i * 1.7);
      ellipse(ctx, fxX, fxY, 3.6, 3.6, `rgba(${color},${0.28 * pulse})`);
      ellipse(ctx, fxX, fxY, 1.55, 1.55, `rgba(${color},${0.95 * pulse})`);
      rect(ctx, fxX - 0.6, fxY - 0.9, 1.1, 1.1, "#ffffff");
    };
    for (let i = 0; i < 6; i++) firefly(i, false);
    ctx.save();
    ctx.translate(x, y + bob);
    // Asas translúcidas batendo, nas cores da caverna.
    const flap = Math.sin(t / (liberada ? 130 : 190)) * 0.32;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 3.4, -21);
      ctx.rotate(side * (-0.62 + flap));
      ellipse(ctx, side * 7.5, 0, 8.6, 3.6, side < 0 ? "rgba(94,234,212,0.5)" : "rgba(240,171,252,0.5)");
      ellipse(ctx, side * 6.4, -0.8, 5.6, 2.2, "rgba(237,233,254,0.55)");
      ctx.restore();
      ctx.save();
      ctx.translate(side * 3, -16.5);
      ctx.rotate(side * (0.5 - flap * 0.7));
      ellipse(ctx, side * 6, 0, 6.4, 2.7, "rgba(196,181,253,0.45)");
      ctx.restore();
    }
    // Vestido de sombra preta, barra ondulando no voo.
    poly(ctx, [
      [-3.6, -24], [3.6, -24], [7.4, -7], [4.8, -5.2], [1.8, -7.2],
      [-0.8, -5], [-3.8, -7], [-7.2, -5.4],
    ], shadow);
    poly(ctx, [[-3.6, -24], [0, -24], [1, -7.4], [-1.6, -5.4], [-6.4, -5.8]], shadowSoft);
    // Pernas penduradas com sapatos pontudos.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 2.7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2.4, -6.4);
    ctx.lineTo(-3.4, -1.6);
    ctx.moveTo(2.4, -6.4);
    ctx.lineTo(3.8, -2.2);
    ctx.stroke();
    poly(ctx, [[-5.6, -1.2], [-2.2, -2.6], [-2.6, 0.2]], shadow);
    poly(ctx, [[2.6, -1.8], [6, -2.8], [5.4, 0]], shadow);
    // Braços: cruzados de brava, ou para cima de alegria.
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    if (liberada) {
      const wave = Math.sin(t / 380) * 1.6;
      ctx.moveTo(-3.4, -22);
      ctx.lineTo(-8.6, -27.5 + wave);
      ctx.moveTo(3.4, -22);
      ctx.lineTo(8.6, -27.5 - wave);
    } else {
      ctx.moveTo(-4.4, -21.5);
      ctx.lineTo(3.6, -17.5);
      ctx.moveTo(4.4, -21.5);
      ctx.lineTo(-3.6, -17.5);
    }
    ctx.stroke();
    // Cabeça de sombra, coque e cabelo.
    ellipse(ctx, 0, -29.5, 5.4, 6, shadowSoft);
    ellipse(ctx, -1.7, -32, 3.4, 3.6, "rgba(76,52,143,0.55)");
    ellipse(ctx, 0, -36.4, 2.7, 2.7, shadow);
    poly(ctx, [[-5.6, -31], [-6.4, -22], [-3.8, -24], [-4, -33]], shadow);
    poly(ctx, [[5.6, -31], [6.4, -22], [3.8, -24], [4, -33]], shadow);
    if (liberada) {
      // Olho feliz e sorrisão: energética, carismática, sorridente.
      ctx.strokeStyle = "rgba(237,233,254,0.95)";
      ctx.lineWidth = 1.35;
      for (const ex of [-2.1, 2.1]) {
        ctx.beginPath();
        ctx.arc(ex, -29.2, 1.55, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -26.6, 2.7, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      if (aguardando) drawSparkles(ctx, 0, -24, t, 4, "#2ee66b");
    } else {
      // Brava: olho brilhando, sobrancelha franzida e bronca.
      const glow = 0.75 + 0.25 * Math.sin(t / 500);
      ellipse(ctx, -2.1, -29.8, 1.15, 1.45, `rgba(253,230,138,${glow})`);
      ellipse(ctx, 2.1, -29.8, 1.15, 1.45, `rgba(253,230,138,${glow})`);
      ctx.strokeStyle = "rgba(237,233,254,0.95)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3.9, -33.2);
      ctx.lineTo(-0.7, -31.7);
      ctx.moveTo(3.9, -33.2);
      ctx.lineTo(0.7, -31.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -24.6, 2.2, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.restore();
    // Vagalumes da frente, completando a volta.
    for (let i = 0; i < 6; i++) firefly(i, true);
    npcNameTag(ctx, x, y - 45 + bob, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "calmo") {
    // Seu Quitério: só a sombra de um homem, no padrão da Dama, sentado em pose de
    // meditação no canto esquerdo da caverna, de olhos fechados.
    // Respiração lenta, quase nada se mexe — sereno.
    const breath = Math.sin(t / 2600) * 0.55;
    const shadow = "rgba(16,8,36,0.9)";
    const shadowSoft = "rgba(30,16,64,0.84)";
    ellipse(ctx, x + 2, y + 2.4, 14, 3.6, "rgba(10,5,26,0.55)");
    groundShadow(ctx, x, y + 2, 13, 0.24);
    // Aura quieta ao redor, só um respiro de luz.
    ellipse(ctx, x, y - 14, 17, 15, `rgba(167,139,250,${0.1 + breath * 0.03})`);
    ctx.save();
    ctx.translate(x, y);
    // Pernas cruzadas, base larga de meditação.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 5.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-11, -2.5);
    ctx.lineTo(8.5, 1.2);
    ctx.moveTo(11, -2.5);
    ctx.lineTo(-8.5, 1.2);
    ctx.stroke();
    ellipse(ctx, -11.5, 0.8, 3.4, 1.9, shadowSoft);
    ellipse(ctx, 11.5, 0.8, 3.4, 1.9, shadowSoft);
    // Tronco ereto respirando devagar.
    poly(ctx, [
      [-6.4, -3], [-5.2, -21 - breath], [5.2, -21 - breath], [6.4, -3],
      [3.4, -1.2], [-3.4, -1.2],
    ], shadow);
    poly(ctx, [[-5.2, -21 - breath], [0, -21 - breath], [0.6, -2], [-3.4, -1.2], [-6.4, -3]], shadowSoft);
    // Braços descansando nos joelhos, mãos em mudra.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-5.4, -18.5 - breath);
    ctx.lineTo(-10.5, -7);
    ctx.lineTo(-11.5, -3.4);
    ctx.moveTo(5.4, -18.5 - breath);
    ctx.lineTo(10.5, -7);
    ctx.lineTo(11.5, -3.4);
    ctx.stroke();
    for (const side of [-1, 1]) {
      ellipse(ctx, side * 11.6, -3.2, 2.5, 2, shadowSoft);
      ctx.strokeStyle = "rgba(196,181,253,0.4)";
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(side * 11.6, -3.6, 1.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Cabeça levemente baixa, cabelo curto, olhos fechados.
    ellipse(ctx, 0, -27.5 - breath, 5.6, 6.4, shadowSoft);
    poly(ctx, [
      [-5.8, -29.5 - breath], [-5.2, -35 - breath], [0, -36.6 - breath],
      [5.2, -35 - breath], [5.8, -29.5 - breath], [3.8, -31.6 - breath],
      [-3.8, -31.6 - breath],
    ], shadow);
    ellipse(ctx, -1.8, -30.5 - breath, 3.4, 3.8, "rgba(76,52,143,0.5)");
    ctx.strokeStyle = "rgba(237,233,254,0.8)";
    ctx.lineWidth = 1.25;
    for (const ex of [-2.2, 2.2]) {
      ctx.beginPath();
      ctx.arc(ex, -28.6 - breath, 1.65, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
    // Boca serena, quase um traço.
    ctx.beginPath();
    ctx.moveTo(-1.3, -23.8 - breath);
    ctx.quadraticCurveTo(0, -23.2 - breath, 1.3, -23.8 - breath);
    ctx.stroke();
    // Névoa roxa quieta na base (padrão das sombras).
    for (let i = 0; i < 3; i++) {
      const rise = ((t / 3600 + i / 3) % 1) * 5;
      ellipse(ctx, -6 + i * 6, -0.4 - rise, 3.4, 1.6, `rgba(124,92,246,${0.18 - rise * 0.025})`);
    }
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 24, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 44, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "arvore") {
    // A Árvore Bendita é desenhada pela cena (centro da Floresta,
    // sempre lá); o nomezinho dela fica em cima da copa, na tela
    // da Floresta, e ela também aparece nos Familiares (moradora
    // incorporada quando a Floresta é liberada).
    const aguardandoArvore = npc.status === "aguardando";
    if (aguardandoArvore) drawSparkles(ctx, x, y - 18, t, 3, "#fbbf24");
    npcNameTag(ctx, x, y - 112, npc.nome, aguardandoArvore, t);
    return;
  }
  if (npc.key === "feiticeiro") {
    // O Feiticeiro: SÓ UMA SOMBRA, como A Dama (Rafa, 23/12/2026) —
    // a sombra de um homem de chapéu pontudo e cajado, parado na
    // margem de cima do rio. Nada de corpo, roupa colorida, cinto,
    // fivela ou cristal brilhando: é a mesma paleta translúcida da
    // Dama, com os olhos lilás encarando de ódio por cima da água.
    // O rio corta o mapa na horizontal e é a divisão: ele nunca
    // desce, o Fantasminha nunca atravessa.
    const sway = aguardando ? Math.sin(t / 1200) * 0.8 : Math.sin(t / 2400) * 0.35;
    const shadow = "rgba(16,8,36,0.88)";
    const shadowSoft = "rgba(30,16,64,0.82)";
    ellipse(ctx, x + 3, y + 2, 12, 3.4, "rgba(10,5,26,0.55)");
    // Manto da sombra até o chão, barra ondulando como névoa (padrão Dama).
    poly(ctx, [
      [x - 8.5 + sway, y + 1], [x - 6.4 + sway, y - 22], [x - 3.4 + sway, y - 30],
      [x + 3.4 + sway, y - 30], [x + 6.4 + sway, y - 22], [x + 8.5 + sway, y + 1],
      [x + 4.5, y - 1.6], [x, y + 1.2], [x - 4.5, y - 1.6],
    ], shadow);
    poly(ctx, [
      [x - 8.5 + sway, y + 1], [x - 6.4 + sway, y - 22], [x - 3.4 + sway, y - 30],
      [x + sway, y - 30], [x + sway, y + 1], [x - 4.5, y - 1.6],
    ], shadowSoft);
    // Braço da sombra apoiado no cajado — o cajado também é só sombra,
    // fincado na terra da margem, com a ponta em losango de sombra.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + 11.5, y + 1);
    ctx.lineTo(x + 9.6 + sway, y - 34);
    ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(x + 5.4 + sway, y - 24);
    ctx.quadraticCurveTo(x + 9.4 + sway, y - 22, x + 10.2 + sway, y - 27);
    ctx.stroke();
    ellipse(ctx, x + 10.3 + sway, y - 27.4, 2.1, 1.8, shadowSoft);
    poly(ctx, [
      [x + 9.4 + sway, y - 41.5], [x + 12 + sway, y - 36.6],
      [x + 9.4 + sway, y - 33.4], [x + 6.8 + sway, y - 36.6],
    ], shadow);
    poly(ctx, [
      [x + 9.4 + sway, y - 41.5], [x + 9.4 + sway, y - 33.4], [x + 6.8 + sway, y - 36.6],
    ], shadowSoft);
    // Cabeça sem rosto, barba comprida de sombra e olhos lilás de
    // ódio, com sobrancelha franzida — ele odeia o Fantasminha.
    ellipse(ctx, x + sway, y - 33.5, 5.4, 6.2, shadowSoft);
    poly(ctx, [
      [x - 3.8 + sway, y - 30.5], [x + 3.8 + sway, y - 30.5],
      [x + 1.8 + sway, y - 19], [x + sway, y - 16.5], [x - 1.8 + sway, y - 19],
    ], shadow);
    const glow = aguardando ? 0.75 + 0.25 * Math.sin(t / 620) : 0.42;
    ellipse(ctx, x - 2 + sway, y - 34.4, 1.1, 1.4, `rgba(196,181,253,${glow})`);
    ellipse(ctx, x + 2 + sway, y - 34.4, 1.1, 1.4, `rgba(196,181,253,${glow})`);
    ctx.strokeStyle = `rgba(237,233,254,${0.45 + glow * 0.4})`;
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - 3.9 + sway, y - 37.4);
    ctx.lineTo(x - 0.7 + sway, y - 36.1);
    ctx.moveTo(x + 3.9 + sway, y - 37.4);
    ctx.lineTo(x + 0.7 + sway, y - 36.1);
    ctx.stroke();
    // Chapéu pontudo torto de sombra, aba larga — sem fita, sem fivela.
    ellipse(ctx, x + sway, y - 38.6, 10.5, 2.9, shadow);
    ellipse(ctx, x - 2 + sway, y - 39.4, 6, 1.7, "rgba(76,52,143,0.4)");
    poly(ctx, [
      [x - 6 + sway, y - 39], [x - 1.5 + sway, y - 54],
      [x + 3.6 + sway, y - 57.5], [x + 5.4 + sway, y - 52],
      [x + 6 + sway, y - 39],
    ], shadow);
    poly(ctx, [
      [x - 6 + sway, y - 39], [x - 1.5 + sway, y - 54],
      [x + 0.6 + sway, y - 55.4], [x + 0.6 + sway, y - 39],
    ], shadowSoft);
    // Névoa roxa subindo pela barra do manto (padrão Dama).
    for (let i = 0; i < 4; i++) {
      const rise = aguardando ? ((t / 2200 + i / 4) % 1) * 9 : i * 2.2;
      ellipse(ctx, x - 6 + i * 4, y - 1 - rise, 3.4, 1.7, `rgba(124,92,246,${0.22 - rise * 0.016})`);
    }
    if (aguardando) drawSparkles(ctx, x, y - 30, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 63, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "galo" || npc.key === "galinha") {
    // Sr. Galo e Sra. Galinha (Rafa, 23/12/2026): juntinhos no
    // canto superior esquerdo da Floresta, antes das árvores.
    // Assustados e coringas: só fazem "pó pó" quando ele interage.
    // Aguardando, tremem de susto com o "pó pó!" subindo; nos outros
    // dias ficam quietinhos, encostados um no outro, ciscando de leve.
    const galo = npc.key === "galo";
    const treme = aguardando ? Math.sin(t / 55) * 0.7 : 0;
    const cisca = aguardando ? 0 : Math.max(0, Math.sin(t / 1500 + (galo ? 0 : 2.1))) * 1.6;
    groundShadow(ctx, x, y + 2, galo ? 11 : 10, 0.24);
    ctx.save();
    ctx.translate(x + treme, y);
    // Perninhas finas com pezinhos.
    ctx.strokeStyle = "#8a6d1f";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    for (const lx of [-3.4, 3.2]) {
      ctx.beginPath();
      ctx.moveTo(lx, -4.5);
      ctx.lineTo(lx, 0.4);
      ctx.moveTo(lx, 0.4);
      ctx.lineTo(lx - 2.4, 1.4);
      ctx.moveTo(lx, 0.4);
      ctx.lineTo(lx + 2.6, 1.4);
      ctx.stroke();
    }
    if (galo) {
      // Rabo alto e arrepiado para o oeste, penas em arco.
      ctx.strokeStyle = "#120a26";
      ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        ctx.lineWidth = 3.1 - i * 0.28;
        ctx.beginPath();
        ctx.moveTo(-7.5, -11 + i * 1.1);
        ctx.quadraticCurveTo(-15.5, -19 - i * 2.2, -13.5 + i * 1.7, -26 + i * 2.6);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(139,92,246,0.5)";
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-8, -12 + i * 1.4);
        ctx.quadraticCurveTo(-14.5, -19 - i * 2, -12.5 + i * 1.8, -24.5 + i * 2.6);
        ctx.stroke();
      }
    } else {
      // Rabinho curto levantado, galinha redondinha.
      poly(ctx, [[-7.5, -10], [-13, -17], [-10.5, -8], [-13.5, -12], [-8, -6]], "#120a26");
      poly(ctx, [[-7.5, -10], [-11.5, -15.5], [-9.5, -8]], "rgba(139,92,246,0.4)");
    }
    // Corpo preto redondo, barriga um tom acima, asa dobrada.
    ellipse(ctx, 0, -9.5, galo ? 10.5 : 10, galo ? 7.6 : 7.2, "#17102a");
    ellipse(ctx, -1.8, -11.5, 7.6, 5.2, "#241a3d");
    ellipse(ctx, -3.2, -13.6, 4.4, 2.4, "rgba(139,92,246,0.35)");
    poly(ctx, [
      [-6.5, -13.5], [3.5, -14.5], [6, -8.5], [1.5, -5.8], [-5, -7.5],
    ], "#120a26");
    ctx.strokeStyle = "rgba(196,181,253,0.4)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-4.5 + i * 1.2, -11.5 + i * 1.8);
      ctx.quadraticCurveTo(0.5, -12.5 + i * 1.8, 4.2 - i * 0.7, -9.5 + i * 1.5);
      ctx.stroke();
    }
    // Pescoço e cabeça: o Galo olha para a Galinha (leste); a Galinha
    // se encosta nele (oeste), cabecinha baixa de susto.
    const dir = galo ? 1 : -1;
    const hx = dir * (galo ? 10.5 : 7.6);
    const hy = (galo ? -21.5 : -14.5) + cisca;
    ctx.strokeStyle = "#1e1436";
    ctx.lineWidth = galo ? 5.4 : 4.8;
    ctx.beginPath();
    ctx.moveTo(dir * 5.5, -13);
    ctx.quadraticCurveTo(dir * 8.6, -16.5 + cisca * 0.6, hx, hy + 2.6);
    ctx.stroke();
    ellipse(ctx, hx, hy, galo ? 4.9 : 4.5, galo ? 4.6 : 4.2, "#1e1436");
    ellipse(ctx, hx - dir * 1.4, hy - 1.8, 2.8, 1.9, "rgba(139,92,246,0.35)");
    // Crista vermelho-escura: alta no Galo, miudinha na Galinha.
    const crista = galo ? 1 : 0.55;
    for (let i = 0; i < 3; i++) {
      ellipse(
        ctx,
        hx + (i - 1) * 2.7 * crista + dir * 0.6,
        hy - 4.6 - (i === 1 ? 1.7 : 0.4) * crista,
        1.9 * crista + 0.5,
        2.5 * crista + 0.5,
        "#7f1d1d",
      );
    }
    // Barbela e bico âmbar escuro.
    ellipse(ctx, hx + dir * 2.2, hy + 4.3, 1.5 * crista + 0.4, 2.2 * crista + 0.5, "#7f1d1d");
    poly(ctx, [
      [hx + dir * 4.2, hy - 0.8], [hx + dir * 8.2, hy + 0.9], [hx + dir * 4, hy + 2.2],
    ], "#b45309");
    // Olho arregalado de susto, olhando para o par.
    ellipse(ctx, hx + dir * 1.5, hy - 1.1, 1.65, 1.85, "#ede9fe");
    ellipse(ctx, hx + dir * 2.1, hy - 1.1, 0.8, 1.05, "#120a26");
    rect(ctx, hx + dir * 2.1 - 0.4, hy - 1.9, 0.8, 0.8, "#ffffff");
    ctx.restore();
    if (aguardando) {
      // O "pó pó!" do susto subindo, que nem o "zzz" do Fogo.
      ctx.save();
      ctx.font = "10px VT323, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(237,233,254,0.95)";
      const rise = ((t / 1300) % 1) * 8;
      ctx.globalAlpha = 1 - rise / 11;
      ctx.fillText("pó pó!", x + (galo ? 12 : -11), y - 27 - rise);
      ctx.restore();
    }
    npcNameTag(ctx, x + (galo ? -8 : 16), y - (galo ? 44 : 38), npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "lua" || npc.key === "sol") {
    // Os Amantes (Rafa, 23/12/2026): um de cada lado da rua, no canto
    // superior bem no meio, bem em destaque, de olhos fechados,
    // curtindo o tempo ali um com o outro, em paz.
    // A Lua é calma, serena, uma mulher, fala poética e acolhedora;
    // o Sol é explosivo, bruto, direto, um homem. Os dois são só
    // sombra, como A Dama — ela com coroa de lua, ele com coroa de sol.
    const lua = npc.key === "lua";
    const dir = lua ? 1 : -1; // um de frente para o outro, por cima da rua
    const sway = aguardando ? Math.sin(t / 1600 + (lua ? 0 : 2.4)) * 0.7 : Math.sin(t / 2800 + (lua ? 0 : 2.4)) * 0.35;
    const shadow = "rgba(16,8,36,0.88)";
    const shadowSoft = "rgba(30,16,64,0.82)";
    ellipse(ctx, x + 3, y + 2, 13, 3.6, "rgba(6,3,18,0.6)");
    // Brilho discreto atrás da coroa: prateado nela, âmbar nele.
    const glowCoroa = aguardando ? 0.2 + 0.07 * Math.sin(t / 620) : 0.11;
    ellipse(ctx, x, y - 46, 15, 13, lua ? `rgba(216,204,247,${glowCoroa})` : `rgba(251,191,36,${glowCoroa})`);
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    ctx.scale(1.08, 1.08); // bem em destaque, como a Rafa pediu
    ctx.rotate(dir * 0.035 + sway * 0.005); // inclinados um para o outro
    if (lua) {
      // Vestido longo até o chão, barra ondulando como névoa.
      poly(ctx, [
        [-3.6, -27], [3.6, -27], [7.4, -2], [5, 0.6], [1.8, -1.4],
        [-0.8, 0.8], [-3.6, -1.2], [-7, 0.4],
      ], shadow);
      poly(ctx, [[-3.6, -27], [0.4, -27], [1.6, -2], [-1.6, 0.4], [-6, 0.2]], shadowSoft);
      // Tronco e mãos juntas na frente do peito, serena.
      poly(ctx, [[-3.8, -35], [3.8, -35], [3.6, -26], [-3.6, -26]], shadow);
      ctx.strokeStyle = shadow;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4.4, -33.5);
      ctx.quadraticCurveTo(-5.4, -27, dir * 1.6, -25.4);
      ctx.moveTo(4.4, -33.5);
      ctx.quadraticCurveTo(5.4, -27, dir * 1.6, -25.4);
      ctx.stroke();
      ellipse(ctx, dir * 1.8, -25.2, 2.3, 1.9, shadowSoft);
      // Cabelo comprido caindo dos lados e cabeça sem rosto.
      poly(ctx, [[-5, -45], [5, -45], [6.6, -28], [3.6, -30], [4, -41], [-4, -41], [-3.6, -30], [-6.6, -28]], shadow);
      ellipse(ctx, dir * 0.7, -41.5, 4.5, 5.3, shadowSoft);
    } else {
      // Manto largo de ombros quadrados, barra ondulando como névoa.
      poly(ctx, [
        [-6.4, -30], [6.4, -30], [8.6, -2], [5.4, 0.6], [1.8, -1.4],
        [-1.8, 0.8], [-5.4, -1.2], [-8.6, 0.4],
      ], shadow);
      poly(ctx, [[-6.4, -30], [0, -30], [0.8, 0.4], [-5.4, -1.2], [-8.6, 0.4]], shadowSoft);
      // Braços cruzados, postura bruta e fechada.
      ctx.strokeStyle = shadow;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-7.4, -28.5);
      ctx.lineTo(5.6, -21.5);
      ctx.moveTo(7.4, -28.5);
      ctx.lineTo(-5.6, -21.5);
      ctx.stroke();
      // Cabeça sem rosto, cabelo curto espetado para trás.
      ellipse(ctx, dir * 0.7, -38.5, 5.4, 6.2, shadowSoft);
      poly(ctx, [
        [-5.6, -41], [-4.6, -47.5], [-1.6, -44.6], [0.8, -48.5],
        [3.4, -44.8], [5.8, -47], [5.8, -40.4], [3.4, -42.6], [-3.6, -42.6],
      ], shadow);
    }
    // Olhos FECHADOS nos dois (Rafa, 23/12/2026): curtindo o tempo
    // ali um com o outro, cara de quem está em paz. Nada de olho
    // brilhando aberto nem sobrancelha franzida — só a curvinha da
    // pálpebra fechada, sobrancelha relaxada, bochecha rosada de
    // leve e um sorrisinho sereno. Ela tem cílios; ele, nem isso.
    const hy = lua ? -41.8 : -38.8;
    const glow = aguardando ? 0.78 + 0.22 * Math.sin(t / 680) : 0.48;
    // Bochechas rosadas, bem discretas na sombra.
    ellipse(ctx, dir * 0.7 - 3.4 + dir * 0.9, hy + 2.6, 1.5, 1, `rgba(244,114,182,${0.16 + glow * 0.12})`);
    ellipse(ctx, dir * 0.7 + 3.4 + dir * 0.9, hy + 2.6, 1.5, 1, `rgba(244,114,182,${0.16 + glow * 0.12})`);
    ctx.strokeStyle = `rgba(237,233,254,${0.55 + glow * 0.4})`;
    ctx.lineCap = "round";
    for (const ex of [dir * 0.7 - 1.9 + dir * 0.9, dir * 0.7 + 1.9 + dir * 0.9]) {
      // Pálpebra fechada: curvinha suave descendo no meio.
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(ex - 1.55, hy - 0.4);
      ctx.quadraticCurveTo(ex, hy + 1.15, ex + 1.55, hy - 0.4);
      ctx.stroke();
      // Sobrancelha relaxada, arqueada de leve, sem franzir.
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ex - 1.6, hy - 2.9);
      ctx.quadraticCurveTo(ex, hy - 3.7, ex + 1.6, hy - 2.9);
      ctx.stroke();
      if (lua) {
        // Cílios miudinhos apontando para baixo nas pontas.
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(ex - 1.45, hy - 0.25);
        ctx.lineTo(ex - 2, hy + 0.55);
        ctx.moveTo(ex + 1.45, hy - 0.25);
        ctx.lineTo(ex + 2, hy + 0.55);
        ctx.stroke();
      }
    }
    // Sorrisinho de paz nos dois: o dela um pouco maior, o dele
    // contido — bruto por fora, derretido ali do lado dela.
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(dir * 1.4, hy + 3.2, lua ? 2 : 1.6, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    // Coraçõezinhos subindo devagar na direção um do outro, por cima
    // da rua — eles nem precisam abrir os olhos para saber.
    for (let i = 0; i < 2; i++) {
      const ciclo = (t / 3400 + i / 2 + (lua ? 0 : 0.25)) % 1;
      const hx2 = dir * (8.5 + ciclo * 5);
      const hy2 = -38 - ciclo * 11;
      const s = 1.5 + ciclo * 0.7;
      ctx.save();
      ctx.translate(hx2, hy2);
      ctx.globalAlpha = Math.sin(ciclo * Math.PI) * 0.75;
      ctx.fillStyle = "#f472b6";
      ctx.beginPath();
      ctx.moveTo(0, s * 0.9);
      ctx.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.7, -s * 1.25, 0, -s * 0.45);
      ctx.bezierCurveTo(s * 0.7, -s * 1.25, s * 1.5, -s * 0.1, 0, s * 0.9);
      ctx.fill();
      ctx.restore();
    }
    // Coroa: crescente de lua nela, raios de sol nele — na sombra,
    // com o brilho discreto da coroa de cada um.
    if (lua) {
      ellipse(ctx, 0, -52.5, 6.4, 6.4, "rgba(216,204,247,0.92)");
      ellipse(ctx, 2.7, -54.4, 5.4, 5.4, "rgba(24,14,52,0.96)");
      ellipse(ctx, -3.4, -55.5, 1.5, 1.5, "rgba(237,233,254,0.9)");
      rect(ctx, 5.6, -49.6, 1.6, 1.6, "rgba(216,204,247,0.85)");
    } else {
      ctx.strokeStyle = "rgba(251,191,36,0.9)";
      ctx.lineCap = "round";
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.08 + (i / 6) * 0.84);
        const r0 = 7.6;
        const r1 = i % 2 ? 11.4 : 13.6;
        ctx.lineWidth = i % 2 ? 2 : 2.7;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, -45.5 - Math.sin(a) * r0 * 0.82);
        ctx.lineTo(Math.cos(a) * r1, -45.5 - Math.sin(a) * r1 * 0.82);
        ctx.stroke();
      }
      ellipse(ctx, 0, -45.5, 6.8, 5.6, "rgba(251,191,36,0.28)");
    }
    // Névoa roxa subindo pela barra (padrão das sombras).
    for (let i = 0; i < 4; i++) {
      const rise = aguardando ? ((t / 2200 + i / 4) % 1) * 9 : i * 2.2;
      ellipse(ctx, -6 + i * 4, -1 - rise, 3.4, 1.7, `rgba(124,92,246,${0.22 - rise * 0.016})`);
    }
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 32, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 70, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "morcego") {
    // Morcego (Rafa, 23/12/2026): pendurado de cabeça para baixo na
    // árvore de frutinhas do canto direito da margem do rio, sempre
    // comendo frutinha, concentrado em comer mais. Fala pouco, mas
    // sempre com muita sabedoria. Asas enroladas no corpo, frutinha
    // na boca e outra nas patinhas, mastigando devagar.
    const mastiga = Math.sin(t / 340) * 0.55;
    const balanca = Math.sin(t / 1900) * 0.045;
    ctx.save();
    ctx.translate(x, y - 26);
    ctx.scale(1.3, 1.3);
    ctx.rotate(balanca);
    // Galho da árvore de frutinhas de onde ele pende, com frutinhas.
    ctx.strokeStyle = "#5d3a1a";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-17, -3.5);
    ctx.quadraticCurveTo(0, 0.5, 17, -4.5);
    ctx.stroke();
    for (const [bx, by] of [[-13, 1.5], [-7.5, 3.4], [9, 2.6], [14.5, 0.6]] as const) {
      ellipse(ctx, bx, by, 2.5, 2.5, "#e879f9");
      ellipse(ctx, bx + 0.7, by + 0.8, 1.4, 1.4, "rgba(162,28,175,0.65)");
      rect(ctx, bx - 0.9, by - 1.3, 1.4, 1.4, "#ffffff");
      ellipse(ctx, bx + 2.1, by - 1.8, 2, 1.25, "#14b8a6");
    }
    // Pezinhos agarrando o galho.
    ctx.strokeStyle = "#120a26";
    ctx.lineWidth = 2.2;
    for (const fx of [-3.6, 3.6]) {
      ctx.beginPath();
      ctx.moveTo(fx, 4.5);
      ctx.lineTo(fx, -0.6);
      ctx.moveTo(fx - 2, 0.8);
      ctx.quadraticCurveTo(fx, -2.2, fx + 2, 0.8);
      ctx.stroke();
    }
    // Asas enroladas no corpo, em gota, com membrana riscada.
    polyStroke(ctx, [
      [-3.4, 3], [-10.5, 9], [-9.6, 20], [-4.6, 27.5], [0, 29.5],
      [4.6, 27.5], [9.6, 20], [10.5, 9], [3.4, 3],
    ], "#17102a", "rgba(196,181,253,0.55)", 1.1);
    poly(ctx, [
      [-3.4, 3], [-10.5, 9], [-9.6, 20], [-4.6, 27.5], [0, 29.5], [0, 3],
    ], "#241a3d");
    ctx.strokeStyle = "rgba(139,92,246,0.45)";
    ctx.lineWidth = 1.05;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(side * 2.4, 6 + i * 2);
        ctx.quadraticCurveTo(side * (7.6 - i), 13 + i * 3.4, side * (4.6 - i * 0.8), 24 - i * 1.6);
        ctx.stroke();
      }
    }
    ellipse(ctx, -3.4, 10, 3.6, 2.2, "rgba(139,92,246,0.3)");
    // Cabeça de cabeça para baixo, orelhas apontando para baixo.
    const hy = 27.5 + mastiga * 0.4;
    poly(ctx, [[-4.6, hy + 1.5], [-6.4, hy + 8.6], [-1.6, hy + 4.4]], "#17102a");
    poly(ctx, [[4.6, hy + 1.5], [6.4, hy + 8.6], [1.6, hy + 4.4]], "#17102a");
    poly(ctx, [[-4.2, hy + 2.8], [-5.4, hy + 7], [-2.2, hy + 4.4]], "#6b5a8f");
    poly(ctx, [[4.2, hy + 2.8], [5.4, hy + 7], [2.2, hy + 4.4]], "#6b5a8f");
    ellipse(ctx, 0, hy, 6.2, 5.8, "#1e1436");
    ellipse(ctx, -1.8, hy - 2.2, 3.6, 2.4, "rgba(139,92,246,0.32)");
    // Olhos sábios: abertos e calmos aguardando; semicerrados,
    // concentrado em comer, nos outros dias.
    if (aguardando) {
      ellipse(ctx, -2.5, hy + 0.6, 1.5, 1.8, "#fbbf24");
      ellipse(ctx, 2.5, hy + 0.6, 1.5, 1.8, "#fbbf24");
      ellipse(ctx, -2.5, hy + 0.6, 0.65, 1.35, "#120a26");
      ellipse(ctx, 2.5, hy + 0.6, 0.65, 1.35, "#120a26");
      rect(ctx, -3.1, hy - 0.5, 0.9, 0.9, "#ffffff");
      rect(ctx, 1.9, hy - 0.5, 0.9, 0.9, "#ffffff");
    } else {
      ctx.strokeStyle = "rgba(251,191,36,0.85)";
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      for (const ex of [-2.5, 2.5]) {
        ctx.beginPath();
        ctx.arc(ex, hy - 0.4, 1.7, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
    }
    // Focinho com frutinha na boca, mastigando; outra frutinha
    // segurada nas patinhas, para comer em seguida.
    ellipse(ctx, 0, hy + 3.6, 3.1, 2.3, "#2a1c4d");
    ellipse(ctx, 0, hy + 5 + mastiga, 2.7, 2.7, "#e879f9");
    ellipse(ctx, 0.8, hy + 5.8 + mastiga, 1.5, 1.5, "rgba(162,28,175,0.65)");
    rect(ctx, -1, hy + 3.6 + mastiga, 1.4, 1.4, "#ffffff");
    ellipse(ctx, -7.6, 21.5, 2.9, 2.9, "#f472b6");
    ellipse(ctx, -6.8, 22.3, 1.6, 1.6, "rgba(162,28,175,0.6)");
    rect(ctx, -8.6, 20.1, 1.4, 1.4, "#ffffff");
    ctx.strokeStyle = "#120a26";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5.4, 18.5);
    ctx.quadraticCurveTo(-8.2, 19.6, -7.8, 21.4);
    ctx.stroke();
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y + 10, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 40, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "trapinha" || npc.key === "lume") {
    // Farrapa e Seu Brasa (Rafa, 23/12/2026; ele renomeado de
    // Labaredas para Lume e, em 24/12/2026, para Seu Brasa):
    // moram no Salão Grande e NÃO podem ter a mesma sprite. Ela,
    // bem bonita e bem feminina: cabelo comprido ondulado, olhos
    // azul-céu, laço no cabelo e saia rodada de trapos. Ele, de
    // calça e bota, sádico e brincalhão, com a chama na mão. Os
    // dois continuam só sombra, como A Dama.
    const trapinha = npc.key === "trapinha";
    const sway = aguardando
      ? Math.sin(t / 1100 + (trapinha ? 0 : 2.2)) * 0.9
      : Math.sin(t / 2400 + (trapinha ? 0 : 2.2)) * 0.4;
    const shadow = "rgba(16,8,36,0.88)";
    const shadowSoft = "rgba(30,16,64,0.82)";
    ellipse(ctx, x + 3, y + 2, 13, 3.6, "rgba(6,3,18,0.6)");
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    ctx.scale(1.1, 1.1);
    ctx.rotate(sway * 0.007);
    if (trapinha) {
      // Farrapa bem bonita e bem feminina (Rafa, 23/12/2026):
      // cabelo COMPRIDO e identificável, caindo ondulado até a
      // cintura, olhos azul-céu bem azuis, cintura marcada — e a
      // saia de trapos que a Rafa amou, rodada e em camadas.
      // Cabelo comprido atrás do corpo: massa ondulada até a cintura,
      // com as pontas em cachinhos desiguais.
      poly(ctx, [
        [-4.6, -49], [4.6, -49], [7.6, -44], [6.4, -38], [8.4, -32],
        [6.8, -27], [8.4, -23.5], [6, -20.5], [3.4, -23.6], [0.8, -20.2],
        [-1.8, -23.8], [-4.4, -20.6], [-6.4, -23.8], [-8.4, -25],
        [-6.9, -28], [-8.5, -33], [-6.5, -38.5], [-7.7, -44.5],
      ], shadow);
      // Brilho violeta descendo pelas ondas do cabelo.
      ctx.strokeStyle = "rgba(139,92,246,0.55)";
      ctx.lineWidth = 1.15;
      ctx.lineCap = "round";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 5.6, -45);
        ctx.quadraticCurveTo(side * 7.4, -36, side * 5.9, -27);
        ctx.quadraticCurveTo(side * 7.2, -25, side * 5.6, -21.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(side * 3.4, -47.5);
        ctx.quadraticCurveTo(side * 4.6, -38, side * 3.8, -29);
        ctx.stroke();
      }
      // Perninhas finas aparecendo sob a barra e sapatinhos de ponta.
      ctx.strokeStyle = shadow;
      ctx.lineWidth = 2.7;
      ctx.beginPath();
      ctx.moveTo(-2.9, -7);
      ctx.lineTo(-3.3, -1.2);
      ctx.moveTo(2.9, -7);
      ctx.lineTo(3.5, -1.2);
      ctx.stroke();
      poly(ctx, [[-4.9, -1.4], [-1.6, -1.4], [-0.9, 0.4], [-5.6, 0.4]], "#7c3aed");
      poly(ctx, [[1.9, -1.4], [5.2, -1.4], [6.1, 0.4], [1.2, 0.4]], "#7c3aed");
      // Saia de trapos rodada, em camadas, barra rasgada em pontas
      // desiguais — os trapos que a Rafa amou, agora bem rodados.
      poly(ctx, [
        [-3.1, -26], [3.1, -26], [7.6, -14], [11.2, -6.2], [8, -4],
        [5.8, -8.8], [3.1, -3.4], [0.4, -8.4], [-2.3, -3.2],
        [-5, -9], [-7.8, -3.8], [-11.2, -6.5], [-7.6, -14],
      ], shadow);
      poly(ctx, [
        [-3.1, -26], [0.6, -26], [2.2, -13], [4.6, -5.2], [2.8, -3.8],
        [0.4, -8.2], [-2, -3.6], [-4.4, -8.8], [-5.6, -13.5],
      ], shadowSoft);
      // Contorno lilás seguindo as pontas dos trapos da barra.
      ctx.strokeStyle = "rgba(196,181,253,0.65)";
      ctx.lineWidth = 1.05;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-11.2, -6.5);
      ctx.lineTo(-7.8, -3.8);
      ctx.lineTo(-5, -9);
      ctx.lineTo(-2.3, -3.2);
      ctx.lineTo(0.4, -8.4);
      ctx.lineTo(3.1, -3.4);
      ctx.lineTo(5.8, -8.8);
      ctx.lineTo(8, -4);
      ctx.lineTo(11.2, -6.2);
      ctx.stroke();
      // Remendos lilás e rosados costurados nos trapos, com pontinhos.
      for (const [px, py, pw, ph, cor] of [
        [-7.4, -15.5, 4.8, 4.4, "rgba(139,92,246,0.55)"],
        [3.4, -13, 4.4, 4, "rgba(244,114,182,0.42)"],
        [-2.2, -21.5, 4, 3.6, "rgba(56,189,248,0.4)"],
        [-5.6, -9.6, 3.8, 3.2, "rgba(244,114,182,0.38)"],
      ] as const) {
        rect(ctx, px, py, pw, ph, cor);
        ctx.strokeStyle = "rgba(237,233,254,0.7)";
        ctx.lineWidth = 0.8;
        ctx.setLineDash([1.6, 1.4]);
        ctx.strokeRect(px + 0.7, py + 0.7, pw - 1.4, ph - 1.4);
        ctx.setLineDash([]);
      }
      // Faixa marcando a cintura, com lacinho de lado.
      poly(ctx, [[-3.4, -27.6], [3.4, -27.6], [3.1, -24.9], [-3.1, -24.9]], "#7c3aed");
      poly(ctx, [[3.2, -26.2], [6.4, -28.2], [6.2, -24.6]], "#a78bfa");
      poly(ctx, [[3.2, -26.2], [6.6, -24], [4.4, -22.6]], "#8b5cf6");
      ellipse(ctx, 3.3, -26.2, 1.15, 1.15, "#c4b5fd");
      // Tronco de cintura fina e ombros delicados, decote coração.
      poly(ctx, [
        [-4.3, -35.2], [-4.9, -31.6], [-3.2, -27.4], [3.2, -27.4],
        [4.9, -31.6], [4.3, -35.2], [1.8, -36.6], [0, -34.9], [-1.8, -36.6],
      ], shadow);
      ellipse(ctx, 0, -34.6, 2.5, 1.7, shadowSoft);
      // Colarzinho com pingente azul-céu, combinando com os olhos.
      ctx.strokeStyle = "rgba(196,181,253,0.8)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(0, -36.4, 2.7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ellipse(ctx, 0, -33.4, 1.05, 1.3, "#38bdf8");
      rect(ctx, -0.45, -34.1, 0.8, 0.8, "#e0f2fe");
      // Braços finos e graciosos: um na cintura, o outro acenando.
      ctx.strokeStyle = shadow;
      ctx.lineWidth = 2.9;
      ctx.lineCap = "round";
      const aceno = aguardando ? Math.sin(t / 300) * 2.2 : 0;
      ctx.beginPath();
      ctx.moveTo(-4.5, -34.2);
      ctx.quadraticCurveTo(-8.8, -30.5, -6.2, -26.4);
      ctx.moveTo(4.5, -34.2);
      ctx.quadraticCurveTo(8.6, -36.8, 9.4 + aceno, -41.6);
      ctx.stroke();
      ellipse(ctx, -6, -26.1, 1.95, 1.7, shadowSoft);
      ellipse(ctx, 9.6 + aceno, -42.3, 2, 1.8, shadowSoft);
      // Dedinhos do aceno.
      ctx.strokeStyle = shadowSoft;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      for (const dx of [-1.3, 0, 1.3]) {
        ctx.moveTo(9.6 + aceno + dx, -43.4);
        ctx.lineTo(9.6 + aceno + dx * 1.5, -45.2);
      }
      ctx.stroke();
      // Rosto oval de queixinho fino, sem virar gente de verdade:
      // continua sombra, só que bonita.
      ellipse(ctx, 0, -40.8, 4.35, 5.45, shadowSoft);
      poly(ctx, [[-3.4, -37.6], [3.4, -37.6], [0, -34.9]], shadowSoft);
      // Franja de lado e mechas da frente emoldurando o rosto,
      // caindo até o peito com cachinho na ponta.
      poly(ctx, [
        [-4.9, -43.5], [-4.4, -48.6], [0, -50.2], [4.4, -48.6],
        [4.9, -43.5], [3.2, -45.6], [0.6, -44.2], [-2.4, -45.9],
      ], shadow);
      for (const side of [-1, 1]) {
        poly(ctx, [
          [side * 4.9, -44.5], [side * 6.3, -38], [side * 5.5, -31.5],
          [side * 4, -29.8], [side * 4.6, -34.5], [side * 3.9, -40],
        ], shadow);
        ctx.strokeStyle = "rgba(139,92,246,0.6)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(side * 4.9, -30.4, 1.45, Math.PI * 0.1, Math.PI * 1.55);
        ctx.stroke();
        // Brinco azul-céu pendurado.
        ellipse(ctx, side * 4.55, -37.4, 0.85, 1.15, "#38bdf8");
        rect(ctx, side * 4.55 - 0.35, -38, 0.7, 0.7, "#e0f2fe");
      }
      // Laço grande no cabelo, de ladinho.
      poly(ctx, [[2.6, -49.2], [7.6, -52.4], [7.2, -47.2]], "#ec4899");
      poly(ctx, [[2.6, -49.2], [7.8, -46.4], [4.6, -44.8]], "#db2777");
      ellipse(ctx, 2.8, -48.4, 1.5, 1.5, "#f9a8d4");
    } else {
      // Seu Brasa de CALÇA (Rafa, 23/12/2026: "tira essa saia dele
      // pelo amor"): nada de manto até o chão — pernas separadas,
      // cinto, barra da calça e bota aparecendo.
      // Pernas da calça, separadas, com o vão entre elas.
      poly(ctx, [
        [-5.4, -23], [-0.7, -23], [-1.3, -12], [-1.7, -3.4],
        [-5.9, -3.4], [-6.1, -12],
      ], shadow);
      poly(ctx, [
        [0.7, -23], [5.4, -23], [6.3, -12], [6.1, -3.4],
        [1.9, -3.4], [1.5, -12],
      ], shadow);
      poly(ctx, [[-5.4, -23], [-2.9, -23], [-3.4, -3.4], [-5.9, -3.4], [-6.1, -12]], shadowSoft);
      poly(ctx, [[0.7, -23], [3, -23], [3.6, -3.4], [1.9, -3.4], [1.5, -12]], shadowSoft);
      // Costura lateral e barra dobrada da calça.
      ctx.strokeStyle = "rgba(196,181,253,0.45)";
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-5.7, -21);
      ctx.lineTo(-5.9, -6.4);
      ctx.moveTo(5.9, -21);
      ctx.lineTo(6.1, -6.4);
      ctx.stroke();
      rect(ctx, -6.15, -6.2, 4.7, 2.9, "rgba(76,52,143,0.85)");
      rect(ctx, 1.65, -6.2, 4.7, 2.9, "rgba(76,52,143,0.85)");
      // Botas de ponta com fivela âmbar.
      poly(ctx, [[-6.2, -3.6], [-1.4, -3.6], [-1.1, -0.6], [0.4, 0.5], [-6.9, 0.5]], "#120a26");
      poly(ctx, [[1.7, -3.6], [6.4, -3.6], [6.7, -0.6], [8.2, 0.5], [1.2, 0.5]], "#120a26");
      rect(ctx, -4.6, -2.7, 1.7, 1.3, "#f59e0b");
      rect(ctx, 3.4, -2.7, 1.7, 1.3, "#f59e0b");
      // Cinto com fivela grande, segurando a calça.
      rect(ctx, -5.6, -25.6, 11.2, 3, "#2a1a52");
      rect(ctx, -1.7, -25.3, 3.4, 2.4, "#f59e0b");
      rect(ctx, -0.85, -24.75, 1.7, 1.3, "#2a1a52");
      // Tronco largo de ombros quadrados, camisa aberta no peito.
      poly(ctx, [
        [-6.6, -34.5], [6.6, -34.5], [5.6, -25.2], [-5.6, -25.2],
      ], shadow);
      poly(ctx, [[-2.6, -34.8], [2.6, -34.8], [0, -28.6]], shadowSoft);
      ctx.strokeStyle = "rgba(196,181,253,0.4)";
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-2.6, -34.8);
      ctx.lineTo(0, -28.6);
      ctx.lineTo(2.6, -34.8);
      ctx.stroke();
      // Um braço com a mão no bolso da calça, outro levantado com a chama.
      ctx.strokeStyle = shadow;
      ctx.lineWidth = 3.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-6.4, -33);
      ctx.quadraticCurveTo(-9.4, -27.5, -5.6, -23.6);
      ctx.moveTo(6.4, -33);
      ctx.quadraticCurveTo(10.6, -34, 11.4, -38.6);
      ctx.stroke();
      // Bolso da calça onde a mão some.
      ctx.strokeStyle = "rgba(196,181,253,0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(-4.9, -23.4, 2.3, Math.PI * 0.05, Math.PI * 0.75);
      ctx.stroke();
      ellipse(ctx, 11.5, -39.3, 2.4, 2.1, shadowSoft);
      // Cabeça sem rosto, cabelo penteado para trás com pontas de
      // chama e barba curta na sombra do queixo.
      ellipse(ctx, 0, -38.2, 5.2, 6, shadowSoft);
      poly(ctx, [
        [-5.4, -40.2], [-4.4, -46.7], [-1.8, -43.7], [0.4, -48.3],
        [2.8, -43.9], [5.6, -46.5], [5.4, -39.7], [3.2, -42.1], [-3.4, -42.1],
      ], shadow);
      poly(ctx, [
        [-4.3, -35.6], [-2.4, -32.9], [0, -32.4], [2.4, -32.9],
        [4.3, -35.6], [3.1, -34.6], [0, -33.9], [-3.1, -34.6],
      ], "rgba(16,8,36,0.75)");
    }
    // Olhos dela: azul-céu, bem azul (Rafa, 23/12/2026), grandes e
    // com cílios. Os dele: estreitos, de quem já pensou uma maldade.
    const hy = trapinha ? -40.8 : -38.5;
    const glow = aguardando ? 0.78 + 0.22 * Math.sin(t / 640) : 0.48;
    if (trapinha) {
      for (const ex of [-1.95, 1.95]) {
        ellipse(ctx, ex, hy, 1.45, 1.75, "#f0f9ff");
        ellipse(ctx, ex, hy + 0.15, 1.12, 1.42, "#38bdf8");
        ellipse(ctx, ex, hy + 0.35, 0.62, 0.9, "#0369a1");
        ellipse(ctx, ex, hy + 0.35, 0.34, 0.55, "#082f49");
        rect(ctx, ex - 0.55, hy - 0.85, 0.85, 0.85, "#ffffff");
        rect(ctx, ex + 0.35, hy + 0.55, 0.5, 0.5, "rgba(224,242,254,0.9)");
      }
      // Cílios bem marcados, com a pontinha levantada de lado.
      ctx.strokeStyle = "rgba(16,8,36,0.95)";
      ctx.lineCap = "round";
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const ex = side * 1.95;
        ctx.moveTo(ex - 1.45, hy - 0.7);
        ctx.quadraticCurveTo(ex, hy - 2.15, ex + 1.45, hy - 0.7);
        ctx.moveTo(ex + side * 1.35, hy - 0.85);
        ctx.lineTo(ex + side * 2.25, hy - 1.7);
        ctx.moveTo(ex + side * 0.75, hy - 1.65);
        ctx.lineTo(ex + side * 1.15, hy - 2.6);
        ctx.moveTo(ex - side * 0.55, hy - 1.8);
        ctx.lineTo(ex - side * 0.65, hy - 2.7);
      }
      ctx.stroke();
      // Bochechas rosadas.
      ellipse(ctx, -3.35, hy + 2.5, 1.35, 0.95, `rgba(244,114,182,${0.28 + glow * 0.18})`);
      ellipse(ctx, 3.35, hy + 2.5, 1.35, 0.95, `rgba(244,114,182,${0.28 + glow * 0.18})`);
    } else {
      ellipse(ctx, -1.9, hy, 1.05, 0.9, `rgba(216,204,247,${glow})`);
      ellipse(ctx, 1.9, hy, 1.05, 0.9, `rgba(216,204,247,${glow})`);
    }
    ctx.strokeStyle = `rgba(237,233,254,${0.42 + glow * 0.4})`;
    ctx.lineCap = "round";
    if (trapinha) {
      // Sobrancelhas arqueadas, uma levantada de leve, e boca
      // rosada com sorriso torto, divertida.
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-3.4, hy - 3.5);
      ctx.quadraticCurveTo(-1.95, hy - 4.4, -0.55, hy - 3.6);
      ctx.moveTo(0.55, hy - 3.15);
      ctx.quadraticCurveTo(1.95, hy - 3.9, 3.35, hy - 3.05);
      ctx.stroke();
      ctx.strokeStyle = `rgba(249,168,212,${0.65 + glow * 0.35})`;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(0.55, hy + 3.15, 2.15, Math.PI * 0.14, Math.PI * 0.8);
      ctx.stroke();
      ellipse(ctx, 0.4, hy + 4.35, 1.25, 0.55, "rgba(236,72,153,0.55)");
    } else {
      // Sobrancelha inclinada e sorriso sádico, de canto.
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-3.5, hy - 3.3);
      ctx.lineTo(-0.7, hy - 2);
      ctx.moveTo(3.5, hy - 3.3);
      ctx.lineTo(0.7, hy - 2);
      ctx.arc(1.1, hy + 3.2, 2.6, Math.PI * 0.08, Math.PI * 0.62);
      ctx.stroke();
    }
    if (!trapinha) {
      // A chama na mão dele, tremendo que nem vela do salão.
      const flick = 0.85 + 0.15 * Math.sin(t / 150) * Math.sin(t / 57);
      ellipse(ctx, 11.5, -46.5, 7.6, 7.6, `rgba(239,68,68,${0.16 * flick})`);
      ellipse(ctx, 11.5, -46.5, 4.6, 4.6, `rgba(248,113,113,${0.2 * flick})`);
      poly(ctx, [
        [8.6, -40.6], [9.8, -48.5 * flick - 1.5], [11.5, -53.5 * flick],
        [13.2, -48.5 * flick - 1.5], [14.4, -40.6],
      ], "#f97316");
      poly(ctx, [
        [9.9, -40.6], [10.7, -46.5 * flick - 1.2], [11.5, -49.8 * flick],
        [12.3, -46.5 * flick - 1.2], [13.1, -40.6],
      ], "#fbbf24");
      ellipse(ctx, 11.5, -42.6, 1.5, 2.4 * flick, "#fff7cc");
    }
    // Névoa roxa subindo pela barra (padrão das sombras).
    for (let i = 0; i < 4; i++) {
      const rise = aguardando ? ((t / 2200 + i / 4) % 1) * 9 : i * 2.2;
      ellipse(ctx, -6 + i * 4, -1 - rise, 3.4, 1.7, `rgba(124,92,246,${0.22 - rise * 0.016})`);
    }
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 28, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - (trapinha ? 66 : 66), npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "rico") {
    // Homem Rico (Rafa, 24/12/2026): só a sombra de um homem de
    // capa — por dentro é VELUDO DOURADO, a peça que a Rafa
    // definiu. O resto é sombra, no padrão das outras silhuetas
    // humanas. Mudou-se para A Rua (Rafa, 26/12/2026), de charuto
    // na mão.
    const sway = aguardando ? Math.sin(t / 1300) * 0.7 : Math.sin(t / 2400) * 0.4;
    const shadow = "rgba(16,8,36,0.92)";
    const shadowSoft = "rgba(30,16,64,0.88)";
    groundShadow(ctx, x, y + 2, 17, 0.26);
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    // CAPA INTEIRA ATRÁS DELE (Rafa, 26/12/2026, reforço da mesma
    // data): um pano SÓ, contínuo, atrás do corpo inteiro —
    // cobre ele todo por trás, dos ombros até os pés, sem corte,
    // sem divisão e sem vão no meio. Nada de duas abas
    // separadas: fora escuro num polígono único e o veludo
    // dourado de dentro também num polígono único, por trás do
    // tronco e das pernas, emoldurando ele inteiro. MAIS CURTA
    // (Rafa, 26/12/2026): a bainha acaba NA LINHA DO PÉ dele
    // (y ≈ 0, sola das botas) — não desce mais até embaixo dos
    // pés nem encosta na sombra do chão.
    poly(ctx, [[-5.5, -34], [5.5, -34], [15, 0.5], [-15, 0.5]], shadow);
    poly(ctx, [[-4.5, -33], [4.5, -33], [13, -0.3], [-13, -0.3]], "#b8860b");
    poly(ctx, [[-3, -32], [3, -32], [10.7, -1], [-10.7, -1]], "#d4a017");
    poly(ctx, [[-1.2, -31], [1.2, -31], [3.5, -1.5], [-3.5, -1.5]], "rgba(245,197,66,0.5)");
    // Tronco de sombra por cima da capa, pernas e botas.
    poly(ctx, [[-4.4, -33], [4.4, -33], [3.8, -13], [-3.8, -13]], shadowSoft);
    rect(ctx, -3.6, -13, 3, 11, shadow);
    rect(ctx, 0.6, -13, 3, 11, shadow);
    ellipse(ctx, -2.1, -1.2, 2.6, 1.1, shadow);
    ellipse(ctx, 2.1, -1.2, 2.6, 1.1, shadow);
    // Braços: o esquerdo desce ao longo da capa; o direito dobra
    // vaidoso com o CHARUTO na mão (Rafa, 26/12/2026).
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4.2, -29);
    ctx.lineTo(-8, -18);
    ctx.lineTo(-7, -10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4.2, -29);
    ctx.lineTo(10.5, -24);
    ctx.lineTo(12.5, -19);
    ctx.stroke();
    // Charuto na mão direita: SÓ A SOMBRA (Rafa, 26/12/2026) —
    // silhueta escura igual ao resto do corpo, sem cor e sem
    // anilha. O único colorido é a PONTA VERMELHA, que ACENDE E
    // APAGA pulsando (brasa de tragada), com fumacinha subindo.
    ctx.save();
    ctx.translate(12.5, -19);
    ctx.rotate(-0.55);
    rect(ctx, 0, -1.3, 7.2, 2.6, shadow);
    ctx.restore();
    const ember = 0.5 + 0.5 * Math.sin(t / 620);
    ellipse(ctx, 16.6, -22.4, 1.15, 1.15, `rgba(239,68,68,${0.15 + 0.85 * ember})`);
    ellipse(ctx, 16.6, -22.4, 0.5, 0.5, `rgba(255,120,120,${ember})`);
    for (let i = 0; i < 3; i++) {
      const rise = ((t / 2600 + i / 3) % 1) * 9;
      ellipse(
        ctx,
        17.4 + Math.sin(t / 700 + i * 2.1) * 1.3 + rise * 0.22,
        -24 - rise,
        1.5 + rise * 0.16,
        1.1 + rise * 0.1,
        `rgba(216,204,247,${0.34 - rise * 0.032})`,
      );
    }
    // Cabeça de sombra, queixo erguido.
    ellipse(ctx, 0, -38.5, 5.4, 6.2, shadowSoft);
    ellipse(ctx, -1.6, -40.5, 3.2, 3.4, "rgba(76,52,143,0.5)");
    // Rosto (Rafa, 25/12/2026 — "põe um rosto nele"): sem boquinha
    // e sem sobrancelha (Rafa, 25/12/2026 — "tira a boquinha e a
    // sobrancelha do homem rico"). Olhos iguais aos da Dama e do
    // Mestre (Rafa, 25/12/2026): CHEIOS e APAGADINHOS — elipses
    // lilás preenchidas, sem pupila e sem branco, com o brilho
    // baixo que só acende um pouco mais aguardando conversa.
    const glowRico = aguardando ? 0.7 + 0.25 * Math.sin(t / 700) : 0.4;
    ellipse(ctx, -1.9, -38.6, 1.05, 1.35, `rgba(196,181,253,${glowRico})`);
    ellipse(ctx, 1.9, -38.6, 1.05, 1.35, `rgba(196,181,253,${glowRico})`);
    // Chapéu de aba reta DOURADO E PRETO (correção da Rafa,
    // 25/12/2026): o branco com listra vermelha é só do Malandro e
    // da Malandra — o do Homem Rico é copa dourada, aba preta e
    // listra horizontal preta.
    ellipse(ctx, 0, -43.4, 10.5, 1.9, "#17102a"); // aba reta preta
    rect(ctx, -5.4, -48.6, 10.8, 5.4, "#d4a017"); // copa dourada
    rect(ctx, -5.4, -48.6, 10.8, 1.6, "#f5c542"); // brilho de veludo no topo
    rect(ctx, -5.4, -45.4, 10.8, 2.2, "#17102a"); // listra horizontal preta
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 30, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 55, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "malandro") {
    // O Malandro (Rafa, 24/12/2026): só a sombra de um homem, com
    // as peças que a Rafa definiu — blusa listrada branca e
    // vermelha e chapéu de aba reta branco com listra horizontal
    // vermelha. Encostado, de lado, conversa mole.
    const sway = aguardando ? Math.sin(t / 1100) * 0.8 : Math.sin(t / 2200) * 0.45;
    const shadow = "rgba(16,8,36,0.92)";
    groundShadow(ctx, x, y + 2, 12, 0.25);
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    ctx.rotate(-0.045); // encostado, de lado
    // Pernas de sombra, uma cruzada na frente da outra.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 4.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2.5, -16);
    ctx.lineTo(-4.5, -1.5);
    ctx.moveTo(2.5, -16);
    ctx.lineTo(6.5, -6);
    ctx.lineTo(3.5, -1.2);
    ctx.stroke();
    // Blusa listrada branca e vermelha (listras horizontais).
    poly(ctx, [[-6.2, -33], [6.2, -33], [5.4, -15.5], [-5.4, -15.5]], "#f5f3ff");
    rect(ctx, -6, -30.5, 12, 3.1, "#dc2626");
    rect(ctx, -5.8, -24.4, 11.6, 3.1, "#dc2626");
    rect(ctx, -5.6, -18.3, 11.2, 2.7, "#dc2626");
    // Braços de sombra, um dobrado no peito.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-5.8, -31);
    ctx.lineTo(-9.5, -21);
    ctx.lineTo(-5.5, -15.8);
    ctx.moveTo(5.8, -31);
    ctx.lineTo(9.8, -24);
    ctx.lineTo(6.2, -20.5);
    ctx.stroke();
    // Cabeça de sombra e o chapéu de aba reta branco, com a
    // listra horizontal vermelha.
    ellipse(ctx, 0, -38.5, 5.4, 6.2, "rgba(30,16,64,0.9)");
    ellipse(ctx, -1.6, -40.5, 3.2, 3.4, "rgba(76,52,143,0.5)");
    // Rosto (Rafa, 25/12/2026): uma sobrancelha levantada e o
    // sorriso de canto de quem sabe das coisas — a conversa mole
    // mora aqui. Olhos iguais aos da Dama e do Mestre (Rafa,
    // 25/12/2026): CHEIOS e APAGADINHOS — elipses lilás
    // preenchidas, sem pupila e sem branco, brilho baixo que só
    // acende um pouco mais aguardando conversa.
    const glowMalandro = aguardando ? 0.7 + 0.25 * Math.sin(t / 700) : 0.4;
    ellipse(ctx, -1.9, -38.4, 1.05, 1.35, `rgba(196,181,253,${glowMalandro})`);
    ellipse(ctx, 1.9, -38.4, 1.05, 1.35, `rgba(196,181,253,${glowMalandro})`);
    ctx.strokeStyle = "rgba(237,233,254,0.8)";
    ctx.lineWidth = 1.05;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3.3, -42.2);
    ctx.quadraticCurveTo(-1.9, -42.9, -0.7, -42.3);
    ctx.moveTo(0.7, -42.6);
    ctx.quadraticCurveTo(1.9, -43.5, 3.3, -42.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1, -34.9, 2.4, Math.PI * 0.1, Math.PI * 0.72);
    ctx.stroke();
    ellipse(ctx, 0, -43.4, 10.5, 1.9, "#f5f3ff"); // aba reta
    rect(ctx, -5.4, -48.6, 10.8, 5.4, "#f5f3ff"); // copa
    rect(ctx, -5.4, -45.4, 10.8, 2.2, "#dc2626"); // listra horizontal
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 30, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 55, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "pirata") {
    // O Pirata (Rafa, 24/12/2026): só a sombra de um homem, com a
    // peça que a Rafa definiu — o TAPA-OLHO. Bruto de maré, perto
    // do barco amarrado.
    const sway = aguardando ? Math.sin(t / 1400) * 0.6 : Math.sin(t / 2600) * 0.35;
    const shadow = "rgba(16,8,36,0.92)";
    const shadowSoft = "rgba(30,16,64,0.88)";
    groundShadow(ctx, x, y + 2, 12.5, 0.26);
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    // Pernas firmes de sombra, botas de marinheiro.
    rect(ctx, -4.4, -15, 3.6, 13.5, shadow);
    rect(ctx, 0.8, -15, 3.6, 13.5, shadow);
    ellipse(ctx, -2.6, -1.2, 3, 1.2, shadow);
    ellipse(ctx, 2.6, -1.2, 3, 1.2, shadow);
    // Tronco largo de sombra, faixa na cintura.
    poly(ctx, [[-6.4, -34], [6.4, -34], [5.4, -14.5], [-5.4, -14.5]], shadowSoft);
    rect(ctx, -5.7, -19.5, 11.4, 2.6, "#7f1d2d");
    // Braços cruzados de sombra.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-6, -31.5);
    ctx.lineTo(4.5, -24);
    ctx.moveTo(6, -31.5);
    ctx.lineTo(-4.5, -24);
    ctx.stroke();
    // Cabeça de sombra com barba rala e o tapa-olho: faixa
    // diagonal e o tampão preto sobre o olho.
    ellipse(ctx, 0, -39.5, 5.8, 6.6, shadowSoft);
    poly(ctx, [[-5.6, -36.5], [5.6, -36.5], [3.8, -31.5], [-3.8, -31.5]], shadow);
    ellipse(ctx, -1.7, -41.5, 3.4, 3.6, "rgba(76,52,143,0.5)");
    ctx.strokeStyle = "#0a0616";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5.6, -44.5);
    ctx.lineTo(5.8, -37.5);
    ctx.stroke();
    ellipse(ctx, 2.4, -40.4, 2.5, 2.9, "#0a0616");
    // O olho bom, atento.
    ellipse(ctx, -2.4, -40.4, 0.95, 1.25, "#ede9fe");
    ellipse(ctx, -2.4, -40.4, 0.45, 0.8, "#0a0616");
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 30, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 51, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "malandra") {
    // A Malandra (Rafa, 24/12/2026): só a sombra de uma mulher,
    // com as peças que a Rafa definiu — saia vermelha e camiseta
    // branca. Pose nova (Rafa, 25/12/2026): saiu do barril — agora
    // fica DE PÉ, de MÃOS NA CINTURA, bem pertinho do Malandro e
    // ESPELHANDO a pose dele, só que virada pra ele: ele encosta
    // inclinado para um lado (rotate -0.045, perna cruzada para
    // um lado), ela inclina ao contrário (+0.045) com a perna
    // cruzada ao contrário e o cabelo caindo do lado dele.
    const sway = aguardando ? Math.sin(t / 1100) * 0.8 : Math.sin(t / 2200) * 0.45;
    const shadow = "rgba(16,8,36,0.92)";
    groundShadow(ctx, x, y + 2, 12, 0.25);
    ctx.save();
    ctx.translate(x + sway * 0.4, y);
    ctx.rotate(0.045); // espelho do Malandro: inclinada pra ele
    // Pernas de sombra saindo da saia, uma cruzada na frente da
    // outra — espelhadas em relação às dele.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(2.4, -13);
    ctx.lineTo(4.4, -1.5);
    ctx.moveTo(-2.4, -13);
    ctx.lineTo(-6.2, -5.8);
    ctx.lineTo(-3.4, -1.2);
    ctx.stroke();
    // Saia vermelha rodada, da cintura até acima dos joelhos.
    poly(ctx, [[-5, -24.5], [5, -24.5], [8.8, -12.2], [-8.8, -12.2]], "#dc2626");
    poly(ctx, [[-5, -24.5], [0, -24.5], [-3.2, -12.2], [-8.8, -12.2]], "#b91c1c");
    // Camiseta branca, do ombro até a cintura.
    poly(ctx, [[-5.2, -33], [5.2, -33], [5, -24.2], [-5, -24.2]], "#f5f3ff");
    // MÃOS NA CINTURA DE VERDADE (correção da Rafa, 25/12/2026,
    // pelo print dela: "a mão dela tá no rosto"): os dois braços
    // bem dobrados, cotovelos longe para fora e as mãos pousadas
    // na cintura, no topo da saia — bem longe do rosto.
    ctx.strokeStyle = shadow;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-4.9, -31.8);
    ctx.lineTo(-10.6, -26);
    ctx.lineTo(-5.4, -23.2);
    ctx.moveTo(4.9, -31.8);
    ctx.lineTo(10.6, -26);
    ctx.lineTo(5.4, -23.2);
    ctx.stroke();
    ellipse(ctx, -5.4, -23, 2.1, 1.7, shadow);
    ellipse(ctx, 5.4, -23, 2.1, 1.7, shadow);
    // Cabeça de sombra nas mesmas proporções da dele. SEM mecha
    // de cabelo caindo ao lado do rosto: no print da Rafa a mecha
    // comprida colada na bochecha lia como uma mão no rosto —
    // o cabelo dela agora fica todo embaixo do chapéu.
    ellipse(ctx, 0, -38.5, 5.2, 6, "rgba(30,16,64,0.9)");
    ellipse(ctx, -1.6, -40.5, 3.1, 3.3, "rgba(76,52,143,0.5)");
    // Rosto (Rafa, 25/12/2026): bochechas rosadas de leve e o
    // sorriso de canto virado pra ele. Olhos iguais aos da Dama
    // e do Mestre (Rafa, 25/12/2026): CHEIOS e APAGADINHOS —
    // elipses lilás preenchidas, sem pupila, sem branco e sem
    // cílios, brilho baixo que só acende um pouco mais
    // aguardando conversa.
    const glowMalandra = aguardando ? 0.7 + 0.25 * Math.sin(t / 700) : 0.4;
    ellipse(ctx, -1.85, -38.6, 1, 1.3, `rgba(196,181,253,${glowMalandra})`);
    ellipse(ctx, 1.85, -38.6, 1, 1.3, `rgba(196,181,253,${glowMalandra})`);
    ctx.strokeStyle = "rgba(237,233,254,0.8)";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3.2, -42.2);
    ctx.quadraticCurveTo(-1.85, -42.9, -0.7, -42.3);
    ctx.moveTo(0.7, -42.3);
    ctx.quadraticCurveTo(1.85, -42.9, 3.2, -42.2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(249,168,212,0.75)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(-0.5, -34.9, 2.2, Math.PI * 0.14, Math.PI * 0.8);
    ctx.stroke();
    ellipse(ctx, -3.4, -36.2, 1.25, 0.85, "rgba(244,114,182,0.3)");
    ellipse(ctx, 3.4, -36.2, 1.25, 0.85, "rgba(244,114,182,0.3)");
    // Chapéu de aba reta igual ao do Malandro (Rafa, 25/12/2026):
    // branco com listra horizontal vermelha, nas mesmas
    // coordenadas do chapéu dele — o par combina.
    ellipse(ctx, 0, -43.4, 10.5, 1.9, "#f5f3ff"); // aba reta
    rect(ctx, -5.4, -48.6, 10.8, 5.4, "#f5f3ff"); // copa
    rect(ctx, -5.4, -45.4, 10.8, 2.2, "#dc2626"); // listra horizontal
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 30, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 55, npc.nome, aguardando, t);
    return;
  }
  if (npc.key === "pantera") {
    // Pantera Preta (Rafa, 24/12/2026; redesenho 26/12/2026 a
    // pedido dela pelo print): SENTADA sobre as duas patas
    // traseiras, mais "em pézinho", postura de TIGRÃO — peito
    // erguido, patas da frente retas que nem colunas, cabeça alta
    // na frente da clareira da Floresta, bem no caminho. Nada de
    // gatinho deitado: o corpo comprido e baixo antigo saiu.
    // E os olhos ficaram mais MISTERIOSOS: amendoados e
    // estreitados sob a pálpebra pesada, âmbar com fenda, sem o
    // olhão redondo e aceso de antes.
    const breath = Math.sin(t / 2100) * 0.5;
    groundShadow(ctx, x, y + 2.5, 17, 0.3);
    ctx.save();
    ctx.translate(x, y);
    // Rabo comprido: sai de trás da anca, contorna o chão pelo
    // lado e descansa na frente, a ponta mexendo devagar.
    ctx.strokeStyle = "#120b24";
    ctx.lineWidth = 3.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(9, -7);
    ctx.quadraticCurveTo(17.5, -3.5, 15.5, -0.8);
    ctx.quadraticCurveTo(13.5, 1.2, 8.5, 0.9);
    ctx.stroke();
    const tip = Math.sin(t / 1500) * 1.1;
    ellipse(ctx, 7.2, 0.6 + tip * 0.4, 2.1, 1.5, "#120b24");
    // Ancas das patas traseiras: os dois coxões dobrados dos
    // lados de quem senta sobre as patas, com as patas traseiras
    // plantadas no chão apontando para a frente.
    ellipse(ctx, -8.6, -6.2, 6.6, 8.2, "#120b24");
    ellipse(ctx, 8.6, -6.2, 6.6, 8.2, "#120b24");
    ellipse(ctx, -9.6, -1, 5.2, 1.9, "#1e1436");
    ellipse(ctx, 9.6, -1, 5.2, 1.9, "#1e1436");
    // Torso erguido: quadril embaixo, peito largo em cima,
    // respirando fundo e devagar — silhueta de felino grande
    // sentado, não de gato enrolado.
    ellipse(ctx, 0, -16.5 + breath * 0.2, 11.2, 11.6 + breath * 0.3, "#120b24");
    ellipse(ctx, 0, -23.5 + breath * 0.2, 9.4, 8.6, "#17102e");
    ellipse(ctx, -3.4, -26.5 + breath * 0.2, 5.2, 3.6, "rgba(139,92,246,0.26)");
    // Patas da frente RETAS, verticais que nem colunas do peito
    // até o chão, juntinhas no meio — a pose "em pézinho" dela.
    ellipse(ctx, -4.4, -8.6, 2.7, 8.4, "#17102e");
    ellipse(ctx, 4.4, -8.6, 2.7, 8.4, "#17102e");
    ellipse(ctx, -4.4, -0.9, 3.5, 1.8, "#1e1436");
    ellipse(ctx, 4.4, -0.9, 3.5, 1.8, "#1e1436");
    // Cabeça alta no topo do peito, olhando para quem entra.
    const hx = 0;
    const hy = -36.5 + breath * 0.3;
    poly(ctx, [[hx - 7, hy - 2.6], [hx - 7.8, hy - 8.2], [hx - 2.4, hy - 6]], "#120b24");
    poly(ctx, [[hx + 2.4, hy - 6], [hx + 7.8, hy - 8.2], [hx + 7, hy - 2.6]], "#120b24");
    ellipse(ctx, hx, hy, 8.2, 6.9, "#17102e");
    ellipse(ctx, hx - 2.2, hy - 2.8, 4.6, 2.9, "rgba(139,92,246,0.3)");
    // Focinho fechado, nariz preto, mais curto e sério.
    ellipse(ctx, hx, hy + 3.6, 3.4, 2.1, "#0d0820");
    ellipse(ctx, hx - 0.9, hy + 2.5, 1.15, 0.85, "#050310");
    // Olhos MISTERIOSOS (Rafa, 26/12/2026): amendoados,
    // estreitos, com a pálpebra de cima pesada cobrindo o terço
    // alto do olho e a sobrancelha de sombra por cima — âmbar
    // fundo com pupila de fenda fina; o brilho é um pontinho só.
    // Quase nunca pisca.
    const blink = Math.sin(t / 3400) > 0.985;
    for (const ex of [hx - 3.6, hx + 3.6]) {
      if (blink) {
        ctx.strokeStyle = "#0d0820";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ex - 2, hy - 0.9);
        ctx.lineTo(ex + 2, hy - 0.9);
        ctx.stroke();
      } else {
        // Amêndoa âmbar estreita.
        ellipse(ctx, ex, hy - 0.7, 2.35, 1.5, "#d97706");
        ellipse(ctx, ex, hy - 0.8, 2, 1.28, "#fbbf24");
        // Pupila de fenda fina, vertical.
        ellipse(ctx, ex, hy - 0.8, 0.5, 1.15, "#120b24");
        // Pálpebra pesada: a sombra de cima cobre o terço alto
        // do olho e desce num traço sério por cima dele.
        ellipse(ctx, ex, hy - 2.15, 2.6, 0.95, "#17102e");
        ctx.strokeStyle = "#0d0820";
        ctx.lineWidth = 1.15;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ex - 2.5, hy - 1.85);
        ctx.quadraticCurveTo(ex, hy - 2.6, ex + 2.5, hy - 1.85);
        ctx.stroke();
        // Um pontinho de brilho só, pequeno e baixo.
        rect(ctx, ex - 1.1, hy - 1.15, 0.8, 0.8, "rgba(255,247,204,0.9)");
      }
    }
    ctx.restore();
    if (aguardando) drawSparkles(ctx, x, y - 46, t, 3, "#2ee66b");
    npcNameTag(ctx, x, y - 50, npc.nome, aguardando, t);
    return;
  }
  // Zé Névoa: sapo preto com bolinhas brancas e olho preto, sem aura
  // nem sombra em volta (Rafa, 23/12/2026, pela foto de referência:
  // sapo preto brilhante, manchas brancas irregulares pelo corpo e
  // pelas pernas, olho grande preto).
  const bob = aguardando ? Math.abs(Math.sin(t / 700)) * 1.4 : Math.sin(t / 1600) * 0.5;
  // Pernas traseiras pretas com bolinhas brancas.
  for (const side of [-1, 1]) {
    ellipse(ctx, x + side * 7.8, y - 1.4 - bob, 3.7, 2.2, "#0d0a18");
    ellipse(ctx, x + side * 8.6, y - 2 - bob, 0.85, 0.7, "#f5f3ff");
    ellipse(ctx, x + side * 6.9, y - 0.9 - bob, 0.6, 0.5, "#e9e4ff");
    ellipse(ctx, x + side * 9.3, y - 0.8 - bob, 0.5, 0.42, "#f5f3ff");
  }
  // Corpo preto brilhante, barriga um tom acima e brilho no lombo.
  ellipse(ctx, x, y - 4.6 - bob, 8.8, 6.1, "#14101f");
  ellipse(ctx, x - 1.8, y - 6.6 - bob, 5.8, 3.9, "#1e1830");
  ellipse(ctx, x - 3.4, y - 8.4 - bob, 3.2, 1.7, "rgba(196,181,253,0.35)");
  ellipse(ctx, x, y - 2.6 - bob, 4.8, 3, "#2a2144");
  // Bolinhas brancas irregulares pelo corpo e pela cabeça.
  const bolinhas: Array<[number, number, number, number]> = [
    [-6.4, -6.8, 1, 0.85], [-4.6, -3.4, 0.75, 0.62], [-7.2, -4.2, 0.6, 0.5],
    [6.2, -7, 0.95, 0.8], [7.1, -4.6, 0.65, 0.55], [4.9, -3.2, 0.7, 0.58],
    [-2.2, -9.2, 0.62, 0.5], [2.4, -9.4, 0.58, 0.48], [0.2, -1.6, 0.55, 0.45],
    [-5.6, -8.6, 0.5, 0.42], [5.8, -9, 0.48, 0.4],
  ];
  for (const [dx, dy, rx, ry] of bolinhas) {
    ellipse(ctx, x + dx, y + dy - bob, rx, ry, "#f5f3ff");
  }
  for (const side of [-1, 1]) {
    // Olhão preto no topo da cabeça: preto sobre preto, com brilho
    // branco pequeno e um fio lilás em volta para ler no pixel art.
    ellipse(ctx, x + side * 4.1, y - 10.6 - bob, 3, 3, "#14101f");
    ellipse(ctx, x + side * 4.1, y - 10.6 - bob, 2.05, 2.05, "#050308");
    ctx.strokeStyle = "rgba(196,181,253,0.55)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(x + side * 4.1, y - 10.6 - bob, 2.05, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    if (aguardando) {
      rect(ctx, x + side * 4.1 - 1.15, y - 11.9 - bob, 1.1, 1.1, "#ffffff");
      rect(ctx, x + side * 4.1 + 0.55, y - 10.1 - bob, 0.6, 0.6, "rgba(255,255,255,0.85)");
    } else {
      rect(ctx, x + side * 4.1 - 1, y - 11.7 - bob, 0.9, 0.9, "rgba(255,255,255,0.9)");
      // Pálpebra descendo um pouco quando não está esperando conversa.
      ctx.strokeStyle = "#14101f";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x + side * 4.1, y - 11.5 - bob, 1.65, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
  }
  // Sorriso bem-humorado.
  ctx.strokeStyle = "rgba(237,233,254,0.85)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, y - 6.2 - bob, 3.6, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  if (aguardando) drawSparkles(ctx, x, y - 13, t, 3, "#2ee66b");
  npcNameTag(ctx, x, y - 20 - bob, npc.nome, aguardando, t);
}

function drawCemetery(
  ctx: Ctx2D,
  activity: SceneActivity,
  hour: number,
  worried: boolean,
  t: number,
  ghostPos: { x: number; y: number },
  ghostVelX: number,
  objects: WorldObjectView[],
  fx: SceneFx = EMPTY_FX,
) {
  const attached = objects.filter(
    (o) =>
      o.sceneId === "cemiterio" &&
      (o.state === "carregando" || o.state === "usando" || o.state === "nas_costas"),
  );
  const tilt = clamp(ghostVelX * 0.012, -0.14, 0.14);

  // --- Chão-mapa: terra/grama roxa texturizada, sem grade marcada. ---
  dottedGround(ctx, "#55348f", "#7c55c4", "#3d2272", 0, H, "cemiterio");
  scatterGroundDebris(ctx, "cemiterio", 1200);
  // Manchas de luz espectral sobre o chão (aura fantasmagórica).
  for (let i = 0; i < 6; i++) {
    const px = 40 + ((i * 97) % 240);
    const py = 52 + ((i * 53) % 120);
    ellipse(ctx, px, py, 26, 9, i % 2 ? "rgba(167,139,250,0.16)" : "rgba(94,234,212,0.09)");
  }

  // --- Caminhos de pedras irregulares: cruz de ruas do mapa
  // (norte-sul do portão até o fundo, leste-oeste no meio) feita de
  // lajes desencontradas com musgo nas juntas, desenhadas no chão. ---
  const flagstone = (x: number, y: number, rx: number, ry: number, seed: number) => {
    softPatch(ctx, x + 1, y + ry * 0.42, rx * 1.08, ry * 0.8, "36,18,74", 0.42);
    const tones = ["#8b74c9", "#9d86d6", "#7c63b8", "#a78bfa"];
    ellipse(ctx, x, y, rx, ry, tones[seed % tones.length] as string);
    softPatch(ctx, x - rx * 0.28, y - ry * 0.34, rx * 0.58, ry * 0.46, "216,204,247", 0.5);
    softPatch(ctx, x + rx * 0.34, y + ry * 0.36, rx * 0.5, ry * 0.4, "76,52,143", 0.42);
    outlineEllipse(ctx, x, y, rx, ry, "rgba(46,16,101,0.34)", 1.1);
    for (let i = 0; i < 5; i++) {
      rect(
        ctx,
        x - rx * 0.6 + hash01(seed + i * 13) * rx * 1.2,
        y - ry * 0.55 + hash01(seed + i * 19) * ry * 1.1,
        1.5, 1.5,
        i % 2 ? "rgba(237,233,254,0.55)" : "rgba(46,16,101,0.4)",
      );
    }
    if (seed % 3 === 0) ellipse(ctx, x + rx * 0.72, y + ry * 0.55, 3.4, 1.8, "rgba(20,184,166,0.5)");
  };
  // Base escura das ruas (a junta entre as lajes) com bordas irregulares.
  rect(ctx, 139, 0, 42, H, "rgba(52,29,99,0.55)");
  rect(ctx, 0, 99, W, 22, "rgba(52,29,99,0.55)");
  let stoneSeed = 0;
  for (let ty = 8; ty < H; ty += 13) {
    for (const tx of [149, 160, 171]) {
      stoneSeed += 1;
      flagstone(tx + (hash01(stoneSeed * 7) - 0.5) * 3, ty + (hash01(stoneSeed * 11) - 0.5) * 3, 7.6, 5.6, stoneSeed);
    }
  }
  for (let tx = 10; tx < W; tx += 14) {
    if (tx > 128 && tx < 192) continue; // cruzamento vira praça
    stoneSeed += 1;
    flagstone(tx, 104.5 + (hash01(stoneSeed * 7) - 0.5) * 2.4, 7.8, 4.6, stoneSeed);
    stoneSeed += 1;
    flagstone(tx + 6, 115.5 + (hash01(stoneSeed * 11) - 0.5) * 2.4, 7.4, 4.4, stoneSeed);
  }
  // Praça central onde os caminhos se cruzam: anéis de lajes ao
  // redor do Cruzeiro de almas, marco do cemitério.
  ellipse(ctx, 160, 110, 38, 18.5, "#6d55a8");
  outlineEllipse(ctx, 160, 110, 38, 18.5, "rgba(46,16,101,0.6)", 1.8);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    flagstone(160 + Math.cos(a) * 30, 110 + Math.sin(a) * 13.5, 7.4, 4.6, 200 + i);
  }
  ellipse(ctx, 160, 110, 25, 11, "#9d86d6");
  outlineEllipse(ctx, 160, 110, 25, 11, "rgba(46,16,101,0.45)", 1.4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    flagstone(160 + Math.cos(a) * 17.5, 110 + Math.sin(a) * 7.6, 6.2, 3.9, 240 + i);
  }

  // --- Covinhas em planta: monte de terra fofa irregular no chão
  // (norte-sul), cercado de pedras, com a lápide em pé na cabeceira
  // norte e flores no pé. A cova deita no chão, a lápide fica em pé. ---
  const gravePlot = (x: number, y: number) => {
    const seed = Math.round(x * 3 + y * 7);
    softPatch(ctx, x + 1.5, y + 13, 19, 13.5, "36,18,74", 0.45);
    poly(ctx, [
      [x - 15, y + 3], [x - 11, y - 1.5], [x + 9, y - 2], [x + 15, y + 4],
      [x + 13, y + 20], [x + 6, y + 24], [x - 8, y + 23.5], [x - 14.5, y + 17],
    ], "#3d2272");
    poly(ctx, [
      [x - 12.5, y + 4], [x - 8, y + 1], [x + 7.5, y + 0.5], [x + 12.5, y + 5],
      [x + 10.5, y + 18.5], [x + 4, y + 21.5], [x - 6.5, y + 21], [x - 12, y + 15.5],
    ], "#4a2c85");
    ellipse(ctx, x - 2, y + 9, 8.5, 6.5, "rgba(95,58,166,0.75)");
    ellipse(ctx, x + 4, y + 15, 6.5, 4.6, "rgba(61,34,114,0.7)");
    for (let i = 0; i < 22; i++) {
      rect(
        ctx,
        x - 11 + hash01(seed + i * 13) * 22,
        y + 2 + hash01(seed + i * 19) * 19,
        1.7, 1.7,
        i % 3 === 0 ? "#8452e8" : i % 3 === 1 ? "#2e1a56" : "rgba(181,122,58,0.5)",
      );
    }
    // Pedras contornando a covinha e tufos nas bordas.
    for (let i = 0; i < 9; i++) {
      const px = x - 14 + i * 3.5;
      pebble(ctx, px, y + 23.6 + (i % 2) * 1.2, 1.7, seed + i);
    }
    pebble(ctx, x - 15.4, y + 11, 1.9, seed + 21);
    pebble(ctx, x + 15.2, y + 12, 1.8, seed + 23);
    grassTuft(ctx, x - 13.5, y + 21, 0.8, seed + 31);
    grassTuft(ctx, x + 13, y + 6, 0.75, seed + 37);
    // Flores plantadas no pé da covinha.
    for (const [fx, fy, c] of [[x + 9, y + 19, "#f472b6"], [x - 8.5, y + 17.5, "#c084fc"]] as Array<[number, number, string]>) {
      rect(ctx, fx - 0.7, fy, 1.4, 4, "#2dd4bf");
      ellipse(ctx, fx, fy - 1.8, 2.7, 2.3, c);
      rect(ctx, fx - 0.8, fy - 2.6, 1.6, 1.6, "#fde68a");
    }
  };
  // Cada lápide/árvore desenhada é o sólido de mesmo id no registro:
  // área ocupada, profundidade e desenho vêm da mesma fonte.
  const tombstones: Array<[string, number, number, number, boolean]> = [
    ["lapide-noroeste", 110, 66, 0.95, false],
    ["lapide-cruz-oeste", 70, 150, 1, true],
    ["lapide-pensar", 110, 160, 0.95, false], // Lápide de pensar
    ["lapide-leste", 230, 156, 0.95, false],
    ["lapide-cruz-leste", 286, 140, 1, true],
    ["lapide-fundo", 40, 66, 0.85, false],
    ["cova-vizinha", 208, 188, 0.95, false], // a vizinha dele
    ["cova-dele", 234, 188, 0.8, false], // a covinha dele, ao lado dela
  ];
  for (const [, tx, ty] of tombstones) gravePlot(tx, ty);

  // --- Cerca de ferro no perímetro do mapa (atrás: norte, oeste, leste).
  // Postes em pé ancorados na borda dos tiles, com trilhos — contorno do
  // terreno, não parede de fundo nem horizonte. ---
  const fencePost = (x: number, y: number) => {
    ellipse(ctx, x + 1, y + 2.2, 3.4, 1.3, "rgba(36,18,74,0.35)");
    rect(ctx, x - 1.5, y - 13, 3, 15, "#2a1650");
    rect(ctx, x - 1.5, y - 13, 1.1, 15, "#6d55a8");
    rect(ctx, x + 0.7, y - 13, 0.8, 15, "#180b38");
    poly(ctx, [[x - 2.5, y - 13], [x, y - 18], [x + 2.5, y - 13]], "#4c348f");
    poly(ctx, [[x - 2.5, y - 13], [x, y - 18], [x, y - 13]], "#7c63b8");
    ellipse(ctx, x, y - 10.6, 1.15, 1.15, "#8b74c9");
    // Hera roxa subindo em alguns postes.
    if (Math.round(x + y) % 3 === 0) {
      ellipse(ctx, x - 2.3, y - 5.5, 2.1, 2.8, "rgba(109,63,209,0.85)");
      ellipse(ctx, x + 2.2, y - 8.6, 1.8, 2.4, "rgba(45,212,191,0.6)");
      ellipse(ctx, x - 2.8, y - 9.8, 1.5, 1.9, "rgba(139,92,246,0.8)");
    }
    grassTuft(ctx, x + 3.4, y + 2.6, 0.62, Math.round(x * 3 + y));
  };
  const fenceRail = (x: number, y: number, w: number, h: number) => {
    rect(ctx, x, y, w, h, "#2a1650");
    rect(ctx, x, y, w, 0.9, "#6d55a8");
  };
  fenceRail(8, 12, W - 16, 2.6);
  fenceRail(8, 19, W - 16, 2.6);
  for (let x = 14; x <= W - 12; x += 15) fencePost(x, 24);
  fenceRail(8, 12, 2.6, H - 24);
  fenceRail(W - 10.6, 12, 2.6, H - 24);
  for (let y = 40; y <= H - 14; y += 17) { fencePost(11, y); fencePost(W - 11, y); }
  // Pilastras dos cantos de pedra, com bola roxa e musgo.
  for (const [cx, cy] of [[11, 24], [W - 11, 24]] as Array<[number, number]>) {
    groundShadow(ctx, cx, cy + 3, 6.5, 0.22);
    rect(ctx, cx - 3.6, cy - 18, 7.2, 21, "#341d63");
    rect(ctx, cx - 3.6, cy - 18, 2.2, 21, "#5b4391");
    stoneTexture(ctx, cx - 3.6, cy - 18, 7.2, 21, Math.round(cx), 10);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(cx - 3.6, cy - 18, 7.2, 21);
    ellipse(ctx, cx, cy - 20, 4.4, 4.4, "#7c4de0");
    ellipse(ctx, cx - 1.4, cy - 21.6, 1.8, 1.5, "#c4b5fd");
    outlineEllipse(ctx, cx, cy - 20, 4.4, 4.4, INK, 1.3);
  }

  // --- Jardim de rosas (Rafa, 23/12/2026): no fundo, colado na cerca
  // por dentro, no canto superior esquerdo, cabendo entre o começo da
  // cerca e a estrada. São 7 rosas verticais pequenas por linha, com
  // 3 repetições para cada cor, nesta ordem: vermelho, preto, amarelo,
  // dourada, branca e cor de rosa — 18 fileiras verticais no canteiro.
  // Arbustos de fruta e troncos saíram da Praça neste mesmo pedido.
  {
    // Canteiro de terra escura com borda de folhinhas (Rafa,
    // 23/12/2026: tirar as pedras do jardim — a intenção é ele ser
    // bonito; as lápides ao redor ficam).
    rect(ctx, 15, 27, 120, 37, "#2e1a56");
    rect(ctx, 17, 29, 116, 33, "#3d2272");
    rect(ctx, 17, 29, 116, 2, "rgba(196,181,253,0.35)");
    for (let i = 0; i < 24; i++) {
      const fx2 = 18 + i * 5;
      const fy2 = 63.2 + (i % 2) * 1.1;
      ellipse(ctx, fx2, fy2, 2.1, 1.1, i % 2 ? "#15803d" : "#166534");
      ellipse(ctx, fx2 + 1.2, fy2 - 0.7, 1.3, 0.8, "#22c55e");
    }
    const coresRosas: Array<{ petala: string; miolo: string; brilho: string }> = [
      { petala: "#ef4444", miolo: "#991b1b", brilho: "#fca5a5" }, // vermelho
      { petala: "#17102a", miolo: "#3b2d5e", brilho: "#a78bfa" }, // preto
      { petala: "#fde047", miolo: "#eab308", brilho: "#fef9c3" }, // amarelo
      { petala: "#f59e0b", miolo: "#b45309", brilho: "#fcd34d" }, // dourada
      { petala: "#ffffff", miolo: "#e6defa", brilho: "#c4b5fd" }, // branca
      { petala: "#f9a8d4", miolo: "#ec4899", brilho: "#fce7f3" }, // cor de rosa
    ];
    coresRosas.forEach((cor, corIndex) => {
      for (let repeticao = 0; repeticao < 3; repeticao++) {
        const coluna = corIndex * 3 + repeticao;
        const x = 21 + coluna * 6.35;
        for (let linha = 0; linha < 7; linha++) {
          const y = 31.5 + linha * 4.9;
          const balanco = Math.sin(t / 900 + coluna * 0.7 + linha) * 0.35;
          // Caule vertical e folha verde.
          rect(ctx, x + balanco - 0.4, y + 1.4, 0.8, 3.1, "#166534");
          ellipse(ctx, x + balanco + 1.5, y + 3.1, 1.5, 0.8, "#22c55e");
          // Cabeça da rosa: pétala, miolo enrolado e brilho.
          ellipse(ctx, x + balanco, y, 2.35, 2.35, cor.petala);
          ellipse(ctx, x + balanco, y, 1.35, 1.35, cor.miolo);
          ellipse(ctx, x + balanco - 0.5, y - 0.5, 0.75, 0.75, cor.brilho);
          outlineEllipse(ctx, x + balanco, y, 2.35, 2.35, "rgba(24,12,46,0.55)", 0.7);
        }
      }
    });
  }

  // --- Sprites em pé ancorados pela base, ordenados pelo Y (profundidade
  // RPG: quem está mais ao sul passa na frente de quem está ao norte). ---
  const ghostBaseY = ghostPos.y + GHOST_BASE_OFFSET;
  const trees: Array<[string, number, number, number, boolean]> = [
    ["arvore-sudoeste", 26, 176, 19, false],
    ["arvore-oeste", 34, 128, 19, false],
  ];
  const uprightDrawables: DepthDrawable[] = [
    ...tombstones.map(([id, tx, ty, ts, cross]) => ({
      baseY: solidBaseY("cemiterio", id),
      draw: () => drawTombstone(ctx, tx, ty, ts, cross),
    })),
    ...trees.map(([id, tx, ty, tr, berries]) => ({
      baseY: solidBaseY("cemiterio", id),
      draw: () => drawRoundTree(ctx, tx, ty, tr, berries, t),
    })),
  ];

  // Travesseiro no chão (dormir), com costura e
  // sombra — chão plano, ele deita ao lado/por cima da borda.
  groundShadow(ctx, 46, 125, 10.5, 0.18);
  ellipse(ctx, 46, 122, 9.6, 4.9, "#e6defa");
  ellipse(ctx, 46, 121.2, 9, 4.4, "#ffffff");
  ellipse(ctx, 42.5, 120.4, 4.6, 2.2, "rgba(196,181,253,0.55)");
  outlineEllipse(ctx, 46, 122, 9.6, 4.9, "rgba(59,33,96,0.5)", 1.4);
  outlineEllipse(ctx, 46, 121.6, 7.4, 3.4, "rgba(167,139,250,0.6)", 1);

  const drawCruzeiro = () => {
  // --- Cruzeiro de almas: monumento central do cemitério, bem no meio do
  // mapa onde os caminhos se cruzam. Cruz de pedra lilás sobre pedestal e
  // três degraus, aura roxa fantasmagórica e lanternas rosas nos
  // cantos da base. É marco do lugar, não personagem: nenhuma alma
  // aparece — continua só ele e o cemitério. Oclusão pela base/Y como nas
  // construções: atrás, o cruzeiro tampa ele; na frente, ele tampa a base.
  const cx = 160;
  const baseY = 118; // pé dos degraus (sul)
  const aura = 0.16 + 0.05 * Math.sin(t / 700);
  ellipse(ctx, cx, 74, 30, 42, `rgba(167,139,250,${aura})`);
  ellipse(ctx, cx, 74, 19, 30, `rgba(94,234,212,${aura * 0.55})`);
  groundShadow(ctx, cx, baseY + 2, 32, 0.22);
  // Degraus de pedra em planta oblíqua: tampo claro, frente sul escura.
  const step = (x: number, y: number, w: number, top: string, front: string) => {
    // Lateral sombreada no leste: o degrau ganha espessura de pedra.
    rect(ctx, x + 2.4, y + 2, w, 12, "rgba(52,29,99,0.85)");
    rect(ctx, x, y, w, 6, top);
    rect(ctx, x, y + 6, w, 6, front);
    rect(ctx, x, y, w, 1.6, "rgba(237,233,254,0.6)");
    rect(ctx, x, y + 10.6, w, 1.4, "rgba(36,18,74,0.45)");
    // Juntas entre os blocos do degrau e textura da pedra.
    for (let jx = x + 11; jx < x + w - 4; jx += 12) {
      rect(ctx, jx, y + 1, 1.3, 10, "rgba(46,16,101,0.4)");
    }
    stoneTexture(ctx, x, y, w, 12, Math.round(x + y), 22);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, w, 12);
  };
  step(cx - 26, 106, 52, "#8b74c9", "#6d55a8");
  step(cx - 20, 97, 40, "#9d86d6", "#7c63b8");
  step(cx - 14, 88, 28, "#b7a6e3", "#8b74c9");
  // Pedestal com capitel e placa de inscrição.
  rect(ctx, cx - 5.6, 68, 16, 24, "#6d55a8");
  rect(ctx, cx - 8, 66, 16, 24, "#a78bfa");
  rect(ctx, cx + 3, 66, 5, 24, "#8452e8");
  rect(ctx, cx - 8, 66, 2.4, 24, "#d8ccf7");
  stoneTexture(ctx, cx - 8, 66, 16, 24, 913, 20);
  // Moldura do pedestal e hera subindo pela pedra.
  ctx.strokeStyle = "rgba(76,52,143,0.65)";
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx - 6.2, 68.4, 12.4, 19.2);
  for (let i = 0; i < 5; i++) {
    ellipse(ctx, cx - 7.4 + (i % 2) * 2.4, 86 - i * 3.6, 2.1, 2.7, i % 2 ? "rgba(20,184,166,0.6)" : "rgba(109,63,209,0.75)");
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - 8, 66, 16, 24);
  rect(ctx, cx - 11, 61, 22, 6, "#c4b5fd");
  rect(ctx, cx - 11, 61, 22, 1.8, "#ede9fe");
  ctx.strokeRect(cx - 11, 61, 22, 6);
  rect(ctx, cx - 5, 74, 10, 8, "#6d55a8");
  rect(ctx, cx - 3.4, 76, 6.8, 1.4, "rgba(237,233,254,0.75)");
  rect(ctx, cx - 2.4, 79, 4.8, 1.4, "rgba(237,233,254,0.55)");
  // Cruz de pedra: haste e braços lilases com sombra violeta no leste.
  rect(ctx, cx - 3.6, 30, 7.2, 34, "#c4b5fd");
  rect(ctx, cx + 1.2, 30, 2.4, 34, "#8b5cf6");
  rect(ctx, cx - 3.6, 30, 1.8, 34, "#ede9fe");
  rect(ctx, cx - 11.6, 43, 28, 7, "#8b74c9");
  rect(ctx, cx - 1.2, 32, 7.2, 34, "#8b74c9");
  rect(ctx, cx - 14, 41, 28, 7, "#c4b5fd");
  rect(ctx, cx + 10, 41, 4, 7, "#8b5cf6");
  rect(ctx, cx - 14, 41, 28, 1.8, "#ede9fe");
  stoneTexture(ctx, cx - 3.6, 30, 7.2, 34, 977, 14);
  stoneTexture(ctx, cx - 14, 41, 28, 7, 991, 14);
  ellipse(ctx, cx - 11.5, 42, 3.2, 1.9, "rgba(20,184,166,0.55)");
  ellipse(ctx, cx + 2.2, 31.2, 2.6, 1.6, "rgba(45,212,191,0.5)");
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.strokeRect(cx - 3.6, 30, 7.2, 34);
  ctx.strokeRect(cx - 14, 41, 28, 7);
  // Sem argola/círculo brilhando no encontro dos braços da cruz
  // (pedido da Rafa, 23/12/2026): só a cruz de pedra, limpa.
  // Lanternas rosas nos cantos dos degraus, como as do mausoléu.
  for (const lx of [cx - 23, cx + 18]) {
    const flick = 0.78 + 0.22 * Math.sin(t / 180 + lx);
    ellipse(ctx, lx + 2.4, 104, 7.5, 7.5, `rgba(244,114,182,${0.26 * flick})`);
    rect(ctx, lx - 0.6, 98.6, 6, 2, "#341d63");
    rect(ctx, lx, 100, 4.8, 7.6, "#4a3577");
    rect(ctx, lx + 1.1, 101.4, 2.6, 4.4, `rgba(249,168,212,${flick})`);
    rect(ctx, lx + 2.1, 101.4, 0.8, 4.4, "rgba(52,29,99,0.7)");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(lx, 100, 4.8, 7.6);
  }
  // Flores roxas e rosas ao pé dos degraus.
  for (const [fx, fy, c] of [
    [cx - 29, 116, "#f472b6"],
    [cx + 27, 115, "#c084fc"],
    [cx - 17, 120, "#c084fc"],
    [cx + 15, 120.5, "#f472b6"],
  ] as Array<[number, number, string]>) {
    rect(ctx, fx - 0.7, fy, 1.4, 4, "#6d3fd1");
    ellipse(ctx, fx, fy - 1.6, 2.5, 2.1, c);
    rect(ctx, fx - 0.7, fy - 2.3, 1.4, 1.4, "#fde68a");
  }

  };

  // --- Velas no pé do Cruzeiro de almas: grupos de velas pretas,
  // brancas e bicolores (metade preta, metade branca) acesas nos dois
  // lados da frente dos degraus, chamas tremulando e brilho suave no
  // chão roxo. Decoração do cenário — não são objetos de carregar. A
  // profundidade segue a base/Y dos sólidos das velas: na frente delas
  // ele tampa as velas; atrás do Cruzeiro, tudo tampa ele. ---
  const drawCandles = () => {
    type VelaTipo = "preta" | "branca" | "bicolor";
    // [x do centro, baseY, altura, tipo, fase do tremor]
    const velas: Array<[number, number, number, VelaTipo, number]> = [
      // Grupo oeste (fileira de trás, depois a da frente)
      [142.5, 121, 12, "bicolor", 0.0],
      [147.5, 120.5, 9, "preta", 1.7],
      [152.5, 121, 13, "branca", 3.1],
      [140, 124.5, 7.5, "branca", 2.3],
      [145, 125, 10, "preta", 4.4],
      [150, 124.5, 8, "bicolor", 5.6],
      [154.5, 125, 6.5, "preta", 0.9],
      // Grupo leste
      [167.5, 121, 13, "branca", 2.8],
      [172.5, 120.5, 9.5, "bicolor", 4.9],
      [177.5, 121, 11.5, "preta", 1.2],
      [165.5, 125, 7, "preta", 5.1],
      [170, 124.5, 9, "branca", 0.5],
      [175, 125, 10.5, "bicolor", 3.7],
      [180, 124.5, 7.5, "branca", 6.0],
    ];
    // Poça de luz quente no chão, respirando devagar.
    const pool = 0.13 + 0.03 * Math.sin(t / 520);
    ellipse(ctx, 147, 124, 15, 4.6, `rgba(251,191,36,${pool})`);
    ellipse(ctx, 173, 124, 15, 4.6, `rgba(251,191,36,${pool})`);
    for (const [vx, vBase, vH, tipo, fase] of velas) {
      const w = 3.4;
      const top = vBase - vH;
      groundShadow(ctx, vx, vBase + 0.8, 3.4, 0.18);
      // Corpo da vela: preta, branca ou bicolor (metade/metade no
      // comprimento), com faixa de luz no lado oeste.
      const metade = (x: number, cor: string) => rect(ctx, x, top, w / 2, vH, cor);
      if (tipo === "preta") {
        metade(vx - w / 2, "#3b2d52");
        metade(vx, "#241a33");
      } else if (tipo === "branca") {
        metade(vx - w / 2, "#f5f0ff");
        metade(vx, "#cfc4ea");
      } else {
        metade(vx - w / 2, "#f5f0ff");
        metade(vx, "#241a33");
      }
      // Topo derretido e gota de cera escorrendo.
      ellipse(ctx, vx, top + 0.4, w / 2, 1.1, tipo === "preta" ? "#4a3a66" : "#ede9fe");
      rect(ctx, vx - w / 2 + 0.5, top + 1, 1, 2.6, tipo === "branca" ? "#e6defa" : "rgba(237,233,254,0.35)");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.strokeRect(vx - w / 2, top, w, vH);
      // Pavio e chama tremulando: brilho suave, chama laranja e
      // miolo amarelo-claro, cada vela no seu ritmo.
      const tremor = Math.sin(t / 95 + fase * 2.1) * 0.55 + Math.sin(t / 47 + fase) * 0.25;
      const chamaH = 3.6 + Math.sin(t / 130 + fase * 1.7) * 0.7;
      const flick = 0.8 + 0.2 * Math.sin(t / 110 + fase * 2.6);
      ellipse(ctx, vx + tremor * 0.5, top - 2.4, 5.2, 5.2, `rgba(251,191,36,${0.16 * flick})`);
      rect(ctx, vx - 0.35, top - 1.4, 0.7, 1.6, "#1b1035");
      ellipse(ctx, vx + tremor, top - 1.6 - chamaH / 2, 1.35, chamaH / 2, `rgba(249,115,22,${0.92 * flick})`);
      ellipse(ctx, vx + tremor * 0.8, top - 1.7 - chamaH / 3.2, 0.75, chamaH / 3.4, `rgba(253,230,138,${flick})`);
    }
  };

  // Flores e tufos espalhados pelo chão.
  for (let i = 0; i < 12; i++) {
    const gx = 26 + ((i * 83) % 272);
    const gy = 44 + ((i * 47) % 138);
    if (gx > 134 && gx < 186) continue; // fora do caminho norte-sul
    if (gx > 126 && gx < 194 && gy > 86 && gy < 126) continue; // fora do Cruzeiro de almas
    rect(ctx, gx, gy, 1.8, 5, "#6d3fd1");
    rect(ctx, gx - 3, gy + 1.6, 1.6, 3.6, "#8452e8");
    rect(ctx, gx + 3, gy + 1.2, 1.6, 4, "#8452e8");
    if (i % 3 === 0) {
      ellipse(ctx, gx, gy - 2, 2.8, 2.4, i % 2 ? "#f472b6" : "#c084fc");
      rect(ctx, gx - 0.8, gy - 2.8, 1.6, 1.6, "#fde68a");
    }
  }

  // Fila de profundidade: Cruzeiro de almas, mausoléu, árvores, lápides,
  // objetos no chão e ele — ordenados pela base/Y. Na frente do mausoléu
  // (base ao sul da parede) o corpo dele tampa a construção; atrás (base
  // ao norte, banheiro) o mausoléu tampa ele. Nunca embaixo da casa.
  drawByDepth([
    ...uprightDrawables,
    { baseY: solidBaseY("cemiterio", "cruzeiro"), draw: drawCruzeiro },
    { baseY: solidBaseY("cemiterio", "velas-cruzeiro-oeste"), draw: drawCandles },
    { baseY: solidBaseY("cemiterio", "mausoleu"), draw: drawMausoleum },
    {
      baseY: solidBaseY("cemiterio", "rochas-leste"),
      draw: () => drawRockCluster(ctx, 302, 102, 0.8, 620),
    },
    ...floorDrawables(ctx, objects, "cemiterio", t, fx),
    // Familiares já incorporados (presente): na mesma fila de profundidade
    // (sólidos, ocluindo e sendo ocluídos). Quem ainda não apareceu pela
    // primeira vez não entra aqui — o cenário não o contém. Fogo e Alma
    // ficam sobre o Cruzeiro, então a base deles é logo depois da base do
    // monumento.
    ...(fx.npcs ?? [])
      .filter((n) => n.sceneId === "cemiterio" && n.presente)
      .map((n) => ({
        baseY: n.key === "fogo" || n.key === "maria" ? 119 : n.y,
        draw: () => drawNpc(ctx, n, t, fx),
      })),
    {
      baseY: ghostBaseY,
      draw: () =>
        drawGhost(ctx, ghostPos.x, ghostPos.y, tilt, activity, t, worried, attached, fx),
    },
  ]);

  function drawMausoleum() {
  // --- Mausoléu visto DE CIMA: o telhado roxo de duas águas ocupa quase
  // toda a pegada no mapa (cumeeira leste-oeste, telhas em fileiras), e só
  // uma faixa de parede aparece na borda sul, com a porta em arco e
  // as janelas — como as casinhas dos RPGs 2D. Desenhado depois dele
  // para a privacidade do banheiro atrás da construção. ---
  const mx = 262; // centro da pegada
  const roofTop = 34;
  const roofBot = 92; // beiral sul
  const wallBot = 108; // pé da parede sul
  groundShadow(ctx, mx + 3, wallBot + 3, 44, 0.26);
  // Parede sul (faixa) de blocos de pedra, com porta e janelas.
  rect(ctx, mx - 36, roofBot, 72, wallBot - roofBot, "#6d55a8");
  rect(ctx, mx - 36, roofBot, 72, 2.4, "rgba(36,18,74,0.55)"); // sombra do beiral
  for (let bx = mx - 36; bx < mx + 36; bx += 12) {
    rect(ctx, bx, roofBot, 1.4, wallBot - roofBot, "rgba(46,16,101,0.45)");
  }
  rect(ctx, mx - 36, roofBot + 8, 72, 1.4, "rgba(46,16,101,0.4)");
  stoneTexture(ctx, mx - 36, roofBot, 72, wallBot - roofBot, 1201, 30);
  rect(ctx, mx - 38, wallBot - 3.4, 76, 3.4, "#b7a6e3");
  rect(ctx, mx - 38, wallBot - 3.4, 76, 1.2, "#ede9fe");
  // Hera subindo pelos cantos da parede.
  for (let i = 0; i < 7; i++) {
    ellipse(ctx, mx - 34.5 + (i % 2) * 3, wallBot - 2 - i * 2.1, 2.4, 2.9, i % 2 ? "rgba(20,184,166,0.6)" : "rgba(109,63,209,0.8)");
    ellipse(ctx, mx + 34.5 - (i % 2) * 3, wallBot - 2 - i * 1.9, 2.2, 2.7, i % 2 ? "rgba(109,63,209,0.8)" : "rgba(45,212,191,0.55)");
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(mx - 36, roofBot, 72, wallBot - roofBot);
  // Moldura de pedra da porta em arco.
  ctx.fillStyle = "#9d86d6";
  ctx.beginPath();
  ctx.moveTo(mx - 8.4, wallBot);
  ctx.lineTo(mx - 8.4, roofBot + 6.4);
  ctx.quadraticCurveTo(mx - 8.4, roofBot - 0.6, mx, roofBot - 0.6);
  ctx.quadraticCurveTo(mx + 8.4, roofBot - 0.6, mx + 8.4, roofBot + 6.4);
  ctx.lineTo(mx + 8.4, wallBot);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#4a2c14";
  ctx.beginPath();
  ctx.moveTo(mx - 6, wallBot);
  ctx.lineTo(mx - 6, roofBot + 7);
  ctx.quadraticCurveTo(mx - 6, roofBot + 2, mx, roofBot + 2);
  ctx.quadraticCurveTo(mx + 6, roofBot + 2, mx + 6, roofBot + 7);
  ctx.lineTo(mx + 6, wallBot);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Tábuas verticais da porta, ferragens e veio da madeira.
  for (const px of [mx - 3, mx, mx + 3]) rect(ctx, px, roofBot, 1.2, wallBot - roofBot, "rgba(24,12,4,0.65)");
  rect(ctx, mx - 6, roofBot + 5.4, 12, 1.8, "#2a1650");
  rect(ctx, mx - 6, wallBot - 3.4, 12, 1.8, "#2a1650");
  rect(ctx, mx - 5, roofBot + 2, 2, wallBot - roofBot - 2, "rgba(181,122,58,0.55)");
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ellipse(ctx, mx + 3.4, roofBot + 10, 1.7, 1.7, "#fbbf24");
  ellipse(ctx, mx + 2.9, roofBot + 9.5, 0.7, 0.7, "#fef3c7");
  // Degrau de pedra na frente da porta.
  rect(ctx, mx - 10, wallBot, 20, 3.4, "#8b74c9");
  rect(ctx, mx - 10, wallBot, 20, 1.2, "#c4b5fd");
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(mx - 10, wallBot, 20, 3.4);
  for (const wx of [mx - 27, mx + 17]) {
    ellipse(ctx, wx + 5, roofBot + 8.5, 9, 7, "rgba(253,224,71,0.18)");
    rect(ctx, wx - 1.6, roofBot + 2.6, 13.2, 11.8, "#9d86d6");
    rect(ctx, wx, roofBot + 4, 10, 9, "#7dd3fc");
    poly(ctx, [[wx + 1, roofBot + 12], [wx + 5.5, roofBot + 4.6], [wx + 8, roofBot + 4.6], [wx + 3.6, roofBot + 12]], "rgba(224,242,254,0.65)");
    rect(ctx, wx + 4.2, roofBot + 4, 1.6, 9, "#4a2c14");
    rect(ctx, wx, roofBot + 7.6, 10, 1.6, "#4a2c14");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(wx, roofBot + 4, 10, 9);
  }
  // Água norte do telhado (mais escura) e água sul (mais clara), com
  // fileiras de telhas acompanhando a cumeeira.
  const ridgeY = 58;
  rect(ctx, mx - 40, roofTop, 80, ridgeY - roofTop, "#6d3fd1");
  rect(ctx, mx - 40, ridgeY, 80, roofBot - ridgeY, "#8452e8");
  // Fileiras de telhas desencontradas, com sombra sob cada fileira e
  // brilho na borda — o telhado deixa de ser bloco chapado.
  let shingleRow = 0;
  for (let y = roofTop + 3; y < roofBot - 2; y += 6.4, shingleRow++) {
    const north = y < ridgeY;
    rect(ctx, mx - 40, y + 4.6, 80, 1.9, north ? "rgba(36,14,80,0.55)" : "rgba(46,16,101,0.42)");
    rect(ctx, mx - 40, y, 80, 1.1, north ? "rgba(167,139,250,0.4)" : "rgba(216,204,247,0.45)");
    const offset = shingleRow % 2 === 0 ? 0 : 6;
    for (let x = mx - 40 + offset; x < mx + 40; x += 12) {
      rect(ctx, x, y, 1.5, 6.2, "rgba(46,16,101,0.38)");
      rect(ctx, x + 1.5, y + 1, 2, 4.6, north ? "rgba(139,92,246,0.35)" : "rgba(196,181,253,0.4)");
    }
  }
  // Musgo e sujeira acumulados no telhado antigo.
  for (let i = 0; i < 14; i++) {
    ellipse(
      ctx,
      mx - 36 + hash01(i * 31 + 7) * 72,
      roofTop + 5 + hash01(i * 37 + 11) * (roofBot - roofTop - 10),
      4.5 + hash01(i * 41) * 5, 2.4,
      i % 3 === 0 ? "rgba(20,184,166,0.4)" : "rgba(52,24,110,0.35)",
    );
  }
  // Beiral sul com sombra projetada e calha.
  rect(ctx, mx - 42, roofBot - 2.6, 84, 3.4, "#5b21b6");
  rect(ctx, mx - 42, roofBot - 2.6, 84, 1.2, "#a78bfa");
  rect(ctx, mx - 42, ridgeY - 2.6, 84, 5.2, "#5b21b6");
  rect(ctx, mx - 42, ridgeY - 2.6, 84, 1.8, "#c4b5fd");
  for (let x = mx - 40; x < mx + 40; x += 8) {
    outlineEllipse(ctx, x + 4, ridgeY, 4, 2.5, "rgba(46,16,101,0.5)", 1.1);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(mx - 40, roofTop, 80, roofBot - roofTop);
  // Cruz deitada na cumeeira e chaminé vista de cima.
  rect(ctx, mx - 1.6, ridgeY - 8, 3.2, 11, "#d8ccf7");
  rect(ctx, mx - 5, ridgeY - 5, 10, 3, "#d8ccf7");
  rect(ctx, mx + 24, roofTop + 8, 11, 11, "#b7a6e3");
  stoneTexture(ctx, mx + 24, roofTop + 8, 11, 11, 1307, 10);
  rect(ctx, mx + 26.5, roofTop + 10.5, 6, 6, "#4a3577");
  ellipse(ctx, mx + 29.5, roofTop + 13.5, 2.2, 2.2, "#241040");
  // Fumaça espectral saindo da chaminé, subindo e sumindo.
  for (let i = 0; i < 3; i++) {
    const phase = ((t / 2600 + i / 3) % 1 + 1) % 1;
    ellipse(
      ctx,
      mx + 29.5 + Math.sin(phase * 5 + i) * 2.4,
      roofTop + 9 - phase * 13,
      2 + phase * 3.4, 1.6 + phase * 2.6,
      `rgba(237,233,254,${0.34 * (1 - phase)})`,
    );
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(mx + 24, roofTop + 8, 11, 11);
  // Lanternas rosas dos lados da porta, no pé da parede.
  for (const lx of [mx - 13, mx + 9]) {
    const flick = 0.78 + 0.22 * Math.sin(t / 180 + lx);
    ellipse(ctx, lx + 2, roofBot + 7, 7, 7, `rgba(244,114,182,${0.28 * flick})`);
    rect(ctx, lx, roofBot + 3, 4.4, 7, "#4a3577");
    rect(ctx, lx + 1, roofBot + 4.4, 2.4, 4, `rgba(249,168,212,${flick})`);
  }

  }

  // --- Cerca do sul NA FRENTE da cena (primeiro plano do mapa), com o
  // portão aberto no fim do caminho: é o que vende a profundidade
  // top-down — ele anda atrás da cerca da frente. ---
  fenceRail(8, H - 16, 128, 2.6);
  fenceRail(184, H - 16, W - 192, 2.6);
  fenceRail(8, H - 9, 128, 2.6);
  fenceRail(184, H - 9, W - 192, 2.6);
  for (let x = 14; x <= W - 12; x += 15) {
    if (x > 132 && x < 188) continue; // vão do portão
    fencePost(x, H - 4);
  }
  for (const gx of [136, 184]) {
    groundShadow(ctx, gx, H - 1, 7, 0.24);
    rect(ctx, gx - 3.8, H - 25, 7.6, 24, "#341d63");
    rect(ctx, gx - 3.8, H - 25, 2.4, 24, "#5b4391");
    stoneTexture(ctx, gx - 3.8, H - 25, 7.6, 24, gx * 3, 12);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gx - 3.8, H - 25, 7.6, 24);
    ellipse(ctx, gx, H - 27.4, 4.6, 4.6, "#7c4de0");
    ellipse(ctx, gx - 1.5, H - 29, 1.9, 1.6, "#c4b5fd");
    outlineEllipse(ctx, gx, H - 27.4, 4.6, 4.6, INK, 1.3);
    // Lanterna do portão acesa.
    const flick = 0.8 + 0.2 * Math.sin(t / 190 + gx);
    ellipse(ctx, gx, H - 13, 7.5, 7.5, `rgba(253,224,71,${0.2 * flick})`);
    rect(ctx, gx - 2.4, H - 16.4, 4.8, 7, "#241040");
    rect(ctx, gx - 1.4, H - 15.2, 2.8, 4.6, `rgba(253,224,71,${flick})`);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(gx - 2.4, H - 16.4, 4.8, 7);
  }

  lightTint(ctx, hour, t, false);
  firefliesAndFog(ctx, hour, t, fx.final?.estado === "concluido");
}

// ---------------------------------------------------------------------------
// Caverna dos cristais top-down: chão de pedra lilás pontilhado, moldura de
// rocha roxa, boca da caverna no topo, cristais, lago redondo,
// cogumelos luminosos, ninho de musgo e pedra grande da privacidade.
// ---------------------------------------------------------------------------
function drawCave(
  ctx: Ctx2D,
  activity: SceneActivity,
  hour: number,
  worried: boolean,
  t: number,
  ghostPos: { x: number; y: number },
  ghostVelX: number,
  objects: WorldObjectView[],
  fx: SceneFx = EMPTY_FX,
) {
  const attached = objects.filter(
    (o) =>
      o.sceneId === "caverna" &&
      (o.state === "carregando" || o.state === "usando" || o.state === "nas_costas"),
  );
  const tilt = clamp(ghostVelX * 0.012, -0.14, 0.14);

  dottedGround(ctx, "#5d4396", "#7c63b8", "#42306e", 0, H, "caverna");
  scatterGroundDebris(ctx, "caverna", 3400);

  // Moldura de rocha ao redor (paredes da caverna vistas de cima):
  // pedregulhos facetados encostados, com veios brilhantes e
  // musgo — a parede deixa de ser bola lisa.
  const rockBlobs: Array<[number, number, number]> = [];
  for (let x = 4; x < W + 10; x += 24) {
    rockBlobs.push([x, 7, 16.5], [x + 11, H - 7, 16.5]);
  }
  for (let y = 28; y < H - 14; y += 24) {
    rockBlobs.push([5, y, 15.5], [W - 5, y + 9, 15.5]);
  }
  const drawRockFrame = (south: boolean) => {
    rockBlobs.forEach(([rx, ry, rr], i) => {
      if ((ry > H - 24) !== south) return;
      drawBoulder(ctx, rx, ry, rr, 4000 + i * 37);
      if (i % 3 === 0) {
        rect(ctx, rx - 5, ry - 3, 6.5, 2.1, i % 2 ? "rgba(94,234,212,0.75)" : "rgba(240,171,252,0.75)");
        rect(ctx, rx + 1, ry + 2.5, 4.5, 1.8, "rgba(94,234,212,0.55)");
      }
      if (i % 4 === 1) pebble(ctx, rx + rr * 0.72, ry + rr * 0.55, 2.3, 4100 + i);
    });
  };
  drawRockFrame(false);
  // Estalactites penduradas na borda norte da moldura.
  for (let i = 0; i < 7; i++) {
    const sx = 34 + i * 42 + (i % 2) * 9;
    if (sx > 128 && sx < 192) continue; // boca da caverna livre
    polyStroke(ctx, [[sx - 5.5, 12], [sx + 5.5, 12], [sx, 12 + 15 + (i % 3) * 4]], "#6d55a8", INK, 1.3);
    poly(ctx, [[sx - 5.5, 12], [sx, 12 + 15 + (i % 3) * 4], [sx - 1, 12]], "#9d86d6");
    rect(ctx, sx - 0.9, 15, 1.7, 8, "rgba(237,233,254,0.55)");
  }

  // Boca da caverna no topo, com a luz de fora (segue o relógio dele)
  // derramando pelo chão de pedra.
  const night = nightnessOf(hour);
  poly(ctx, [[141, 32], [179, 32], [196, 96], [124, 96]], night > 0.5 ? "rgba(167,139,250,0.13)" : "rgba(253,224,171,0.16)");
  ctx.fillStyle = night > 0.5 ? "#3b2a7a" : "#a5d8f5";
  ctx.beginPath();
  ctx.moveTo(138, 34);
  ctx.lineTo(138, 16);
  ctx.quadraticCurveTo(138, 2, 160, 2);
  ctx.quadraticCurveTo(182, 2, 182, 16);
  ctx.lineTo(182, 34);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (night > 0.5) {
    ellipse(ctx, 168, 14, 6, 6, "#f3efff");
    ellipse(ctx, 171, 12, 5, 5, "#3b2a7a");
    for (const [sx, sy] of [[147, 10], [154, 20], [176, 24]] as Array<[number, number]>) {
      rect(ctx, sx, sy, 1.8, 1.8, "#ede9fe");
    }
  } else {
    ellipse(ctx, 160, 15, 9.5, 9.5, "rgba(253,224,71,0.4)");
    ellipse(ctx, 160, 15, 6.4, 6.4, "#fde68a");
    ellipse(ctx, 158, 13, 3.6, 3.6, "#fef3c7");
    ellipse(ctx, 147, 24, 7, 3.4, "rgba(255,255,255,0.75)");
    ellipse(ctx, 174, 27, 6, 3, "rgba(255,255,255,0.65)");
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Arco de pedras ao redor da boca.
  drawBoulder(ctx, 134, 26, 10.5, 4301);
  drawBoulder(ctx, 186, 26, 10.5, 4337);
  drawBoulder(ctx, 141, 8, 9, 4373);
  drawBoulder(ctx, 179, 8, 9, 4409);
  grassTuft(ctx, 128, 38, 0.9, 4441);
  grassTuft(ctx, 192, 38, 0.9, 4447);
  // Trilha de lajes da boca até o centro, com musgo nas juntas.
  for (let i = 0; i < 5; i++) {
    const py = 46 + i * 19;
    const px = 160 + Math.sin(i * 1.3) * 7;
    softPatch(ctx, px + 1, py + 3.4, 12.5, 5.5, "36,18,74", 0.42);
    ellipse(ctx, px, py, 11.5, 5.8, i % 2 ? "#8b74c9" : "#9d86d6");
    softPatch(ctx, px - 3.4, py - 1.9, 6.2, 2.9, "216,204,247", 0.55);
    outlineEllipse(ctx, px, py, 11.5, 5.8, "rgba(59,33,96,0.34)", 1.2);
    ellipse(ctx, px + 8.6, py + 3.4, 3.4, 1.8, "rgba(20,184,166,0.5)");
    pebble(ctx, px - 13.5, py + 3, 2, 4500 + i * 7);
  }

  const drawNest = () => {
  // Ninho de musgo (dormir): camadas de musgo, gravetos entrelaçados,
  // folhas, pena e o travesseiro de pedra lisa na cabeceira.
  groundShadow(ctx, 68, 168, 36, 0.24);
  ellipse(ctx, 68, 159, 35, 15.5, "#0b5e56");
  ellipse(ctx, 68, 156.5, 32, 13.8, "#0f766e");
  ellipse(ctx, 68, 154.5, 28, 11.6, "#14b8a6");
  ellipse(ctx, 54, 151.5, 15, 6.2, "#2dd4bf");
  ellipse(ctx, 84, 152.5, 13, 5.4, "#5eead4");
  ellipse(ctx, 68, 157, 17, 6.8, "rgba(11,94,86,0.65)");
  ellipse(ctx, 68, 155.6, 14.5, 5.6, "#2dd4bf");
  // Textura do musgo: pontos claros e escuros.
  for (let i = 0; i < 44; i++) {
    const mx = 38 + hash01(i * 13 + 3) * 60;
    const my = 145 + hash01(i * 19 + 7) * 22;
    if (((mx - 68) / 33) ** 2 + ((my - 156) / 13.5) ** 2 > 1) continue;
    rect(ctx, mx, my, 1.8, 1.8, i % 3 === 0 ? "rgba(204,251,241,0.75)" : "rgba(11,94,86,0.6)");
  }
  // Gravetos entrelaçados na borda do ninho.
  ctx.strokeStyle = "#5d3a1a";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const gx = 68 + Math.cos(a) * 29;
    const gy = 156 + Math.sin(a) * 12;
    ctx.beginPath();
    ctx.moveTo(gx - Math.sin(a) * 7, gy + Math.cos(a) * 3);
    ctx.lineTo(gx + Math.sin(a) * 7, gy - Math.cos(a) * 3);
    ctx.stroke();
  }
  outlineEllipse(ctx, 68, 158, 35, 15.5, "rgba(59,33,96,0.5)", 1.7);
  // Travesseiro macio e pena caída.
  ellipse(ctx, 45, 155, 8.6, 4.6, "#e6defa");
  ellipse(ctx, 45, 154.2, 8, 4.1, "#ffffff");
  outlineEllipse(ctx, 45, 155, 8.6, 4.6, "rgba(59,33,96,0.45)", 1.3);
  ctx.save();
  ctx.translate(90, 163);
  ctx.rotate(0.7);
  ellipse(ctx, 0, 0, 2.6, 6, "#fbcfe8");
  rect(ctx, -0.5, -5.4, 1, 10.4, "#ffffff");
  ctx.restore();
  // Cogumelos miúdos na borda sombreada.
  for (const mx of [38, 98]) {
    rect(ctx, mx - 1.1, 164, 2.2, 4, "#ede9fe");
    ellipse(ctx, mx, 163.4, 4.2, 2.8, "#38bdf8");
    rect(ctx, mx - 1.6, 161.8, 1.4, 1.4, "#ffffff");
  }

  };

  // Cristal facetado: três faces (clara, média, escura), arestas,
  // brilho interno pulsando e base de rocha com pedras.
  const crystalShard = (
    x: number,
    y: number,
    h: number,
    c: string,
    dark: string,
    light: string,
    lean = 0,
  ) => {
    const tipX = x + lean;
    const wHalf = h * 0.27;
    const glow = 0.65 + 0.35 * Math.sin(t / 620 + x);
    ellipse(ctx, x, y - h / 2, h * 0.62, h * 0.62, `rgba(94,234,212,${0.13 * glow})`);
    polyStroke(ctx, [[x - wHalf, y], [x - wHalf * 0.55, y - h * 0.62], [tipX, y - h], [x + wHalf * 0.6, y - h * 0.58], [x + wHalf, y]], c, "rgba(59,33,96,0.6)", 1.4);
    poly(ctx, [[x - wHalf, y], [x - wHalf * 0.55, y - h * 0.62], [tipX, y - h], [x - wHalf * 0.08, y]], light);
    poly(ctx, [[tipX, y - h], [x + wHalf * 0.6, y - h * 0.58], [x + wHalf, y], [x + wHalf * 0.16, y]], dark);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(tipX, y - h);
    ctx.lineTo(x - wHalf * 0.08, y);
    ctx.moveTo(tipX, y - h);
    ctx.lineTo(x + wHalf * 0.16, y);
    ctx.stroke();
    rect(ctx, tipX - wHalf * 0.34, y - h * 0.74, 2, h * 0.34, `rgba(255,255,255,${0.55 + glow * 0.35})`);
    rect(ctx, x + wHalf * 0.3, y - h * 0.42, 1.6, h * 0.2, "rgba(255,255,255,0.4)");
    // Faíscas orbitando a ponta.
    for (let i = 0; i < 3; i++) {
      const a = t / 780 + i * 2.1 + x;
      if (Math.sin(t / 340 + i * 2.4 + x) > 0.1) {
        rect(ctx, tipX + Math.cos(a) * (wHalf + 3.4) - 1, y - h + 4 + Math.sin(a) * 4.4, 2, 2, i % 2 ? "#f0abfc" : "#a5f3fc");
      }
    }
  };
  const crystalBase = (x: number, y: number, rx: number, seed: number) => {
    groundShadow(ctx, x, y + 3, rx, 0.24);
    drawBoulder(ctx, x - rx * 0.62, y - 1, rx * 0.4, seed + 3);
    drawBoulder(ctx, x + rx * 0.64, y - 1.6, rx * 0.44, seed + 41);
    drawBoulder(ctx, x, y + 1.6, rx * 0.5, seed + 83);
    pebble(ctx, x - rx * 1.02, y + 4, 2.3, seed + 7);
    pebble(ctx, x + rx * 1.04, y + 3.4, 2, seed + 13);
  };

  const drawCrystals = () => {
  // Cristais brilhantes (lazer): agrupamento grande saindo da rocha.
  crystalBase(116, 157, 34, 4600);
  crystalShard(88, 158, 27, "#c4b5fd", "#8b5cf6", "#ede9fe", -3);
  crystalShard(102, 157, 43, "#5eead4", "#14b8a6", "#ccfbf1", -2);
  crystalShard(122, 160, 55, "#a5f3fc", "#38bdf8", "#f0f9ff", 2);
  crystalShard(141, 157, 35, "#f0abfc", "#d946ef", "#fdf4ff", 3.4);
  crystalShard(112, 161, 22, "#f0abfc", "#c026d3", "#fdf4ff", -1.6);
  crystalShard(133, 161, 19, "#5eead4", "#0d9488", "#ccfbf1", 2.2);

  };

  const drawCrystalWest = () => {
    crystalBase(44, 85, 15, 4700);
    crystalShard(38, 85, 19, "#c4b5fd", "#8b5cf6", "#ede9fe", -2.4);
    crystalShard(45, 86, 31, "#f0abfc", "#c026d3", "#fdf4ff", 1.6);
    crystalShard(52, 85, 15, "#5eead4", "#0d9488", "#ccfbf1", 2.4);
  };

  const drawCrystalEast = () => {
    crystalBase(272, 65, 15, 4800);
    crystalShard(266, 65, 17, "#f0abfc", "#c026d3", "#fdf4ff", -2.2);
    crystalShard(273, 66, 29, "#5eead4", "#0d9488", "#ccfbf1", 1.4);
    crystalShard(280, 65, 14, "#a5f3fc", "#0284c7", "#f0f9ff", 2.2);
  };

  const drawFlatRock = () => {
  // Pedra lisa (pensar): laje facetada com tampo polido pelo uso,
  // rachadura, musgo nas bordas e pedras ao redor.
  groundShadow(ctx, 196, 150, 26, 0.24);
  drawBoulder(ctx, 178, 146, 10, 4901);
  drawBoulder(ctx, 215, 147, 9, 4937);
  ellipse(ctx, 196, 144, 24, 12.5, "#6d55a8");
  ellipse(ctx, 196, 141.5, 22.5, 11.4, "#8b74c9");
  ellipse(ctx, 196, 140, 19.5, 9.6, "#a78bfa");
  ellipse(ctx, 188, 136.4, 9.5, 4.2, "rgba(237,233,254,0.65)");
  ellipse(ctx, 206, 144.5, 8, 3.8, "rgba(76,52,143,0.45)");
  outlineEllipse(ctx, 196, 144, 24, 12.5, INK, 1.7);
  outlineEllipse(ctx, 196, 140.6, 16.5, 7.8, "rgba(76,52,143,0.45)", 1.2);
  crackLine(ctx, 182, 143, 17, 4951, "rgba(52,29,99,0.55)");
  for (let i = 0; i < 16; i++) {
    rect(ctx, 180 + hash01(i * 13 + 5) * 32, 134 + hash01(i * 19 + 9) * 13, 1.6, 1.6, i % 2 ? "rgba(237,233,254,0.6)" : "rgba(52,29,99,0.4)");
  }
  ellipse(ctx, 176, 149, 5.5, 2.6, "rgba(20,184,166,0.55)");
  ellipse(ctx, 216, 150, 5, 2.4, "rgba(45,212,191,0.45)");
  pebble(ctx, 172, 152, 2.4, 4967);
  pebble(ctx, 221, 152, 2.1, 4973);

  };

  const drawLagoon = () => {
  // Lago subterrâneo (banho): borda de pedras, água em camadas,
  // ondas animadas, reflexo dos cristais e gotas caindo.
  groundShadow(ctx, 228, 130, 36, 0.24);
  ellipse(ctx, 228, 115, 34.5, 23, "#5b4391");
  ellipse(ctx, 228, 113.6, 33, 21.8, "#8b74c9");
  outlineEllipse(ctx, 228, 115, 34.5, 23, INK, 2);
  ellipse(ctx, 228, 114, 28.4, 18.2, "#0369a1");
  ellipse(ctx, 228, 113.2, 27.4, 17.4, "#0ea5e9");
  ellipse(ctx, 228, 112.4, 25.6, 15.8, "#38bdf8");
  ellipse(ctx, 216, 106.5, 12, 5.6, "rgba(186,230,253,0.85)");
  ellipse(ctx, 241, 121, 10, 4.6, "rgba(2,132,199,0.55)");
  // Reflexos coloridos dos cristais tremulando na água.
  for (let i = 0; i < 7; i++) {
    const rx = 208 + i * 6.4 + Math.sin(t / 520 + i * 1.7) * 2.2;
    const ry = 108 + (i % 3) * 6.4;
    rect(ctx, rx, ry, 4.6, 1.7, i % 3 === 0 ? "rgba(240,171,252,0.75)" : i % 3 === 1 ? "rgba(94,234,212,0.75)" : "rgba(224,242,254,0.85)");
  }
  // Ondas concêntricas onde a gota cai.
  for (let i = 0; i < 3; i++) {
    const phase = ((t / 2100 + i / 3) % 1 + 1) % 1;
    outlineEllipse(
      ctx, 238, 118,
      3 + phase * 13, 1.8 + phase * 6.4,
      `rgba(224,242,254,${0.55 * (1 - phase)})`, 1.3,
    );
  }
  const dripPhase = ((t / 2100) % 1 + 1) % 1;
  if (dripPhase < 0.32) {
    const dy = 92 + (dripPhase / 0.32) * 24;
    ellipse(ctx, 238, dy, 1.7, 2.6, "rgba(186,230,253,0.95)");
    rect(ctx, 237.4, dy - 1.6, 1.2, 1.6, "#ffffff");
  }
  // Pedras da borda, musgo e cogumelos na margem.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.24;
    const bx = 228 + Math.cos(a) * 32.5;
    const by = 114.4 + Math.sin(a) * 21;
    drawBoulder(ctx, bx, by, 4.6 + (i % 3) * 1.3, 5000 + i * 31);
  }
  ellipse(ctx, 202, 126, 6.5, 3, "rgba(20,184,166,0.55)");
  ellipse(ctx, 254, 104, 5.5, 2.7, "rgba(45,212,191,0.45)");
  // Folha boiando devagar.
  const leafX = 218 + Math.sin(t / 1600) * 5;
  ellipse(ctx, leafX, 119 + Math.cos(t / 1900) * 2, 4.4, 2.6, "#14b8a6");
  ellipse(ctx, leafX - 1.2, 118.2 + Math.cos(t / 1900) * 2, 2.4, 1.4, "#5eead4");

  };

  const drawMushrooms = () => {
  // Cogumelos luminosos (comer): caule sombreado, chapéu com brilho,
  // pintas, lâminas embaixo e esporos subindo.
  groundShadow(ctx, 256, 182, 34, 0.2);
  ellipse(ctx, 256, 176, 33, 9, "rgba(20,184,166,0.22)");
  const mushroom = (mx: number, my: number, mh: number, cap: string, dark: string, seed: number) => {
    const sway = Math.sin(t / 900 + seed) * 0.7;
    groundShadow(ctx, mx, my + 2, 8.5, 0.18);
    ellipse(ctx, mx, my - mh - 1, 14, 8.6, `rgba(232,121,249,${0.1 + 0.05 * Math.sin(t / 500 + seed)})`);
    poly(ctx, [[mx - 2.4, my + 1], [mx - 1.7 + sway, my - mh], [mx + 1.7 + sway, my - mh], [mx + 2.4, my + 1]], "#e6defa");
    poly(ctx, [[mx + 0.4, my + 1], [mx + 1.7 + sway, my - mh], [mx + 2.4, my + 1]], "#b7a6e3");
    rect(ctx, mx - 1.9 + sway * 0.5, my - mh * 0.45, 3.8, 1.5, "rgba(167,139,250,0.7)");
    // Lâminas sob o chapéu.
    ellipse(ctx, mx + sway, my - mh + 0.8, 7.6, 3, dark);
    for (let i = -3; i <= 3; i++) {
      rect(ctx, mx + sway + i * 2 - 0.5, my - mh - 0.4, 1, 2.6, "rgba(59,33,96,0.45)");
    }
    ellipse(ctx, mx + sway, my - mh - 1.6, 8.8, 5.6, cap);
    ellipse(ctx, mx + sway - 2.6, my - mh - 3.6, 4.6, 2.7, "rgba(255,255,255,0.5)");
    outlineEllipse(ctx, mx + sway, my - mh - 1.6, 8.8, 5.6, "rgba(59,33,96,0.55)", 1.3);
    for (const [ox, oy, orr] of [[-3.6, -3.4, 1.7], [2.8, -2.2, 1.4], [0.4, -5, 1.2], [5, -4.4, 1]] as Array<[number, number, number]>) {
      ellipse(ctx, mx + sway + ox, my - mh + oy, orr, orr * 0.78, "rgba(255,255,255,0.9)");
    }
  };
  mushroom(234, 166, 10, "#38bdf8", "#0369a1", 3);
  mushroom(251, 163, 13, "#e879f9", "#a21caf", 7);
  mushroom(268, 166, 9, "#2dd4bf", "#0f766e", 11);
  mushroom(240, 181, 12, "#e879f9", "#a21caf", 13);
  mushroom(258, 183, 15, "#38bdf8", "#0369a1", 17);
  mushroom(276, 180, 10, "#f472b6", "#be185d", 19);
  // Cogumelos bebês e esporos brilhantes subindo.
  for (const mx of [226, 246, 284]) {
    rect(ctx, mx - 1, 176, 2, 3.6, "#ede9fe");
    ellipse(ctx, mx, 175.4, 3.8, 2.5, "#5eead4");
    rect(ctx, mx - 1.4, 173.9, 1.3, 1.3, "#ffffff");
  }
  for (let i = 0; i < 9; i++) {
    const phase = ((t / 3200 + i / 9) % 1 + 1) % 1;
    const sx = 232 + hash01(i * 23 + 5) * 50 + Math.sin(t / 700 + i * 2) * 3;
    const sy = 172 - phase * 26;
    rect(ctx, sx, sy, 1.8, 1.8, `rgba(240,171,252,${0.85 * (1 - phase)})`);
  }

  };

  // Mesma fila de profundidade da caverna: ninho, cristais, pedra lisa,
  // lago, cogumelos, pedra grande, objetos no chão e ele, pela base.
  // Atrás da pedra grande ele some; na frente, tampa a pedra.
  drawByDepth([
    { baseY: solidBaseY("caverna", "ninho-musgo"), draw: drawNest },
    { baseY: solidBaseY("caverna", "cristais"), draw: drawCrystals },
    { baseY: solidBaseY("caverna", "pedra-lisa"), draw: drawFlatRock },
    { baseY: solidBaseY("caverna", "laguinho"), draw: drawLagoon },
    { baseY: solidBaseY("caverna", "cogumelos"), draw: drawMushrooms },
    { baseY: solidBaseY("caverna", "pedra-grande"), draw: drawBigRock },
    { baseY: solidBaseY("caverna", "cristal-oeste"), draw: drawCrystalWest },
    { baseY: solidBaseY("caverna", "cristal-leste"), draw: drawCrystalEast },
    {
      baseY: solidBaseY("caverna", "estalagmites-oeste"),
      draw: () => drawStalagmites(ctx, 33, 123, 5100),
    },
    {
      baseY: solidBaseY("caverna", "rochas-nordeste-caverna"),
      draw: () => drawRockCluster(ctx, 299, 88, 0.82, 5200),
    },
    {
      baseY: solidBaseY("caverna", "pedras-sul-caverna"),
      draw: () => drawRockCluster(ctx, 161, 183, 0.72, 5300),
    },
    ...floorDrawables(ctx, objects, "caverna", t, fx),
    // Moradores da caverna incorporados (Navy na boca, Zé Névoa no
    // canto superior esquerdo, Seu Quitério no canto esquerdo): mesma fila de
    // profundidade, sólidos como todo o resto.
    ...(fx.npcs ?? [])
      .filter((n) => n.sceneId === "caverna" && n.presente)
      .map((n) => ({
        baseY: n.y,
        draw: () => drawNpc(ctx, n, t, fx),
      })),
    {
      baseY: ghostPos.y + GHOST_BASE_OFFSET,
      draw: () =>
        drawGhost(ctx, ghostPos.x, ghostPos.y, tilt, activity, t, worried, attached, fx),
    },
  ]);

  drawRockFrame(true);

  function drawBigRock() {
  // Pedra grande da privacidade (banheiro atrás dela): pedregulho
  // gigante facetado, com musgo, veio brilhante e pedras ao pé.
  groundShadow(ctx, 294, 146, 26, 0.26);
  drawBoulder(ctx, 278, 136, 12, 5401);
  drawBoulder(ctx, 294, 116, 24, 5437);
  drawBoulder(ctx, 308, 134, 11, 5473);
  crackLine(ctx, 284, 112, 15, 5501, "rgba(36,18,74,0.6)");
  rect(ctx, 296, 122, 6.5, 2.4, "rgba(94,234,212,0.75)");
  rect(ctx, 288, 100, 5, 2, "rgba(240,171,252,0.65)");
  ellipse(ctx, 282, 132, 7, 3.4, "rgba(20,184,166,0.55)");
  pebble(ctx, 270, 146, 2.6, 5519);
  pebble(ctx, 316, 147, 2.3, 5527);
  // Cogumelo escondido na sombra da pedra.
  rect(ctx, 273, 140, 2.2, 4, "#ede9fe");
  ellipse(ctx, 274.1, 139.4, 4.4, 2.9, "#e879f9");
  rect(ctx, 272.6, 137.9, 1.4, 1.4, "#ffffff");

  }

  lightTint(ctx, hour, t, false);
  // Poeira brilhante flutuando na caverna, em duas profundidades:
  // motas grandes e lentas na frente, miúdas atrás.
  for (let i = 0; i < 26; i++) {
    const front = i % 3 === 0;
    const fx = 20 + ((i * 53 + Math.floor(t / (front ? 70 : 130))) % 280);
    const fy = 40 + ((i * 31) % 136) + Math.sin(t / 700 + i) * 3.4;
    const tw = Math.sin(t / 480 + i * 2.1);
    if (tw > -0.25) {
      const a = 0.35 + (tw + 0.25) * 0.5;
      if (front) ellipse(ctx, fx, fy, 3.6, 3.6, `rgba(94,234,212,${a * 0.28})`);
      rect(ctx, fx - 1, fy - 1, front ? 2.4 : 1.7, front ? 2.4 : 1.7, i % 2 ? `rgba(94,234,212,${a})` : `rgba(240,171,252,${a})`);
    }
  }
}

// ---------------------------------------------------------------------------
// Casa Assombrada top-down: piso de tábuas com veio e nós, parede no
// topo com papel de parede, janela (céu dele), lareira de tijolos,
// estante e porta; cama, poltrona, tapete, mesa, banheira,
// cortina da privacidade, planta e caixote de livros — móveis com
// volume e sombra, no mesmo acabamento detalhado dos outros cenários.
// ---------------------------------------------------------------------------
function drawHouse(
  ctx: Ctx2D,
  activity: SceneActivity,
  hour: number,
  worried: boolean,
  t: number,
  ghostPos: { x: number; y: number },
  ghostVelX: number,
  objects: WorldObjectView[],
  fx: SceneFx = EMPTY_FX,
) {
  const attached = objects.filter(
    (o) =>
      o.sceneId === "casinha" &&
      (o.state === "carregando" || o.state === "usando" || o.state === "nas_costas"),
  );
  const tilt = clamp(ghostVelX * 0.012, -0.14, 0.14);
  const night = nightnessOf(hour);
  const spotActive = fx.spotActive === true;
  // Efeito de interação só com ele EM CIMA do objeto: a caminho do móvel
  // (ou preso longe dele), nada de cortina fechada vazia, geladeira
  // aberta sozinha ou borrão de privacidade no meio da sala.
  const nearSpot = (x: number, y: number, r: number) =>
    Math.hypot(ghostPos.x - x, ghostPos.y - y) < r;
  const writingDesk =
    spotActive && fx.currentSpotId === "mesinha-quarto" && nearSpot(132, 100, 14);
  const wardrobeOpen =
    spotActive && fx.currentSpotId === "armario-quarto" && nearSpot(103, 72, 14);
  const inBath = activity === "banho" && nearSpot(274, 74, 14);
  const onToilet = activity === "banheiro" && nearSpot(188, 62, 12);
  const wardrobeItems = objects.filter((o) => o.state === "no_armario");

  // Chão da casa inteira em tábuas roxas; cada cômodo ganha seu tom por
  // cima (quarto aconchegante, banheiro azulejado, cozinha clara).
  dottedGround(ctx, "#6649a3", "#7c63b8", "#4a3577", 0, H, "casinha");
  rect(ctx, 0, 0, W, 34, "#3d2766");
  rect(ctx, 0, 188, W, 12, "#3d2766");
  rect(ctx, 0, 0, 18, H, "#3d2766");
  rect(ctx, 302, 0, 18, H, "#3d2766");
  // Quarto (superior esquerdo) e sala (inferior esquerdo): madeira quente.
  rect(ctx, 18, 34, 140, 74, "rgba(190,120,80,0.13)");
  rect(ctx, 18, 116, 140, 72, "rgba(249,115,22,0.08)");
  // Banheiro (superior direito): azulejos lilás/menta em planta.
  ctx.save();
  ctx.beginPath();
  ctx.rect(166, 34, 136, 74);
  ctx.clip();
  rect(ctx, 166, 34, 136, 74, "#7d7fc4");
  for (let ty = 34; ty < 108; ty += 12) {
    for (let tx = 166; tx < 302; tx += 12) {
      rect(ctx, tx, ty, 12, 12, (tx + ty) % 24 === 0 ? "#8f91d6" : "#7476ba");
      rect(ctx, tx, ty, 12, 1.4, "rgba(237,233,254,0.5)");
      rect(ctx, tx, ty, 1.4, 12, "rgba(237,233,254,0.35)");
      if ((tx * 3 + ty) % 36 === 0) ellipse(ctx, tx + 6, ty + 6, 1.7, 1.7, "rgba(94,234,212,0.55)");
    }
  }
  ctx.restore();
  // Cozinha (inferior direito): piso claro quadriculado suave.
  ctx.save();
  ctx.beginPath();
  ctx.rect(166, 116, 136, 72);
  ctx.clip();
  rect(ctx, 166, 116, 136, 72, "#8a6fc0");
  for (let ty = 116; ty < 188; ty += 14) {
    for (let tx = 166; tx < 302; tx += 14) {
      if ((tx + ty) % 28 === 0) rect(ctx, tx, ty, 14, 14, "rgba(237,233,254,0.14)");
      rect(ctx, tx, ty, 14, 1.2, "rgba(46,16,101,0.35)");
      rect(ctx, tx, ty, 1.2, 14, "rgba(46,16,101,0.3)");
    }
  }
  ctx.restore();

  // Parede do fundo (topo) com papel de parede, janelas e quadros.
  rect(ctx, 0, 0, W, 34, "#4a3577");
  for (let wy = 5; wy < 24; wy += 9) {
    for (let wx = 8 + ((wy / 9) % 2) * 9; wx < W; wx += 18) {
      poly(ctx, [[wx, wy - 3], [wx + 3, wy], [wx, wy + 3], [wx - 3, wy]], "rgba(139,92,246,0.4)");
    }
  }
  rect(ctx, 0, 25, W, 9, "#5b4391");
  rect(ctx, 0, 25, W, 1.8, "#7c63b8");
  rect(ctx, 0, 32.4, W, 2.6, "#341d63");
  rect(ctx, 0, 35, W, 4, "rgba(36,18,74,0.35)");
  const windowAt = (wx: number, wy: number, ww: number, wh: number) => {
    rect(ctx, wx - 2, wy - 2, ww + 4, wh + 4, "#341d63");
    rect(ctx, wx, wy, ww, wh, night > 0.5 ? "#2b1a66" : "#a5d8f5");
    if (night > 0.5) {
      ellipse(ctx, wx + ww - 8, wy + 7, 4.6, 4.6, "#f3efff");
      ellipse(ctx, wx + ww - 5.6, wy + 5.6, 3.9, 3.9, "#2b1a66");
      rect(ctx, wx + 5, wy + 5, 1.7, 1.7, "#ede9fe");
      rect(ctx, wx + 11, wy + wh - 6, 1.5, 1.5, "#ede9fe");
    } else {
      ellipse(ctx, wx + ww / 2, wy + wh / 2, 5.4, 5.4, "#fde68a");
      ellipse(ctx, wx + 8, wy + wh - 5, 6, 2.6, "rgba(255,255,255,0.85)");
    }
    rect(ctx, wx + ww / 2 - 1, wy, 2, wh, "#4a3577");
    rect(ctx, wx, wy + wh / 2 - 1, ww, 2, "#4a3577");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(wx - 2, wy - 2, ww + 4, wh + 4);
  };
  windowAt(38, 5, 34, 19); // janela do quarto
  windowAt(196, 5, 26, 17); // janela do banheiro
  // Quadro torto do fantasminha na parede do quarto.
  ctx.save();
  ctx.translate(128, 14);
  ctx.rotate(-0.05);
  rect(ctx, -10, -12, 20, 24, "#96602c");
  rect(ctx, -7.5, -9.5, 15, 19, "#3b2a7a");
  ellipse(ctx, 0, -1, 4.6, 5.6, "#fdfaff");
  ellipse(ctx, -1.8, -3.4, 1.2, 1.7, "#2e1065");
  ellipse(ctx, 1.8, -3.4, 1.2, 1.7, "#2e1065");
  ellipse(ctx, -3.2, 0.4, 1.5, 1, "rgba(249,168,212,0.9)");
  ellipse(ctx, 3.2, 0.4, 1.5, 1, "rgba(249,168,212,0.9)");
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-10, -12, 20, 24);
  ctx.restore();

  // Tapetes (chão plano, ele flutua por cima).
  const rug = (x: number, y: number, w: number, h: number, main: string, edge: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fillStyle = main;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(x + 3.5, y + 3.5, w - 7, h - 7, 5);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      poly(ctx, [
        [x + 9 + i * (w - 18) / 6, y + h / 2 - 3.4],
        [x + 12 + i * (w - 18) / 6, y + h / 2],
        [x + 9 + i * (w - 18) / 6, y + h / 2 + 3.4],
        [x + 6 + i * (w - 18) / 6, y + h / 2],
      ], "rgba(253,224,171,0.5)");
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(46,16,101,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.stroke();
  };
  rug(54, 84, 56, 20, "#7c3aed", "#c4b5fd"); // tapete do quarto
  rug(44, 146, 76, 34, "#9333ea", "#f0abfc"); // tapete da lareira da sala
  rug(214, 82, 30, 16, "#5eead4", "#ccfbf1"); // tapete do banheiro

  // Placas com o nome de cada cômodo.
  const roomLabel = (x: number, y: number, nome: string) => {
    ctx.save();
    ctx.font = "9px VT323, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(nome).width + 10;
    ctx.fillStyle = "rgba(18,10,38,0.72)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 5.5, w, 11, 5.5);
    ctx.fill();
    ctx.strokeStyle = "rgba(196,181,253,0.55)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#ede9fe";
    ctx.fillText(nome, x, y + 0.5);
    ctx.restore();
  };

  // --- Móveis e paredes, desenhados na fila de profundidade -------------
  const strokeBox = (x: number, y: number, w: number, h: number, lw = 1.5) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.strokeRect(x, y, w, h);
  };

  const drawDivider = (x: number, y: number, w: number, h: number) => {
    groundShadow(ctx, x + w / 2, y + h + 1, Math.max(w, h) / 2, 0.18);
    rect(ctx, x, y, w, h, "#5b4391");
    rect(ctx, x, y, w, Math.min(3, h), "#8b74c9");
    if (w > h) {
      for (let px = x + 8; px < x + w - 4; px += 16) rect(ctx, px, y + 3, 1.6, h - 3, "rgba(46,16,101,0.45)");
    } else {
      for (let py = y + 8; py < y + h - 4; py += 16) rect(ctx, x + 3, py, w - 3, 1.6, "rgba(46,16,101,0.45)");
    }
    strokeBox(x, y, w, h, 1.3);
  };

  const drawBedBack = () => {
    groundShadow(ctx, 49, 84, 29, 0.24);
    // Cabeceira de madeira com bolas.
    rect(ctx, 24, 38, 50, 16, "#7a4a21");
    rect(ctx, 24, 38, 50, 4, "#b57a3a");
    for (const px of [29, 41, 53, 65]) {
      rect(ctx, px, 42, 3, 10, "rgba(46,24,8,0.55)");
      ellipse(ctx, px + 1.5, 39.5, 2.4, 2.4, "#96602c");
    }
    strokeBox(24, 38, 50, 16);
    // Colchão e travesseiro.
    rect(ctx, 25, 52, 48, 30, "#ede9fe");
    rect(ctx, 25, 52, 48, 5, "#ffffff");
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(31, 54, 24, 11, 4);
    ctx.fillStyle = "#fdfaff";
    ctx.fill();
    ctx.strokeStyle = "rgba(124,92,246,0.6)";
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
    ellipse(ctx, 66, 59, 5, 4, "#f9a8d4");
    ellipse(ctx, 66, 59, 2.4, 1.9, "#f472b6");
  };
  const drawBedFront = () => {
    // Coberta roxa da cama e pezeira: cobre a parte de baixo dele
    // quando dorme na cama, sem esconder a cabeça.
    rect(ctx, 25, 68, 48, 14, "#7c3aed");
    rect(ctx, 25, 68, 48, 3.4, "#a78bfa");
    for (const sx of [34, 49, 64]) rect(ctx, sx, 68, 3.4, 14, "rgba(253,224,171,0.55)");
    rect(ctx, 24, 79, 50, 5, "#7a4a21");
    rect(ctx, 24, 79, 50, 1.8, "#b57a3a");
    strokeBox(24, 79, 50, 5, 1.3);
    for (const px of [27, 69]) ellipse(ctx, px, 80.5, 2.4, 2.4, "#96602c");
  };

  const drawWardrobe = () => {
    groundShadow(ctx, 103, 66, 20, 0.24);
    rect(ctx, 86, 34, 34, 32, "#6d4520");
    rect(ctx, 86, 34, 34, 4, "#96602c");
    if (wardrobeOpen) {
      // Portas abertas: prateleiras com as coisas guardadas dentro.
      rect(ctx, 89, 39, 28, 24, "#3d2766");
      for (const sy of [47, 55]) rect(ctx, 89, sy, 28, 2, "#96602c");
      const kinds = wardrobeItems.slice(0, 9);
      kinds.forEach((obj, i) => {
        const ix = 94 + (i % 3) * 9;
        const iy = 46 + Math.floor(i / 3) * 8;
        drawObject(ctx, obj.kind, ix, iy, t, 0.42);
      });
      if (kinds.length === 0) {
        ellipse(ctx, 103, 51, 6, 4, "rgba(196,181,253,0.35)");
      }
      // Portas escancaradas dos lados.
      poly(ctx, [[86, 38], [78, 42], [78, 64], [86, 66]], "#7a4a21");
      poly(ctx, [[120, 38], [128, 42], [128, 64], [120, 66]], "#7a4a21");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(89, 39, 28, 24);
      drawSparkles(ctx, 103, 58, t, 5, "#c4b5fd");
    } else {
      // Portas fechadas com almofadas e puxadores.
      rect(ctx, 88.5, 39, 13.5, 24, "#7a4a21");
      rect(ctx, 104, 39, 13.5, 24, "#7a4a21");
      rect(ctx, 91, 42, 8.5, 8, "rgba(185,122,58,0.65)");
      rect(ctx, 106.5, 42, 8.5, 8, "rgba(185,122,58,0.65)");
      rect(ctx, 91, 53, 8.5, 7, "rgba(185,122,58,0.5)");
      rect(ctx, 106.5, 53, 8.5, 7, "rgba(185,122,58,0.5)");
      ellipse(ctx, 100.6, 51, 1.8, 1.8, "#fde68a");
      ellipse(ctx, 105.4, 51, 1.8, 1.8, "#fde68a");
      strokeBox(88.5, 39, 13.5, 24, 1.2);
      strokeBox(104, 39, 13.5, 24, 1.2);
    }
    strokeBox(86, 34, 34, 32);
  };

  const drawDesk = () => {
    groundShadow(ctx, 132, 94, 19, 0.22);
    // Mesa do quarto: tampo, gaveta, pernas e o livro aberto.
    // Afastada da porta do banheiro para a passagem ficar livre.
    rect(ctx, 118, 84, 4, 10, "#5d3a1a");
    rect(ctx, 142, 84, 4, 10, "#5d3a1a");
    rect(ctx, 116, 72, 32, 13, "#96602c");
    rect(ctx, 116, 72, 32, 3.4, "#c99a5b");
    rect(ctx, 126, 79, 12, 4.6, "#7a4a21");
    ellipse(ctx, 132, 81.3, 1.6, 1.6, "#fde68a");
    strokeBox(116, 72, 32, 13);
    // Livro aberto com linhas; escrevendo, o lápis se mexe e saem brilhos.
    poly(ctx, [[122, 74.5], [131.4, 72.8], [131.4, 78.4], [122, 79.6]], "#fdfaff");
    poly(ctx, [[142, 74.5], [132.6, 72.8], [132.6, 78.4], [142, 79.6]], "#ede9fe");
    ctx.strokeStyle = "rgba(76,52,143,0.65)";
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(124, 75.4 + i * 1.5);
      ctx.lineTo(130, 74.6 + i * 1.5);
      ctx.moveTo(134, 74.6 + i * 1.5);
      ctx.lineTo(140, 75.4 + i * 1.5);
      ctx.stroke();
    }
    if (writingDesk) {
      const wiggle = Math.sin(t / 140) * 1.6;
      ctx.save();
      ctx.translate(137 + wiggle, 73.5);
      ctx.rotate(0.7 + Math.sin(t / 140) * 0.14);
      rect(ctx, -1, -7, 2.2, 8, "#f59e0b");
      poly(ctx, [[-1, 1], [1.2, 1], [0.1, 3.4]], "#fde68a");
      ctx.restore();
      drawSparkles(ctx, 132, 70, t, 5, "#fde68a");
    }
    // Lâmpada da mesa.
    rect(ctx, 119.4, 66, 2, 7, "#4a3577");
    poly(ctx, [[116.4, 66], [124.4, 66], [122.4, 60.5], [118.4, 60.5]], "#f472b6");
    ellipse(ctx, 120.4, 65, 6.5, 4.5, `rgba(253,224,171,${night > 0.5 ? 0.34 : 0.16})`);
    // Cadeira onde ele senta para escrever.
    rect(ctx, 124, 96, 16, 4, "#7a4a21");
    rect(ctx, 125, 100, 3, 6, "#5d3a1a");
    rect(ctx, 136, 100, 3, 6, "#5d3a1a");
    strokeBox(124, 96, 16, 4, 1.1);
  };

  const drawToilet = () => {
    groundShadow(ctx, 188, 76, 15, 0.22);
    // Caixa acoplada, assento e base da privada.
    rect(ctx, 177, 42, 22, 13, "#e9e4fb");
    rect(ctx, 177, 42, 22, 3.4, "#ffffff");
    ellipse(ctx, 188, 44, 3, 1.8, "#c4b5fd");
    strokeBox(177, 42, 22, 13, 1.3);
    ellipse(ctx, 188, 62, 12.5, 10.5, "#f5f0ff");
    ellipse(ctx, 188, 61, 9.6, 7.8, "#d8ccf7");
    ellipse(ctx, 188, 61.5, 6.8, 5.2, onToilet ? "#b7a8e8" : "#a5d8f5");
    outlineEllipse(ctx, 188, 62, 12.5, 10.5, INK, 1.4);
    poly(ctx, [[183, 70], [193, 70], [195, 76], [181, 76]], "#e9e4fb");
    // Rolo de papel do lado.
    rect(ctx, 201, 52, 5, 8, "#ffffff");
    ellipse(ctx, 203.5, 52, 2.5, 1.6, "#ede9fe");
    poly(ctx, [[206, 56], [209, 58], [209, 65], [206, 63]], "rgba(255,255,255,0.9)");
    strokeBox(201, 52, 5, 8, 1);
  };

  const drawSinkMirror = () => {
    groundShadow(ctx, 227, 66, 19, 0.2);
    // Espelho na parede, com reflexo dele quando está perto.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(214, 36, 26, 22, 9);
    ctx.fillStyle = "#bfe9f7";
    ctx.fill();
    ctx.clip();
    poly(ctx, [[216, 58], [230, 36], [236, 36], [222, 58]], "rgba(255,255,255,0.45)");
    const nearMirror = Math.hypot(ghostPos.x - 227, ghostPos.y - 70) < 42;
    if (nearMirror && !onToilet && !inBath) {
      ellipse(ctx, 227, 49, 5.4, 6.4, "rgba(253,250,255,0.88)");
      ellipse(ctx, 225.2, 47.4, 1.1, 1.5, "rgba(46,16,101,0.8)");
      ellipse(ctx, 228.8, 47.4, 1.1, 1.5, "rgba(46,16,101,0.8)");
      ellipse(ctx, 223.6, 50.6, 1.5, 1, "rgba(249,168,212,0.8)");
      ellipse(ctx, 230.4, 50.6, 1.5, 1, "rgba(249,168,212,0.8)");
    }
    ctx.restore();
    ctx.strokeStyle = "#96602c";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(214, 36, 26, 22, 9);
    ctx.stroke();
    // Pia com torneira e gabinete.
    rect(ctx, 212, 56, 30, 10, "#7a4a21");
    rect(ctx, 212, 56, 30, 2.6, "#96602c");
    ellipse(ctx, 227, 57.5, 13.5, 5.6, "#f5f0ff");
    ellipse(ctx, 227, 57.2, 10, 3.8, "#d8ccf7");
    ellipse(ctx, 227, 57.6, 3, 1.5, "#8b74c9");
    outlineEllipse(ctx, 227, 57.5, 13.5, 5.6, INK, 1.3);
    ctx.strokeStyle = "#9d86d6";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(227, 54);
    ctx.lineTo(227, 49.5);
    ctx.quadraticCurveTo(227, 46.8, 230.4, 47.4);
    ctx.stroke();
    ellipse(ctx, 222, 52.5, 2, 2, "#5eead4");
    ellipse(ctx, 232, 52.5, 2, 2, "#f472b6");
    strokeBox(212, 56, 30, 10, 1.2);
  };

  const drawTubBack = () => {
    groundShadow(ctx, 274, 99, 26, 0.26);
    // Banheira vista de cima (top-down oblíquo): cápsula oval comprida
    // no sentido norte-sul, borda grossa de porcelana, água com espuma
    // dentro, torneira na cabeceira norte e pés na frente sul —
    // nada de retângulo chapado parecendo janela.
    // Pés de garra aparecendo sob a frente (sul).
    for (const fx of [261, 287]) {
      poly(ctx, [[fx - 3.4, 90], [fx + 3.4, 90], [fx + 4.6, 98.5], [fx - 4.6, 98.5]], "#96602c");
      ellipse(ctx, fx, 98.6, 4.4, 1.8, "#6b4423");
    }
    // Corpo externo ovalado.
    ctx.beginPath();
    ctx.roundRect(252, 50, 44, 45, 17);
    ctx.fillStyle = "#e9e4fb";
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Sombra da frente sul e luz na cabeceira: volume da porcelana.
    softPatch(ctx, 274, 97, 30, 12, "124,99,184", 0.5);
    softPatch(ctx, 262, 56, 20, 9, "255,255,255", 0.85);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(252, 50, 44, 45, 17);
    ctx.stroke();
    // Borda interna (o lábio da banheira).
    ctx.beginPath();
    ctx.roundRect(257.5, 55, 33, 35, 14);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "rgba(124,99,184,0.65)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Água dentro, com profundidade no meio.
    const water = ctx.createRadialGradient(274, 70, 4, 274, 73, 24);
    water.addColorStop(0, "#bae6fd");
    water.addColorStop(0.55, "#7dd3fc");
    water.addColorStop(1, "#38b8d8");
    ctx.beginPath();
    ctx.roundRect(261, 58.5, 26, 28, 11);
    ctx.fillStyle = water;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Espuma encostada nas bordas da água.
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const fx = 274 + Math.cos(ang) * (10.5 + hash01(i * 13) * 2);
      const fy = 72.5 + Math.sin(ang) * (11.5 + hash01(i * 17) * 2);
      const bob = Math.sin(t / 620 + i * 1.7) * 0.7;
      ellipse(ctx, fx, fy + bob, 2.6 + hash01(i * 7) * 1.8, 2 + hash01(i * 11) * 1.3, "rgba(255,255,255,0.92)");
    }
    // Bolhas soltas e brilho da água.
    for (let i = 0; i < 8; i++) {
      const bx = 265 + hash01(i * 31 + 4) * 18;
      const by = 63 + hash01(i * 41 + 8) * 19;
      const bob = Math.sin(t / 520 + i * 1.9) * 1.1;
      ellipse(ctx, bx, by + bob, 1.7 + hash01(i * 7) * 1.6, 1.3 + hash01(i * 11) * 1.1, "rgba(255,255,255,0.85)");
      ellipse(ctx, bx - 0.7, by + bob - 0.6, 0.7, 0.55, "rgba(255,255,255,0.95)");
    }
    softPatch(ctx, 267, 64, 9, 4.5, "255,255,255", 0.5);
    ctx.restore();
    // Ralo no fundo, perto da torneira.
    ellipse(ctx, 274, 63.5, 2.6, 1.9, "#9d86d6");
    ellipse(ctx, 274, 63.5, 1.4, 1, "#5b4a8a");
    // Torneira na cabeceira norte: cano subindo da borda e bica
    // curvada sobre a água, com os dois registros coloridos.
    ctx.strokeStyle = "#8b74c9";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(274, 56);
    ctx.lineTo(274, 47);
    ctx.quadraticCurveTo(274, 43.5, 277.5, 45.5);
    ctx.stroke();
    ctx.strokeStyle = "#c4b5fd";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(273.2, 55);
    ctx.lineTo(273.2, 47.5);
    ctx.stroke();
    ellipse(ctx, 278.4, 46.6, 2.4, 1.9, "#9d86d6");
    ellipse(ctx, 266.5, 53.5, 2.6, 2.6, "#5eead4");
    ellipse(ctx, 281.5, 53.5, 2.6, 2.6, "#f472b6");
    ellipse(ctx, 265.7, 52.7, 0.9, 0.9, "rgba(255,255,255,0.9)");
    ellipse(ctx, 280.7, 52.7, 0.9, 0.9, "rgba(255,255,255,0.9)");
    // Gota caindo da bica de vez em quando.
    const drip = ((t / 2400) % 1 + 1) % 1;
    if (drip < 0.45) {
      ellipse(ctx, 278.4, 49 + drip * 26, 1.15, 1.6, "rgba(186,230,253,0.9)");
    }
  };
  const drawTubCurtain = () => {
    // Varão da cortina sobre a banheira.
    ctx.strokeStyle = "#9d86d6";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(250, 42);
    ctx.lineTo(298, 42);
    ctx.stroke();
    ellipse(ctx, 250, 42, 2.6, 2.6, "#c4b5fd");
    ellipse(ctx, 298, 42, 2.6, 2.6, "#c4b5fd");
    if (inBath) {
      // Cortina FECHADA com ele dentro: tecido rosa com dobras, barra
      // ondulada, bolhas e vapor escapando por cima.
      const sway = Math.sin(t / 700) * 1.2;
      ctx.beginPath();
      ctx.moveTo(252, 43);
      ctx.lineTo(296, 43);
      ctx.lineTo(296 + sway * 0.4, 92);
      for (let i = 0; i <= 5; i++) {
        const cxp = 296 - i * 8.8;
        ctx.quadraticCurveTo(cxp - 4.4, 96 + (i % 2 ? 1.6 : -0.6), cxp - 8.8, 92);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(236,72,153,0.96)";
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (let i = 0; i < 7; i++) {
        const fx = 256 + i * 6.4 + Math.sin(t / 700 + i) * 0.8;
        rect(ctx, fx, 43, 2.6, 52, i % 2 ? "rgba(249,168,212,0.65)" : "rgba(157,23,77,0.55)");
      }
      for (let i = 0; i < 6; i++) {
        ellipse(ctx, 258 + i * 7.4, 58 + (i % 3) * 11, 2.2, 2.2, "rgba(253,224,171,0.75)");
      }
      ctx.restore();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const phase = ((t / 1700 + i / 6) % 1 + 1) % 1;
        ellipse(
          ctx,
          258 + hash01(i * 37 + 3) * 32 + Math.sin(t / 500 + i * 2) * 2,
          42 - phase * 13,
          3 + phase * 3.4,
          2.2 + phase * 2.2,
          `rgba(237,233,254,${0.5 * (1 - phase)})`,
        );
      }
      drawSparkles(ctx, 274, 52, t, 5, "#a5d8f5");
    } else {
      // Cortina ABERTA por padrão: recolhida e amarrada dos dois lados.
      for (const side of [-1, 1] as const) {
        const cx0 = side < 0 ? 252 : 296;
        poly(ctx, [
          [cx0, 43],
          [cx0 - side * 10, 43],
          [cx0 - side * 7.4, 66],
          [cx0 - side * 9.4, 92],
          [cx0, 90],
        ], "rgba(236,72,153,0.95)");
        for (let i = 0; i < 3; i++) {
          const fx = cx0 - side * (2.6 + i * 3);
          rect(ctx, fx - 0.9, 45, 1.9, 44, i % 2 ? "rgba(249,168,212,0.6)" : "rgba(157,23,77,0.55)");
        }
        ellipse(ctx, cx0 - side * 8, 67, 2.8, 2.2, "#fde68a");
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx0, 43);
        ctx.lineTo(cx0 - side * 10, 43);
        ctx.lineTo(cx0 - side * 7.4, 66);
        ctx.lineTo(cx0 - side * 9.4, 92);
        ctx.lineTo(cx0, 90);
        ctx.closePath();
        ctx.stroke();
      }
    }
  };

  const drawFireplace = () => {
    const flick = 0.8 + 0.2 * Math.sin(t / 210);
    ellipse(ctx, 49, 152, 36, 15, `rgba(249,115,22,${0.14 * flick})`);
    groundShadow(ctx, 49, 148, 26, 0.24);
    rect(ctx, 29, 118, 40, 28, "#7c63b8");
    for (let by = 120; by < 144; by += 5.4) {
      rect(ctx, 29, by + 4.2, 40, 1.3, "rgba(46,16,101,0.45)");
      const offset = Math.round((by - 120) / 5.4) % 2 === 0 ? 0 : 6;
      for (let bx = 29 + offset; bx < 69; bx += 12) rect(ctx, bx, by, 1.3, 5.2, "rgba(46,16,101,0.4)");
    }
    stoneTexture(ctx, 29, 118, 40, 28, 6203, 20);
    strokeBox(29, 118, 40, 28);
    const mouth = new Path2D();
    mouth.moveTo(38, 146);
    mouth.lineTo(38, 132);
    mouth.quadraticCurveTo(38, 123, 49, 123);
    mouth.quadraticCurveTo(60, 123, 60, 132);
    mouth.lineTo(60, 146);
    mouth.closePath();
    ctx.fillStyle = "#241040";
    ctx.fill(mouth);
    ctx.save();
    ctx.clip(mouth);
    ellipse(ctx, 49, 144, 10, 3.4, `rgba(234,88,12,${0.55 + flick * 0.3})`);
    const flame = Math.sin(t / 160) * 1.7;
    poly(ctx, [[41, 145], [44 + flame, 132], [49 + flame * 0.7, 126], [54 - flame, 132], [57, 145]], "#ea580c");
    poly(ctx, [[44, 145], [46.5 + flame * 0.6, 135], [49.5, 130], [53, 145]], "#fbbf24");
    ellipse(ctx, 49, 141.5, 3, 2.4, "#fef3c7");
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke(mouth);
    rect(ctx, 26, 114.5, 46, 5, "#7a4a21");
    rect(ctx, 26, 114.5, 46, 1.8, "#b57a3a");
    strokeBox(26, 114.5, 46, 5, 1.4);
    for (const vx of [33, 65]) {
      ellipse(ctx, vx, 108.6, 4.4, 4.4, `rgba(251,191,36,${0.22 * flick})`);
      rect(ctx, vx - 1.7, 109.4, 3.4, 5.4, vx === 33 ? "#f5f0ff" : "#241a33");
      ellipse(ctx, vx + Math.sin(t / 120 + vx) * 0.5, 107.4, 1.25, 2, "#f97316");
      ellipse(ctx, vx, 108.1, 0.7, 1.2, "#fde68a");
    }
    for (let i = 0; i < 5; i++) {
      const phase = ((t / 1500 + i / 5) % 1 + 1) % 1;
      rect(ctx, 43 + hash01(i * 29 + 7) * 12, 140 - phase * 16, 1.7, 1.7, `rgba(251,191,36,${0.9 * (1 - phase)})`);
    }
  };

  const drawBlackArmchair = () => {
    // A poltrona preta da sala: lugar do Mestre. Antes dele aparecer,
    // ela fica vazia esperando; depois, ele mora sentado nela.
    groundShadow(ctx, 131, 160, 22, 0.3);
    rect(ctx, 114, 122, 34, 30, "#17102a");
    rect(ctx, 114, 122, 34, 5, "#2a1c4d");
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(117, 125, 28, 25, 7);
    ctx.fillStyle = "#1e1436";
    ctx.fill();
    ctx.clip();
    for (const bx of [124, 131, 138]) {
      for (const by of [131, 139, 147]) ellipse(ctx, bx, by, 1.5, 1.5, "rgba(124,92,246,0.65)");
    }
    ellipse(ctx, 124, 130, 7, 10, "rgba(139,92,246,0.22)");
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(114, 122, 34, 30, 7);
    ctx.stroke();
    // Assento e braços largos.
    rect(ctx, 116, 148, 30, 9, "#241a3d");
    rect(ctx, 116, 148, 30, 3, "#3b2d5e");
    for (const side of [-1, 1] as const) {
      const ax = side < 0 ? 110 : 142;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(ax, 136, 10, 22, 5);
      ctx.fillStyle = "#17102a";
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      ellipse(ctx, ax + 5, 139, 4.4, 3.2, "#2a1c4d");
    }
    strokeBox(116, 148, 30, 9, 1.3);
    for (const fx of [118, 142]) rect(ctx, fx, 157, 4, 5, "#4a2c14");
  };

  const drawFridge = () => {
    const open = activity === "comendo" && nearSpot(193, 148, 16);
    groundShadow(ctx, 193, 160, 20, 0.24);
    rect(ctx, 177, 118, 32, 42, "#c9d6f2");
    rect(ctx, 177, 118, 32, 5, "#eef4ff");
    rect(ctx, 177, 136, 32, 2.4, "#8fa3c8");
    if (open) {
      // Porta aberta com luz e comidas dentro.
      rect(ctx, 180, 121, 26, 36, "#fef9c3");
      rect(ctx, 180, 121, 26, 36, "rgba(253,224,171,0.55)");
      for (const sy of [132, 144]) rect(ctx, 180, sy, 26, 2, "#d6c48a");
      ellipse(ctx, 187, 129, 3.4, 3.4, "#f472b6");
      rect(ctx, 194, 124.5, 5, 7.5, "#5eead4");
      ellipse(ctx, 187, 141, 3.8, 3, "#f59e0b");
      ellipse(ctx, 198, 141.5, 3.2, 2.8, "#a78bfa");
      rect(ctx, 184, 148, 7, 6, "#fda4af");
      ellipse(ctx, 199, 151, 4, 3.4, "#86efac");
      poly(ctx, [[209, 118], [222, 124], [222, 162], [209, 160]], "#dbe7fb");
      poly(ctx, [[209, 118], [222, 124], [222, 136], [209, 136]], "#eef4ff");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(209, 118);
      ctx.lineTo(222, 124);
      ctx.lineTo(222, 162);
      ctx.lineTo(209, 160);
      ctx.closePath();
      ctx.stroke();
      ellipse(ctx, 193, 166, 22, 6, "rgba(253,224,171,0.28)");
      drawSparkles(ctx, 193, 140, t, 4, "#fde68a");
    } else {
      // Porta fechada com ímãs e desenho preso.
      rect(ctx, 204.5, 124, 2.6, 9, "#8fa3c8");
      rect(ctx, 204.5, 142, 2.6, 11, "#8fa3c8");
      for (const [mx, my, mc] of [[184, 126, "#f472b6"], [191, 130, "#5eead4"], [186, 146, "#fbbf24"], [197, 150, "#a78bfa"]] as Array<[number, number, string]>) {
        ellipse(ctx, mx, my, 1.9, 1.9, mc);
      }
      rect(ctx, 190, 138, 11, 13, "#fdfaff");
      ellipse(ctx, 195.5, 143.5, 3, 3.6, "#ede9fe");
      ellipse(ctx, 194.4, 142.4, 0.8, 1.1, "#2e1065");
      ellipse(ctx, 196.6, 142.4, 0.8, 1.1, "#2e1065");
      strokeBox(190, 138, 11, 13, 0.9);
    }
    strokeBox(177, 118, 32, 42);
  };

  const drawKitchenCounter = () => {
    // Bancada com pia decorativa (não interage, só enfeita a cozinha).
    groundShadow(ctx, 258, 146, 36, 0.2);
    rect(ctx, 224, 126, 68, 18, "#7a4a21");
    rect(ctx, 224, 118, 68, 9, "#c9d6f2");
    rect(ctx, 224, 118, 68, 2.6, "#eef4ff");
    for (const dx of [230, 246, 278]) {
      rect(ctx, dx, 130, 12, 11, "rgba(185,122,58,0.55)");
      ellipse(ctx, dx + 6, 132.4, 1.6, 1.6, "#fde68a");
    }
    // Pia embutida com torneira.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(252, 119.5, 24, 6.4, 3);
    ctx.fillStyle = "#a5d8f5";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "#9d86d6";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(264, 119.5);
    ctx.lineTo(264, 113.5);
    ctx.quadraticCurveTo(264, 110.8, 267.6, 111.6);
    ctx.stroke();
    // Fogão e panela decorativos.
    for (const bx of [233, 243]) {
      ellipse(ctx, bx, 122.4, 4.2, 2.2, "#241a33");
      ellipse(ctx, bx, 122.4, 2.2, 1.2, "#4c348f");
    }
    ellipse(ctx, 238, 120.6, 5.4, 3, "#9d86d6");
    rect(ctx, 233.4, 116.8, 9.2, 3.4, "#8b74c9");
    ellipse(ctx, 238, 116.4, 1.8, 1.4, "#fde68a");
    strokeBox(224, 118, 68, 26, 1.4);
  };

  const drawKitchenTable = () => {
    // Mesa decorativa da cozinha, com toalha e frutas.
    groundShadow(ctx, 250, 184, 29, 0.22);
    rect(ctx, 228, 168, 4, 14, "#5d3a1a");
    rect(ctx, 268, 168, 4, 14, "#5d3a1a");
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(250, 164, 27, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#96602c";
    ctx.fill();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(250, 162, 23, 8.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fdfaff";
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      ellipse(ctx, 232 + i * 5.2, 160 + (i % 2) * 5, 1.7, 1.7, "rgba(244,114,182,0.55)");
    }
    ctx.restore();
    outlineEllipse(ctx, 250, 164, 27, 11, INK, 1.5);
    // Tigela de frutas no centro.
    ellipse(ctx, 250, 164, 8.6, 3.6, "#7c3aed");
    ellipse(ctx, 245.5, 160.6, 3.2, 3.2, "#f472b6");
    ellipse(ctx, 250.5, 159.4, 3.4, 3.4, "#f59e0b");
    ellipse(ctx, 255, 160.8, 3, 3, "#5eead4");
    ellipse(ctx, 250.5, 156.4, 2, 1.5, "#14b8a6");
    // Cadeiras decorativas.
    for (const cxp of [222, 272]) {
      rect(ctx, cxp, 158, 9, 12, "#7a4a21");
      rect(ctx, cxp - 1, 168, 11, 4, "#96602c");
      strokeBox(cxp, 158, 9, 12, 1.1);
    }
  };

  const drawPlant = (x: number, y: number) => {
    groundShadow(ctx, x, y + 2, 9, 0.2);
    poly(ctx, [[x - 6, y - 8], [x + 6, y - 8], [x + 4.4, y + 2], [x - 4.4, y + 2]], "#7c3aed");
    rect(ctx, x - 6.6, y - 10.5, 13.2, 3.4, "#96602c");
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.42 + Math.sin(t / 900 + i) * 0.05;
      ellipse(ctx, x + Math.cos(a) * 7.5, y - 13 + Math.sin(a) * 6.5, 4.4, 2.8, i % 2 ? "#14b8a6" : "#2dd4bf");
    }
    ellipse(ctx, x, y - 16, 3.4, 4.4, "#0f766e");
  };

  const drawGhostInHouse = () => {
    if (onToilet) {
      // Privacidade: ele fica borrado/pixelado usando a privada —
      // censura fofa, sem mostrar nada além da silhueta.
      ctx.save();
      ctx.filter = "blur(3px)";
      drawGhost(ctx, ghostPos.x, ghostPos.y, tilt, activity, t, worried, attached, fx);
      ctx.restore();
      const cell = 5;
      for (let gy = -16; gy < 14; gy += cell) {
        for (let gx = -13; gx < 13; gx += cell) {
          const n = hash01((gx + 40) * 13 + (gy + 40) * 7 + Math.floor(t / 420));
          if (n < 0.24) continue;
          rect(
            ctx,
            ghostPos.x + gx,
            ghostPos.y + gy,
            cell - 0.8,
            cell - 0.8,
            n > 0.72
              ? "rgba(253,250,255,0.82)"
              : n > 0.46
                ? "rgba(196,181,253,0.78)"
                : "rgba(124,92,246,0.72)",
          );
        }
      }
      ctx.save();
      ctx.font = "9px VT323, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(237,233,254,0.92)";
      ctx.fillText("privacidade…", ghostPos.x, ghostPos.y - 24);
      ctx.restore();
      return;
    }
    // Conforto: ele só faz a pose da lareira quando está NO ponto
    // da lareira (na frente dela), com a atividade do Conforto —
    // andando pela casa, o rosto e as mãos seguem normais.
    const poseLareira =
      activity === "lazer" &&
      Math.hypot(ghostPos.x - 50, ghostPos.y - 157) <= 13;
    drawGhost(ctx, ghostPos.x, ghostPos.y, tilt, activity, t, worried, attached, fx, false, poseLareira);
  };

  const npcsHere = (fx.npcs ?? []).filter((n) => n.sceneId === "casinha" && n.presente);
  const drawables: DepthDrawable[] = [
    // Divisórias com portas.
    { baseY: 66, draw: () => drawDivider(158, 34, 8, 32) },
    { baseY: 108, draw: () => drawDivider(158, 90, 8, 18) },
    { baseY: 142, draw: () => drawDivider(158, 116, 8, 26) },
    { baseY: 188, draw: () => drawDivider(158, 166, 8, 22) },
    { baseY: 116, draw: () => drawDivider(18, 108, 56, 8) },
    { baseY: 116, draw: () => drawDivider(102, 108, 56, 8) },
    { baseY: 116, draw: () => drawDivider(166, 108, 56, 8) },
    { baseY: 116, draw: () => drawDivider(250, 108, 52, 8) },
    // Quarto.
    { baseY: 60, draw: drawBedBack },
    { baseY: 66, draw: drawWardrobe },
    { baseY: 94, draw: drawDesk },
    // Banheiro.
    { baseY: 76, draw: drawToilet },
    { baseY: 66, draw: drawSinkMirror },
    { baseY: 70, draw: drawTubBack },
    // Sala.
    { baseY: 148, draw: drawFireplace },
    { baseY: 160, draw: drawBlackArmchair },
    { baseY: 150, draw: () => drawPlant(96, 140) },
    // Cozinha.
    { baseY: 160, draw: drawFridge },
    { baseY: 146, draw: drawKitchenCounter },
    { baseY: 184, draw: drawKitchenTable },
    // Objetos no chão e ele, na mesma fila de profundidade.
    ...floorDrawables(ctx, objects, "casinha", t, fx),
    ...npcsHere.map((npc) => ({
      baseY: npc.y + 16,
      draw: () => drawNpc(ctx, npc, t, fx),
    })),
    {
      baseY: inBath ? 88 : ghostPos.y + GHOST_BASE_OFFSET,
      draw: drawGhostInHouse,
    },
    // Frente da cama e cortina da banheira por cima dele quando usa.
    { baseY: 84, draw: drawBedFront },
    { baseY: 98, draw: drawTubCurtain },
  ];
  drawByDepth(drawables);

  // Passagens entre cômodos: só a abertura na parede, sem porta.
  // Porta de entrada da sala.
  rect(ctx, 18, 158, 5, 30, "#5d3a1a");
  rect(ctx, 18, 158, 5, 4, "#96602c");
  ellipse(ctx, 25, 174, 2.2, 2.2, "#fde68a");
  ellipse(ctx, 42, 184, 13, 4, "rgba(253,224,171,0.2)");

  roomLabel(88, 42, "Quarto");
  roomLabel(234, 42, "Banheiro");
  roomLabel(88, 124, "Sala");
  roomLabel(234, 124, "Cozinha");

  // Poeira espectral flutuando na luz da casa.
  for (let i = 0; i < 22; i++) {
    const px = 24 + hash01(i * 43 + 7) * 272 + Math.sin(t / 1400 + i * 2.1) * 3;
    const py = 42 + hash01(i * 59 + 11) * 138 + Math.cos(t / 1700 + i * 1.7) * 2.4;
    if (Math.sin(t / 600 + i * 2.4) > -0.1) {
      rect(ctx, px, py, 1.7, 1.7, i % 3 ? "rgba(216,204,247,0.5)" : "rgba(94,234,212,0.55)");
    }
  }
  lightTint(ctx, hour, t, false);
}


// ---------------------------------------------------------------------------
// Capela Abandonada: bem escura, aparentemente abandonada, mas com velas
// acesas e uma fogueira de fogo bem alto em destaque no centro, no lugar
// do altar. Nuance de iluminação vermelha sobre o roxo do projeto — a
// fogueira e as velas são as fontes de luz, sem clarear a capela.
// Caveiras e cruzes pequenas espalhadas pelo chão, tudo sólido.
// ---------------------------------------------------------------------------
function drawChapel(
  ctx: Ctx2D,
  activity: SceneActivity,
  hour: number,
  worried: boolean,
  t: number,
  ghostPos: { x: number; y: number },
  ghostVelX: number,
  objects: WorldObjectView[],
  fx: SceneFx = EMPTY_FX,
) {
  const attached = objects.filter(
    (o) =>
      o.sceneId === "capela" &&
      (o.state === "carregando" || o.state === "usando" || o.state === "nas_costas"),
  );
  const tilt = clamp(ghostVelX * 0.012, -0.14, 0.14);
  const flick = (seed: number) => 0.82 + 0.18 * Math.sin(t / 170 + seed * 2.7) * Math.sin(t / 61 + seed);

  // Chão de pedra escura, corredor central gasto.
  dottedGround(ctx, "#2e1c52", "#3d2870", "#1d1138", 0, H, "caverna");
  rect(ctx, 138, 70, 44, 118, "rgba(88,28,52,0.5)"); // tapete gasto avermelhado
  rect(ctx, 141, 70, 38, 118, "rgba(120,36,64,0.35)");
  for (let y = 78; y < 184; y += 12) rect(ctx, 141, y, 38, 1.4, "rgba(30,12,44,0.5)");
  // Pedras do piso trincadas.
  for (let i = 0; i < 26; i++) {
    const px = 30 + hash01(i * 47 + 3) * 260;
    const py = 44 + hash01(i * 61 + 9) * 140;
    rect(ctx, px, py, 5 + hash01(i * 13) * 7, 1.3, "rgba(16,8,36,0.55)");
  }
  // Paredes escuras com vitrais apagados (só um resto de cor) e arco.
  rect(ctx, 0, 0, W, 34, "#1a0f36");
  rect(ctx, 0, 0, 22, H, "#1a0f36");
  rect(ctx, W - 22, 0, 22, H, "#1a0f36");
  rect(ctx, 0, H - 12, W, 12, "#160b2e");
  for (const wx of [52, 160, 268]) {
    // Vitral em arco, quase apagado, com brilho vermelho de vela.
    poly(ctx, [[wx - 13, 32], [wx - 13, 12], [wx, 2], [wx + 13, 12], [wx + 13, 32]], "#241448");
    poly(ctx, [[wx - 10, 32], [wx - 10, 13], [wx, 5], [wx + 10, 13], [wx + 10, 32]], "rgba(124,36,72,0.55)");
    rect(ctx, wx - 1, 6, 2, 26, "#160b2e");
    rect(ctx, wx - 10, 19, 20, 2, "#160b2e");
    ellipse(ctx, wx, 14, 4.4, 5.4, `rgba(239,68,68,${0.16 * flick(wx)})`);
  }
  for (const wy of [70, 118]) {
    for (const wx of [11, W - 11]) {
      poly(ctx, [[wx - 7, wy + 18], [wx - 7, wy - 8], [wx, wy - 16], [wx + 7, wy - 8], [wx + 7, wy + 18]], "#241448");
      poly(ctx, [[wx - 5, wy + 18], [wx - 5, wy - 7], [wx, wy - 13], [wx + 5, wy - 7], [wx + 5, wy + 18]], "rgba(76,52,143,0.6)");
    }
  }
  // Porta no fundo (sul), entreaberta com luz do cemitério.
  rect(ctx, 146, H - 14, 28, 14, "#0f0822");
  rect(ctx, 158.6, H - 14, 2.8, 14, "rgba(196,181,253,0.35)");
  poly(ctx, [[146, H - 14], [146, H], [138, H], [140, H - 12]], "#3a2410");
  poly(ctx, [[174, H - 14], [174, H], [182, H], [180, H - 12]], "#3a2410");

  const drawCandle = (cx: number, cy: number, h: number, seed: number) => {
    const f = flick(seed);
    ellipse(ctx, cx, cy - h - 3, 7.5, 7.5, `rgba(239,68,68,${0.17 * f})`);
    ellipse(ctx, cx, cy - h - 3, 4.2, 4.2, `rgba(248,113,113,${0.22 * f})`);
    rect(ctx, cx - 1.7, cy - h, 3.4, h, "#e7ddc8");
    rect(ctx, cx - 1.7, cy - h, 1.2, h, "#fff7e0");
    ellipse(ctx, cx, cy - h - 3.4, 1.7, 3.1 * f + 0.8, "#fbbf24");
    ellipse(ctx, cx, cy - h - 2.6, 0.9, 1.9 * f + 0.5, "#fff7cc");
  };
  const drawCandleStand = (cx: number, cy: number) => {
    groundShadow(ctx, cx, cy + 2, 9, 0.3);
    rect(ctx, cx - 1.6, cy - 16, 3.2, 17, "#241040");
    poly(ctx, [[cx - 7, cy + 1], [cx + 7, cy + 1], [cx + 3, cy - 3], [cx - 3, cy - 3]], "#2e1c52");
    rect(ctx, cx - 8, cy - 17.5, 16, 2.2, "#3d2870");
    drawCandle(cx - 5.5, cy - 17.5, 7, cx);
    drawCandle(cx, cy - 17.5, 10, cx + 3);
    drawCandle(cx + 5.5, cy - 17.5, 6, cx + 6);
  };
  const drawPew = (x: number, y: number) => {
    groundShadow(ctx, x + 37, y + 17, 38, 0.26);
    // Encosto alto e assento de madeira escura, gasto.
    rect(ctx, x, y, 74, 7, "#3a2410");
    rect(ctx, x, y, 74, 2.2, "#5d3a1a");
    rect(ctx, x + 2, y + 7, 70, 6.5, "#4a2d14");
    rect(ctx, x + 2, y + 7, 70, 1.8, "#7a4a21");
    rect(ctx, x, y + 13.5, 74, 3, "#2e1a0c");
    for (const lx of [x + 3, x + 35, x + 67]) rect(ctx, lx, y + 13, 3.4, 4.4, "#241305");
    for (let gx = x + 8; gx < x + 70; gx += 11) rect(ctx, gx, y + 8.6, 5, 1.1, "rgba(16,8,36,0.45)");
    ctx.strokeStyle = "rgba(16,8,36,0.7)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, 74, 16.5);
  };
  const drawBonfire = () => {
    // Fogueira em destaque no centro da capela, no lugar do altar: fogo
    // bem alto e animado, fonte de luz vermelha sem clarear a capela.
    const cx = 160;
    const cy = 72;
    ellipse(ctx, cx, cy - 20, 46, 38, `rgba(220,38,38,${0.14 * flick(4)})`);
    ellipse(ctx, cx, cy - 15, 30, 25, `rgba(239,68,68,${0.17 * flick(7)})`);
    groundShadow(ctx, cx, cy + 3, 25, 0.34);
    // Pedras em volta e troncos cruzados.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      ellipse(ctx, cx + Math.cos(a) * 22, cy + Math.sin(a) * 6.4, 5.4, 3.8, i % 2 ? "#46307a" : "#553a8f");
    }
    ctx.strokeStyle = "#3a2410";
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 1); ctx.lineTo(cx + 16, cy - 5);
    ctx.moveTo(cx + 17, cy + 1); ctx.lineTo(cx - 16, cy - 5);
    ctx.moveTo(cx - 5, cy + 2); ctx.lineTo(cx + 4, cy - 8);
    ctx.stroke();
    ctx.strokeStyle = "#7a4a21";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy); ctx.lineTo(cx + 16, cy - 6);
    ctx.moveTo(cx + 17, cy); ctx.lineTo(cx - 16, cy - 6);
    ctx.stroke();
    // Chamas altas em camadas, dançando.
    const flame = (fx0: number, w: number, h: number, color: string, seed: number) => {
      const sway = Math.sin(t / 260 + seed * 2.1) * 2.6 + Math.sin(t / 97 + seed) * 1.2;
      const hh = h * (0.9 + 0.16 * Math.sin(t / 310 + seed * 3.3));
      poly(ctx, [
        [cx + fx0 - w, cy - 3],
        [cx + fx0 - w * 0.55, cy - hh * 0.45],
        [cx + fx0 + sway, cy - hh],
        [cx + fx0 + w * 0.6, cy - hh * 0.5],
        [cx + fx0 + w, cy - 3],
      ], color);
    };
    flame(0, 17, 58, "rgba(185,28,28,0.88)", 1);
    flame(-6.5, 12, 48, "rgba(220,38,38,0.92)", 2);
    flame(7, 11, 43, "rgba(239,68,68,0.92)", 3);
    flame(0, 9.5, 38, "rgba(249,115,22,0.95)", 4);
    flame(-2.5, 6, 27, "rgba(251,191,36,0.97)", 5);
    flame(2, 3.6, 18, "rgba(255,247,204,0.98)", 6);
    // Brasas subindo.
    for (let i = 0; i < 10; i++) {
      const rise = ((t / 1500 + hash01(i * 31 + 5)) % 1) * 56;
      const ex = cx + (hash01(i * 43 + 2) - 0.5) * 24 + Math.sin(t / 420 + i * 2.4) * 2.4;
      rect(ctx, ex, cy - 8 - rise, 1.7, 1.7, `rgba(251,146,60,${0.9 - rise / 64})`);
    }
  };
  const drawSkull = (cx: number, cy: number, flip = 1) => {
    groundShadow(ctx, cx, cy + 3.4, 6.4, 0.3);
    ellipse(ctx, cx, cy - 1.6, 5.6, 5, "#d8cbb0");
    ellipse(ctx, cx - 1.6 * flip, cy - 3.4, 3.4, 2.6, "#efe6d2");
    rect(ctx, cx - 3.4, cy + 2.2, 6.8, 3, "#c9b995");
    for (let i = 0; i < 4; i++) rect(ctx, cx - 2.8 + i * 1.8, cy + 2.4, 0.9, 2.6, "rgba(46,28,82,0.75)");
    ellipse(ctx, cx - 2.3 * flip, cy - 1.4, 1.7, 2, "#1d1138");
    ellipse(ctx, cx + 2.3 * flip, cy - 1.4, 1.7, 2, "#1d1138");
    ellipse(ctx, cx - 2.3 * flip, cy - 1.4, 0.65, 0.8, `rgba(239,68,68,${0.5 * flick(cx)})`);
    poly(ctx, [[cx, cy - 0.4], [cx - 1.1, cy + 1.8], [cx + 1.1, cy + 1.8]], "#1d1138");
    ctx.strokeStyle = "rgba(46,28,82,0.8)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 2.8 * flip, cy - 5.6);
    ctx.lineTo(cx + 1.4 * flip, cy - 3.4);
    ctx.lineTo(cx + 3 * flip, cy - 2);
    ctx.stroke();
  };
  const drawSmallCross = (cx: number, cy: number, tiltDeg: number) => {
    groundShadow(ctx, cx, cy + 2, 5.4, 0.3);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltDeg);
    rect(ctx, -1.7, -11, 3.4, 13, "#553a8f");
    rect(ctx, -5.4, -8.2, 10.8, 3.2, "#553a8f");
    rect(ctx, -1.7, -11, 1.2, 13, "#8b74c9");
    rect(ctx, -5.4, -8.2, 10.8, 1.1, "#8b74c9");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-1.7, -11, 3.4, 13);
    ctx.strokeRect(-5.4, -8.2, 10.8, 3.2);
    ctx.restore();
    ellipse(ctx, cx, cy + 1.6, 4.6, 1.7, "rgba(30,16,64,0.8)");
  };

  const npcsHere = (fx.npcs ?? []).filter((n) => n.sceneId === "capela" && n.presente);
  const drawables: DepthDrawable[] = [
    { baseY: 78, draw: () => drawCandleStand(96, 74) },
    { baseY: 78, draw: () => drawCandleStand(224, 74) },
    { baseY: 76, draw: drawBonfire },
    { baseY: 110, draw: () => drawPew(44, 92) },
    { baseY: 138, draw: () => drawPew(44, 120) },
    { baseY: 110, draw: () => drawPew(202, 92) },
    { baseY: 138, draw: () => drawPew(202, 120) },
    // Caveiras e cruzes pequenas pelo chão.
    { baseY: 162, draw: () => drawSkull(130, 156) },
    { baseY: 170, draw: () => drawSmallCross(193, 166, 0.1) },
    { baseY: 160, draw: () => drawSkull(70, 154, -1) },
    { baseY: 166, draw: () => drawSmallCross(257, 162, -0.14) },
    { baseY: 78, draw: () => drawSkull(244, 72) },
    { baseY: 172, draw: () => drawSmallCross(89, 168, 0.18) },
    ...floorDrawables(ctx, objects, "capela", t, fx),
    ...npcsHere.map((npc) => ({
      baseY: npc.y + 4,
      draw: () => drawNpc(ctx, npc, t, fx),
    })),
    {
      baseY: ghostPos.y + GHOST_BASE_OFFSET,
      draw: () => drawGhost(ctx, ghostPos.x, ghostPos.y, tilt, activity, t, worried, attached, fx),
    },
  ];
  drawByDepth(drawables);

  // Véu escuro avermelhado: a capela continua escura; só as velas e a
  // fogueira furam a penumbra com luz vermelha tremendo.
  rect(ctx, 0, 0, W, H, "rgba(24,6,20,0.34)");
  ellipse(ctx, 160, 46, 86, 52, `rgba(220,38,38,${0.11 * flick(4)})`);
  ellipse(ctx, 96, 62, 30, 26, `rgba(239,68,68,${0.07 * flick(13)})`);
  ellipse(ctx, 224, 62, 30, 26, `rgba(239,68,68,${0.07 * flick(17)})`);
  // Poeira na luz das velas.
  for (let i = 0; i < 18; i++) {
    const px = 30 + hash01(i * 53 + 7) * 260 + Math.sin(t / 1600 + i * 2.3) * 3;
    const py = 44 + hash01(i * 67 + 11) * 132 + Math.cos(t / 1900 + i * 1.9) * 2.4;
    if (Math.sin(t / 700 + i * 2.6) > -0.1) {
      rect(ctx, px, py, 1.6, 1.6, i % 3 ? "rgba(248,180,180,0.5)" : "rgba(216,204,247,0.45)");
    }
  }
  lightTint(ctx, hour, t, false);
}

// ---------------------------------------------------------------------------
// Cenários do backlog (Rafa, 23/12/2026), todos na temática pós-vida:
// roxo, escuro, sombrio e pesado. O Salão Grande é vermelho, num pique
// mais capela, bem luxuoso e bonito, respeitando a identidade do jogo.
// Nesta run do Bento eles já entram liberados para teste visual; numa
// Nova alma, voltam a exigir descoberta e permissão.
// ---------------------------------------------------------------------------

type SceneDrawArgs = [
  ctx: Ctx2D,
  activity: SceneActivity,
  hour: number,
  worried: boolean,
  t: number,
  ghostPos: { x: number; y: number },
  ghostVelX: number,
  objects: WorldObjectView[],
  fx?: SceneFx,
];

function sceneAttached(objects: WorldObjectView[], sceneId: SceneId) {
  return objects.filter(
    (o) =>
      o.sceneId === sceneId &&
      (o.state === "carregando" || o.state === "usando" || o.state === "nas_costas"),
  );
}

function sceneDrawables(
  ctx: Ctx2D,
  sceneId: SceneId,
  activity: SceneActivity,
  t: number,
  ghostPos: { x: number; y: number },
  ghostVelX: number,
  objects: WorldObjectView[],
  fx: SceneFx,
  worried: boolean,
  extra: DepthDrawable[],
): DepthDrawable[] {
  const attached = sceneAttached(objects, sceneId);
  const tilt = clamp(ghostVelX * 0.012, -0.14, 0.14);
  const npcsHere = (fx.npcs ?? []).filter((n) => n.sceneId === sceneId && n.presente);
  return [
    ...extra,
    ...floorDrawables(ctx, objects, sceneId, t, fx),
    ...npcsHere.map((npc) => ({
      // O Morcego pende na copa da árvore de frutinhas do Rio: entra
      // na fila de profundidade na frente dela, senão a copa tampa
      // ele e só o galho aparece (Rafa, 23/12/2026).
      // O Homem Rico fica NA FRENTE do cenário: no ponto dele os
      // enfeites do lugar desenhavam por cima e ele sumia atrás
      // das coisas (Rafa, 25/12/2026 — "passa ele pra frente do
      // cenário"; vale também na Rua, para onde ele se mudou).
      baseY:
        npc.key === "morcego"
          ? npc.y + 40
          : npc.key === "rico"
            ? npc.y + 100
            : npc.y + 4,
      draw: () => drawNpc(ctx, npc, t, fx),
    })),
    {
      baseY: ghostPos.y + GHOST_BASE_OFFSET,
      draw: () => drawGhost(ctx, ghostPos.x, ghostPos.y, tilt, activity, t, worried, attached, fx),
    },
  ];
}

// Árvore Bendita (Rafa, 23/12/2026): figueira velha e bonita no
// centro da Floresta, plantada à meia-noite pelo Mestre, numa
// madrugada qualquer — tronco grosso de raízes abraçando o chão,
// copa larga verde-roxa com figos, e um morno dourado embaixo da
// copa: a sombra dela esquenta e protege quem senta embaixo. Ela
// está sempre lá, com nomezinho em cima da copa (drawNpc) e página
// nos Familiares.
function drawArvoreBemDita(ctx: Ctx2D, x: number, y: number, t: number) {
  // Morno embaixo da copa: luz dourada respirando no chão.
  const morno = 0.5 + 0.5 * Math.sin(t / 1400);
  ellipse(ctx, x, y + 38, 44 + morno * 3, 13, `rgba(251,191,36,${0.1 + morno * 0.05})`);
  ellipse(ctx, x, y + 38, 30, 9, `rgba(253,224,171,${0.1 + morno * 0.04})`);
  groundShadow(ctx, x, y + 40, 30, 0.26);
  // Raízes velhas abraçando o chão.
  for (const side of [-1, 1] as const) {
    poly(ctx, [
      [x + side * 5, y + 18], [x + side * 22, y + 38],
      [x + side * 27, y + 40], [x + side * 8, y + 30],
    ], "#4a2c14");
    poly(ctx, [
      [x + side * 3, y + 24], [x + side * 14, y + 39],
      [x + side * 18, y + 40], [x + side * 6, y + 32],
    ], "#5d3a1a");
  }
  // Tronco grosso de figueira velha, casca riscada e um oco acolhedor.
  polyStroke(ctx, [
    [x - 9, y + 40], [x - 6.5, y - 6], [x + 6.5, y - 6], [x + 9, y + 40],
  ], "#6b4423", INK, 1.6);
  poly(ctx, [
    [x - 9, y + 40], [x - 6.5, y - 6], [x - 1.5, y - 6], [x - 2.5, y + 40],
  ], "#8a5a2e");
  for (let i = 0; i < 7; i++) {
    const lx = x - 5.5 + hash01(i * 17 + 3) * 11;
    rect(ctx, lx, y + 2 + hash01(i * 23 + 5) * 30, 1.4, 7, "rgba(46,24,8,0.55)");
  }
  ellipse(ctx, x + 2.6, y + 22, 3.4, 4.6, "#33200e");
  ellipse(ctx, x + 2.6, y + 22, 2, 3, "#1d1206");
  // Galhos grossos abrindo para a copa larga.
  ctx.strokeStyle = "#5d3a1a";
  ctx.lineCap = "round";
  for (const [dx, dy, w] of [[-34, -30, 6], [34, -30, 6], [-18, -40, 5], [18, -40, 5], [0, -44, 5]] as const) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.quadraticCurveTo(x + dx * 0.45, y + dy * 0.55, x + dx, y + dy);
    ctx.stroke();
  }
  // Copa larga em camadas verde-roxas, bonita e fofa.
  const copa: Array<[number, number, number, string]> = [
    [0, -42, 34, "#14532d"], [-32, -26, 27, "#14532d"], [32, -26, 27, "#0f4023"],
    [-20, -8, 24, "#0f4023"], [20, -8, 24, "#0b3319"], [0, -16, 30, "#166534"],
    [0, -44, 30, "#22c55e"], [-30, -28, 23, "#16a34a"], [30, -28, 23, "#15803d"],
    [-18, -10, 20, "#15803d"], [18, -10, 20, "#166534"], [0, -20, 26, "#4ade80"],
    [-12, -36, 18, "#86efac"], [14, -32, 15, "#6ee7a0"],
  ];
  for (const [dx, dy, r, c] of copa) ellipse(ctx, x + dx, y + dy, r, r * 0.82, c);
  // Folhas miúdas e figos roxos pendurados.
  for (let i = 0; i < 52; i++) {
    const a = hash01(i * 13 + 7) * Math.PI * 2;
    const rr = Math.sqrt(hash01(i * 19 + 11)) * 46;
    const lx = x + Math.cos(a) * rr;
    const ly = y - 24 + Math.sin(a) * rr * 0.62;
    ellipse(ctx, lx, ly, 2.6, 2, i % 3 === 0 ? "rgba(187,247,208,0.8)" : "rgba(34,197,94,0.75)");
  }
  for (let i = 0; i < 12; i++) {
    const fx2 = x - 38 + hash01(i * 29 + 13) * 76;
    const fy2 = y - 34 + hash01(i * 31 + 17) * 34;
    ellipse(ctx, fx2, fy2, 2.6, 3.2, "#7c3aed");
    ellipse(ctx, fx2 - 0.8, fy2 - 1.2, 1, 1.2, "#c4b5fd");
    rect(ctx, fx2 - 0.6, fy2 - 4.4, 1.2, 1.6, "#166534");
  }
  // Cipós pendurados balançando devagar.
  for (let i = 0; i < 6; i++) {
    const mx = x + (i - 2.5) * 15;
    const sway = Math.sin(t / 1200 + i * 1.7) * 1.6;
    ctx.strokeStyle = "rgba(74,222,128,0.6)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mx, y - 4);
    ctx.quadraticCurveTo(mx + sway, y + 8, mx + sway * 1.7, y + 18);
    ctx.stroke();
    ellipse(ctx, mx + sway * 1.7, y + 19, 2.2, 1.7, "rgba(134,239,172,0.85)");
  }
}

// Floresta: árvores tortas de copa roxa fechando o mapa, troncos caídos
// com musgo (os que saíram da Praça), a Árvore Bendita no centro,
// rochas, névoa baixa e os vaga-lumes que moravam na Praça. O Seu
// Pedro Preto mora na clareira, quieto entre as árvores.
function drawForest(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  dottedGround(ctx, "#33205e", "#4a3577", "#241448", 0, H, "cemiterio");
  scatterGroundDebris(ctx, "cemiterio", 5200);
  // Trilha de terra escura entrando pelo sul até a clareira.
  poly(ctx, [[146, H], [152, 128], [160, 104], [168, 128], [174, H]], "rgba(36,18,74,0.65)");
  poly(ctx, [[152, H], [156, 130], [160, 110], [164, 130], [168, H]], "rgba(76,52,143,0.45)");
  for (let i = 0; i < 14; i++) {
    pebble(ctx, 148 + hash01(i * 31 + 4) * 24, 112 + hash01(i * 47 + 8) * 82, 1.8 + hash01(i * 13) * 1.6, i * 7 + 3);
  }
  // Manchas de luz espectral entre as copas.
  for (let i = 0; i < 5; i++) {
    ellipse(ctx, 46 + ((i * 83) % 230), 66 + ((i * 41) % 104), 24, 8, i % 2 ? "rgba(167,139,250,0.13)" : "rgba(94,234,212,0.08)");
  }
  for (let i = 0; i < 26; i++) {
    grassTuft(ctx, 18 + hash01(i * 53 + 6) * 284, 48 + hash01(i * 67 + 9) * 142, 0.85, i * 11 + 5);
  }
  const trees: Array<[number, number, number, boolean]> = [
    [38, 52, 30, false], [96, 38, 26, false], [160, 34, 28, false],
    [224, 40, 26, false], [286, 54, 30, false], [30, 116, 24, false],
    [296, 92, 20, false],
  ];
  const extra: DepthDrawable[] = [
    ...trees.map(([x, y, r, berries]) => ({
      baseY: y + r * 0.62,
      draw: () => drawRoundTree(ctx, x, y, r, berries, t),
    })),
    { baseY: 174, draw: () => drawFallenLog(ctx, 120, 168, 46, 0.1, 811) },
    { baseY: 112, draw: () => drawFallenLog(ctx, 262, 106, 40, -0.16, 823) },
    { baseY: 104, draw: () => drawRockCluster(ctx, 176, 94, 0.85, 837) },
    { baseY: 150, draw: () => drawRockCluster(ctx, 66, 142, 0.6, 849) },
    // Árvore Bendita no centro da Floresta, sempre lá.
    { baseY: 132, draw: () => drawArvoreBemDita(ctx, 160, 92, t) },
  ];
  drawByDepth(sceneDrawables(ctx, "floresta", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  // Véu escuro da mata fechada + vaga-lumes e névoa (moram aqui agora).
  rect(ctx, 0, 0, W, H, "rgba(16,6,38,0.22)");
  firefliesAndFog(ctx, hour, t, true);
  lightTint(ctx, hour, t, false);
}

// Salão Grande: vermelho, num pique mais capela, bem luxuoso e bonito —
// colunas altas, lustre de velas, mesa comprida posta para ninguém,
// retratos antigos, vitrais vermelhos, tapete gasto e candelabros
// dourados. O luxo é de verdade; quem morava aqui, não aparece.
function drawGreatHall(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  const flick = (seed: number) => 0.82 + 0.18 * Math.sin(t / 170 + seed * 2.7) * Math.sin(t / 61 + seed);
  // Chão de pedra escura avermelhada, tapete vermelho pelo meio.
  dottedGround(ctx, "#33102a", "#471a38", "#200a1e", 0, H, "caverna");
  rect(ctx, 126, 58, 68, 132, "rgba(127,29,29,0.72)");
  rect(ctx, 131, 58, 58, 132, "rgba(153,27,27,0.55)");
  rect(ctx, 126, 58, 3, 132, "rgba(212,175,55,0.5)");
  rect(ctx, 191, 58, 3, 132, "rgba(212,175,55,0.5)");
  for (let y = 66; y < 186; y += 14) rect(ctx, 131, y, 58, 1.6, "rgba(69,10,10,0.55)");
  for (let i = 0; i < 22; i++) {
    const px = 28 + hash01(i * 43 + 3) * 264;
    const py = 46 + hash01(i * 59 + 7) * 142;
    rect(ctx, px, py, 5 + hash01(i * 13) * 7, 1.3, "rgba(24,6,18,0.55)");
  }
  // Paredes vermelho-escuras com vitrais em arco e retratos antigos.
  rect(ctx, 0, 0, W, 36, "#2a0a1e");
  rect(ctx, 0, 0, 22, H, "#2a0a1e");
  rect(ctx, W - 22, 0, 22, H, "#2a0a1e");
  rect(ctx, 0, H - 12, W, 12, "#200818");
  rect(ctx, 0, 34, W, 2.4, "rgba(212,175,55,0.45)");
  for (const wx of [64, 160, 256]) {
    poly(ctx, [[wx - 14, 34], [wx - 14, 13], [wx, 2], [wx + 14, 13], [wx + 14, 34]], "#3d1226");
    poly(ctx, [[wx - 11, 34], [wx - 11, 14], [wx, 5], [wx + 11, 14], [wx + 11, 34]], "rgba(185,28,28,0.6)");
    poly(ctx, [[wx - 11, 34], [wx - 11, 14], [wx, 5], [wx, 34]], "rgba(124,36,72,0.55)");
    rect(ctx, wx - 1, 6, 2, 28, "#200818");
    rect(ctx, wx - 11, 20, 22, 2, "#200818");
    ellipse(ctx, wx, 15, 4.6, 5.6, `rgba(248,113,113,${0.2 * flick(wx)})`);
  }
  const portrait = (cx: number, cy: number, w: number, h: number, seed: number) => {
    rect(ctx, cx - w / 2 - 2.4, cy - h / 2 - 2.4, w + 4.8, h + 4.8, "#8a6d1f");
    rect(ctx, cx - w / 2 - 1.2, cy - h / 2 - 1.2, w + 2.4, h + 2.4, "#d4af37");
    rect(ctx, cx - w / 2, cy - h / 2, w, h, "#1d1138");
    // Silhueta antiga no retrato: cabeça e ombros, sem rosto.
    ellipse(ctx, cx, cy - h * 0.14, w * 0.2, h * 0.2, "rgba(18,10,38,0.95)");
    poly(ctx, [
      [cx - w * 0.34, cy + h / 2], [cx - w * 0.2, cy + h * 0.08],
      [cx + w * 0.2, cy + h * 0.08], [cx + w * 0.34, cy + h / 2],
    ], "rgba(18,10,38,0.95)");
    ellipse(ctx, cx - w * 0.28, cy - h * 0.3, w * 0.16, h * 0.1, `rgba(248,113,113,${0.13 * flick(seed)})`);
  };
  portrait(112, 18, 20, 26, 5);
  portrait(208, 18, 20, 26, 9);
  portrait(11, 88, 13, 20, 13);
  portrait(W - 11, 88, 13, 20, 17);
  // Porta no fundo (sul), entreaberta com luz do cemitério.
  rect(ctx, 146, H - 14, 28, 14, "#16060f");
  rect(ctx, 158.6, H - 14, 2.8, 14, "rgba(196,181,253,0.35)");
  poly(ctx, [[146, H - 14], [146, H], [138, H], [140, H - 12]], "#4a2d14");
  poly(ctx, [[174, H - 14], [174, H], [182, H], [180, H - 12]], "#4a2d14");

  const drawCandle = (cx: number, cy: number, h: number, seed: number) => {
    const f = flick(seed);
    ellipse(ctx, cx, cy - h - 3, 7.5, 7.5, `rgba(239,68,68,${0.17 * f})`);
    ellipse(ctx, cx, cy - h - 3, 4.2, 4.2, `rgba(248,113,113,${0.22 * f})`);
    rect(ctx, cx - 1.7, cy - h, 3.4, h, "#e7ddc8");
    rect(ctx, cx - 1.7, cy - h, 1.2, h, "#fff7e0");
    ellipse(ctx, cx, cy - h - 3.4, 1.7, 3.1 * f + 0.8, "#fbbf24");
    ellipse(ctx, cx, cy - h - 2.6, 0.9, 1.9 * f + 0.5, "#fff7cc");
  };
  const drawColumn = (cx: number, baseY: number) => {
    groundShadow(ctx, cx, baseY + 2, 11, 0.3);
    rect(ctx, cx - 8, baseY - 8, 16, 9, "#471a38");
    rect(ctx, cx - 8, baseY - 8, 16, 2.2, "#d4af37");
    rect(ctx, cx - 6, baseY - 52, 12, 45, "#5c213f");
    rect(ctx, cx - 6, baseY - 52, 3.4, 45, "#7a2d52");
    rect(ctx, cx + 2.6, baseY - 52, 3.4, 45, "#3d1226");
    for (const gx of [-3.4, 0, 3.4]) rect(ctx, cx + gx, baseY - 50, 1.1, 41, "rgba(24,6,18,0.5)");
    rect(ctx, cx - 8.4, baseY - 58, 16.8, 6.4, "#471a38");
    rect(ctx, cx - 8.4, baseY - 58, 16.8, 2, "#d4af37");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 6, baseY - 52, 12, 45);
  };
  const drawLongTable = () => {
    const x = 86;
    const y = 64;
    groundShadow(ctx, 160, y + 31, 76, 0.32);
    // Toalha vermelha luxuosa com barra dourada, mesa posta pra ninguém.
    rect(ctx, x, y, 148, 28, "#7f1d1d");
    rect(ctx, x, y, 148, 5, "#991b1b");
    rect(ctx, x, y + 24, 148, 4, "#5c1212");
    rect(ctx, x, y + 22.4, 148, 1.6, "rgba(212,175,55,0.75)");
    for (let gx = x + 8; gx < x + 144; gx += 12) rect(ctx, gx, y + 6, 1.4, 16, "rgba(69,10,10,0.5)");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x, y, 148, 28);
    // Pratos, taças e talheres esperando convidados que não vêm.
    for (let i = 0; i < 6; i++) {
      const px = x + 16 + i * 23.5;
      ellipse(ctx, px, y + 17, 6.4, 3.4, "#e7ddc8");
      ellipse(ctx, px, y + 16.6, 4.2, 2.2, "#c9b995");
      ellipse(ctx, px + 8.4, y + 12.6, 2.2, 2.8, "rgba(248,113,113,0.75)");
      rect(ctx, px + 7.9, y + 14.6, 1, 3, "rgba(231,221,200,0.8)");
    }
    // Candelabros dourados sobre a mesa.
    for (const cx of [118, 160, 202]) {
      rect(ctx, cx - 1.4, y - 8, 2.8, 12, "#8a6d1f");
      rect(ctx, cx - 8, y - 9.4, 16, 2.2, "#d4af37");
      drawCandle(cx - 6, y - 9.4, 6, cx);
      drawCandle(cx, y - 9.4, 8.5, cx + 3);
      drawCandle(cx + 6, y - 9.4, 5.5, cx + 6);
    }
    // Cadeiras de espaldar alto dos dois lados.
    for (let i = 0; i < 6; i++) {
      const px = x + 16 + i * 23.5;
      rect(ctx, px - 6, y - 13, 12, 13, "#3a2410");
      rect(ctx, px - 6, y - 13, 12, 2.4, "#7f1d1d");
      rect(ctx, px - 6, y + 28, 12, 8, "#3a2410");
      rect(ctx, px - 6, y + 28, 12, 2.2, "#5d3a1a");
    }
  };
  const drawCandelabrum = (cx: number, cy: number) => {
    groundShadow(ctx, cx, cy + 2, 9, 0.3);
    rect(ctx, cx - 1.6, cy - 20, 3.2, 21, "#8a6d1f");
    poly(ctx, [[cx - 7, cy + 1], [cx + 7, cy + 1], [cx + 3, cy - 3], [cx - 3, cy - 3]], "#5c4a12");
    rect(ctx, cx - 9, cy - 21.5, 18, 2.4, "#d4af37");
    drawCandle(cx - 6.5, cy - 21.5, 7, cx);
    drawCandle(cx, cy - 21.5, 10, cx + 3);
    drawCandle(cx + 6.5, cy - 21.5, 6, cx + 6);
  };
  const drawCurtain = () => {
    groundShadow(ctx, 49, 92, 17, 0.3);
    rect(ctx, 32, 40, 34, 3, "#8a6d1f");
    for (let i = 0; i < 6; i++) {
      const cx = 35 + i * 5.4;
      poly(ctx, [[cx, 43], [cx + 5, 43], [cx + 4, 90], [cx + 1, 90]], i % 2 ? "#7f1d1d" : "#991b1b");
    }
    rect(ctx, 32, 86, 34, 3.4, "rgba(212,175,55,0.7)");
  };
  const drawArmchair = () => {
    groundShadow(ctx, 56, 164, 19, 0.3);
    rect(ctx, 40, 124, 32, 30, "#5c1212");
    rect(ctx, 40, 124, 32, 6, "#7f1d1d");
    rect(ctx, 44, 132, 24, 18, "#991b1b");
    rect(ctx, 38, 140, 8, 20, "#7f1d1d");
    rect(ctx, 66, 140, 8, 20, "#7f1d1d");
    rect(ctx, 44, 152, 24, 8, "#b91c1c");
    for (const bx of [50, 56, 62]) ellipse(ctx, bx, 140, 1.5, 1.5, "rgba(212,175,55,0.85)");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(40, 124, 32, 30);
  };
  const drawVase = () => {
    groundShadow(ctx, 260, 168, 10, 0.3);
    poly(ctx, [[253, 166], [256, 148], [264, 148], [267, 166]], "#3d2870");
    poly(ctx, [[253, 166], [256, 148], [260, 148], [260, 166]], "#553a8f");
    rect(ctx, 254.6, 145.4, 10.8, 3.4, "#d4af37");
    for (let i = 0; i < 5; i++) {
      const a = -0.7 + i * 0.35;
      const fx = 260 + Math.sin(a) * 13;
      const fy = 132 - Math.cos(a) * 6;
      ctx.strokeStyle = "#14532d";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(260, 146);
      ctx.quadraticCurveTo(260 + Math.sin(a) * 7, 138, fx, fy);
      ctx.stroke();
      ellipse(ctx, fx, fy, 3.6, 3.6, i % 2 ? "#7f1d1d" : "#b91c1c");
      ellipse(ctx, fx - 1, fy - 1, 1.5, 1.5, "#f87171");
    }
  };
  const extra: DepthDrawable[] = [
    { baseY: 92, draw: drawLongTable },
    { baseY: 70, draw: () => drawColumn(36, 70) },
    { baseY: 134, draw: () => drawColumn(36, 134) },
    { baseY: 70, draw: () => drawColumn(284, 70) },
    { baseY: 134, draw: () => drawColumn(284, 134) },
    { baseY: 90, draw: drawCurtain },
    { baseY: 162, draw: drawArmchair },
    { baseY: 126, draw: () => drawCandelabrum(96, 124) },
    { baseY: 126, draw: () => drawCandelabrum(224, 124) },
    { baseY: 168, draw: drawVase },
  ];
  drawByDepth(sceneDrawables(ctx, "salao", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  // Lustre de velas pendurado no centro, balançando quase nada.
  const sway = Math.sin(t / 1800) * 1.6;
  const lx = 160 + sway;
  ctx.strokeStyle = "#8a6d1f";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(160, 0);
  ctx.lineTo(lx, 26);
  ctx.stroke();
  ellipse(ctx, lx, 38, 34, 10, "rgba(212,175,55,0.16)");
  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(lx, 40, 30, 8.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(lx, 33, 19, 5.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    drawCandle(lx + Math.cos(a) * 30, 40 + Math.sin(a) * 8.4, 6.5, 40 + i * 3);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    drawCandle(lx + Math.cos(a) * 19, 33 + Math.sin(a) * 5.6, 5.5, 70 + i * 3);
  }
  // Véu vermelho escuro: o salão é luxuoso, mas continua pós-vida.
  rect(ctx, 0, 0, W, H, "rgba(32,4,16,0.3)");
  ellipse(ctx, 160, 60, 92, 52, `rgba(220,38,38,${0.1 * flick(4)})`);
  ellipse(ctx, 96, 108, 30, 26, `rgba(239,68,68,${0.07 * flick(13)})`);
  ellipse(ctx, 224, 108, 30, 26, `rgba(239,68,68,${0.07 * flick(17)})`);
  for (let i = 0; i < 16; i++) {
    const px = 30 + hash01(i * 53 + 7) * 260 + Math.sin(t / 1600 + i * 2.3) * 3;
    const py = 44 + hash01(i * 67 + 11) * 132 + Math.cos(t / 1900 + i * 1.9) * 2.4;
    if (Math.sin(t / 700 + i * 2.6) > -0.1) {
      rect(ctx, px, py, 1.6, 1.6, i % 3 ? "rgba(248,180,180,0.5)" : "rgba(212,175,55,0.5)");
    }
  }
  lightTint(ctx, hour, t, false);
}


// A Praia: ao lado do cemitério, na mesma vibe — areia
// escura roxa, mar preto batendo devagar no norte, lápides fincadas na
// areia, barco quebrado, cerca torta e lua grande sobre a água. Não é
// praia de visita: é tão escura quanto o pátio.
function drawCemeteryBeach(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  const night = nightnessOf(hour);
  // Areia escura roxa com conchinhas e manchas de maré.
  dottedGround(ctx, "#3a2560", "#553a8f", "#2a1a52", 0, H, "cemiterio");
  for (let i = 0; i < 30; i++) {
    const px = 14 + hash01(i * 47 + 5) * 292;
    const py = 92 + hash01(i * 61 + 9) * 100;
    ellipse(ctx, px, py, 2.2, 1.5, i % 3 ? "rgba(216,204,247,0.5)" : "rgba(244,114,182,0.4)");
  }
  for (let i = 0; i < 8; i++) {
    ellipse(ctx, 30 + ((i * 71) % 260), 104 + ((i * 37) % 82), 20, 5.5, "rgba(30,16,64,0.4)");
  }
  // Mar preto no norte, ondas roxas andando e espuma na beira.
  rect(ctx, 0, 0, W, 84, "#14092e");
  rect(ctx, 0, 0, W, 30, "#0f0622");
  for (let row = 0; row < 5; row++) {
    const wy = 12 + row * 15;
    for (let i = 0; i < 9; i++) {
      const wx = ((i * 41 + row * 23 + t / (26 + row * 7)) % (W + 40)) - 20;
      const ww = 13 + hash01(row * 31 + i * 7) * 12;
      rect(ctx, wx, wy + Math.sin(t / 700 + i * 1.7 + row) * 1.3, ww, 1.7,
        row % 2 ? "rgba(124,92,246,0.4)" : "rgba(94,234,212,0.26)");
    }
  }
  // Reflexo da lua tremendo na água.
  for (let i = 0; i < 9; i++) {
    const ry = 8 + i * 8.4;
    const rw = 7 + i * 2.6 + Math.sin(t / 480 + i * 2.1) * 2.4;
    rect(ctx, 252 - rw / 2 + Math.sin(t / 620 + i * 1.6) * 2, ry, rw, 1.9,
      `rgba(237,233,254,${0.34 - i * 0.028})`);
  }
  ellipse(ctx, 252, 16, 11, 11, "rgba(243,239,255,0.92)");
  ellipse(ctx, 256.4, 13.4, 9.4, 9.4, "#0f0622");
  // Linha da maré: espuma lilás avançando e recuando devagar.
  const tide = Math.sin(t / 2600) * 3.2;
  for (let x = 0; x < W; x += 8) {
    const fy = 82 + tide + Math.sin(x / 26 + t / 900) * 1.8;
    ellipse(ctx, x + 4, fy, 6.4, 2.1, "rgba(216,204,247,0.5)");
    ellipse(ctx, x + 4, fy + 3.4, 5.2, 1.6, "rgba(167,139,250,0.34)");
  }
  rect(ctx, 0, 86 + tide, W, 7, "rgba(76,52,143,0.4)");
  const drawBoat = () => {
    groundShadow(ctx, 48, 124, 27, 0.3);
    // Casco quebrado encalhado, mastro torto e vela rasgada.
    poly(ctx, [[24, 112], [72, 112], [64, 124], [32, 124]], "#3a2410");
    poly(ctx, [[24, 112], [72, 112], [68, 117], [28, 117]], "#5d3a1a");
    for (let gx = 30; gx < 68; gx += 8) rect(ctx, gx, 114, 1.4, 8, "rgba(24,12,4,0.6)");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(24, 112); ctx.lineTo(72, 112); ctx.lineTo(64, 124); ctx.lineTo(32, 124);
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = "#2e1a0c";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(48, 112);
    ctx.lineTo(42, 76);
    ctx.stroke();
    poly(ctx, [[42, 78], [42, 104], [58, 100], [50, 88]], "rgba(196,181,253,0.72)");
    poly(ctx, [[42, 78], [42, 104], [48, 96]], "rgba(139,116,201,0.72)");
  };
  const drawFence = () => {
    // Cerca torta de madeira escura descendo para a areia.
    for (let i = 0; i < 7; i++) {
      const fy = 100 + i * 10;
      const tilt = (hash01(i * 17 + 3) - 0.5) * 0.22;
      ctx.save();
      ctx.translate(303, fy);
      ctx.rotate(tilt);
      rect(ctx, -2.2, -9, 4.4, 15, "#3a2410");
      poly(ctx, [[-2.2, -9], [0, -12.4], [2.2, -9]], "#5d3a1a");
      ctx.restore();
    }
    ctx.strokeStyle = "#2e1a0c";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(303, 98);
    ctx.lineTo(303, 162);
    ctx.stroke();
  };
  const drawSmallCrossBeach = (cx: number, cy: number) => {
    groundShadow(ctx, cx, cy + 2, 5.4, 0.3);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.12);
    rect(ctx, -1.7, -11, 3.4, 13, "#553a8f");
    rect(ctx, -5.4, -8.2, 10.8, 3.2, "#553a8f");
    rect(ctx, -1.7, -11, 1.2, 13, "#8b74c9");
    ctx.restore();
    ellipse(ctx, cx, cy + 1.6, 4.6, 1.7, "rgba(30,16,64,0.8)");
  };
  const extra: DepthDrawable[] = [
    { baseY: 136, draw: () => drawTombstone(ctx, 92, 132, 0.95, false) },
    { baseY: 140, draw: () => drawTombstone(ctx, 252, 136, 1.05, true) },
    { baseY: 116, draw: () => drawTombstone(ctx, 158, 112, 0.85, false) },
    { baseY: 128, draw: () => drawSmallCrossBeach(211, 124) },
    { baseY: 124, draw: drawBoat },
    { baseY: 160, draw: drawFence },
    { baseY: 96, draw: () => drawRockCluster(ctx, 279, 88, 0.7, 863) },
    { baseY: 172, draw: () => drawRockCluster(ctx, 118, 164, 0.55, 877) },
  ];
  drawByDepth(sceneDrawables(ctx, "praia", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  // Véu escuro e névoa sobre a areia: tão escura quanto o pátio.
  rect(ctx, 0, 0, W, H, `rgba(14,6,34,${0.2 + night * 0.12})`);
  firefliesAndFog(ctx, hour, t, false);
  lightTint(ctx, hour, t, false);
}

// A Rua: encruzilhada no meio do nada, perto do cemitério — duas
// estradas de terra escura se cruzando, poste de luz roxa piscando,
// placa torta sem nome, cerca quebrada, árvores mortas e névoa andando
// sozinha. Para onde cada caminho vai, ninguém sabe.
function drawStreet(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  dottedGround(ctx, "#2e1c52", "#46307a", "#1d1138", 0, H, "cemiterio");
  scatterGroundDebris(ctx, "cemiterio", 6200);
  // Estradas de terra: cruz de caminhos gastos, sulcos e pedras.
  rect(ctx, 134, 0, 52, H, "rgba(76,52,143,0.5)");
  rect(ctx, 0, 86, W, 40, "rgba(76,52,143,0.5)");
  rect(ctx, 141, 0, 38, H, "rgba(109,85,168,0.34)");
  rect(ctx, 0, 93, W, 26, "rgba(109,85,168,0.34)");
  for (const rx of [148, 172]) rect(ctx, rx, 0, 2.2, H, "rgba(30,16,64,0.55)");
  for (const ry of [99, 113]) rect(ctx, 0, ry, W, 2.2, "rgba(30,16,64,0.55)");
  for (let i = 0; i < 34; i++) {
    const onVertical = i % 2 === 0;
    const px = onVertical ? 138 + hash01(i * 37 + 3) * 44 : hash01(i * 43 + 5) * W;
    const py = onVertical ? hash01(i * 53 + 7) * H : 90 + hash01(i * 59 + 9) * 32;
    pebble(ctx, px, py, 1.6 + hash01(i * 13) * 1.7, i * 7 + 11);
  }
  for (let i = 0; i < 20; i++) {
    grassTuft(ctx, 14 + hash01(i * 61 + 4) * 292, 44 + hash01(i * 71 + 8) * 146, 0.8, i * 13 + 7);
  }
  const drawDeadTree = (cx: number, baseY: number, s: number, seed: number) => {
    groundShadow(ctx, cx, baseY + 2, 12 * s, 0.28);
    ctx.strokeStyle = "#241040";
    ctx.lineCap = "round";
    ctx.lineWidth = 5.4 * s;
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + 2 * s, baseY - 16 * s, cx - 1 * s, baseY - 30 * s);
    ctx.stroke();
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1;
      const by = baseY - (16 + i * 4.4) * s;
      ctx.beginPath();
      ctx.moveTo(cx, by);
      ctx.quadraticCurveTo(
        cx + side * 9 * s, by - 5 * s,
        cx + side * (13 + hash01(seed + i * 7) * 6) * s, by - (10 + hash01(seed + i * 11) * 6) * s,
      );
      ctx.stroke();
    }
    ellipse(ctx, cx - 3 * s, baseY - 22 * s, 3.4 * s, 2 * s, "rgba(20,184,166,0.4)");
  };
  const drawLampPost = () => {
    const flicker = Math.sin(t / 90) > 0.86 || Math.sin(t / 1400) > 0.97 ? 0.25 : 0.85 + 0.15 * Math.sin(t / 300);
    ellipse(ctx, 216, 96, 30, 26, `rgba(167,139,250,${0.16 * flicker})`);
    ellipse(ctx, 216, 128, 22, 7, `rgba(167,139,250,${0.13 * flicker})`);
    groundShadow(ctx, 216, 134, 9, 0.3);
    rect(ctx, 214.4, 98, 3.2, 34, "#1d1138");
    rect(ctx, 211, 128, 10, 5, "#2e1c52");
    poly(ctx, [[208, 98], [224, 98], [220, 88], [212, 88]], "#241040");
    rect(ctx, 212.4, 98, 7.2, 8, `rgba(196,181,253,${flicker})`);
    rect(ctx, 214.4, 99.4, 3.2, 5.4, `rgba(237,233,254,${flicker})`);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(212.4, 98, 7.2, 8);
  };
  const drawSign = () => {
    groundShadow(ctx, 108, 138, 8, 0.3);
    ctx.save();
    ctx.translate(108, 136);
    ctx.rotate(0.09);
    rect(ctx, -1.8, -22, 3.6, 22, "#3a2410");
    // Placas tortas sem nome: setas para lugar nenhum.
    poly(ctx, [[-16, -26], [12, -26], [17, -22], [12, -18], [-16, -18]], "#5d3a1a");
    poly(ctx, [[-13, -16], [14, -16], [9, -12], [14, -8], [-13, -8]], "#4a2d14");
    for (let i = 0; i < 4; i++) rect(ctx, -12 + i * 6, -23.4, 3.6, 1.3, "rgba(216,204,247,0.5)");
    for (let i = 0; i < 3; i++) rect(ctx, -8 + i * 6, -13.4, 3.6, 1.3, "rgba(216,204,247,0.4)");
    ctx.restore();
  };
  const drawBrokenFence = (x0: number, y: number, n: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const fx0 = x0 + i * 11;
      const tilt = (hash01(seed + i * 17) - 0.5) * 0.3;
      const broken = hash01(seed + i * 23) > 0.72;
      ctx.save();
      ctx.translate(fx0, y);
      ctx.rotate(tilt);
      rect(ctx, -2.2, broken ? -6 : -11, 4.4, broken ? 8 : 13, "#3a2410");
      if (!broken) poly(ctx, [[-2.2, -11], [0, -14.4], [2.2, -11]], "#5d3a1a");
      ctx.restore();
    }
    ctx.strokeStyle = "#2e1a0c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0 - 4, y - 7);
    ctx.lineTo(x0 + (n - 1) * 11 + 4, y - 8.4);
    ctx.stroke();
  };
  const extra: DepthDrawable[] = [
    { baseY: 132, draw: drawLampPost },
    { baseY: 138, draw: drawSign },
    { baseY: 64, draw: () => drawBrokenFence(26, 62, 6, 911) },
    { baseY: 152, draw: () => drawBrokenFence(246, 150, 6, 929) },
    { baseY: 112, draw: () => drawDeadTree(50, 112, 1, 941) },
    { baseY: 72, draw: () => drawDeadTree(270, 72, 0.9, 953) },
    { baseY: 170, draw: () => drawRockCluster(ctx, 110, 162, 0.65, 967) },
    { baseY: 92, draw: () => drawRockCluster(ctx, 96, 84, 0.55, 977) },
  ];
  drawByDepth(sceneDrawables(ctx, "rua", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  rect(ctx, 0, 0, W, H, "rgba(14,6,34,0.24)");
  firefliesAndFog(ctx, hour, t, false);
  lightTint(ctx, hour, t, false);
}

// Rio: água escura cortando o mapa na horizontal. A margem de cima é
// do Feiticeiro; a de baixo, do Fantasminha. O rio é a divisão —
// ninguém atravessa (a área de passeio dele é só a margem de baixo).
function drawRiver(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  const night = nightnessOf(hour);
  // Margens de terra roxa escura dos dois lados.
  dottedGround(ctx, "#2e1c52", "#46307a", "#1d1138", 0, H, "cemiterio");
  scatterGroundDebris(ctx, "cemiterio", 7200);
  // Margem de cima mais fechada e sombria, atrás do Feiticeiro.
  rect(ctx, 0, 0, W, 72, "rgba(16,6,38,0.45)");
  for (let i = 0; i < 18; i++) {
    grassTuft(ctx, 14 + hash01(i * 47 + 3) * 292, 122 + hash01(i * 59 + 7) * 68, 0.85, i * 11 + 21);
  }
  // O rio cortando o mapa na horizontal: água roxa escura correndo.
  rect(ctx, 0, 72, W, 40, "#170b38");
  rect(ctx, 0, 72, W, 9, "#1f1148");
  rect(ctx, 0, 103, W, 9, "#120826");
  for (let row = 0; row < 4; row++) {
    const wy = 79 + row * 9;
    for (let i = 0; i < 10; i++) {
      const wx = ((i * 37 + row * 19 + t / (20 + row * 6)) % (W + 44)) - 22;
      const ww = 14 + hash01(row * 29 + i * 7) * 14;
      rect(ctx, wx, wy + Math.sin(t / 760 + i * 1.9 + row * 2) * 1.2, ww, 1.8,
        row % 2 ? "rgba(139,92,246,0.42)" : "rgba(94,234,212,0.24)");
    }
  }
  // Reflexo tremendo do cristal do cajado e da lua na água.
  for (let i = 0; i < 5; i++) {
    const ry = 76 + i * 7.4;
    const rw = 6 + i * 2.2 + Math.sin(t / 520 + i * 2.3) * 2;
    rect(ctx, 160 - rw / 2 + Math.sin(t / 640 + i * 1.7) * 2, ry, rw, 1.8,
      `rgba(196,181,253,${0.32 - i * 0.05})`);
    rect(ctx, 66 - rw / 2 + Math.sin(t / 700 + i * 1.9) * 2, ry, rw * 0.8, 1.7,
      `rgba(237,233,254,${0.24 - i * 0.04})`);
  }
  // Espuma e pedras nas duas beiras: a divisão bem marcada.
  for (let x = 0; x < W; x += 9) {
    ellipse(ctx, x + 4, 72.5 + Math.sin(x / 24 + t / 980) * 1.1, 5.6, 1.9, "rgba(216,204,247,0.42)");
    ellipse(ctx, x + 4, 111.5 + Math.sin(x / 22 + t / 860) * 1.1, 5.6, 1.9, "rgba(216,204,247,0.5)");
  }
  for (let i = 0; i < 12; i++) {
    pebble(ctx, 12 + hash01(i * 53 + 4) * 296, i % 2 ? 69 : 115, 2 + hash01(i * 13) * 1.8, i * 7 + 31);
  }
  // Névoa andando sobre a água.
  for (let i = 0; i < 3; i++) {
    const fx0 = ((t / (150 + i * 40) + i * 127) % (W + 200)) - 100;
    ellipse(ctx, fx0, 84 + i * 11, 54, 6, `rgba(237,233,254,${0.07 + night * 0.05})`);
    ellipse(ctx, fx0 + 30, 88 + i * 11, 36, 4.6, `rgba(196,181,253,${0.06 + night * 0.04})`);
  }
  const extra: DepthDrawable[] = [
    // Margem de cima: árvores fechadas atrás do Feiticeiro.
    { baseY: 58, draw: () => drawRoundTree(ctx, 40, 40, 26, false, t) },
    { baseY: 52, draw: () => drawRoundTree(ctx, 108, 32, 24, false, t) },
    { baseY: 54, draw: () => drawRoundTree(ctx, 268, 36, 25, false, t) },
    { baseY: 66, draw: () => drawRockCluster(ctx, 140, 58, 0.6, 991) },
    { baseY: 68, draw: () => drawFallenLog(ctx, 292, 62, 36, -0.12, 1009) },
    // Margem de baixo: o lado dele.
    { baseY: 148, draw: () => drawRoundTree(ctx, 34, 128, 22, false, t) },
    { baseY: 142, draw: () => drawRoundTree(ctx, 292, 124, 20, true, t) },
    { baseY: 148, draw: () => drawRockCluster(ctx, 103, 140, 0.7, 1021) },
    { baseY: 168, draw: () => drawFallenLog(ctx, 250, 162, 44, 0.08, 1031) },
    { baseY: 178, draw: () => drawRockCluster(ctx, 55, 170, 0.6, 1049) },
  ];
  drawByDepth(sceneDrawables(ctx, "rio", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  rect(ctx, 0, 0, W, H, `rgba(12,4,32,${0.18 + night * 0.1})`);
  firefliesAndFog(ctx, hour, t, false);
  lightTint(ctx, hour, t, false);
}

// O Cais (Rafa, 23/12/2026), sem os NPCs do backlog por enquanto:
// píer de madeira escura sobre água preta, lamparinas roxas, caixas,
// barris, cordas e um barco VAZIO amarrado balançando devagar.
// Ninguém espera aqui — mesma vibe pós-vida dos outros cenários:
// roxo, escuro, sombrio e pesado, névoa e vaga-lumes.
function drawPier(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  const night = nightnessOf(hour);
  const flick = (seed: number) =>
    0.82 + 0.18 * Math.sin(t / 170 + seed * 2.7) * Math.sin(t / 61 + seed);
  // Água preta ao norte, com a margem distante em silhueta.
  dottedGround(ctx, "#2e1c52", "#46307a", "#1d1138", 0, H, "cemiterio");
  rect(ctx, 0, 0, W, 86, "#14092e");
  rect(ctx, 0, 0, W, 34, "#0f0622");
  // Margem distante: faixa escura com árvores mortas e cruzes miúdas.
  poly(ctx, [[0, 16], [52, 10], [118, 14], [186, 8], [252, 13], [W, 10], [W, 0], [0, 0]], "#0a0418");
  for (let i = 0; i < 9; i++) {
    const tx = 18 + i * 36 + hash01(i * 17 + 3) * 12;
    const th = 9 + hash01(i * 23 + 5) * 7;
    ctx.strokeStyle = "#0a0418";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(tx, 14);
    ctx.lineTo(tx + (hash01(i * 29) - 0.5) * 4, 14 - th);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, 14 - th * 0.6);
    ctx.lineTo(tx - 5, 14 - th * 0.95);
    ctx.moveTo(tx, 14 - th * 0.75);
    ctx.lineTo(tx + 5, 14 - th * 1.05);
    ctx.stroke();
  }
  for (const cx of [88, 214, 292]) {
    rect(ctx, cx - 0.9, 3, 1.8, 9, "#0a0418");
    rect(ctx, cx - 3.4, 5.6, 6.8, 1.8, "#0a0418");
  }
  // Lua crescente e o reflexo tremendo na água.
  ellipse(ctx, 52, 22, 10, 10, "rgba(243,239,255,0.92)");
  ellipse(ctx, 56.2, 19.6, 8.6, 8.6, "#0f0622");
  for (let i = 0; i < 8; i++) {
    const ry = 36 + i * 6.4;
    const rw = 6 + i * 2.2 + Math.sin(t / 480 + i * 2.1) * 2.2;
    rect(ctx, 52 - rw / 2 + Math.sin(t / 620 + i * 1.6) * 2, ry, rw, 1.8,
      `rgba(237,233,254,${0.3 - i * 0.03})`);
  }
  // Ondas roxas andando devagar.
  for (let row = 0; row < 5; row++) {
    const wy = 26 + row * 13;
    for (let i = 0; i < 9; i++) {
      const wx = ((i * 43 + row * 23 + t / (28 + row * 7)) % (W + 40)) - 20;
      const ww = 12 + hash01(row * 31 + i * 7) * 13;
      rect(ctx, wx, wy + Math.sin(t / 720 + i * 1.7 + row) * 1.3, ww, 1.7,
        row % 2 ? "rgba(124,92,246,0.38)" : "rgba(94,234,212,0.22)");
    }
  }
  // Névoa andando sobre a água.
  for (let i = 0; i < 3; i++) {
    const fx0 = ((t / (160 + i * 45) + i * 131) % (W + 200)) - 100;
    ellipse(ctx, fx0, 44 + i * 14, 52, 5.6, `rgba(237,233,254,${0.06 + night * 0.05})`);
    ellipse(ctx, fx0 + 30, 48 + i * 14, 34, 4.4, `rgba(196,181,253,${0.05 + night * 0.04})`);
  }
  // Estacas do píer mergulhando na água, com espuma no pé.
  for (let x = 14; x < W; x += 34) {
    rect(ctx, x, 74, 6, 18, "#241040");
    rect(ctx, x, 74, 2, 18, "#3a2456");
    ellipse(ctx, x + 3, 89 + Math.sin(t / 800 + x) * 0.9, 7.4, 2, "rgba(216,204,247,0.4)");
  }
  // O píer: tábuas gastas roxo-escuras, veios, pregos e poças lilás.
  rect(ctx, 0, 86, W, H - 86, "#2e1a3e");
  for (let row = 0; row < 10; row++) {
    const py = 88 + row * 11.4;
    rect(ctx, 0, py, W, 10, row % 2 ? "#453058" : "#3c294e");
    rect(ctx, 0, py, W, 1.6, "rgba(196,181,253,0.14)");
    rect(ctx, 0, py + 9.4, W, 1.4, "rgba(14,6,30,0.8)");
    for (let i = 0; i < 7; i++) {
      const gx = hash01(row * 41 + i * 13) * W;
      rect(ctx, gx, py + 3 + hash01(row * 7 + i * 19) * 5, 16 + hash01(i * 23 + row) * 26, 1.1,
        "rgba(24,10,40,0.5)");
    }
    for (let x = 18 + (row % 2) * 26; x < W; x += 52) {
      ellipse(ctx, x, py + 5, 1.2, 1.2, "rgba(18,10,38,0.85)");
    }
    // Juntas verticais desencontradas entre fileiras.
    for (let x = 44 + (row % 3) * 37; x < W; x += 108) {
      rect(ctx, x, py, 1.6, 10, "rgba(14,6,30,0.65)");
    }
  }
  // Viga da beira, mais escura, separando tábua e água.
  rect(ctx, 0, 84, W, 5, "#241040");
  rect(ctx, 0, 84, W, 1.6, "rgba(196,181,253,0.3)");
  for (let i = 0; i < 6; i++) {
    ellipse(ctx, 36 + hash01(i * 47 + 5) * 248, 106 + hash01(i * 61 + 9) * 78,
      13 + hash01(i * 13) * 9, 3.4, "rgba(139,116,201,0.2)");
  }
  for (let i = 0; i < 12; i++) {
    grassTuft(ctx, 16 + hash01(i * 53 + 6) * 288, 98 + hash01(i * 67 + 9) * 92, 0.7, i * 11 + 41);
  }
  // Amarradores na beira com corda frouxa entre eles.
  const bollards = [48, 128, 208, 288];
  ctx.strokeStyle = "rgba(154,128,92,0.85)";
  ctx.lineWidth = 2;
  for (let i = 0; i < bollards.length - 1; i++) {
    const x0 = bollards[i] as number;
    const x1 = bollards[i + 1] as number;
    ctx.beginPath();
    ctx.moveTo(x0, 90);
    ctx.quadraticCurveTo((x0 + x1) / 2, 97.5, x1, 90);
    ctx.stroke();
  }
  const drawBollard = (cx: number) => {
    groundShadow(ctx, cx, 95, 6.4, 0.3);
    rect(ctx, cx - 3.4, 84, 6.8, 10, "#1d1138");
    ellipse(ctx, cx, 84, 4.4, 2.2, "#3a2456");
    rect(ctx, cx - 3.4, 87.4, 6.8, 1.8, "rgba(154,128,92,0.9)");
  };
  // Barco vazio amarrado: casco, mastro, vela enrolada e lamparina na
  // popa — sem ninguém dentro, balançando com a água.
  const drawEmptyBoat = () => {
    const bob = Math.sin(t / 1500) * 1.8;
    const bx = 248;
    const by = 62 + bob;
    ellipse(ctx, bx, by + 13, 40, 4.6, "rgba(10,4,24,0.55)");
    for (let i = 0; i < 5; i++) {
      ellipse(ctx, bx - 30 + i * 15, by + 12.6 + Math.sin(t / 700 + i * 1.9) * 1,
        6.4, 1.7, "rgba(216,204,247,0.36)");
    }
    // Corda do barco até o amarrador da beira.
    ctx.strokeStyle = "rgba(154,128,92,0.9)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(bx - 30, by + 2);
    ctx.quadraticCurveTo(226, 82, 208, 88);
    ctx.stroke();
    // Casco escuro com faixa lilás gasta.
    poly(ctx, [[bx - 38, by], [bx + 38, by], [bx + 28, by + 12], [bx - 26, by + 12]], "#2e1a0c");
    poly(ctx, [[bx - 38, by], [bx + 38, by], [bx + 34, by + 4.4], [bx - 34, by + 4.4]], "#4a2d14");
    rect(ctx, bx - 35, by + 5.4, 70, 1.8, "rgba(139,116,201,0.55)");
    for (let gx = bx - 28; gx < bx + 30; gx += 9) {
      rect(ctx, gx, by + 4, 1.3, 7, "rgba(18,8,2,0.55)");
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(bx - 38, by); ctx.lineTo(bx + 38, by);
    ctx.lineTo(bx + 28, by + 12); ctx.lineTo(bx - 26, by + 12);
    ctx.closePath(); ctx.stroke();
    // Bancos vazios dentro do casco.
    rect(ctx, bx - 24, by - 2.4, 15, 3, "#5d3a1a");
    rect(ctx, bx + 8, by - 2.4, 15, 3, "#5d3a1a");
    // Mastro com a vela enrolada e amarrada — viagem nenhuma à vista.
    ctx.strokeStyle = "#241206";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - 2, by - 40);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 1, by - 26);
    ctx.lineTo(bx + 24, by - 22);
    ctx.stroke();
    poly(ctx, [[bx - 1, by - 27.4], [bx + 24, by - 23.4], [bx + 22, by - 18.6], [bx, by - 21.6]],
      "rgba(196,181,253,0.78)");
    poly(ctx, [[bx - 1, by - 27.4], [bx + 11, by - 25.4], [bx + 10, by - 20.4], [bx, by - 21.6]],
      "rgba(139,116,201,0.78)");
    for (const rx of [5, 13, 20]) {
      rect(ctx, bx + rx, by - 26.4 + rx * 0.16, 1.4, 6.4, "rgba(90,64,40,0.9)");
    }
    // Lamparina acesa na popa, esperando quem não vem.
    const f = flick(31);
    ellipse(ctx, bx - 34, by - 9, 9, 9, `rgba(94,234,212,${0.16 * f})`);
    rect(ctx, bx - 35.4, by - 8, 2.8, 8, "#1d1138");
    rect(ctx, bx - 37.4, by - 14, 6.8, 6.4, `rgba(94,234,212,${0.75 * f})`);
    rect(ctx, bx - 36.2, by - 12.8, 2.4, 4, `rgba(237,233,254,${0.9 * f})`);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(bx - 37.4, by - 14, 6.8, 6.4);
  };
  const drawCrate = (x: number, y: number, w: number, h: number, tilt: number) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(tilt);
    rect(ctx, -w / 2, -h / 2, w, h, "#4a2d14");
    rect(ctx, -w / 2, -h / 2, w, 3.4, "#5d3a1a");
    rect(ctx, -w / 2, h / 2 - 3.4, w, 3.4, "#3a2410");
    rect(ctx, -w / 2, -h / 2, 3.4, h, "#5d3a1a");
    rect(ctx, w / 2 - 3.4, -h / 2, 3.4, h, "#3a2410");
    ctx.strokeStyle = "rgba(24,12,4,0.75)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 3, -h / 2 + 3);
    ctx.lineTo(w / 2 - 3, h / 2 - 3);
    ctx.moveTo(w / 2 - 3, -h / 2 + 3);
    ctx.lineTo(-w / 2 + 3, h / 2 - 3);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  };
  const drawCrates = () => {
    groundShadow(ctx, 50, 150, 27, 0.32);
    drawCrate(28, 122, 26, 26, 0);
    drawCrate(52, 126, 22, 22, 0.03);
    drawCrate(38, 100, 22, 22, -0.05);
    // Rede de pesca esquecida sobre as caixas.
    ctx.strokeStyle = "rgba(196,181,253,0.4)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(34 + i * 6, 102);
      ctx.quadraticCurveTo(40 + i * 6, 114, 36 + i * 6, 124);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(32, 104 + i * 5);
      ctx.quadraticCurveTo(46, 108 + i * 5, 60, 103 + i * 5);
      ctx.stroke();
    }
  };
  const drawBarrel = (cx: number, baseY: number, s: number) => {
    groundShadow(ctx, cx, baseY + 1.6, 11 * s, 0.3);
    poly(ctx, [
      [cx - 8 * s, baseY], [cx - 10 * s, baseY - 12 * s],
      [cx - 8 * s, baseY - 24 * s], [cx + 8 * s, baseY - 24 * s],
      [cx + 10 * s, baseY - 12 * s], [cx + 8 * s, baseY],
    ], "#4a2d14");
    poly(ctx, [
      [cx - 8 * s, baseY], [cx - 10 * s, baseY - 12 * s],
      [cx - 8 * s, baseY - 24 * s], [cx - 2 * s, baseY - 24 * s],
      [cx - 3 * s, baseY],
    ], "#5d3a1a");
    ellipse(ctx, cx, baseY - 24 * s, 8 * s, 2.6 * s, "#6b4423");
    ellipse(ctx, cx, baseY - 24 * s, 5 * s, 1.6 * s, "#4a2d14");
    for (const hy of [-19, -12, -5]) {
      rect(ctx, cx - 9.6 * s, baseY + hy * s, 19.2 * s, 2 * s, "#241040");
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 24 * s, 8 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  };
  const drawBarrels = () => {
    drawBarrel(262, 148, 1);
    drawBarrel(282, 146, 0.92);
    drawBarrel(272, 128, 0.8);
  };
  const drawLanternPost = (cx: number, seed: number) => {
    const f = flick(seed);
    ellipse(ctx, cx + 7, 74, 24, 22, `rgba(167,139,250,${0.15 * f})`);
    ellipse(ctx, cx, 110, 19, 6, `rgba(167,139,250,${0.13 * f})`);
    groundShadow(ctx, cx, 110, 8, 0.3);
    rect(ctx, cx - 2, 72, 4, 36, "#1d1138");
    rect(ctx, cx - 5.4, 103, 10.8, 5.4, "#2e1c52");
    rect(ctx, cx - 2, 70, 13, 3, "#1d1138");
    // Lamparina pendurada no braço do poste, chama roxa tremendo.
    rect(ctx, cx + 8.6, 73, 1.6, 4, "#1d1138");
    poly(ctx, [[cx + 4.4, 77], [cx + 13.6, 77], [cx + 11.4, 73.6], [cx + 6.6, 73.6]], "#241040");
    rect(ctx, cx + 5.2, 77, 7.6, 9, `rgba(196,181,253,${0.8 * f})`);
    rect(ctx, cx + 7.4, 78.6, 3.2, 5.8, `rgba(237,233,254,${0.95 * f})`);
    ellipse(ctx, cx + 9, 81.4, 1.5, 2.6 * f + 0.7, "#a78bfa");
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(cx + 5.2, 77, 7.6, 9);
  };
  const drawAnchor = () => {
    groundShadow(ctx, 141, 172, 17, 0.3);
    ctx.save();
    ctx.translate(141, 158);
    ctx.rotate(0.16);
    ctx.strokeStyle = "#2b2140";
    ctx.lineCap = "round";
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 11);
    ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-8, -6);
    ctx.lineTo(8, -6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, 3);
    ctx.quadraticCurveTo(-11, 12, 0, 12);
    ctx.quadraticCurveTo(11, 12, 12, 3);
    ctx.stroke();
    poly(ctx, [[-16, 1], [-8, 1], [-12, 8]], "#2b2140");
    poly(ctx, [[8, 1], [16, 1], [12, 8]], "#2b2140");
    ctx.strokeStyle = "#453058";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -15, 3.6, 0, Math.PI * 2);
    ctx.stroke();
    // Ferrugem roxa comendo o ferro.
    for (let i = 0; i < 6; i++) {
      ellipse(ctx, -8 + hash01(i * 17 + 3) * 16, -8 + hash01(i * 23 + 5) * 17,
        1.8, 1.3, "rgba(124,58,237,0.55)");
    }
    ctx.restore();
  };
  const drawRopeCoil = () => {
    groundShadow(ctx, 198, 176, 15, 0.28);
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = i % 2 ? "#8a6d45" : "#9a805c";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(198, 170 - i * 1.6, 12 - i * 2.2, 4.6 - i * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#8a6d45";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(209, 172);
    ctx.quadraticCurveTo(220, 176, 228, 172);
    ctx.stroke();
  };
  const drawPierSign = () => {
    groundShadow(ctx, 279, 172, 9, 0.3);
    ctx.save();
    ctx.translate(279, 170);
    ctx.rotate(-0.07);
    rect(ctx, -2, -26, 4, 26, "#3a2410");
    // Placas gastas, sem nome nenhum: o cais não anuncia destino.
    poly(ctx, [[-15, -30], [13, -30], [18, -25.6], [13, -21], [-15, -21]], "#5d3a1a");
    poly(ctx, [[-12, -18.4], [15, -18.4], [10, -14], [15, -9.6], [-12, -9.6]], "#4a2d14");
    for (let i = 0; i < 4; i++) rect(ctx, -11 + i * 6, -27.2, 3.6, 1.3, "rgba(216,204,247,0.45)");
    for (let i = 0; i < 3; i++) rect(ctx, -7 + i * 6, -15.6, 3.6, 1.3, "rgba(216,204,247,0.36)");
    ctx.restore();
  };
  const extra: DepthDrawable[] = [
    { baseY: 74, draw: drawEmptyBoat },
    ...bollards.map((cx) => ({ baseY: 95, draw: () => drawBollard(cx) })),
    { baseY: 148, draw: drawCrates },
    { baseY: 148, draw: drawBarrels },
    { baseY: 108, draw: () => drawLanternPost(98, 7) },
    { baseY: 108, draw: () => drawLanternPost(222, 13) },
    { baseY: 170, draw: drawAnchor },
    { baseY: 174, draw: drawRopeCoil },
    { baseY: 170, draw: drawPierSign },
    { baseY: 168, draw: () => drawTombstone(ctx, 44, 164, 0.9, true) },
  ];
  drawByDepth(sceneDrawables(ctx, "cais", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  // Véu escuro e névoa sobre as tábuas: tão escuro quanto o pátio.
  rect(ctx, 0, 0, W, H, `rgba(14,6,34,${0.18 + night * 0.12})`);
  firefliesAndFog(ctx, hour, t, false);
  lightTint(ctx, hour, t, false);
}

// A Cidade (Rafa, 23/12/2026), ainda sem NPC nenhum: abandonada, mas
// NÃO caindo aos pedaços — é um lugar luxuoso, de fachadas inteiras e
// polidas, esperando moradores importantes (o Malandro e o Homem
// Luxuoso vêm depois, só quando ela pedir). Bastante luz: janelas e
// vitrines acesas em âmbar, vermelho e violeta, letreiros de
// luzinhas, cordões de lâmpadas atravessando a rua, postes
// ornamentais, fonte jorrando água luminosa e tapete vermelho na
// porta da torre. O toque de pós-vida fica no roxo de tudo, no
// vermelho veludo, na névoa baixa e na lápidezinha entre rosas.
function drawCity(...args: SceneDrawArgs) {
  const [ctx, activity, hour, , t, ghostPos, ghostVelX, objects, fx = EMPTY_FX] = args;
  const night = nightnessOf(hour);
  const flick = (seed: number) =>
    0.88 + 0.12 * Math.sin(t / 240 + seed * 2.7) * Math.sin(t / 83 + seed);
  const GOLD = "#e8c476";
  const GOLD_DIM = "rgba(232,196,118,0.75)";
  const VELVET = "#8e1f3c";
  const VELVET_LIGHT = "#b03050";
  // Céu roxo profundo com brilho vermelho no horizonte, atrás dos
  // telhados, e lua cheia com halo vigiando a avenida.
  dottedGround(ctx, "#3a2568", "#54388f", "#241448", 0, H, "cemiterio");
  rect(ctx, 0, 0, W, 104, "#1d0f42");
  rect(ctx, 0, 0, W, 40, "#150a33");
  ellipse(ctx, 160, 108, 190, 46, "rgba(176,48,80,0.20)");
  ellipse(ctx, 160, 104, 130, 30, "rgba(232,120,90,0.13)");
  for (let i = 0; i < 30; i++) {
    const sx = hash01(i * 37 + 3) * W;
    const sy = hash01(i * 53 + 7) * 38;
    const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t / 900 + i * 1.9));
    rect(ctx, sx, sy, 1.6, 1.6, `rgba(237,233,254,${0.55 * tw})`);
  }
  ellipse(ctx, 300, 17, 15, 15, "rgba(196,181,253,0.16)");
  ellipse(ctx, 300, 17, 9.6, 9.6, "rgba(246,242,255,0.95)");
  ellipse(ctx, 296.8, 14.4, 2, 2, "rgba(167,139,250,0.35)");
  ellipse(ctx, 303, 20, 1.5, 1.5, "rgba(167,139,250,0.3)");
  // Silhueta de torres distantes, também acesas: a Cidade continua
  // para além da avenida, inteira e iluminada.
  for (const [tx, tw2, th] of [[-6, 26, 74], [26, 18, 58], [276, 20, 64], [302, 24, 82]] as const) {
    rect(ctx, tx, 100 - th, tw2, th, "#241148");
    poly(ctx, [[tx - 2, 100 - th], [tx + tw2 / 2, 88 - th], [tx + tw2 + 2, 100 - th]], "#1a0b38");
    for (let wy = 100 - th + 8; wy < 92; wy += 11) {
      for (let wx = tx + 4; wx < tx + tw2 - 4; wx += 8) {
        if (hash01(wx * 3 + wy * 7) > 0.42) {
          rect(ctx, wx, wy, 3.4, 5, hash01(wx + wy) > 0.7
            ? "rgba(244,114,182,0.65)" : "rgba(255,205,130,0.75)");
        }
      }
    }
  }
  // Calçada de mármore polido em xadrez roxo e lilás, com filete
  // dourado e o reflexo das luzes escorrendo pela pedra.
  rect(ctx, 0, 100, W, 30, "#4a3178");
  for (let i = 0; i < 16; i++) {
    if (i % 2 === 0) rect(ctx, i * 20, 100, 20, 15, "rgba(216,204,247,0.10)");
    if (i % 2 === 1) rect(ctx, i * 20, 115, 20, 15, "rgba(216,204,247,0.10)");
  }
  for (let x = 0; x <= W; x += 20) rect(ctx, x, 100, 1.2, 30, "rgba(18,8,42,0.5)");
  rect(ctx, 0, 114.4, W, 1.2, "rgba(18,8,42,0.45)");
  rect(ctx, 0, 100, W, 2.4, GOLD_DIM);
  rect(ctx, 0, 127, W, 3.4, "#5b3f96");
  rect(ctx, 0, 127, W, 1.4, "rgba(237,233,254,0.4)");
  for (let i = 0; i < 22; i++) {
    const rx = 8 + hash01(i * 41 + 5) * 304;
    rect(ctx, rx, 102, 2.6, 24,
      i % 3 === 0 ? "rgba(244,114,182,0.13)" : i % 3 === 1
        ? "rgba(255,205,130,0.15)" : "rgba(167,139,250,0.16)");
  }
  // Tapete vermelho da porta da torre até a rua, com franja dourada.
  poly(ctx, [[150, 100], [170, 100], [176, 132], [144, 132]], VELVET);
  poly(ctx, [[153, 100], [167, 100], [172, 132], [148, 132]], VELVET_LIGHT);
  rect(ctx, 144, 130.4, 32, 1.8, GOLD_DIM);
  // Rua de paralelepípedo polido, brilhando com o reflexo das
  // vitrines: faixas de luz âmbar, rosa e violeta sobre a pedra.
  rect(ctx, 0, 132, W, H - 132, "#2e1c56");
  for (let row = 0; row < 7; row++) {
    const cy = 138 + row * 9.4;
    for (let col = 0; col < 16; col++) {
      const cx = col * 21 + (row % 2 ? 10 : 0) - 4;
      ellipse(ctx, cx + 9, cy, 9.4, 4.1,
        (row + col) % 3 === 0 ? "#3d2870" : (row + col) % 3 === 1 ? "#352163" : "#46307a");
      ellipse(ctx, cx + 7, cy - 1.4, 5.6, 1.7, "rgba(216,204,247,0.20)");
    }
  }
  for (let i = 0; i < 26; i++) {
    const rx = 6 + hash01(i * 47 + 9) * 308;
    const len = 16 + hash01(i * 31) * 30;
    rect(ctx, rx, 134, 3, len,
      i % 4 === 0 ? "rgba(244,114,182,0.16)" : i % 4 === 1
        ? "rgba(255,205,130,0.18)" : i % 4 === 2
          ? "rgba(167,139,250,0.20)" : "rgba(176,48,80,0.20)");
  }
  // Faixa de pedestres bem pintada, esperando quem nunca atravessa.
  for (let i = 0; i < 6; i++) {
    rect(ctx, 148, 136 + i * 10.6, 24, 5.6, `rgba(237,233,254,${0.30 + (i % 2) * 0.08})`);
  }
  for (let i = 0; i < 5; i++) {
    const px = 36 + hash01(i * 47 + 5) * 248;
    const py = 142 + hash01(i * 61 + 9) * 48;
    ellipse(ctx, px, py, 13 + hash01(i * 13) * 9, 3.4, "rgba(167,139,250,0.30)");
    ellipse(ctx, px - 3, py - 0.8, 6, 1.6, "rgba(255,220,170,0.35)");
  }
  // Prédio de luxo: fachada de pedra roxa polida e inteira, cunhais
  // claros nos cantos, cornija dourada, telhado mansarda com
  // dormers acesos, janelas em arco quase todas acesas com cortina
  // vermelha e varanda de ferro com floreira de rosas. Embaixo, ou
  // vitrine acesa com toldo de veludo e letreiro de luzinhas, ou
  // porta dupla vermelha com lamparinas dos lados.
  const drawBuilding = (
    x: number, w: number, top: number, body: string, roof: string,
    seed: number, shop: boolean,
  ) => {
    const baseY = 100;
    groundShadow(ctx, x + w / 2, baseY + 2, w / 2, 0.26);
    // Halo de luz da fachada sobre a calçada.
    ellipse(ctx, x + w / 2, baseY + 8, w * 0.62, 10, "rgba(255,205,130,0.10)");
    rect(ctx, x, top, w, baseY - top, body);
    rect(ctx, x, top, 8, baseY - top, "rgba(237,233,254,0.10)");
    rect(ctx, x + w - 7, top, 7, baseY - top, "rgba(10,4,26,0.28)");
    // Pedra aparelhada: juntas finas e regulares, sem rachadura.
    for (let y = top + 7; y < baseY - 3; y += 7) {
      rect(ctx, x + 2, y, w - 4, 0.9, "rgba(14,6,34,0.22)");
    }
    // Cunhais claros alternados nos cantos.
    for (let y = top + 2; y < baseY - 4; y += 9) {
      rect(ctx, x, y, 4.6, 5, "rgba(216,204,247,0.28)");
      rect(ctx, x + w - 4.6, y + 4.5, 4.6, 5, "rgba(216,204,247,0.28)");
    }
    // Cornija com friso dourado e dentículos.
    rect(ctx, x - 2.4, top - 4, w + 4.8, 4.6, "#2a1750");
    rect(ctx, x - 2.4, top - 4, w + 4.8, 1.6, GOLD_DIM);
    for (let dx = x; dx < x + w - 3; dx += 6) {
      rect(ctx, dx, top + 0.8, 3, 2.2, "rgba(232,196,118,0.5)");
    }
    // Mansarda inteira, com dormers acesos e crista dourada.
    poly(ctx, [[x - 3, top - 4], [x + w * 0.16, top - 17], [x + w * 0.84, top - 17], [x + w + 3, top - 4]], roof);
    rect(ctx, x + w * 0.16, top - 18.4, w * 0.68, 1.8, GOLD_DIM);
    for (let i = 0; i < 3; i++) {
      const dx = x + w * (0.26 + i * 0.24) - 4;
      rect(ctx, dx, top - 14.6, 8, 9, "#241040");
      poly(ctx, [[dx - 1.4, top - 14.6], [dx + 4, top - 19], [dx + 9.4, top - 14.6]], "#1d1138");
      rect(ctx, dx + 1.6, top - 12.8, 4.8, 6.4,
        `rgba(255,205,130,${0.85 * flick(seed + i * 5)})`);
    }
    for (const fx2 of [x + w * 0.16, x + w * 0.5, x + w * 0.84]) {
      ellipse(ctx, fx2, top - 20, 1.9, 1.9, GOLD);
    }
    // Janelas em arco dos andares: quase todas acesas.
    const cols = Math.max(2, Math.floor(w / 19));
    const rows = Math.max(1, Math.floor((baseY - top - 32) / 19));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = x + 7 + c * ((w - 14) / Math.max(1, cols - 1)) - 4.5;
        const wy = top + 8 + r * 19;
        const litRoll = hash01(seed + r * 31 + c * 17);
        const lit = litRoll > 0.14;
        const warm = litRoll > 0.45;
        const f = flick(seed + r * 7 + c * 3);
        // Moldura clara com arco e peitoril.
        rect(ctx, wx - 1.6, wy - 1.6, 12.2, 15.4, "rgba(216,204,247,0.55)");
        ellipse(ctx, wx + 4.5, wy - 1.4, 6.1, 3.4, "rgba(216,204,247,0.55)");
        if (lit) {
          ellipse(ctx, wx + 4.5, wy + 5.6, 10.5, 10.5,
            warm ? `rgba(255,190,110,${0.16 * f})` : `rgba(244,114,182,${0.15 * f})`);
        }
        rect(ctx, wx, wy, 9, 12.4,
          lit ? (warm ? `rgba(255,196,110,${0.92 * f})` : `rgba(226,120,180,${0.88 * f})`)
            : "#2a1750");
        ellipse(ctx, wx + 4.5, wy, 4.5, 2.6,
          lit ? (warm ? `rgba(255,214,150,${0.95 * f})` : `rgba(240,160,205,${0.9 * f})`)
            : "#2a1750");
        if (lit) {
          // Cortinas vermelhas abertas e brilho do lustre lá dentro.
          poly(ctx, [[wx, wy - 1], [wx + 3.2, wy - 1], [wx + 1.8, wy + 12.4], [wx, wy + 12.4]], "rgba(142,31,60,0.92)");
          poly(ctx, [[wx + 9, wy - 1], [wx + 5.8, wy - 1], [wx + 7.2, wy + 12.4], [wx + 9, wy + 12.4]], "rgba(142,31,60,0.92)");
          ellipse(ctx, wx + 4.5, wy + 3.4, 1.5, 1.5, `rgba(255,244,214,${0.95 * f})`);
          rect(ctx, wx + 3.2, wy + 5.6, 2.6, 5.4, "rgba(120,40,60,0.35)");
        }
        rect(ctx, wx + 4, wy - 2, 1.1, 14.4, "rgba(36,16,64,0.85)");
        rect(ctx, wx - 2.2, wy + 13, 13.4, 2.2, "#2a1750");
        rect(ctx, wx - 2.2, wy + 13, 13.4, 0.9, GOLD_DIM);
        // Varanda de ferro com floreira de rosas no andar do meio.
        if (r === rows - 1 && lit) {
          rect(ctx, wx - 3.4, wy + 15.4, 15.8, 1.8, "#1d1138");
          for (let bx = wx - 3; bx < wx + 12; bx += 2.6) {
            rect(ctx, bx, wy + 11.6, 1, 4, "rgba(20,10,46,0.9)");
          }
          rect(ctx, wx - 3.4, wy + 11.2, 15.8, 1.2, GOLD_DIM);
          for (let i = 0; i < 4; i++) {
            ellipse(ctx, wx - 1 + i * 3.6, wy + 10.4, 1.7, 1.5,
              i % 2 ? "#d43d5e" : "#7c3aed");
          }
        }
      }
    }
    if (shop) {
      // Vitrine acesa: interior âmbar com lustre, prateleiras e
      // manequim de sombra; toldo de veludo vermelho com festão
      // dourado e letreiro cercado de luzinhas, sem nome nenhum.
      const vx = x + 5;
      const vw = w - 22;
      ellipse(ctx, vx + vw / 2, baseY - 12, vw * 0.72, 17, "rgba(255,190,110,0.20)");
      rect(ctx, vx - 2, baseY - 28, vw + 4, 3.4, "#2a1750");
      rect(ctx, vx - 2, baseY - 28, vw + 4, 1.2, GOLD_DIM);
      rect(ctx, vx, baseY - 25, vw, 21, `rgba(255,196,110,${0.9 * flick(seed + 9)})`);
      rect(ctx, vx, baseY - 25, vw, 6, "rgba(255,230,180,0.85)");
      // Lustre da vitrine.
      rect(ctx, vx + vw / 2 - 0.7, baseY - 25, 1.4, 4, "#7a4a1e");
      for (let i = -2; i <= 2; i++) {
        ellipse(ctx, vx + vw / 2 + i * 4.6, baseY - 20 + Math.abs(i) * 0.9, 1.6, 1.6,
          `rgba(255,246,220,${0.95 * flick(seed + i)})`);
      }
      // Prateleiras com frascos e um manequim elegante de sombra.
      for (const sy of [baseY - 15, baseY - 9]) {
        rect(ctx, vx + 3, sy, vw * 0.42, 1.4, "rgba(122,74,30,0.85)");
        for (let i = 0; i < 4; i++) {
          rect(ctx, vx + 4.4 + i * (vw * 0.1), sy - 4.4, 2.8, 4.4,
            i % 2 ? "rgba(124,58,237,0.8)" : "rgba(176,48,80,0.85)");
        }
      }
      const mx = vx + vw * 0.78;
      ellipse(ctx, mx, baseY - 19.4, 2.4, 2.8, "#2a1750");
      poly(ctx, [[mx - 2.6, baseY - 17], [mx + 2.6, baseY - 17], [mx + 5, baseY - 5], [mx - 5, baseY - 5]], "#3b1450");
      rect(ctx, mx - 3.4, baseY - 14.6, 6.8, 1.6, GOLD);
      // Caixilhos da vitrine.
      for (let i = 0; i <= 3; i++) {
        rect(ctx, vx + i * (vw / 3) - 0.8, baseY - 25, 1.6, 21, "rgba(36,16,64,0.9)");
      }
      rect(ctx, vx, baseY - 25, vw, 1.6, "rgba(36,16,64,0.9)");
      rect(ctx, vx, baseY - 5.6, vw, 1.6, "rgba(36,16,64,0.9)");
      // Toldo de veludo com festão.
      for (let i = 0; i < 6; i++) {
        const ax = vx - 3 + i * ((vw + 6) / 6);
        poly(ctx, [
          [ax, baseY - 31.6], [ax + (vw + 6) / 6, baseY - 31.6],
          [ax + (vw + 6) / 6 - 1.6, baseY - 25.6], [ax + 1.6, baseY - 25.6],
        ], i % 2 ? VELVET : VELVET_LIGHT);
        ellipse(ctx, ax + (vw + 6) / 12, baseY - 25.4, (vw + 6) / 12, 2,
          i % 2 ? VELVET : VELVET_LIGHT);
      }
      rect(ctx, vx - 3, baseY - 32.4, vw + 6, 1.4, GOLD_DIM);
      // Letreiro de luzinhas com lua dourada no meio.
      const signX = vx + vw / 2 - 15;
      rect(ctx, signX, baseY - 40.6, 30, 7.6, "#2a0f2e");
      rect(ctx, signX, baseY - 40.6, 30, 1.2, GOLD_DIM);
      for (let i = 0; i < 9; i++) {
        const bx = signX + 2 + i * 3.3;
        const on = Math.sin(t / 420 + i * 1.7 + seed) > -0.25;
        ellipse(ctx, bx, baseY - 39.2, 1.15, 1.15, on ? "#ffd98a" : "rgba(255,217,138,0.35)");
        ellipse(ctx, bx, baseY - 34.4, 1.15, 1.15, on ? "rgba(255,217,138,0.35)" : "#ffd98a");
      }
      ellipse(ctx, vx + vw / 2, baseY - 36.8, 2.6, 2.6, GOLD);
      ellipse(ctx, vx + vw / 2 + 1.3, baseY - 37.5, 2.2, 2.2, "#2a0f2e");
      // Porta de vidro acesa ao lado da vitrine.
      rect(ctx, x + w - 15, baseY - 25, 11, 25, "#2a1750");
      rect(ctx, x + w - 13.6, baseY - 23.6, 8.2, 15, `rgba(255,205,130,${0.85 * flick(seed + 4)})`);
      ellipse(ctx, x + w - 6.2, baseY - 11, 1.3, 1.3, GOLD);
    } else {
      // Porta dupla vermelha com bandeira de vidro acesa, lamparinas
      // dos lados, degraus de mármore e topiárias com rosas.
      const dx = x + w / 2 - 8;
      ellipse(ctx, dx + 8, baseY - 14, 17, 15, "rgba(255,190,110,0.14)");
      rect(ctx, dx - 3, baseY - 30, 22, 30, "rgba(216,204,247,0.5)");
      ellipse(ctx, dx + 8, baseY - 30, 11, 5.4, "rgba(216,204,247,0.5)");
      ellipse(ctx, dx + 8, baseY - 30, 8.6, 4.2, `rgba(255,214,150,${0.92 * flick(seed + 6)})`);
      rect(ctx, dx, baseY - 27, 16, 27, VELVET);
      rect(ctx, dx + 1.8, baseY - 24.6, 4.8, 9, "rgba(255,205,130,0.5)");
      rect(ctx, dx + 9.4, baseY - 24.6, 4.8, 9, "rgba(255,205,130,0.5)");
      rect(ctx, dx + 7.4, baseY - 27, 1.2, 27, "rgba(30,6,18,0.85)");
      ellipse(ctx, dx + 5.8, baseY - 12, 1.4, 1.4, GOLD);
      ellipse(ctx, dx + 10.2, baseY - 12, 1.4, 1.4, GOLD);
      rect(ctx, dx - 4.4, baseY - 3, 24.8, 3, "#5b3f96");
      rect(ctx, dx - 4.4, baseY - 3, 24.8, 1.1, "rgba(237,233,254,0.45)");
      for (const lx of [dx - 8.6, dx + 21.4]) {
        ellipse(ctx, lx, baseY - 21, 6.4, 6.4, `rgba(255,205,130,${0.22 * flick(seed + lx)})`);
        rect(ctx, lx - 2.2, baseY - 24.6, 4.4, 6.4, `rgba(255,220,160,${0.95 * flick(seed + lx)})`);
        poly(ctx, [[lx - 3.2, baseY - 24.6], [lx + 3.2, baseY - 24.6], [lx, baseY - 27.6]], "#241040");
        // Topiária roxa com rosas vermelhas no vaso de mármore.
        poly(ctx, [[lx - 4.6, baseY - 7], [lx + 4.6, baseY - 7], [lx + 3.4, baseY], [lx - 3.4, baseY]], "#4c348f");
        ellipse(ctx, lx, baseY - 11.4, 5.6, 5.2, "#4a2a7a");
        ellipse(ctx, lx - 1.6, baseY - 13.4, 3.2, 2.8, "#5b3f96");
        for (let i = 0; i < 4; i++) {
          ellipse(ctx, lx - 3.4 + hash01(seed + i * 13 + lx) * 6.8,
            baseY - 14.6 + hash01(seed + i * 7) * 5.4, 1.3, 1.2, "#d43d5e");
        }
      }
    }
  };
  // Torre do relógio no meio: o ponteiro continua parado, mas agora
  // o mostrador brilha dourado, com estandartes vermelhos, varanda e
  // um farolzinho vermelho no topo da agulha.
  const drawClockTower = () => {
    drawBuilding(132, 56, 34, "#4a3178", "#2a1750", 71, false);
    rect(ctx, 145, 13, 30, 24, "#54388f");
    rect(ctx, 145, 13, 7, 24, "rgba(237,233,254,0.12)");
    rect(ctx, 143.4, 11.4, 33.2, 3, "#2a1750");
    rect(ctx, 143.4, 11.4, 33.2, 1.2, GOLD_DIM);
    poly(ctx, [[142, 12], [160, -4], [178, 12]], "#241040");
    rect(ctx, 159, -11, 2, 8, "#241040");
    const beacon = 0.55 + 0.45 * Math.sin(t / 700);
    ellipse(ctx, 160, -12.4, 6.4, 6.4, `rgba(212,61,94,${0.28 * beacon})`);
    ellipse(ctx, 160, -12.4, 2.4, 2.4, `rgba(255,90,120,${0.65 + 0.35 * beacon})`);
    // Mostrador dourado aceso.
    ellipse(ctx, 160, 25, 13.4, 13.4, "rgba(255,205,130,0.22)");
    ellipse(ctx, 160, 25, 11, 11, GOLD);
    ellipse(ctx, 160, 25, 9.4, 9.4, "#fff3d6");
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      rect(ctx, 160 + Math.cos(a) * 7.6 - 0.7, 25 + Math.sin(a) * 7.6 - 0.7, 1.4, 1.4, "#8e1f3c");
    }
    ctx.strokeStyle = "#5b1030";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(160, 25);
    ctx.lineTo(160, 18.2);
    ctx.moveTo(160, 25);
    ctx.lineTo(165.8, 28.6);
    ctx.stroke();
    ellipse(ctx, 160, 25, 1.8, 1.8, VELVET_LIGHT);
    // Estandartes vermelhos com lua dourada, balançando de leve.
    for (const bx of [138.6, 176.6]) {
      const sway = Math.sin(t / 1500 + bx) * 1.1;
      poly(ctx, [[bx, 38], [bx + 4.8, 38], [bx + 4.8 + sway, 58], [bx + 2.4 + sway, 54.6], [bx + sway, 58]], VELVET);
      ellipse(ctx, bx + 2.4 + sway * 0.4, 45, 1.7, 1.7, GOLD);
      ellipse(ctx, bx + 3.2 + sway * 0.4, 44.4, 1.4, 1.4, VELVET);
    }
  };
  // Poste ornamental de dois braços, com cesto de rosas pendurado.
  const drawLampPost = (cx: number, seed: number) => {
    const f = flick(seed);
    ellipse(ctx, cx, 86, 34, 30, `rgba(255,205,130,${0.17 * f})`);
    ellipse(ctx, cx, 132, 26, 7.4, `rgba(255,205,130,${0.17 * f})`);
    groundShadow(ctx, cx, 134, 9.4, 0.28);
    rect(ctx, cx - 1.9, 92, 3.8, 40, "#241040");
    rect(ctx, cx - 0.7, 92, 1.2, 40, "rgba(232,196,118,0.55)");
    rect(ctx, cx - 5.6, 126, 11.2, 6, "#35216a");
    rect(ctx, cx - 5.6, 126, 11.2, 1.4, GOLD_DIM);
    ellipse(ctx, cx, 104, 3.2, 3.2, "#35216a");
    // Braços curvos com uma lanterna em cada ponta.
    ctx.strokeStyle = "#241040";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, 94);
      ctx.quadraticCurveTo(cx + side * 9, 88, cx + side * 11, 94);
      ctx.stroke();
      const lx = cx + side * 11;
      ellipse(ctx, lx, 99, 10.5, 10.5, `rgba(255,205,130,${0.20 * f})`);
      poly(ctx, [[lx - 5, 94.6], [lx + 5, 94.6], [lx + 2.8, 89.6], [lx - 2.8, 89.6]], "#241040");
      ellipse(ctx, lx, 88.4, 1.5, 1.5, GOLD);
      rect(ctx, lx - 3.6, 94.6, 7.2, 9, `rgba(255,220,160,${0.95 * f})`);
      ellipse(ctx, lx, 99.4, 1.8, 3.2, "#fff6dc");
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(lx - 3.6, 94.6, 7.2, 9);
      ctx.strokeStyle = "#241040";
      ctx.lineWidth = 2.2;
    }
    // Cesto de rosas vermelhas pendurado no poste.
    poly(ctx, [[cx - 5.4, 112], [cx + 5.4, 112], [cx + 3.8, 117.4], [cx - 3.8, 117.4]], "#4c348f");
    for (let i = 0; i < 5; i++) {
      ellipse(ctx, cx - 4 + i * 2, 110.6 - (i % 2) * 1.4, 1.8, 1.6,
        i % 2 ? "#d43d5e" : "#7c3aed");
    }
  };
  // Cordões de lâmpadas atravessando a avenida, de fachada a
  // fachada: âmbar, rosa e violeta, balançando quase nada.
  const drawStringLights = (y: number, sag: number, seed: number) => {
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const x0 = sIdx * 80;
      const x1 = x0 + 80;
      ctx.strokeStyle = "rgba(20,10,46,0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y);
      ctx.stroke();
      for (let i = 1; i < 8; i++) {
        const u = i / 8;
        const bx = x0 + (x1 - x0) * u;
        const by = y + sag * 2 * 2 * u * (1 - u) + Math.sin(t / 1600 + seed + i) * 0.5;
        const colors = ["#ffd98a", "#f472b6", "#c4b5fd", "#ff8fa8"] as const;
        const col = colors[(i + sIdx + seed) % 4] as string;
        const tw = 0.75 + 0.25 * Math.sin(t / 650 + i * 2.3 + sIdx * 5);
        ellipse(ctx, bx, by + 3, 5.4, 5.4, `rgba(255,220,170,${0.16 * tw})`);
        rect(ctx, bx - 0.7, by, 1.4, 2.2, "#241040");
        ellipse(ctx, bx, by + 3.6, 1.9, 2.3, col);
        ellipse(ctx, bx - 0.6, by + 2.9, 0.7, 0.9, "rgba(255,255,255,0.85)");
      }
    }
  };
  const drawBench = () => {
    groundShadow(ctx, 56, 158, 28, 0.28);
    ellipse(ctx, 56, 146, 30, 13, "rgba(255,205,130,0.10)");
    for (const lx of [35, 73]) {
      // Pé de ferro fundido com voluta.
      rect(ctx, lx, 145, 3.6, 12, "#241040");
      ellipse(ctx, lx + 1.8, 143, 4.4, 4.4, "rgba(36,16,64,0.0)");
      ctx.strokeStyle = "#241040";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(lx + 1.8, 142.4, 3.6, 0, Math.PI * 2);
      ctx.stroke();
      rect(ctx, lx - 1.8, 155.4, 7.2, 2.6, "#2a1750");
    }
    for (let i = 0; i < 3; i++) {
      rect(ctx, 33, 132.4 + i * 5.2, 46, 3.8, i % 2 ? "#6b4226" : "#7d4f2c");
      rect(ctx, 33, 132.4 + i * 5.2, 46, 1.1, "rgba(255,220,170,0.35)");
    }
    // Almofada de veludo vermelho no assento.
    rect(ctx, 34.5, 145.6, 43, 4.6, VELVET);
    rect(ctx, 34.5, 145.6, 43, 1.4, VELVET_LIGHT);
    for (let i = 0; i < 5; i++) ellipse(ctx, 39 + i * 8.6, 148, 1.1, 1.1, GOLD);
    rect(ctx, 33, 150.6, 46, 3.6, "#6b4226");
  };
  // Fonte jorrando: água violeta luminosa, luz vermelha por baixo e
  // gotinhas brilhando no ar.
  const drawFountain = () => {
    groundShadow(ctx, 160, 156, 30, 0.3);
    ellipse(ctx, 160, 148, 34, 13, "rgba(167,139,250,0.22)");
    ellipse(ctx, 160, 148, 27, 9.6, "#3a2568");
    ellipse(ctx, 160, 145, 27, 9.6, "#6d4bb0");
    ellipse(ctx, 160, 144.4, 22.4, 7.4, "#7c5cc4");
    ellipse(ctx, 160, 144, 19, 6, "rgba(196,181,253,0.75)");
    for (let i = 0; i < 7; i++) {
      const rx = 144 + ((t / 60 + i * 47) % 32);
      ellipse(ctx, rx, 142.4 + hash01(i * 31) * 4, 3.4, 1.2, "rgba(255,255,255,0.5)");
    }
    // Luzes vermelhas submersas tingindo a água.
    for (const lx of [146, 160, 174]) {
      ellipse(ctx, lx, 145, 4.6, 2.2, `rgba(212,61,94,${0.5 * flick(lx)})`);
    }
    rect(ctx, 156.4, 126, 7.2, 18, "#54388f");
    rect(ctx, 156.4, 126, 2.4, 18, "rgba(237,233,254,0.25)");
    ellipse(ctx, 160, 126, 10.4, 3.8, "#6d4bb0");
    ellipse(ctx, 160, 124.8, 8, 3, "rgba(196,181,253,0.8)");
    ellipse(ctx, 160, 117, 4.8, 5.8, "#54388f");
    ellipse(ctx, 158.4, 114.6, 1.8, 2.3, "rgba(237,233,254,0.7)");
    ellipse(ctx, 160, 110.6, 2.2, 2.2, GOLD);
    // Jatos em arco dos dois lados e do topo.
    ctx.strokeStyle = "rgba(216,204,247,0.75)";
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(160, 112);
      ctx.quadraticCurveTo(160 + side * 13, 118, 160 + side * 19, 143);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(160 + side * 7, 125);
      ctx.quadraticCurveTo(160 + side * 15, 130, 160 + side * 21, 144);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const u = ((t / 900 + hash01(i * 37)) % 1);
      const side = i % 2 ? 1 : -1;
      const dx = 160 + side * (2 + u * 17);
      const dy = 112 + u * u * 31 - Math.sin(u * Math.PI) * 5;
      ellipse(ctx, dx, dy, 1.25, 1.25, `rgba(237,233,254,${0.85 * (1 - u * 0.5)})`);
    }
    ellipse(ctx, 160, 108.6, 7.4, 4.4, "rgba(216,204,247,0.35)");
  };
  // Quiosque elegante no lugar da barraca: vidro aceso, cobertura
  // listrada vermelho e creme com festão, pináculo dourado e
  // lanternas penduradas.
  const drawKiosk = () => {
    groundShadow(ctx, 270, 164, 28, 0.3);
    ellipse(ctx, 270, 142, 30, 20, "rgba(255,190,110,0.16)");
    rect(ctx, 250, 134, 40, 28, "#3b2566");
    rect(ctx, 253, 137, 34, 17, `rgba(255,205,130,${0.88 * flick(31)})`);
    for (let i = 0; i <= 3; i++) {
      rect(ctx, 253 + i * (34 / 3) - 0.8, 137, 1.6, 17, "rgba(36,16,64,0.9)");
    }
    // Frascos e doces de sombra atrás do vidro.
    for (let i = 0; i < 5; i++) {
      rect(ctx, 256 + i * 6.4, 145.4, 3.6, 6,
        i % 2 ? "rgba(124,58,237,0.85)" : "rgba(176,48,80,0.9)");
      ellipse(ctx, 257.8 + i * 6.4, 144.4, 1.5, 1.5, GOLD);
    }
    rect(ctx, 248, 154, 44, 4.6, "#54388f");
    rect(ctx, 248, 154, 44, 1.4, GOLD_DIM);
    rect(ctx, 251, 158.6, 38, 4.4, "#2e1c52");
    // Cobertura cônica listrada com festão e pináculo.
    for (let i = 0; i < 8; i++) {
      const x0 = 244 + i * 6.5;
      poly(ctx, [[x0, 134], [x0 + 6.5, 134], [270, 117.6]],
        i % 2 ? VELVET : "#e9ddc8");
      ellipse(ctx, x0 + 3.25, 134.6, 3.25, 2.2, i % 2 ? VELVET : "#e9ddc8");
    }
    rect(ctx, 269, 111, 2, 7, "#241040");
    ellipse(ctx, 270, 109.6, 2.6, 2.6, GOLD);
    for (const lx of [248, 292]) {
      ellipse(ctx, lx, 140, 6.8, 6.8, `rgba(255,205,130,${0.24 * flick(lx)})`);
      rect(ctx, lx - 2.2, 136.6, 4.4, 6.4, `rgba(255,220,160,${0.95 * flick(lx)})`);
      poly(ctx, [[lx - 3.2, 136.6], [lx + 3.2, 136.6], [lx, 133.6]], "#241040");
    }
  };
  // Árvore ornamental de copa roxa com lanternas penduradas, no vaso
  // de mármore cercado de rosas.
  const drawOrnamentalTree = () => {
    groundShadow(ctx, 112, 172, 14, 0.28);
    poly(ctx, [[99, 161], [125, 161], [121.6, 171], [102.4, 171]], "#54388f");
    rect(ctx, 99, 159.4, 26, 3.4, "#6d4bb0");
    rect(ctx, 99, 159.4, 26, 1.2, GOLD_DIM);
    ctx.strokeStyle = "#2e1c52";
    ctx.lineCap = "round";
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(112, 161);
    ctx.quadraticCurveTo(113.4, 150, 112, 141);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(112, 147);
      ctx.quadraticCurveTo(112 + side * 8, 142, 112 + side * 12, 135);
      ctx.stroke();
    }
    for (const [cx, cy, r, col] of [
      [112, 128, 14.5, "#4a2a7a"], [100, 135, 10.5, "#54388f"],
      [124, 135, 10.5, "#3b2566"], [112, 119, 10, "#5b3f96"],
      [104, 124, 8, "#6d4bb0"], [121, 123, 8, "#4a2a7a"],
    ] as const) {
      ellipse(ctx, cx, cy, r, r * 0.82, col);
    }
    for (let i = 0; i < 14; i++) {
      ellipse(ctx, 98 + hash01(i * 43 + 6) * 28, 114 + hash01(i * 59 + 3) * 24,
        1.6, 1.4, i % 3 === 0 ? "#d43d5e" : "rgba(196,181,253,0.55)");
    }
    for (const [lx, ly] of [[100, 140], [112, 144], [124, 140]] as const) {
      ellipse(ctx, lx, ly + 3, 6.2, 6.2, `rgba(255,205,130,${0.22 * flick(lx)})`);
      rect(ctx, lx - 0.7, ly - 2.4, 1.4, 3, "#241040");
      ellipse(ctx, lx, ly + 3.4, 2.6, 3.2, lx === 112 ? "#ff8fa8" : "#ffd98a");
    }
    for (let i = 0; i < 5; i++) {
      ellipse(ctx, 101 + i * 5.4, 160.6, 1.9, 1.6, i % 2 ? "#d43d5e" : "#7c3aed");
    }
  };
  const extra: DepthDrawable[] = [
    { baseY: 100, draw: () => drawBuilding(6, 62, 36, "#4a3178", "#2a1750", 11, true) },
    { baseY: 100, draw: () => drawBuilding(72, 56, 26, "#3b2566", "#241040", 23, false) },
    { baseY: 100, draw: drawClockTower },
    { baseY: 100, draw: () => drawBuilding(192, 60, 30, "#54388f", "#2a1750", 37, true) },
    { baseY: 100, draw: () => drawBuilding(256, 58, 40, "#46307a", "#241040", 53, false) },
    { baseY: 101, draw: () => drawStringLights(58, 7, 3) },
    { baseY: 132, draw: () => drawLampPost(88, 7) },
    { baseY: 132, draw: () => drawLampPost(232, 13) },
    { baseY: 133, draw: () => drawLampPost(18, 19) },
    { baseY: 133, draw: () => drawLampPost(304, 29) },
    { baseY: 156, draw: drawBench },
    { baseY: 154, draw: drawFountain },
    { baseY: 162, draw: drawKiosk },
    { baseY: 170, draw: drawOrnamentalTree },
    {
      baseY: 180,
      draw: () => {
        // Lápidezinha entre rosas e velas: o lembrete de que, mesmo
        // luxuosa e acesa, A Cidade é da pós-vida.
        ellipse(ctx, 300, 178, 15, 6, "rgba(212,61,94,0.16)");
        drawTombstone(ctx, 300, 176, 0.9, true);
        for (let i = 0; i < 5; i++) {
          ellipse(ctx, 289 + i * 5.4, 179.4, 2, 1.7, i % 2 ? "#d43d5e" : "#7c3aed");
        }
        for (const lx of [290, 310]) {
          ellipse(ctx, lx, 173.4, 4.6, 4.6, `rgba(255,205,130,${0.3 * flick(lx)})`);
          rect(ctx, lx - 1.4, 172, 2.8, 4.6, "#e9ddc8");
          ellipse(ctx, lx, 170.8, 1.3, 1.9, "#ffb35c");
        }
      },
    },
    { baseY: 196, draw: () => drawStringLights(122, 6, 11) },
  ];
  drawByDepth(sceneDrawables(ctx, "cidade", activity, t, ghostPos, ghostVelX, objects, fx, args[3], extra));
  // Pétalas e fagulhas roxas e vermelhas derivando pela avenida acesa.
  for (let i = 0; i < 14; i++) {
    const px = ((hash01(i * 61 + 4) * (W + 60) + t / (34 + i * 3)) % (W + 60)) - 30;
    const py = 96 + hash01(i * 47 + 8) * 84 + Math.sin(t / 700 + i * 2.2) * 5;
    ellipse(ctx, px, py, 2.1, 1.4,
      i % 3 === 0 ? "rgba(244,114,182,0.75)" : i % 3 === 1
        ? "rgba(196,181,253,0.7)" : "rgba(255,205,130,0.7)");
  }
  // Véu bem leve: A Cidade é o lugar mais iluminado do mundinho,
  // mesmo de madrugada — só a névoa baixa lembra onde ela fica.
  rect(ctx, 0, 0, W, H, `rgba(20,8,44,${0.04 + night * 0.05})`);
  firefliesAndFog(ctx, hour, t, false);
  lightTint(ctx, hour, t, false);
}

export function Scene({
  activity,
  hour,
  worried,
  triste = false,
  sceneId = "cemiterio",
  sceneName = "Praça do Cemitério",
  objects = [],
  reaction = null,
  npcs = [],
  celebration = null,
  finalEstado = null,
  finalEm = null,
  currentSpotId = null,
  currentSpotUntil = null,
  navyBarrado = false,
  navyLiberado = false,
  pausado = false,
  desmaiado = false,
}: {
  activity: SceneActivity;
  hour: number;
  worried: boolean;
  // Necessidade abaixo de 30%: carinha triste, sem sorrir.
  triste?: boolean;
  sceneId?: SceneId;
  sceneName?: string;
  objects?: WorldObjectView[];
  reaction?: ReactionAnimation | null;
  npcs?: NpcView[];
  celebration?: CelebrationAnimation | null;
  finalEstado?: "transcendendo" | "seguindo" | "concluido" | null;
  // Instante em que a transcendência começou: as fases do final
  // (6s transcendendo, ida à covinha, concluído aos 16s) derivam dele
  // no relógio da animação, suaves entre as buscas de 5s do mundo.
  finalEm?: number | null;
  currentSpotId?: string | null;
  currentSpotUntil?: number | null;
  // Navy barrando a boca da caverna esperando a conta: ele fica parado
  // ali, na frente dela, sem passear pela caverna.
  navyBarrado?: boolean;
  navyLiberado?: boolean;
  // Pausar tempo: quadro congelado — vaga-lumes, fantasma, reações e
  // fases do final não andam até retomar.
  pausado?: boolean;
  // Desmaiado por falta de cuidados: caído no chão, X nos olhos,
  // cenário igual e nada interativo — só observar.
  desmaiado?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ activity, hour, worried, triste, sceneId, objects, reaction, npcs, celebration, finalEstado, finalEm, currentSpotId, currentSpotUntil, navyBarrado, navyLiberado, pausado, desmaiado });
  propsRef.current = { activity, hour, worried, triste, sceneId, objects, reaction, npcs, celebration, finalEstado, finalEm, currentSpotId, currentSpotUntil, navyBarrado, navyLiberado, pausado, desmaiado };
  // Posição viva do fantasminha no mapa: ele flutua suavemente até cada
  // lugar, contornando construções, com o mapa inteiro sempre à vista.
  const posRef = useRef<{ x: number; y: number } | null>(null);
  const velRef = useRef(0);
  // Decisões sobre objetos viram animação em sequência: comparamos o
  // estado anterior com o novo (servidor) — soltar no chão/guardar na
  // mochila primeiro, pegar/equipar depois, para nunca aparecer um terceiro
  // objeto na mão nem durante a troca. Com prefers-reduced-motion, o
  // estado final aparece direto.
  const prevObjectsRef = useRef<Map<number, WorldObjectView> | null>(null);
  const transitionsRef = useRef<ObjectTransition[]>([]);
  const facingRef = useRef(1);
  // Caminho calculado contornando todos os objetos sólidos do cenário e
  // dos objetos no chão; recalculado quando o destino muda.
  const pathRef = useRef<{
    key: string;
    points: Array<{ x: number; y: number }>;
    at: number;
  } | null>(null);
  const reactionStartRef = useRef<{ id: number; start: number } | null>(null);
  const celebrationStartRef = useRef<{ id: number; start: number } | null>(null);

  useEffect(() => {
    const prev = prevObjectsRef.current;
    const next = new Map(objects.map((o) => [o.id, o]));
    prevObjectsRef.current = next;
    if (!prev) return; // primeira leitura: estado atual, sem animar o passado
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const now = performance.now();
    const ghost = posRef.current ?? { x: 160, y: 140 };
    const pending: ObjectTransition[] = [];
    for (const obj of objects) {
      const before = prev.get(obj.id);
      if (!before) {
        // Achado novo: nasce no chão ao alcance e ele pega/equipa.
        if (obj.sceneId === sceneId && obj.state !== "guardado" && obj.state !== "no_armario") {
          pending.push({
            id: obj.id, kind: obj.kind, from: "novo", to: obj.state,
            carrySlot: obj.carrySlot,
            fromX: obj.x, fromY: obj.y,
            toX: obj.state === "no_chao" || obj.state === "esperando" ? obj.x : ghost.x,
            toY: obj.state === "no_chao" || obj.state === "esperando" ? obj.y : ghost.y,
            start: now, duration: 1900,
          });
        }
        continue;
      }
      if (before.state === obj.state && before.carrySlot === obj.carrySlot) continue;
      if (obj.sceneId !== sceneId && before.sceneId !== sceneId) continue;
      const fromFloor =
        before.state === "no_chao" ||
        before.state === "esperando" ||
        before.state === "no_armario";
      const wardrobeFront = { x: HOUSE_POINTS.armarioQuarto.x, y: HOUSE_POINTS.armarioQuarto.y };
      pending.push({
        id: obj.id,
        kind: obj.kind,
        from: before.state,
        to: obj.state,
        carrySlot: obj.carrySlot ?? before.carrySlot,
        fromX: before.state === "no_armario" ? wardrobeFront.x : fromFloor ? before.x : ghost.x,
        fromY: before.state === "no_armario" ? wardrobeFront.y : fromFloor ? before.y : ghost.y,
        toX:
          obj.state === "no_armario"
            ? wardrobeFront.x
            : obj.state === "no_chao" || obj.state === "esperando"
              ? obj.x
              : ghost.x,
        toY:
          obj.state === "no_armario"
            ? wardrobeFront.y
            : obj.state === "no_chao" || obj.state === "esperando"
              ? obj.y
              : ghost.y,
        start: now,
        duration: 1900,
      });
    }
    // Sequência da troca: primeiro libera a mão (chão/mochila), depois pega.
    const order = (tr: ObjectTransition) =>
      tr.to === "no_chao" || tr.to === "na_bolsa" || tr.to === "guardado" || tr.to === "no_armario"
        ? 0
        : tr.to === "nas_costas"
          ? 1
          : 2;
    pending
      .sort((a, b) => order(a) - order(b))
      .forEach((tr, i) => {
        // A mesma decisão não recomeça a animação a cada leitura do mundo:
        // sem isso, a mantinha podia ficar presa no começo do enrolar.
        const alreadyRunning = transitionsRef.current.some(
          (running) =>
            running.id === tr.id && running.from === tr.from && running.to === tr.to,
        );
        if (alreadyRunning) return;
        transitionsRef.current = transitionsRef.current.filter(
          (running) => running.id !== tr.id,
        );
        tr.start = now + order(tr) * 650 + i * 60;
        transitionsRef.current.push(tr);
      });
  }, [objects, sceneId]);
  const [transition, setTransition] = useState<string | null>(null);
  const firstSceneRef = useRef(true);

  // Transição visual ao mudar de cenário: ele surge na entrada do lugar
  // novo e flutua até o ponto da atividade, com um véu roxo e o nome do
  // lugar — o mapa inteiro do cenário novo já aparece de uma vez.
  useEffect(() => {
    if (firstSceneRef.current) {
      firstSceneRef.current = false;
      return;
    }
    const entrance = ENTRANCES[sceneId];
    posRef.current = { x: entrance.x, y: entrance.y };
    pathRef.current = null;
    velRef.current = 0;
    setTransition(entrance.label);
    const id = setTimeout(() => setTransition(null), 1400);
    return () => clearTimeout(id);
  }, [sceneId]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Suavização ligada: as curvas (copas, sombras, corpo) desenham
    // redondas de verdade em vez de escada de pixel ampliado.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;
    let lastSignature = "";
    // Tempo pausado: o relógio da animação congela no instante da
    // pausa e só volta a andar ao retomar, sem pulo.
    let pauseStartedAt: number | null = null;
    let pauseOffset = 0;
    let frozenFinalElapsed: number | null = null;
    // Parada ao lado do Homem Rico (Rafa, 26/12/2026): depois de
    // falar com ele — e SÓ com ele —, o Fantasminha fica pelo
    // menos 5 segundos reais parado ao lado dele. O prazo no
    // relógio da animação nasce da marca do servidor
    // (currentSpotId "ao-lado-do-rico" + currentSpotUntil) e da
    // virada de status dele de aguardando para conhecido vista
    // aqui (a conversa acabou de acontecer), o que durar mais.
    let ricoStatusAnterior: string | null = null;
    let ricoParadoAte = 0;
    const frame = (tReal: number) => {
      const p0 = propsRef.current;
      if (p0.pausado) {
        if (pauseStartedAt == null) pauseStartedAt = tReal;
      } else if (pauseStartedAt != null) {
        // Retomou: a animação continua do quadro congelado, sem salto.
        pauseOffset += tReal - pauseStartedAt;
        pauseStartedAt = null;
        frozenFinalElapsed = null;
        last = 0;
      }
      const t =
        tReal - pauseOffset - (pauseStartedAt != null ? tReal - pauseStartedAt : 0);
      const dtMs = p0.pausado ? 0 : last === 0 ? 50 : Math.min(120, tReal - last);
      if (tReal - last > 50) {
        last = tReal;
        const p = propsRef.current;
        const spots = SPOTS_BY_SCENE[p.sceneId];
        // Vagando, ele passeia pelo mapa inteiro (entre lápides, cristais
        // ou móveis), sempre à vista na tela da cena.
        let target =
          p.activity === "vagando"
            ? p.sceneId === "capela"
              ? [
                  { x: 160, y: 104 },
                  { x: 160, y: 86 },
                  { x: 128, y: 140 },
                  { x: 192, y: 140 },
                  { x: 160, y: 160 },
                ][Math.floor(t / 9000) % 5] as { x: number; y: number }
              : p.sceneId === "rio"
              ? // Passeando só pela margem de baixo: o rio é a divisão.
                [
                  { x: 80, y: 152 },
                  { x: 160, y: 140 },
                  { x: 232, y: 150 },
                  { x: 196, y: 138 },
                  { x: 120, y: 168 },
                ][Math.floor(t / 9000) % 5] as { x: number; y: number }
              : p.sceneId === "cais"
              ? // Passeando só pelas tábuas do píer, sem entrar na água.
                [
                  { x: 160, y: 138 },
                  { x: 104, y: 166 },
                  { x: 226, y: 166 },
                  { x: 160, y: 104 },
                  { x: 120, y: 128 },
                ][Math.floor(t / 9000) % 5] as { x: number; y: number }
              : p.sceneId === "cidade"
              ? // Passeando pela calçada e pela rua vazia, sem entrar nos prédios.
                [
                  { x: 92, y: 168 },
                  { x: 160, y: 178 },
                  { x: 238, y: 150 },
                  { x: 160, y: 114 },
                  { x: 104, y: 180 },
                ][Math.floor(t / 9000) % 5] as { x: number; y: number }
              : p.sceneId === "praia"
              ? [
                  { x: 84, y: 156 },
                  { x: 160, y: 140 },
                  { x: 232, y: 156 },
                  { x: 196, y: 112 },
                  { x: 120, y: 170 },
                ][Math.floor(t / 9000) % 5] as { x: number; y: number }
              : p.sceneId === "salao"
              ? [
                  { x: 160, y: 150 },
                  { x: 96, y: 140 },
                  { x: 224, y: 140 },
                  { x: 160, y: 112 },
                  { x: 160, y: 170 },
                ][Math.floor(t / 9000) % 5] as { x: number; y: number }
              : p.sceneId === "casinha"
              ? // Passeando pelos cômodos: sala, quarto, banheiro, cozinha.
                // A mesa do quarto NÃO entra no passeio: ela é só para
                // escrever Mortuário ou Livro (Rafa, 23/12/2026).
                [
                  { x: 82, y: 164 },
                  { x: 82, y: 94 },
                  { x: 226, y: 92 },
                  { x: 210, y: 168 },
                  { x: 62, y: 150 },
                  { x: 70, y: 96 },
                ][Math.floor(t / 9000) % 6] as { x: number; y: number }
              : {
                  x: 160 + Math.sin(t / 11000) * 104 + Math.sin(t / 4300) * 22,
                  y: 116 + Math.cos(t / 8500) * 52 + Math.sin(t / 3700) * 12,
                }
            : { ...spots[p.activity] };
        // Ponto especial da casinha: sentado na mesa escrevendo ou na
        // frente do armário guardando/pegando, enquanto o ponto vale.
        // NENHUMA atividade de cuidado entra aqui (correção da Rafa,
        // 26/12/2026): o lazer/Conforto faltava na lista — com ele
        // escrevendo na mesa, o clique na lareira enchia a barrinha
        // mas ele ficava SENTADO NA MESA com notinhas, sem ir para a
        // lareira nem fazer a pose. Era o "conforto não funciona
        // direito" dela.
        const spotActive =
          !p.desmaiado &&
          p.sceneId === "casinha" &&
          p.currentSpotUntil != null &&
          Date.now() < p.currentSpotUntil &&
          p.activity !== "dormindo" &&
          p.activity !== "banheiro" &&
          p.activity !== "banho" &&
          p.activity !== "lazer" &&
          p.activity !== "comendo";
        if (spotActive && p.currentSpotId === "mesinha-quarto") {
          target = { ...HOUSE_POINTS.mesinhaQuarto };
        } else if (spotActive && p.currentSpotId === "armario-quarto") {
          target = { ...HOUSE_POINTS.armarioQuarto };
        }
        // Final do jogo: transcendendo, ele fica onde estiver, brilhando
        // e agradecendo; depois volta à Praça do Cemitério, vai até a
        // covinha dele, ao lado da cova da vizinha, entra nela e
        // descansa em paz. Concluído, ele nem desenha mais — a praça
        // fica estável, só com os vaga-lumes vagando.
        const finalElapsedBruto =
          p.finalEstado && p.finalEm != null
            ? Math.max(0, Date.now() - p.finalEm)
            : 0;
        if (p.pausado && frozenFinalElapsed == null) {
          frozenFinalElapsed = finalElapsedBruto;
        }
        const finalElapsed = p.pausado
          ? (frozenFinalElapsed ?? finalElapsedBruto)
          : finalElapsedBruto;
        const finalVisual: SceneFx["final"] = p.finalEstado
          ? {
              estado:
                finalElapsed >= 16000
                  ? "concluido"
                  : finalElapsed >= 6000
                    ? "seguindo"
                    : p.finalEstado === "concluido"
                      ? "concluido"
                      : "transcendendo",
              elapsed: finalElapsed,
            }
          : null;
        if (finalVisual?.estado === "transcendendo") {
          target = posRef.current ? { ...posRef.current } : target;
        } else if (finalVisual && p.sceneId === "cemiterio") {
          target = { x: 234, y: 192 };
        }
        // Barrado pela Navy: parado na boca da caverna, na frente dela,
        // esperando a Guardiã resolver a conta no popup.
        if (!p.desmaiado && p.navyBarrado && p.sceneId === "caverna") {
          target = { x: 158, y: 84 };
        }
        // Prioridade do familiar: ao achar um familiar aguardando no
        // cenário, ele vai falar com ele antes das outras atividades.
        // Sono, banheiro, banho, comida e necessidade urgente
        // (worried) só adiam a ida até ele ficar livre.
        const familiarAguardando = p.desmaiado || p.navyBarrado
          ? undefined
          : p.npcs.find(
              (n) => n.status === "aguardando" && n.presente && n.sceneId === p.sceneId,
            );
        const familiarOverride = Boolean(
          !p.desmaiado &&
            !p.finalEstado &&
            familiarAguardando &&
            // Escrevendo na mesa do quarto, familiar nenhum puxa ele
            // de lá no meio da escrita.
            !(spotActive && p.currentSpotId === "mesinha-quarto") &&
            p.activity !== "dormindo" &&
            p.activity !== "banheiro" &&
            p.activity !== "banho" &&
            p.activity !== "comendo" &&
            !p.worried,
        );
        if (familiarOverride && familiarAguardando) {
          target =
            familiarAguardando.key === "mestre"
              ? { x: 96, y: 146 } // na frente da poltrona preta, na sala
              : familiarAguardando.key === "bode"
                ? { x: 92, y: 98 }
                : familiarAguardando.key === "senhora"
                  ? { x: 196, y: 128 }
                  : familiarAguardando.key === "crianca"
                    ? { x: 160, y: 126 }
                    : familiarAguardando.key === "navy"
                      ? { x: 164, y: 86 } // na frente da Navy, na boca da caverna
                      : familiarAguardando.key === "sapo"
                        ? { x: 100, y: 58 } // ao lado do Zé, no canto superior esquerdo
                        : familiarAguardando.key === "calmo"
                          ? { x: 64, y: 178 } // quieto ao lado do Seu Quitério
                          : familiarAguardando.key === "feiticeiro"
                            ? { x: 150, y: 136 } // na margem de baixo, falando por cima da água
                            : familiarAguardando.key === "pedra"
                              ? { x: 230, y: 140 } // ao lado do Seu Pedro Preto, na clareira da Floresta
                              : familiarAguardando.key === "arvore"
                                ? { x: 160, y: 140 } // embaixo da copa da Árvore Bendita: a sombra esquenta
              : {
                  x: familiarAguardando.x + (familiarAguardando.x > 160 ? -24 : 24),
                  y: familiarAguardando.y + 9,
                };
        }
        // Parada ao lado do Homem Rico (Rafa, 26/12/2026): regra
        // SÓ dele — falou com o Homem Rico, fica pelo menos 5
        // segundos reais parado ao lado dele antes de seguir a
        // vida. Vale por cima do passeio e da ida a outro familiar;
        // não vale para nenhum outro familiar.
        const ricoAqui = p.npcs.find(
          (n) => n.key === "rico" && n.presente && n.sceneId === p.sceneId,
        );
        if (ricoAqui) {
          if (
            ricoStatusAnterior === "aguardando" &&
            ricoAqui.status === "conhecido"
          ) {
            ricoParadoAte = Math.max(ricoParadoAte, t + 5000);
          }
          ricoStatusAnterior = ricoAqui.status;
          if (
            p.currentSpotId === "ao-lado-do-rico" &&
            p.currentSpotUntil != null
          ) {
            const restaMs = p.currentSpotUntil - Date.now();
            if (restaMs > 0) {
              ricoParadoAte = Math.max(ricoParadoAte, t + restaMs);
            }
          }
        } else {
          ricoStatusAnterior = null;
        }
        const ricoParado =
          !p.desmaiado &&
          !p.finalEstado &&
          ricoAqui != null &&
          t < ricoParadoAte &&
          p.activity !== "dormindo" &&
          p.activity !== "banheiro" &&
          p.activity !== "banho" &&
          p.activity !== "comendo";
        if (ricoParado && ricoAqui) {
          target = {
            x: ricoAqui.x + (ricoAqui.x > 160 ? -24 : 24),
            y: ricoAqui.y + 9,
          };
        }
        // Transições de objeto em andamento (decisão dele acontecendo).
        for (const tr of transitionsRef.current) {
          // Relógio da animação nunca fica preso no futuro.
          if (tr.start > t + 2000) tr.start = t;
        }
        transitionsRef.current = transitionsRef.current.filter(
          (tr) => t - tr.start < tr.duration,
        );
        if (velRef.current < -0.08) facingRef.current = -1;
        else if (velRef.current > 0.08) facingRef.current = 1;
        // Reação em andamento: ele para onde estiver e responde; o
        // caminho fica guardado e ele retoma de onde parou no final.
        if (p.reaction) {
          if (reactionStartRef.current?.id !== p.reaction.id) {
            reactionStartRef.current = { id: p.reaction.id, start: t };
          }
        } else {
          reactionStartRef.current = null;
        }
        const reactionFx: ReactionFx | null =
          p.reaction && reactionStartRef.current
            ? {
                emoji: p.reaction.emoji,
                elapsed: t - reactionStartRef.current.start,
                duration: reactionDurationMs(p.reaction.emoji),
                reduced,
              }
            : null;
        if (p.celebration) {
          if (celebrationStartRef.current?.id !== p.celebration.id) {
            celebrationStartRef.current = { id: p.celebration.id, start: t };
          }
        } else {
          celebrationStartRef.current = null;
        }
        const fx: SceneFx = {
          transitions: finalVisual || p.desmaiado ? [] : transitionsRef.current,
          now: t,
          facing: facingRef.current,
          desmaiado: p.desmaiado,
          reaction: finalVisual || p.desmaiado ? null : reactionFx,
          // Descansando em paz, a Praça fica só com os vaga-lumes; na
          // consulta visual de outro lugar, os moradores dele aparecem.
          npcs:
            finalVisual?.estado === "concluido" && p.sceneId === "cemiterio"
              ? []
              : p.npcs,
          final: finalVisual,
          navyLiberado: p.navyLiberado,
          currentSpotId: p.currentSpotId,
          spotActive,
          celebration:
            !p.desmaiado && !finalVisual && p.celebration && celebrationStartRef.current
              ? {
                  elapsed: t - celebrationStartRef.current.start,
                  duration: CELEBRATION_MS,
                  reduced,
                }
              : null,
        };
        // Familiares incorporados são sólidos como todo o resto: ele
        // contorna, nunca atravessa nem ocupa o mesmo espaço que eles —
        // aguardando a conversa da vez ou descansando no lugar deles.
        const floor = [
          ...floorSolids(p.objects, p.sceneId),
          ...p.npcs
            .filter((n) => n.sceneId === p.sceneId && n.presente)
            .map((n) => ({ id: -n.id, x: n.x, y: n.y })),
        ];
        let interactingId: number | undefined;
        let transitionOverride = false;
        for (const tr of fx.transitions) {
          const prog = progressOf(tr, t);
          const fromFloor =
            tr.from === "no_chao" ||
            tr.from === "esperando" ||
            tr.from === "novo" ||
            tr.from === "no_armario";
          if (tr.to === "no_armario" && prog < 0.62) {
            // Guardar no armário: ele vai até a frente do armário do
            // quarto antes de o objeto sumir lá dentro.
            target = { ...HOUSE_POINTS.armarioQuarto };
            transitionOverride = true;
          } else if (
            fromFloor &&
            (tr.to === "carregando" || tr.to === "usando" || tr.to === "nas_costas") &&
            prog < 0.55
          ) {
            // Ele chega AO LADO do objeto no chão, ao alcance, para
            // pegar/enrolar/equipar — nunca pisa dentro dele.
            target =
              tr.from === "no_armario"
                ? { ...HOUSE_POINTS.armarioQuarto }
                : besideFloorObject(
                    { id: tr.id, x: tr.fromX, y: tr.fromY },
                    posRef.current ?? target,
                    p.sceneId,
                    floor,
                  );
            interactingId = tr.id;
            transitionOverride = true;
          } else if (tr.to === "no_chao" && prog > 0.62 && prog < 1) {
            // Soltou no chão: ele se afasta sem o objeto, sem atravessar nada.
            target = nearestWalkable(
              {
                x: target.x + (target.x >= tr.toX ? 16 : -16),
                y: target.y - 6,
              },
              p.sceneId,
              floor,
            );
            transitionOverride = true;
          }
        }
        // Interação EM CIMA do móvel (cama, geladeira, privada,
        // banheira): o caminho vai até a frente do móvel e o passo
        // final entra nele — ele nunca interage de longe. Só vale
        // quando o alvo é o ponto da atividade (sem familiar chamando
        // nem transição de objeto mandando ele para outro lugar).
        const exactInteraction =
          !p.desmaiado && p.sceneId === "casinha" && !transitionOverride && !familiarOverride
            ? p.activity === "dormindo"
              ? { exact: { ...spots.dormindo }, approach: { ...HOUSE_POINTS.camaAproximacao } }
              : p.activity === "comendo"
                ? { exact: { ...spots.comendo }, approach: { ...HOUSE_POINTS.geladeiraAproximacao } }
                : p.activity === "banheiro"
                  ? { exact: { ...spots.banheiro }, approach: { ...HOUSE_POINTS.privadaAproximacao } }
                  : p.activity === "banho"
                    ? { exact: { ...spots.banho }, approach: { ...HOUSE_POINTS.banheiraAproximacao } }
                    : null
            : null;
        if (!posRef.current) {
          posRef.current =
            finalVisual && finalVisual.estado !== "transcendendo"
              ? { x: 234, y: 192 }
              : exactInteraction
                ? { ...exactInteraction.exact }
                : nearestWalkable(target, p.sceneId, floor, interactingId);
          velRef.current = 0;
        } else if (
          finalVisual?.estado === "transcendendo" ||
          finalVisual?.estado === "concluido"
        ) {
          // Transcendendo ele fica parado onde estiver, subindo em
          // brilho; concluído, a posição é a covinha (nem desenha).
          // Na reprise da prévia ele recomeça no meio da praça, em
          // frente ao Cruzeiro, para a Guardiã ver a ida à covinha.
          if (finalVisual.estado === "concluido") {
            posRef.current = { x: 234, y: 192 };
          } else if (
            Math.hypot(posRef.current.x - 234, posRef.current.y - 192) < 4
          ) {
            posRef.current = { x: 160, y: 150 };
            pathRef.current = null;
          }
          velRef.current = 0;
        } else if (
          finalVisual?.estado === "seguindo" &&
          finalVisual.elapsed >= 12500
        ) {
          // Passo final para dentro da covinha, sem colisão — que
          // nem entrar num móvel: ele desliza até o centro dela
          // enquanto afunda e some em brilhos.
          const k = Math.min(1, dtMs / 420);
          posRef.current.x += (234 - posRef.current.x) * k;
          posRef.current.y += (192 - posRef.current.y) * k;
          velRef.current = 0;
        } else if (p.desmaiado) {
          // Desmaiado: posição congelada onde ele caiu, sem seguir
          // alvo, familiar, transição, reação nem comemoração.
          velRef.current = 0;
        } else if (reactionFx && !finalVisual) {
          // Parado respondendo à reação, onde estiver.
          velRef.current = 0;
        } else if (reduced) {
          posRef.current = exactInteraction
            ? { ...exactInteraction.exact }
            : nearestWalkable(target, p.sceneId, floor, interactingId);
          velRef.current = 0;
        } else {
          // Movimento pelo caminho calculado: contorna todos os objetos
          // sólidos (cenário + chão) sem ocupar o mesmo espaço que eles.
          const targetKey = `${p.sceneId}|${p.activity}|${spotActive ? p.currentSpotId : ""}|${interactingId ?? ""}|${Math.round(target.x / 10)},${Math.round(target.y / 10)}`;
          if (
            !pathRef.current ||
            pathRef.current.key !== targetKey ||
            (p.activity === "vagando" && t - pathRef.current.at > 900)
          ) {
            const points = findPath(
              posRef.current,
              exactInteraction ? exactInteraction.approach : target,
              p.sceneId,
              floor,
              interactingId,
            );
            if (exactInteraction) points.push({ ...exactInteraction.exact });
            pathRef.current = { key: targetKey, points, at: t };
          }
          const prevX = posRef.current.x;
          let budget = (34 * dtMs) / 1000; // unidades do mapa por segundo
          const points = pathRef.current.points;
          while (budget > 0 && points.length > 0) {
            const next = points[0] as { x: number; y: number };
            const dx = next.x - posRef.current.x;
            const dy = next.y - posRef.current.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 1.2) {
              points.shift();
              continue;
            }
            const step = Math.min(budget, dist);
            const nx = posRef.current.x + (dx / dist) * step;
            const ny = posRef.current.y + (dy / dist) * step;
            // Passo final para cima do móvel: isento de colisão ao
            // longo de TODO o trecho aproximação -> objeto. (Antes a
            // isenção só valia nos primeiros 18 de distância e ele
            // travava no meio do caminho, longe do vaso/banheira.)
            const finalStep =
              exactInteraction != null &&
              Math.abs(next.x - exactInteraction.exact.x) < 0.1 &&
              Math.abs(next.y - exactInteraction.exact.y) < 0.1 &&
              Math.hypot(
                posRef.current.x - exactInteraction.approach.x,
                posRef.current.y - exactInteraction.approach.y,
              ) <
                Math.hypot(
                  exactInteraction.exact.x - exactInteraction.approach.x,
                  exactInteraction.exact.y - exactInteraction.approach.y,
                ) +
                  8;
            // Se ele já está dentro de uma área sólida (saiu de cima do
            // móvel interrompido, por exemplo), o passo de saída também
            // é isento — senão ele ficaria preso dentro do móvel.
            const escaping =
              !isWalkablePoint(posRef.current.x, posRef.current.y, p.sceneId, floor, interactingId);
            if (
              finalStep ||
              escaping ||
              isWalkablePoint(nx, ny, p.sceneId, floor, interactingId)
            ) {
              posRef.current.x = nx;
              posRef.current.y = ny;
            } else if (isWalkablePoint(nx, posRef.current.y, p.sceneId, floor, interactingId)) {
              posRef.current.x = nx;
            } else if (isWalkablePoint(posRef.current.x, ny, p.sceneId, floor, interactingId)) {
              posRef.current.y = ny;
            } else {
              // Algo sólido entrou no caminho (objeto solto no chão, por
              // exemplo): para e recalcula contornando no próximo quadro.
              pathRef.current = null;
              break;
            }
            budget -= step;
            if (step >= dist) points.shift();
          }
          velRef.current = posRef.current.x - prevX;
        }
        const signature = `${p.sceneId}|${p.activity}|${spotActive ? p.currentSpotId : ""}|${Math.round(p.hour * 10)}|${p.worried}|${p.triste}|${p.objects.map((o) => `${o.id}:${o.state}:${o.carrySlot}`).join(",")}|${p.reaction?.id ?? ""}|${p.npcs.map((n) => `${n.id}:${n.status}:${n.sceneId}:${n.presente}`).join(",")}|${p.celebration?.id ?? ""}|${p.navyBarrado}|${p.navyLiberado}|${p.desmaiado}|${finalVisual ? `${finalVisual.estado}:${Math.floor(finalVisual.elapsed / 500)}` : ""}`;
        if (reduced && !reactionFx && !fx.celebration && signature === lastSignature) {
          raf = requestAnimationFrame(frame);
          return;
        }
        lastSignature = signature;
        // Renderização em 3x: o detalhe fino (sujeira, facetas,
        // costuras) sobrevive à ampliação da área de animação e as
        // bordas curvas ganham resolução para ler redondas, sem
        // virar borrão — a textura continua lá, só mais confortável.
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W * 3, H * 3);
        ctx.scale(3, 3);
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        // Pose da atividade só em cima do móvel: a caminho da cama,
        // geladeira, privada ou banheira ele anda acordado, sem comer/
        // tomar banho no ar longe do objeto.
        const displayActivity: SceneActivity = p.desmaiado
          ? "pensando"
          : p.sceneId === "casinha" &&
          (p.activity === "dormindo" ||
            p.activity === "comendo" ||
            p.activity === "banheiro" ||
            p.activity === "banho") &&
          Math.hypot(
            posRef.current.x - spots[p.activity].x,
            posRef.current.y - spots[p.activity].y,
          ) > 12
            ? "vagando"
            : p.activity;
        if (p.sceneId === "caverna") {
          drawCave(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "casinha") {
          drawHouse(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "capela") {
          drawChapel(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "floresta") {
          drawForest(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "salao") {
          drawGreatHall(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "praia") {
          drawCemeteryBeach(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "rua") {
          drawStreet(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "rio") {
          drawRiver(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "cais") {
          drawPier(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else if (p.sceneId === "cidade") {
          drawCity(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        } else {
          drawCemetery(ctx, displayActivity, p.hour, p.worried || p.triste, t, posRef.current, velRef.current, p.objects, fx);
        }
        // Luz ambiente + vinheta em espaço de tela: um respiro claro
        // no centro (o olho descansa onde ele vive) e as bordas só um
        // pouco mais fundas — sem apagar desenho nenhum nos cantos.
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const glow = ctx.createRadialGradient(W * 1.5, H * 1.32, H * 0.3, W * 1.5, H * 1.5, H * 2.4);
        glow.addColorStop(0, "rgba(221,214,254,0.07)");
        glow.addColorStop(0.55, "rgba(221,214,254,0.02)");
        glow.addColorStop(1, "rgba(221,214,254,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W * 3, H * 3);
        const vignette = ctx.createRadialGradient(W * 1.5, H * 1.38, H * 1.15, W * 1.5, H * 1.5, H * 2.7);
        vignette.addColorStop(0, "rgba(18,8,40,0)");
        vignette.addColorStop(0.74, "rgba(18,8,40,0.05)");
        vignette.addColorStop(1, "rgba(18,8,40,0.2)");
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, W * 3, H * 3);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={ref}
        width={W * 3}
        height={H * 3}
        className="block h-full w-full bg-[#120a26] object-contain"
        role="img"
        aria-label={`${sceneName} em pixel art, majoritariamente roxo e fantasmagórico, com o mapa inteiro visível e o Fantasminha pequenino vivendo nesse lugar`}
      />
      {transition && (
        <div
          className="scene-transition pointer-events-none absolute inset-0 flex items-center justify-center bg-[#120a26]/70"
          role="status"
        >
          <span className="font-pixel px-4 text-center text-2xl text-[var(--lilac)]">{transition}</span>
        </div>
      )}
    </div>
  );
}
