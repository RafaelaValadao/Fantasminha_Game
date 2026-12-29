import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { OneScreen, SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
  Bell,
  BookMarked,
  BookOpen,
  Brain,
  ChevronRight,
  Clock3,
  Compass,
  Flame,
  Ghost,
  Heart,
  HeartCrack,
  History,
  Lightbulb,
  Lock,
  MapPin,
  Milestone,
  MoonStar,
  Music,
  Package,
  PackageX,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  ShowerHead,
  Sparkles,
  Sprout,
  Toilet,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  ambientEnabled,
  needSoundForActivity,
  playNeedSound,
  playUiClick,
  resumeAmbient,
  setAmbientEnabled as persistAmbientEnabled,
  setSoundEnabled as persistSoundEnabled,
  soundEnabled,
  unlockAudio,
} from "./sounds";
import {
  CELEBRATION_MS,
  GhostPortrait,
  ObjectSprite,
  Scene,
  reactionDurationMs,
  type CelebrationAnimation,
  type ReactionAnimation,
  type SceneId,
} from "./Scene";

setFailureNoticeText(() => "Algo tropeçou no cemitério. Tenta de novo daqui a pouco.");

const FIELDS = actionFields<typeof Actions>();
type World = ApiResponse<typeof api, "getWorld">;
type NeedKey = keyof World["necessidades"];
type TabId =
  | "pensamentos"
  | "livro"
  | "livroFantasma"
  | "diario"
  | "familiares"
  | "objetos"
  | "identidade"
  | "fantasminhas";
type ThoughtRow = World["pensamentos"][number];

// Cada barrinha tem um item da Casa Assombrada que cuida dela: clicar
// no item (na cena) ou na barrinha manda ele resolver agora. Ajudar é
// dependente — sem clique, a barrinha só cai e a 20% ele trava, sofrendo o
// efeito da barrinha baixa até lá.
const NEED_META: Array<{
  key: NeedKey;
  label: string;
  icon: typeof UtensilsCrossed;
  color: string;
  item: string;
  acao: string;
}> = [
  { key: "fome", label: "Fome", icon: UtensilsCrossed, color: "#fbbf24", item: "Geladeira", acao: "comer" },
  { key: "banheiro", label: "Banheiro", icon: Toilet, color: "#38bdf8", item: "Privada", acao: "usar a privada" },
  { key: "banho", label: "Banho", icon: ShowerHead, color: "#67e8f9", item: "Banheira", acao: "tomar banho" },
  // Conforto (Rafa, 25/12/2026): a necessidade "lazer" (chave
  // interna, que fica) passou a se chamar CONFORTO, com ícone de
  // foguinho, e a interação é com a LAREIRA — não mais o tapete.
  { key: "lazer", label: "Conforto", icon: Flame, color: "#fb923c", item: "Lareira", acao: "se aquecer um pouco" },
  { key: "sono", label: "Sono", icon: MoonStar, color: "#a78bfa", item: "Cama", acao: "dormir" },
];

// Reações aos balões dele (Pensamentos e Livro do Fantasma): botão
// direito ou toque longo abre o menu com exatamente estes emojis.
// Uma reação por balão, para sempre — depois de reagir, o emoji fica
// fixo no balão e o menu não abre de novo naquele item.
const REACTION_EMOJIS = ["🖤", "👍", "👎", "😭", "🤣", "👻"] as const;
type ReactionEmoji = (typeof REACTION_EMOJIS)[number];
interface ReactionTarget {
  targetType: "pensamento" | "historia" | "mortuario";
  targetKey: string;
  label: string;
  // Cartão/mensagem de pedido de permissão (Rafa, 24/12/2026): a
  // reação é só joinha — 👍 é sim, 👎 é não. Os demais balões seguem
  // com os seis emojis de sempre.
  emojis?: readonly ReactionEmoji[];
}

// Padrão único das telas (pedido da Rafa): todo título de tela ou
// seção inicia com um ícone do lado, e o ícone é sempre o verde
// dos Familiares (var(--accent)). Título novo nasce assim.
const ICONE_TITULO = "shrink-0 text-[var(--accent)]";

const TABS: Array<{ id: TabId; label: string; icon: typeof Brain }> = [
  { id: "pensamentos", label: "Pensamentos", icon: Brain },
  { id: "livro", label: "Mortuário", icon: BookOpen },
  // O rótulo do livro acompanha nome/gênero decididos (ver livroTitulo).
  { id: "livroFantasma", label: "Livro do Fantasma", icon: BookMarked },
  // Aba Diário DESABILITADA por enquanto (Rafa, 24/12/2026): some
  // da interface e vai para o backlog do Roadmap — não é exclusão
  // definitiva; a tela e os registros continuam no código e no
  // servidor, só sem botão na barra de abas.
  { id: "familiares", label: "Familiares", icon: Heart },
  { id: "objetos", label: "Coleção", icon: Package },
  { id: "identidade", label: "Identidade", icon: Sparkles },
  { id: "fantasminhas", label: "Fantasminhas", icon: Ghost },
];

// Tela da cena maior e redimensionável pelas bordas SÓ NO PC (pedido da
// Rafa): ela puxa a borda direita, a de baixo ou o canto e deixa a
// tela do tamanho que quiser; o mapa inteiro continua cabendo nela, sem
// zoom. O tamanho escolhido fica guardado neste aparelho. Dois cliques
// numa alça voltam ao tamanho padrão maior. No celular a imagem NÃO é
// ajustável: fica fixa, sempre na largura máxima que a tela permite.
type SceneFrameSize = { width: number; height: number };
type SceneResizeEdge = "right" | "bottom" | "corner";
const SCENE_FRAME_STORAGE_KEY = "fantasminha:tamanho-da-tela";
const SCENE_FRAME_MIN_WIDTH = 260;
const SCENE_FRAME_MIN_HEIGHT = 170;

// O tamanho puxado vale só para o PC. O campo mobile é legado de quando
// o celular também ajustava: continua lido para não quebrar o guardado,
// mas não é mais aplicado nem gravado.
type SceneFrameSizes = {
  mobile: SceneFrameSize | null;
  desktop: SceneFrameSize | null;
};

function validSceneFrameSize(value: unknown): SceneFrameSize | null {
  if (!value || typeof value !== "object") return null;
  const parsed = value as Partial<SceneFrameSize>;
  if (
    typeof parsed.width !== "number" ||
    typeof parsed.height !== "number" ||
    !Number.isFinite(parsed.width) ||
    !Number.isFinite(parsed.height)
  ) {
    return null;
  }
  return {
    width: Math.max(SCENE_FRAME_MIN_WIDTH, parsed.width),
    height: Math.max(SCENE_FRAME_MIN_HEIGHT, parsed.height),
  };
}

function loadSceneFrameSizes(): SceneFrameSizes {
  try {
    const raw = window.localStorage.getItem(SCENE_FRAME_STORAGE_KEY);
    if (!raw) return { mobile: null, desktop: null };
    const parsed = JSON.parse(raw) as Partial<SceneFrameSizes>;
    return {
      mobile: validSceneFrameSize(parsed.mobile),
      desktop: validSceneFrameSize(parsed.desktop),
    };
  } catch {
    return { mobile: null, desktop: null };
  }
}

// Nome e gênero que ele mesmo decidir mudam os rótulos da interface (e os
// textos novos, no servidor) — histórico antigo nunca é reescrito. Sem
// nome: "do/da Fantasminha"; com nome e gênero decidido: "do/da [nome]";
// com nome e gênero ainda indeciso: "de [nome]".
//
// REGRA IMPERATIVA (Rafa, 23/12/2026): a interface NUNCA se refere ao
// fantasminha como "ele"/"ela"/"dele"/"dela". Antes de descobrir o nome
// é "Fantasminha"; depois, o nome descoberto (quem = nomeExibido, e o
// possessivo é doNome()). Vale para toda adição futura: rótulo, descrição
// de aba, texto vazio, popup, aria-label e mensagem de erro. Pronome só
// para os outros (o Feiticeiro, um objeto, uma alma, a cena).
type Genero = World["genero"];
function doNome(nome: string | null, genero: Genero): string {
  if (!nome) return genero === "feminino" ? "da Fantasminha" : "do Fantasminha";
  if (genero === "feminino") return `da ${nome}`;
  if (genero === "masculino") return `do ${nome}`;
  return `de ${nome}`;
}
function livroTitulo(nome: string | null, genero: Genero): string {
  if (nome) return `Livro ${doNome(nome, genero)}`;
  return genero === "feminino" ? "Livro da Fantasma" : "Livro do Fantasma";
}

// Descrições das abas (textos da Rafa, 23/12/2026): antes de descobrir
// o nome é "Fantasminha"; depois que descobre, vira o nome dele —
// "do seu Fantasminha" vira "do seu Bento", "de Fantasminha" vira
// "de Bento", e assim por diante, com a concordância do gênero que
// ele decidir.
function doSeuFantasminha(nome: string | null, genero: Genero): string {
  const quem = nome ?? "Fantasminha";
  return genero === "feminino" ? `da sua ${quem}` : `do seu ${quem}`;
}
function oSeuFantasminha(nome: string | null, genero: Genero): string {
  const quem = nome ?? "Fantasminha";
  return genero === "feminino" ? `a sua ${quem}` : `o seu ${quem}`;
}
function oFantasminha(nome: string | null, genero: Genero): string {
  const quem = nome ?? "Fantasminha";
  return genero === "feminino" ? `a ${quem}` : `o ${quem}`;
}
function doFantasminha(nome: string | null, genero: Genero): string {
  const quem = nome ?? "Fantasminha";
  return genero === "feminino" ? `da ${quem}` : `do ${quem}`;
}

// Caixa de frase: primeira letra maiúscula, o resto como a gramática manda
// (ex.: "lápide de pensar" vira "Lápide de pensar" no cabeçalho do registro).
function sentenceCase(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1) : text;
}

// Diminutivo só de vez em quando (Rafa, 23/12/2026: "pode usar às
// vezes, mas sempre tá ficando chato"): os textos novos já nascem com
// a forma normal das palavras, e os registros antigos são exibidos
// sem o diminutivo exagerado — só exibição, sem apagar histórico.
// Os nomes já estabelecidos ficam: Fantasminha, casinha, mantinha,
// mundinho, covinha, vizinha (e as conchinhas da Criança). Palavra
// que não é diminutivo de verdade também fica: sozinho, caminho,
// carinho, linha, cozinha, ninho, joinha.
const DIMINUTIVOS: Record<string, string> = {
  "alcinha": "alça", "alcinhas": "alças", "amarelinho": "amarelo",
  "animaçãozinha": "animação", "arquinho": "arco", "arquinhos": "arcos",
  "arrumadinha": "arrumada", "asinhas": "asas", "aurazinha": "aura",
  "baixinha": "baixa", "baixinhas": "baixas", "baixinho": "baixo",
  "baixinhos": "baixos", "balancinho": "balanço", "balãozinho": "balão",
  "balãozinhos": "balões", "balõezinhos": "balões", "banheirinha": "banheira",
  "barbinha": "barba", "barriguinha": "barriga", "barrinha": "barra",
  "barrinhas": "barras", "barulhinho": "barulho", "beirinha": "beira",
  "bichinho": "bicho", "biquinho": "bico", "bochechinhas": "bochechas",
  "bolhinha": "bolha", "bolhinhas": "bolhas", "bolinha": "bola",
  "bolinhas": "bolas", "bolsinha": "mochila", "bolsinho": "bolso",
  "boquinha": "boca", "bordinha": "borda", "botãozinho": "botão",
  "bracinho": "braço", "bracinhos": "braços", "brilhantezinha": "brilhante",
  "brilhantezinho": "brilhante", "brilhinho": "brilho", "brilhinhos": "brilhos",
  "brinquedinho": "brinquedo", "brinquedinhos": "brinquedos", "cabecinha": "cabeça",
  "cabelinho": "cabelo", "cadeirinha": "cadeira", "cadeirinhas": "cadeiras",
  "caidinha": "caída", "caidinhas": "caídas", "caidinho": "caído",
  "caidinhos": "caídos", "caixinha": "caixa", "caixinhas": "caixas",
  "calhazinha": "calha", "caminha": "cama", "cantinho": "canto",
  "cantinhos": "cantos", "capelinha": "capela", "carinha": "cara",
  "casquinha": "casca", "casquinhos": "cascos", "caudinha": "cauda",
  "caulezinho": "caule", "cedinho": "cedo", "certinho": "certo",
  "certinhos": "certos", "chaminha": "chama", "chaminhas": "chamas",
  "chaminézinha": "chaminé", "chavezinha": "chave", "cheirinho": "cheiro",
  "cidadezinha": "cidade", "clarinha": "clara", "clarinhas": "claras",
  "clarinho": "claro", "clarinhos": "claros", "cobertinha": "coberta",
  "cobertorzinho": "cobertor", "cogumelinho": "cogumelo", "cogumelinhos": "cogumelos",
  "coisinha": "coisa", "coisinhas": "coisas", "coluninha": "coluna",
  "comidinha": "comida", "comidinhas": "comidas", "continha": "conta",
  "continhas": "contas", "coquezinho": "coque", "coraçãozinho": "coração",
  "corpinho": "corpo", "criaturinhas": "criaturas", "cristalzinho": "cristal",
  "cruzinha": "cruz", "cruzinhas": "cruzes", "curtinha": "curta",
  "curtinhas": "curtas", "curtinho": "curto", "dancinha": "dança",
  "dedinhos": "dedos", "degrauzinho": "degrau", "dentinhos": "dentes",
  "desenhozinho": "desenho", "devagarinho": "devagar", "direitinho": "direito",
  "disquinhos": "discos", "docinha": "doce", "empurrãozinho": "empurrão",
  "encostadinho": "encostado", "engraçadinho": "engraçado", "engrenagenzinha": "engrenagem",
  "enroladinho": "enrolado", "escadinha": "escada", "esporinhos": "esporos",
  "espuminha": "espuma", "estrelinha": "estrela", "estrelinhas": "estrelas",
  "fadinha": "fada", "faixinha": "faixa", "fendinha": "fenda",
  "fiapinhos": "fiapos", "fininha": "fina", "fininhas": "finas",
  "fininho": "fino", "florzinha": "flor", "florzinhas": "flores",
  "fogãozinho": "fogão", "folhinha": "folha", "folhinhas": "folhas",
  "franjinha": "franja", "fraquinho": "fraco", "fraquinhos": "fracos",
  "friozinho": "frio", "frutinha": "fruta", "frutinhas": "frutas",
  "fumacinha": "fumaça", "galhinho": "galho", "galhinhos": "galhos",
  "garrafinha": "garrafa", "gavetinha": "gaveta", "geladinha": "gelada",
  "geladinho": "gelado", "gordinha": "gorda", "gordinhos": "gordos",
  "gotinha": "gota", "gotinhas": "gotas", "grupinho": "grupo",
  "grupinhos": "grupos", "guardadinha": "guardada", "guardadinho": "guardado",
  "herinha": "hera", "historinha": "história", "igrejinha": "igreja",
  "igualzinho": "igual", "imãzinhos": "ímãs", "inclinadinha": "inclinada",
  "inteirinha": "inteira", "janelinha": "janela", "janelinhas": "janelas",
  "jeitinho": "jeito", "jeitinhos": "jeitos", "ladinho": "lado",
  "ladinhos": "lados", "laguinho": "lago", "lampadinha": "lâmpada",
  "lanchinho": "lanche", "lanterninha": "lanterna", "lanterninhas": "lanternas",
  "lentinha": "lenta", "lentinho": "lento", "letrinha": "letra",
  "linguinha": "língua", "linhazinha": "linha", "linhazinhas": "linhas",
  "livrinho": "livro", "livrinhos": "livros", "lugarzinho": "lugar",
  "luzinha": "luz", "luzinhas": "luzes", "malinha": "mala",
  "mentirinha": "mentira", "menuzinho": "menu", "mesinha": "mesa",
  "mesinhas": "mesas", "minutinho": "minuto", "minutinhos": "minutos",
  "miolinho": "miolo", "miudinhas": "miúdas", "moldurinha": "moldura",
  "montinho": "monte", "motinhas": "motas", "motorzinho": "motor",
  "murchinho": "murcho", "musguinho": "musgo", "musiquinha": "música",
  "mãozinha": "mão", "mãozinhas": "mãos", "narizinho": "nariz",
  "notinhas": "notas", "novinha": "nova", "novinho": "novo",
  "nuvenzinha": "nuvem", "névoazinha": "névoa", "olhinho": "olho",
  "olhinhos": "olhos", "ombrinhos": "ombros", "ondinhas": "ondas",
  "orelhinhas": "orelhas", "ossinho": "osso", "ossinhos": "ossos",
  "pacotinho": "pacote", "palavrinhas": "palavras", "panelinha": "panela",
  "paradinha": "parada", "paradinho": "parado", "passinho": "passo",
  "passinhos": "passos", "patinha": "pata", "patinhas": "patas",
  "pecinha": "peça", "pedacinho": "pedaço", "pedacinhos": "pedaços",
  "pedrinha": "pedra", "pedrinhas": "pedras", "pelinho": "pelo",
  "peninha": "pena", "peninhas": "penas", "pequeninhas": "pequenas",
  "pequeninhos": "pequenos", "pequenininha": "pequena", "pequenininho": "pequeno",
  "perninhas": "pernas", "pertinho": "perto", "pezinho": "pé",
  "pezinhos": "pés", "pintinhas": "pintas", "piscadinha": "piscada",
  "planetinha": "planeta", "planetinhas": "planetas", "plantinha": "planta",
  "plaquinha": "placa", "plaquinhas": "placas", "poeirinha": "poeira",
  "pontinha": "ponta", "pontinhas": "pontas", "pontinho": "ponto",
  "pontinhos": "pontos", "portinha": "porta", "portinhas": "portas",
  "portãozinho": "portão", "potinhos": "potes", "pouquinho": "pouco",
  "praçinha": "praça", "preguinhos": "pregos", "pretinha": "preta",
  "probleminha": "problema", "pulinho": "pulo", "pulinhos": "pulos",
  "puxadorzinhos": "puxadores", "quadradinho": "quadrado", "quadrinho": "quadro",
  "quadrinhos": "quadros", "quentinha": "quente", "quentinho": "quente",
  "quietinha": "quieta", "quietinhas": "quietas", "quietinho": "quieto",
  "quietinhos": "quietos", "rabinho": "rabo", "rachadurinha": "rachadura",
  "radinho": "rádio", "raiozinho": "raio", "ralinho": "ralo",
  "rapidinha": "rápida", "rapidinho": "rápido", "ratinho": "rato",
  "redondinha": "redonda", "redondinhas": "redondas", "redondinho": "redondo",
  "reflexinhos": "reflexos", "risadinha": "risada", "risquinho": "risco",
  "risquinhos": "riscos", "rolinho": "rolo", "rostinho": "rosto",
  "roupinha": "roupa", "roxinha": "roxa", "roxinhas": "roxas",
  "roxinho": "roxo", "salinha": "sala", "sapatinhos": "sapatos",
  "sapinho": "sapo", "segundinho": "segundo", "selinho": "selo",
  "sentadinha": "sentada", "sentadinho": "sentado", "setinha": "seta",
  "silhuetinha": "silhueta", "sininho": "sino", "sombreadinho": "sombreado",
  "sombrinha": "sombra", "soninho": "sono", "sorrisinho": "sorriso",
  "sujeirinha": "sujeira", "sujeirinhas": "sujeiras", "tapetinho": "tapete",
  "temperinho": "tempero", "tesourinhos": "tesouros", "tigelinha": "tigela",
  "tiquinho": "pouco", "toalhinha": "toalha", "todinha": "toda",
  "todinho": "todo", "tontinho": "tonto", "topinho": "topo",
  "tortinha": "torta", "tracinho": "traço", "travesseirinho": "travesseiro",
  "trechinho": "trecho", "tremidinha": "tremida", "trilhinha": "trilha",
  "trinquinha": "trinca", "tufinho": "tufo", "tufinhos": "tufos",
  "tufozinhos": "tufos", "veiozinhos": "veios", "velhinha": "velha",
  "velhinhas": "velhas", "velhinho": "velho", "velhinhos": "velhos",
  "velinha": "vela", "velinhas": "velas", "verdinha": "verde",
  "verdinho": "verde", "verdinhos": "verdes", "vermelhinha": "vermelha",
  "vestidinho": "vestido", "vidinha": "vida", "voltinha": "volta",
  "vozinha": "voz",
};
const DIMINUTIVO_RE = new RegExp(
  `(?<![A-Za-zÀ-ÖØ-öø-ÿ0-9_-])(${Object.keys(DIMINUTIVOS)
    .sort((a, b) => b.length - a.length)
    .join("|")})(?![A-Za-zÀ-ÖØ-öø-ÿ0-9_-])`,
  "gi",
);
function reduzirDiminutivos(text: string): string {
  return text
    // Aspas duplicadas viram uma só (Rafa, 23/12/2026), inclusive no
    // histórico antigo e quando a fala já vem entre aspas e a tela
    // coloca as dela em volta.
    .replace(/“{2,}/g, "“")
    .replace(/”{2,}/g, "”")
    .replace(/"{2,}/g, '"')
    .replace(/“"/g, "“")
    .replace(/"”/g, "”")
    .replace(/^\s*“([\s\S]*)”\s*$/, "$1")
    .replace(/^\s*"([\s\S]*)"\s*$/, "$1")
    .replace(DIMINUTIVO_RE, (word) => {
      const base = DIMINUTIVOS[word.toLowerCase()] ?? word;
      return word.charAt(0) === word.charAt(0).toUpperCase()
        ? base.charAt(0).toUpperCase() + base.slice(1)
        : base;
    })
    // Nomes atuais também nos registros antigos: pedra em FORMATO de
    // coração; a bolsa roxa de costas se chama só mochila.
    .replace(/em forma de coração/g, "em formato de coração")
    .replace(/bolsa roxa de costas/g, "mochila")
    .replace(/Bolsa roxa de costas/g, "Mochila")
    .replace(/\bbolsa\b/g, "mochila")
    .replace(/\bBolsa\b/g, "Mochila");
}

// A parte da dica dentro da fala fica verde, da cor que era a da linha
// "Dica" — e a linha "Dica" some (Rafa, 23/12/2026). Vale para a dica
// de identidade e para a fala em que o familiar conta onde um objeto
// está.
function textoComDicaVerde(
  texto: string,
  trechos: Array<string | null | undefined>,
): ReactNode {
  const limpo = reduzirDiminutivos(texto);
  const alvos = trechos
    .filter((t): t is string => Boolean(t))
    .map((t) => reduzirDiminutivos(t).trim())
    .filter((t) => t.length > 0 && limpo.includes(t));
  if (alvos.length === 0) return limpo;
  const partes: ReactNode[] = [];
  let resto = limpo;
  let chave = 0;
  while (resto.length > 0) {
    let melhor: { trecho: string; indice: number } | null = null;
    for (const trecho of alvos) {
      const indice = resto.indexOf(trecho);
      if (indice >= 0 && (!melhor || indice < melhor.indice)) {
        melhor = { trecho, indice };
      }
    }
    if (!melhor) {
      partes.push(resto);
      break;
    }
    if (melhor.indice > 0) partes.push(resto.slice(0, melhor.indice));
    partes.push(
      <span key={chave++} className="font-semibold text-[#bbf7d0]">
        {melhor.trecho}
      </span>,
    );
    resto = resto.slice(melhor.indice + melhor.trecho.length);
  }
  return <>{partes}</>;
}

// Correções de texto da Rafa também nos registros antigos (só exibição,
// sem apagar histórico): nada de "visita de capítulo" — é familiar — e
// nada de especificação entre parênteses ("Ele foi até Alma." basta).
function tidyRecordText(text: string): string {
  return reduzirDiminutivos(
    text
    // Nomes atuais dos objetos também nos registros antigos (Rafa,
    // 23/12/2026): a pedra é em FORMATO de coração e a bolsa roxa de
    // costas se chama só mochila.
    .replace(/em forma de coração/g, "em formato de coração")
    .replace(/bolsa roxa de costas/g, "mochila")
    .replace(/Bolsa roxa de costas/g, "Mochila")
    .replace(/bolsa roxa/g, "mochila")
    .replace(/bolsa das costas/g, "mochila")
    .replace(/\bbolsa\b/g, "mochila")
    .replace(/\bBolsa\b/g, "Mochila")
    // Nomes oficiais atuais dos lugares também nos registros antigos.
    .replace(/no cemitério roxo/g, "na Praça do Cemitério")
    .replace(/ao cemitério roxo/g, "à Praça do Cemitério")
    .replace(/para o cemitério roxo/g, "para a Praça do Cemitério")
    .replace(/do cemitério roxo/g, "da Praça do Cemitério")
    .replace(/Cemitério roxo/g, "Praça do Cemitério")
    .replace(/cemitério roxo/g, "Praça do Cemitério")
    .replace(/Casinha abandonada/g, "Casa Assombrada")
    .replace(/casinha abandonada/g, "Casa Assombrada")
    .replace(/para a casinha/g, "para a Casa Assombrada")
    .replace(/Capela das velas/g, "Capela Abandonada")
    .replace(/capela das velas/g, "Capela Abandonada")
    .replace(/Vou fazer em etapas, devagarinho\./g, "Vou fazer em etapas.")
    .replace(/Vou ajeitar devagarinho,/g, "Vou ajeitar,")
    .replace(/\. Vou fazendo devagarinho, no meu ritmo\./g, ".")
    .replace(/, no meu ritmo[^.]*\./g, ".")
    .replace(/ no meu ritmo preguiçoso/g, "")
    .replace(/Sem pressa e sem pedir/g, "Sem pedir")
    .replace(/Devagarinho, sem pressa de responder\. /g, "")
    .replace(/, sem pressa de responder/g, "")
    .replace(/ Um pedacinho por vez\./g, "")
    .replace(/, devagarinho(?=\.)/g, "")
    .replace(/ devagarinho(?=\.)/g, "")
    .replace(/\. Devagarinho\./g, ".")
    .replace(/\. No meu ritmo, tá\?/g, ".")
    .replace(/, sem pressa nenhuma\./g, ".")
    .replace(/, sem pressa de existir\./g, ".")
    .replace(/\. Sem pressa de existir\./g, ".")
    .replace(/\. Sem pressa\./g, ".")
    .replace(/Caverna dos cristais/g, "Caverna de Cristais")
    .replace(/caverna dos cristais/g, "Caverna de Cristais")
    .replace(/coruja marrom/g, "coruja preta")
    .replace(/Microdescobertas/g, "Descobertas")
    .replace(/microdescobertas/g, "descobertas")
    .replace(/Microdescoberta/g, "Descoberta")
    .replace(/microdescoberta/g, "descoberta")
    .replace(/Primeira visita de capítulo/g, "Primeiro familiar")
    .replace(/Uma visita de capítulo/g, "Um familiar")
    .replace(/uma visita de capítulo/g, "um familiar")
    .replace(/Visitas de capítulo/g, "Familiares")
    .replace(/visitas de capítulo/g, "familiares")
    .replace(/Visita de capítulo/g, "Familiar")
    .replace(/visita de capítulo/g, "familiar")
    .replace(/\s*\(\d+\/\d+\)/g, "")
    .replace(/\s*\([^)]*\)(?=[.:;]|$)/g, "")
      .replace(/\s+([.:;])/g, "$1"),
  );
}

// Escrita gramaticalmente correta também nos registros antigos (só exibição,
// sem apagar histórico): "dia 2 dele" vira "Dia 2" e a letra após ponto
// final ganha maiúscula ("Pronto. banho encheu" → "Pronto. Banho encheu").
// Reticências da voz dele ("...vou carregar") ficam como estão.
function tidyText(text: string): string {
  return sentenceCase(
    tidyRecordText(text)
      .replace(/\bdia (\d+) dele\b/gi, "Dia $1")
      .replace(/·\s+([a-zà-ÿ])/g, (_m, letter: string) =>
        `· ${letter.toLocaleUpperCase("pt-BR")}`,
      )
      .replace(/(?<!\.)\.\s+([a-zà-ÿ])/g, (_m, letter: string) =>
        `. ${letter.toLocaleUpperCase("pt-BR")}`,
      ),
  );
}

function sceneStatusLabel(status: string, aqui: boolean, quem: string): string {
  if (aqui) return `${quem} está aqui agora`;
  switch (status) {
    case "liberado":
      return "Pode ir e voltar quando quiser";
    case "pedido_pendente":
      return "Pedido de permissão aguardando você no Mortuário";
    case "negado":
      return `Você não deixou por enquanto — ${quem} pode pedir de novo depois`;
    default:
      return "Descoberto";
  }
}

function inventorySummary(data: World): string {
  const inv = data.inventario;
  const bag = inv.bolsaEquipada
    ? "Mochila nas costas"
    : inv.bolsaLocalizacao
      ? `Mochila ${inv.bolsaLocalizacao}`
      : "Sem mochila ainda";
  const armario =
    inv.armarioUsados > 0
      ? "Armário do quarto guardando coisas"
      : "Armário do quarto vazio";
  return `Mão esquerda: ${inv.maoEsquerda?.toLowerCase() ?? "livre"} · Mão direita: ${inv.maoDireita?.toLowerCase() ?? "livre"} · ${bag} · ${armario}`;
}

// Carimbo exibido no Livro do Fantasma (Rafa, 24/12/2026 — os
// horários ainda saíam errados): história nenhuma aparece à frente
// do relógio dele. Se o carimbo gravado vier adiantado em relação ao
// relógio exibido no topo (por exemplo, um payload de antes de uma
// reancoragem do relógio), a história aparece no horário atual dele,
// nunca no futuro.
function carimboLivro(
  historia: { ghostDay: number; ghostClock: string },
  clock: { dia: number; relogio: string } | null,
): { dia: number; hora: string } {
  if (!clock) return { dia: historia.ghostDay, hora: historia.ghostClock };
  const minutos = (c: string) => {
    const [h = 0, m = 0] = c.split(":").map(Number);
    return h * 60 + m;
  };
  const adiantado =
    historia.ghostDay > clock.dia ||
    (historia.ghostDay === clock.dia &&
      minutos(historia.ghostClock) > minutos(clock.relogio));
  return adiantado
    ? { dia: clock.dia, hora: clock.relogio }
    : { dia: historia.ghostDay, hora: historia.ghostClock };
}

// Relógio dele no cliente, para o céu e o relógio andarem suaves entre
// as consultas ao servidor: temporariamente 15 segundos nossos = 1 hora
// dele, então 1 dia dele = 6 minutos reais (era 24; Rafa, 23/12/2026).
const MS_REAIS_POR_HORA_DELE = 15_000;
const MS_REAIS_POR_DIA_DELE = 24 * MS_REAIS_POR_HORA_DELE;
function ghostNow(bornAt: number, nowMs: number) {
  const elapsed = Math.max(0, nowMs - bornAt);
  const dia = Math.floor(elapsed / MS_REAIS_POR_DIA_DELE) + 1;
  const hora = (elapsed % MS_REAIS_POR_DIA_DELE) / MS_REAIS_POR_HORA_DELE;
  const hh = Math.floor(hora);
  const mm = Math.floor((hora - hh) * 60);
  const fase = hora < 6 ? "madrugada" : hora < 12 ? "manhã" : hora < 18 ? "tarde" : "noite";
  return {
    dia,
    hora,
    fase,
    relogio: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
  };
}

interface ThoughtBlock {
  key: string;
  ghostDay: number;
  ghostClock: string;
  spot: string | null;
  context: string | null;
  lines: ThoughtRow[];
}

// Agrupa as linhas do fluxo da cabeça dele em blocos (um momento = um bloco
// com pensamentos e ações intercalados). Registros antigos ficam sozinhos.
function groupThoughts(allRows: ThoughtRow[]): ThoughtBlock[] {
  // Pensamentos é só o que ele pensa; ação é log do Diário. Linha de ação
  // antiga continua guardada no banco, mas não mistura mais nesta aba.
  const rows = allRows.filter((row) => row.entryType !== "acao");
  const blocks: ThoughtBlock[] = [];
  const byFlow = new Map<string, ThoughtBlock>();
  for (const row of rows) {
    if (row.flowId) {
      const existing = byFlow.get(row.flowId);
      if (existing) {
        existing.lines.push(row);
        if (row.context) existing.context = row.context;
        continue;
      }
      const block: ThoughtBlock = {
        key: row.flowId,
        ghostDay: row.ghostDay,
        ghostClock: row.ghostClock,
        spot: row.spot,
        context: row.context,
        lines: [row],
      };
      byFlow.set(row.flowId, block);
      blocks.push(block);
    } else {
      blocks.push({
        key: `legado-${row.id}`,
        ghostDay: row.ghostDay,
        ghostClock: row.ghostClock,
        spot: row.spot,
        context: row.context,
        lines: [row],
      });
    }
  }
  for (const block of blocks) {
    block.lines.sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  }
  // Ordem cronológica consistente na exibição: dia/hora do registro,
  // do mais recente para o mais antigo (desempate pelo id maior).
  const clockMinutes = (clock: string) => {
    const [hh = 0, mm = 0] = clock.split(":").map(Number);
    return hh * 60 + mm;
  };
  blocks.sort(
    (a, b) =>
      b.ghostDay - a.ghostDay ||
      clockMinutes(b.ghostClock) - clockMinutes(a.ghostClock) ||
      Math.max(...b.lines.map((l) => l.id)) - Math.max(...a.lines.map((l) => l.id)),
  );
  return blocks;
}

// Item da aba Identidade com seta: recolhido mostra só o título (com o
// marca-texto roxo de traço novo, quando houver); expandido mostra o item
// completo. Clicar na seta ou no título alterna; acessível por teclado
// e toque. A seção "Quem ele é (até agora)" não usa isto: fica fixa.
function IdentityItem({
  id,
  title,
  marked,
  marcaTexto,
  expanded,
  onToggle,
  destacado,
  children,
}: {
  id: string;
  title: ReactNode;
  marked?: boolean;
  marcaTexto: string;
  expanded: boolean;
  onToggle: () => void;
  // Puxado pelo aviso "Pista guardada" (Rafa, 26/12/2026): o item
  // fica verdinho igual ao item novo descoberto da Coleção e
  // piscando (classe pista-piscando no theme.css).
  destacado?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={
        destacado
          ? "pista-piscando rounded-xl border border-[#2ee66b]/70 bg-[#2ee66b]/15 shadow-[0_0_14px_rgba(46,230,107,0.35)]"
          : "rounded-xl border border-[var(--violet)]/50 bg-[var(--surface-2)]/70 shadow-[0_0_12px_rgba(124,58,237,0.18)]"
      }
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-base leading-snug text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
      >
        <ChevronRight
          size={17}
          aria-hidden
          className={`shrink-0 text-[var(--accent)] transition-transform ${expanded ? "rotate-90" : ""}`}
        />
        <span className={marked ? marcaTexto : undefined}>
          {marked && <span className="sr-only">Novo: </span>}
          {title}
        </span>
      </button>
      {expanded && (
        <div id={id} className="px-2.5 pb-2.5 text-base leading-snug">
          {children}
        </div>
      )}
    </li>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const world = useQuery({
    queryKey: ["world"],
    queryFn: () => api.getWorld({}),
    // Check leve a cada 5s: registros novos e estado de leitura/contadores
    // chegam sem recarregar a página e sem perder a posição de rolagem.
    refetchInterval: 5_000,
  });
  const [tab, setTab] = useState<TabId>("pensamentos");
  // Sons de interação (backlog): ligados por padrão, com botão de
  // ligar/desligar na cena; a escolha fica guardada neste aparelho.
  const [sonsLigados, setSonsLigados] = useState<boolean>(() => soundEnabled());
  // Som de fundo (ambiente): camada separada, com botão próprio ao
  // lado do de sons. A trilha salva toca em loop em todos os cenários;
  // ligar/desligar uma camada não mexe na outra.
  const [ambienteLigado, setAmbienteLigado] = useState<boolean>(() => ambientEnabled());
  // Preferência de som salva no servidor (Rafa, 23/12/2026): a cópia
  // só neste aparelho (localStorage) não persistia no celular dela —
  // a música voltava como ligada numa abertura nova e começava no
  // primeiro toque (o botão Pausar destravava o áudio), como se
  // pausar ativasse a música desativada. Agora cada toque nos botões
  // de som também salva no servidor, e a primeira leitura do mundinho
  // restaura a escolha salva por cima da cópia do aparelho (uma vez
  // por visita, e nunca por cima de um toque que ela já deu nela).
  const somSincronizadoRef = useRef(false);
  const somTocadoRef = useRef(false);
  // Som autônomo: quando ele começa sozinho um cuidado (privada,
  // geladeira, banheira, tapete), o som do objeto toca uma vez na
  // virada de atividade. Se a Guardiã acabou de mandar cuidar da
  // mesma necessidade (o som já tocou no clique), não repete.
  const ultimaAtividadeRef = useRef<string | null>(null);
  const somManualRef = useRef<{ key: string; at: number } | null>(null);
  const [aviso, setAviso] = useState("");
  const [confirmandoReiniciar, setConfirmandoReiniciar] = useState(false);
  // Campos descobertos de "Quem ele era (quando viveu)" expandidos pela
  // Guardiã (seta): dentro vai como ele descobriu, quem falou e como
  // chegou à conclusão. Campo ainda descobrindo não expande.
  const [camposExpandidos, setCamposExpandidos] = useState<Record<string, boolean>>({});
  // Dica curta do Reiniciar travado (toque/clique antes do Dia 6).
  const [dicaReiniciar, setDicaReiniciar] = useState(false);
  const [adjetivos, setAdjetivos] = useState(["", "", ""]);
  const [adjetivosError, setAdjetivosError] = useState("");
  // Erro de cada campo de adjetivo (null = campo ok): o campo recusado
  // fica circulado em vermelho, com o motivo logo abaixo dele, até a
  // Guardiã corrigir aquele campo (Rafa, 23/12/2026).
  const [adjetivoErros, setAdjetivoErros] = useState<Array<string | null>>([
    null,
    null,
    null,
  ]);
  // Campos de adjetivo, para focar o primeiro recusado ao mostrar o erro.
  const adjetivoInputsRef = useRef<Array<HTMLInputElement | null>>([]);
  // Caixa inicial (Rafa, 23/12/2026): o popup dos 3 adjetivos só
  // aparece em Nova alma ou na primeira vez (aguardandoAdjetivos).
  // Sem botão de prévia: nada de abrir a janela no meio da run.
  const [guardiaoEscolha, setGuardiaoEscolha] = useState<"guardiao" | "guardia" | null>(null);
  const [guardiaoError, setGuardiaoError] = useState("");
  // Lugares comanda para onde ele vai: selecionar um lugar desbloqueado
  // manda ele ir para lá na hora. indoPara guarda o destino enquanto a
  // viagem acontece, para o dropdown já mostrar para onde ele está indo.
  const [indoPara, setIndoPara] = useState<string>("");
  const [lugaresAviso, setLugaresAviso] = useState("");
  // Depois que ele descansa em paz, o dropdown de Lugares vira consulta
  // visual: a Guardiã olha cada lugar liberado (cenários novos
  // incluídos) sem tirar ele da covinha.
  const [lugarConsultado, setLugarConsultado] = useState<string>("");
  const [sonoAviso, setSonoAviso] = useState("");
  const [cuidadoAviso, setCuidadoAviso] = useState("");
  // Popup da Navy, Guardiã da Caverna de Cristais: ela barra a primeira
  // entrada, brava, e a Guardiã resolve a conta. navyResultado guarda
  // a fala dela depois da resposta (expulso de volta ou entrada livre
  // para sempre) até a Guardiã fechar o popup.
  const [navyResposta, setNavyResposta] = useState("");
  const [navyErro, setNavyErro] = useState("");
  const [navyResultado, setNavyResultado] = useState<{
    acertou: boolean;
    fala: string;
  } | null>(null);
  // Snapshot congelado de Pensamentos e Diário (regra da Rafa): ao ABRIR a
  // aba, captura-se a faixa (antes, até] — antes = último lido, até = registro
  // mais recente naquele instante. A lista exibida é só até "até": registro
  // que nascer com a aba aberta NÃO entra na tela, não esmaece nada e não
  // mexe em destaque, divisor nem rolagem; fica pendente. Ao SAIR da aba,
  // marca-se como lido só até "até" (upTo no servidor): os pendentes viram
  // não lidos de verdade, o contador verde passa a contá-los e, na próxima
  // abertura, eles aparecem destacados com o divisor ACIMA do bloco novo.
  // Sair de novo os torna lidos cinza, sem redestacar nunca. O check de 5s
  // continua detectando pendentes/contadores e atualizando as outras abas,
  // mas nunca insere registro na aba que está sendo visualizada.
  // No Mortuário, a faixa serve para o divisor "Novas mensagens" e para o
  // esmaecimento das mensagens antigas (já lidas), como nas outras abas.
  const [readBoundaries, setReadBoundaries] = useState<
    Partial<Record<"pensamentos" | "diario" | "mortuario", { antes: number; ate: number }>>
  >({});
  // Marca-texto roxo da Identidade: a linha de base mora no servidor
  // (identidadeMarcas); traço acima dela nasce marcado e a marca fica durante
  // a visita. Ao SAIR da aba, desmarca no servidor e guarda a linha local na
  // hora, para voltar sem marca mesmo antes da resposta chegar.
  const [identidadeDesmarcadaAte, setIdentidadeDesmarcadaAte] = useState<{
    fragmentoId: number;
    preferenciaEm: number;
    nome: string | null;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const bookRef = useRef<HTMLDivElement>(null);
  // Menu de reações (botão direito / toque longo num balão) e a fila
  // de animações de resposta dele: uma de cada vez, curtas; se ele
  // estiver dormindo, a animação espera ele acordar (sem acordar à força).
  const [reactionMenu, setReactionMenu] = useState<{
    target: ReactionTarget;
    x: number;
    y: number;
    openedAt: number;
  } | null>(null);
  const [reactionError, setReactionError] = useState("");
  const [reactionQueue, setReactionQueue] = useState<ReactionAnimation[]>([]);
  const [activeReaction, setActiveReaction] = useState<ReactionAnimation | null>(null);
  const queuedReactionIdsRef = useRef<Set<number>>(new Set());
  const longPressRef = useRef<{ timer: number; x: number; y: number } | null>(null);
  // Itens da Identidade expandidos (padrão: todos recolhidos, só título).
  const [expandedIdentity, setExpandedIdentity] = useState<Set<string>>(new Set());
  // Almas da aba Fantasminhas expandidas (a atual já nasce aberta).
  const [expandedAlmas, setExpandedAlmas] = useState<Set<string>>(
    () => new Set(["atual"]),
  );
  // Comemoração de Marco da alma na cena (pulo com brilho, uma vez)
  // e diálogo da visita de capítulo recém-conversada, sobre a cena.
  const [activeCelebration, setActiveCelebration] = useState<CelebrationAnimation | null>(null);
  const queuedCelebrationIdsRef = useRef<Set<number>>(new Set());
  const [dialogoFechadoId, setDialogoFechadoId] = useState<number | null>(null);
  // Aviso "Pista guardada" clicável (Rafa, 25/12/2026): clicar leva
  // a Guardiã direto à pista na aba Identidade — guarda aqui a
  // chave do item da descoberta (identidade-descoberta-<índice>)
  // que o efeito de foco deve rolar até ela.
  const [focoPistaKey, setFocoPistaKey] = useState<string | null>(null);
  // Item da pista DESTACADO (Rafa, 26/12/2026): ao puxar a Guardiã
  // para a pista, o item fica verdinho igual ao item novo
  // descoberto da Coleção e piscando por alguns segundos — a chave
  // é a mesma do foco; o destaque apaga sozinho (efeito abaixo).
  const [pistaDestacadaKey, setPistaDestacadaKey] = useState<string | null>(null);
  const [familiarSelecionado, setFamiliarSelecionado] = useState<string>("");
  // Objeto sob o mouse/toque/foco na aba Coleção: a descrição dele aparece
  // no cartão fixo da aba. Null = primeiro descoberto (ou a dica inicial).
  const [objetoSelecionado, setObjetoSelecionado] = useState<string | null>(null);
  // Objeto CLICADO na grade da Coleção (Rafa, 26/12/2026): nada de
  // box expandida no meio da grade — o clique só FIXA a descrição
  // no cartão de cima (o mesmo objetoSelecionado do hover/foco) e
  // rola a tela até esse cartão para a Guardiã ler. A grade fica
  // sempre com as células do mesmo tamanho.
  // Item novo da Coleção (Rafa, 25/12/2026): fundo verde até a
  // Guardiã visualizar o item. A foto dos kinds novos é congelada
  // quando ela abre a aba (antes de o markSeen avançar o marcador
  // no servidor, que nem a faixa dos Pensamentos); clicar no item
  // marca ele como visto nesta visita e o fundo volta ao roxo.
  const [colecaoNovos, setColecaoNovos] = useState<Set<string> | null>(null);
  const [colecaoVistos, setColecaoVistos] = useState<Set<string>>(new Set());
  const [finalPopupFechado, setFinalPopupFechado] = useState(false);
  // Cuidado otimista (Rafa, 23/12/2026): clicar num objeto de
  // necessidade com ele travado fecha o popup NA HORA e ele acata e
  // vai — nada de popup continuar cobrindo a tela com "Cuidando…".
  const [cuidadoLocal, setCuidadoLocal] = useState<NeedKey | null>(null);
  // Popup "Ah, não!" do desmaio: fechar para ficar olhando não
  // reabre a cada busca; o Nova alma continua brilhando.
  const [desmaioPopupFechado, setDesmaioPopupFechado] = useState(false);
  // Rever a transcendência (Rafa, 23/12/2026): NÃO existe botão de
  // testar a transcendência com ele vivo. Rever só aparece depois que
  // ele transcendeu de verdade E a Guardiã escolheu continuar
  // observando ("Não, ficar olhando" no popup do resumo). Guarda o
  // instante em que a revisão começou e a cena roda de novo as fases
  // do final — transcender, Praça do Cemitério, covinha ao lado da
  // vizinha, agradecimento, descanso em paz e popup do resumo. Nada
  // é gravado no servidor; sair da revisão volta à praça estável.
  const [reverFinalEm, setReverFinalEm] = useState<number | null>(null);
  // Tamanho da tela da cena puxado pelas bordas; null = padrão maior.
  const [sceneFrameSizes, setSceneFrameSizes] =
    useState<SceneFrameSizes>(loadSceneFrameSizes);
  const [sceneResizing, setSceneResizing] = useState<SceneResizeEdge | null>(null);
  const [isDesktopLayout, setIsDesktopLayout] = useState(
    () => window.matchMedia("(min-width: 1024px)").matches,
  );
  // Web e mobile separados (pedido da Rafa): no PC a tela da cena é
  // ajustável pelas bordas; no celular ela é fixa, sempre na largura
  // máxima da tela, sem alças e sem tamanho guardado.
  const sceneFrameSize = isDesktopLayout ? sceneFrameSizes.desktop : null;
  const setSceneFrameSize = (next: SceneFrameSize | null) => {
    if (!isDesktopLayout) return;
    setSceneFrameSizes((prev) => ({ ...prev, desktop: next }));
  };
  // Cabeçalho fixo do celular: cena + botões das abas ficam parados no
  // topo e todo o resto rola por baixo, até o fim do conteúdo. As
  // alturas são determinísticas no CSS (--cena-mobile-altura no
  // theme.css; os botões têm altura fixa): nada de altura medida em
  // estado, que ficava velha ao mudar a largura (ex.: tablet com a
  // lista de chats aberta do lado) e fazia os botões pararem por cima
  // da cena. Aqui só medimos na hora de rolar até um ponto do conteúdo.
  const sceneWrapRef = useRef<HTMLDivElement>(null);
  const tablistWrapRef = useRef<HTMLDivElement>(null);
  const medirCabecalhoFixo = () => {
    const cena =
      sceneWrapRef.current?.getBoundingClientRect().height ??
      Math.min((window.innerWidth * 5) / 8, window.innerHeight * 0.44);
    const botoes = tablistWrapRef.current?.getBoundingClientRect().height ?? 134;
    return cena + botoes;
  };
  const contentRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const sceneFrameRef = useRef<HTMLDivElement>(null);
  const sceneResizeRef = useRef<{
    edge: SceneResizeEdge;
    pointerId: number;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    maxWidth: number;
    maxHeight: number;
  } | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktopLayout(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SCENE_FRAME_STORAGE_KEY,
        JSON.stringify(sceneFrameSizes),
      );
    } catch {
      // Sem guardar neste aparelho, o tamanho vale só nesta visita.
    }
  }, [sceneFrameSizes]);

  // Limites do puxão: a tela cresce até onde dá sem espremer as abas
  // (no PC) nem empurrar necessidades, Lugares e abas para fora da tela.
  const sceneFrameLimits = () => {
    const frame = sceneFrameRef.current;
    const main = mainRef.current;
    if (!frame || !main) return null;
    const frameRect = frame.getBoundingClientRect();
    const mainRect = main.getBoundingClientRect();
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    const maxWidth = desktop
      ? Math.max(SCENE_FRAME_MIN_WIDTH, mainRect.width - 316)
      : Math.max(SCENE_FRAME_MIN_WIDTH, mainRect.width);
    const reservedBelow = desktop ? 282 : 434;
    const maxHeight = Math.max(
      SCENE_FRAME_MIN_HEIGHT,
      mainRect.bottom - frameRect.top - reservedBelow,
    );
    return { frameRect, maxWidth, maxHeight };
  };

  const clampSceneFrameSize = (
    width: number,
    height: number,
    maxWidth: number,
    maxHeight: number,
  ): SceneFrameSize => ({
    width: Math.round(
      Math.min(maxWidth, Math.max(SCENE_FRAME_MIN_WIDTH, width)),
    ),
    height: Math.round(
      Math.min(maxHeight, Math.max(SCENE_FRAME_MIN_HEIGHT, height)),
    ),
  });

  const startSceneResize = (
    edge: SceneResizeEdge,
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.button !== 0) return;
    const limits = sceneFrameLimits();
    if (!limits) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sceneResizeRef.current = {
      edge,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: limits.frameRect.width,
      startHeight: limits.frameRect.height,
      maxWidth: limits.maxWidth,
      maxHeight: limits.maxHeight,
    };
    setSceneResizing(edge);
    setSceneFrameSize(
      clampSceneFrameSize(
        limits.frameRect.width,
        limits.frameRect.height,
        limits.maxWidth,
        limits.maxHeight,
      ),
    );
  };

  const moveSceneResize = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = sceneResizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setSceneFrameSize(
      clampSceneFrameSize(
        drag.edge === "bottom" ? drag.startWidth : drag.startWidth + dx,
        drag.edge === "right" ? drag.startHeight : drag.startHeight + dy,
        drag.maxWidth,
        drag.maxHeight,
      ),
    );
  };

  const endSceneResize = (event: PointerEvent<HTMLButtonElement>) => {
    if (sceneResizeRef.current?.pointerId !== event.pointerId) return;
    sceneResizeRef.current = null;
    setSceneResizing(null);
  };

  // Setas do teclado também puxam a borda focada; dois cliques resetam.
  const keyboardSceneResize = (
    edge: SceneResizeEdge,
    event: KeyboardEvent<HTMLButtonElement>,
  ) => {
    const step = event.shiftKey ? 64 : 16;
    const limits = sceneFrameLimits();
    if (!limits) return;
    const current = sceneFrameSize ?? {
      width: limits.frameRect.width,
      height: limits.frameRect.height,
    };
    let { width, height } = current;
    if (event.key === "ArrowRight" && edge !== "bottom") width += step;
    else if (event.key === "ArrowLeft" && edge !== "bottom") width -= step;
    else if (event.key === "ArrowDown" && edge !== "right") height += step;
    else if (event.key === "ArrowUp" && edge !== "right") height -= step;
    else if (event.key === "0" || event.key === "Delete") {
      event.preventDefault();
      setSceneFrameSize(null);
      return;
    } else return;
    event.preventDefault();
    setSceneFrameSize(
      clampSceneFrameSize(width, height, limits.maxWidth, limits.maxHeight),
    );
  };

  const sceneResizeHandleProps = (edge: SceneResizeEdge) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) =>
      startSceneResize(edge, event),
    onPointerMove: moveSceneResize,
    onPointerUp: endSceneResize,
    onPointerCancel: endSceneResize,
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) =>
      keyboardSceneResize(edge, event),
    onDoubleClick: () => setSceneFrameSize(null),
  });
  const toggleIdentityItem = (id: string) =>
    setExpandedIdentity((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAlma = (id: string) =>
    setExpandedAlmas((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!dicaReiniciar) return;
    const id = setTimeout(() => setDicaReiniciar(false), 2800);
    return () => clearTimeout(id);
  }, [dicaReiniciar]);

  const data = world.data;
  // Concordância da interface com o gênero que ele decidir (enquanto não
  // decidir, mantém a forma atual). Vale para rótulos e textos novos;
  // histórico antigo não se reescreve.
  const feminino = data?.genero === "feminino";
  const guardiaoTitulo = data?.guardiaoTitulo ?? null;
  const guardiaoNome = guardiaoTitulo === "guardiao" ? "Guardião" : "Guardiã";
  const aoGuardiao = guardiaoTitulo === "guardiao" ? "ao Guardião" : "à Guardiã";
  const doGuardiao = guardiaoTitulo === "guardiao" ? "do Guardião" : "da Guardiã";
  const nomeExibido = data?.nome ?? "Fantasminha";
  // REGRA IMPERATIVA (Rafa, 23/12/2026): nada de "ele" para o
  // fantasminha na interface — é quem (Fantasminha ou o nome
  // descoberto) e doQuem (do/da Fantasminha, do/da/de [nome]).
  const quem = nomeExibido;
  const doQuem = doNome(data?.nome ?? null, data?.genero ?? null);
  const livroLabel = livroTitulo(data?.nome ?? null, data?.genero ?? null);
  const tabs = TABS.map((t) => (t.id === "livroFantasma" ? { ...t, label: livroLabel } : t));
  const clock = useMemo(
    () =>
      !data
        ? null
        : data.finalEstado || data.tempoPausado || data.desmaiado
          ? // Jogo acabou ou tempo pausado: o relógio dele congela no
            // instante que o servidor mandou, sem andar localmente.
            { dia: data.dia, hora: data.hora, fase: data.fase, relogio: data.relogio }
          : ghostNow(data.bornAt, nowMs),
    [data, nowMs],
  );
  // Popup do resumo do final: se ela disser "não" à nova alma, ele não
  // volta a aparecer neste aparelho para esta mesma despedida — a
  // praça fica estável e o botão Nova alma fica piscando.
  const finalEmAtual = data?.finalEm ?? null;
  useEffect(() => {
    if (finalEmAtual == null) return;
    try {
      if (
        window.localStorage.getItem(
          `fantasminha:final-popup-fechado:${finalEmAtual}`,
        ) === "1"
      ) {
        setFinalPopupFechado(true);
      }
    } catch {
      // Sem armazenamento local, o popup só fecha nesta visita mesmo.
    }
  }, [finalEmAtual]);
  const desmaiadoEmAtual = data?.desmaiadoEm ?? null;
  useEffect(() => {
    if (desmaiadoEmAtual == null) return;
    try {
      if (
        window.localStorage.getItem(
          `fantasminha:desmaio-popup-fechado:${desmaiadoEmAtual}`,
        ) === "1"
      ) {
        setDesmaioPopupFechado(true);
      }
    } catch {
      // Sem armazenamento local, o popup só fecha nesta visita mesmo.
    }
  }, [desmaiadoEmAtual]);
  const messageCount = data?.mensagens.length ?? 0;
  const pensamentosSnapshotAte = readBoundaries.pensamentos?.ate;
  const thoughtBlocks = useMemo(
    () =>
      groupThoughts(
        (data?.pensamentos ?? []).filter(
          (row) => pensamentosSnapshotAte == null || row.id <= pensamentosSnapshotAte,
        ),
      ),
    [data?.pensamentos, pensamentosSnapshotAte],
  );
  const diarioSnapshotAte = readBoundaries.diario?.ate;
  const diarioEventos = useMemo(() => {
    const clockMinutes = (clock: string) => {
      const [hh = 0, mm = 0] = clock.split(":").map(Number);
      return hh * 60 + mm;
    };
    return (data?.eventos ?? [])
      .filter((evento) => diarioSnapshotAte == null || evento.id <= diarioSnapshotAte)
      .slice()
      .sort(
        (a, b) =>
          b.ghostDay - a.ghostDay ||
          clockMinutes(b.ghostClock) - clockMinutes(a.ghostClock) ||
          b.id - a.id,
      );
  }, [data?.eventos, diarioSnapshotAte]);

  useEffect(() => {
    const el = bookRef.current;
    if (!el || tab !== "livro") return;
    const divider = el.querySelector<HTMLElement>("[data-novas-mensagens]");
    const main = mainRef.current;
    if (!window.matchMedia("(min-width: 1024px)").matches && main) {
      // Celular: a lista cresce inteira e quem rola é a página, por baixo
      // do cabeçalho fixo (cena + botões). Leva a rolagem até o divisor
      // de mensagens novas, ou até o fim da conversa e o campo de escrita.
      const mainRect = main.getBoundingClientRect();
      if (divider) {
        main.scrollTop = Math.max(
          0,
          main.scrollTop +
            divider.getBoundingClientRect().top -
            mainRect.top -
            medirCabecalhoFixo() -
            12,
        );
      } else {
        main.scrollTop = Math.max(
          0,
          main.scrollTop +
            el.getBoundingClientRect().bottom -
            mainRect.bottom +
            12,
        );
      }
      return;
    }
    if (divider) {
      el.scrollTop = Math.max(0, divider.offsetTop - el.clientHeight / 3);
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [messageCount, tab]);

  // Captura a faixa de destaque da aba aberta ANTES de o markSeen zerar o
  // estado de leitura no servidor (este efeito é declarado antes dele).
  useEffect(() => {
    if (!data) return;
    const key =
      tab === "pensamentos" ? "pensamentos" : tab === "diario" ? "diario" : tab === "livro" ? "mortuario" : null;
    if (!key || readBoundaries[key]) return;
    const antes =
      key === "pensamentos"
        ? data.pensamentosLidosAteId
        : key === "diario"
          ? data.diarioLidosAteId
          : data.mortuarioLidasAteId;
    const ate =
      key === "pensamentos"
        ? Math.max(antes, ...data.pensamentos.map((p) => p.id))
        : key === "diario"
          ? Math.max(antes, ...data.eventos.map((e) => e.id))
          : Math.max(
              antes,
              ...data.mensagens.filter((m) => m.sender === "fantasminha").map((m) => m.id),
            );
    setReadBoundaries((prev) => (prev[key] ? prev : { ...prev, [key]: { antes, ate } }));
  }, [data, tab, readBoundaries]);

  // Foto dos itens novos da Coleção, capturada na abertura da aba
  // ANTES de o markSeen zerar o marcador no servidor (este efeito é
  // declarado antes dele, que nem o da faixa acima): durante a
  // visita, item novo fica verde até a Guardiã clicar nele.
  useEffect(() => {
    if (!data || tab !== "objetos" || colecaoNovos) return;
    setColecaoNovos(
      new Set(data.catalogoObjetos.filter((o) => o.novo).map((o) => o.kind)),
    );
  }, [data, tab, colecaoNovos]);

  // Foco na pista guardada (Rafa, 25/12/2026): com a Identidade
  // aberta e o item da pista já expandido pelo clique no aviso,
  // rola até ele — espera a troca de aba (e o ajuste de rolagem
  // dela no celular) assentar antes de rolar. Declarado junto dos
  // outros efeitos, ANTES de qualquer retorno antecipado da tela.
  useEffect(() => {
    if (tab !== "identidade" || focoPistaKey == null) return;
    const timer = window.setTimeout(() => {
      const detalhe = document.getElementById(focoPistaKey);
      const item = detalhe?.closest("li") ?? detalhe;
      item?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFocoPistaKey(null);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [tab, focoPistaKey]);

  // O destaque verdinho da pista puxada pisca SÓ 2 vezes e para
  // (Rafa, 26/12/2026): a animação pista-piscando tem 2 ciclos de
  // 0,9s, e o destaque sai junto quando a segunda piscada acaba
  // (1,8s + uma folguinha), sem ficar verde depois.
  useEffect(() => {
    if (pistaDestacadaKey == null) return;
    const timer = window.setTimeout(() => setPistaDestacadaKey(null), 1900);
    return () => window.clearTimeout(timer);
  }, [pistaDestacadaKey]);

  const setWorld = (w: World) => queryClient.setQueryData(["world"], w);

  const markSeen = useMutation({
    mutationFn: (args: { tab: TabId; upTo?: number }) => api.markTabSeen(args),
    onSuccess: (w) => setWorld(w),
    onError: () => {
      // Se não registrar agora, o contador continua e a próxima abertura tenta de novo.
    },
  });
  const clearIdentityMarkers = useMutation({
    mutationFn: () => api.clearIdentityMarkers({}),
    onSuccess: (w) => setWorld(w),
    onError: () => {
      // A linha local já desmarcou nesta visita; o servidor tenta de novo na
      // próxima saída da aba.
    },
  });
  // Trocar de aba encerra a visualização anterior: ao voltar, a faixa de
  // destaque é recapturada do estado já lido (nada volta a destacar).
  const openTab = (next: TabId) => {
    if (next === tab) return;
    // Abas NÃO fazem barulho (Rafa, 23/12/2026): trocar de aba é
    // silencioso — unlockAudio só destrava o contexto para os sons
    // que têm hora própria (objetos e aviso de dica nova).
    unlockAudio();
    if (tab === "identidade" && data) {
      // Saiu da Identidade: o marca-texto roxo desmarca (servidor + local).
      setIdentidadeDesmarcadaAte({
        fragmentoId: Math.max(0, ...data.fragmentos.map((f) => f.id)),
        preferenciaEm: Math.max(0, ...data.preferencias.map((p) => p.updatedAt)),
        nome: data.nome,
      });
      clearIdentityMarkers.mutate();
    }
    if (tab === "pensamentos" || tab === "diario") {
      // Saiu da aba: o snapshot visto vira lido; pendentes nascidos durante
      // a visualização continuam não lidos e o contador passa a contá-los.
      const snapshot = readBoundaries[tab];
      if (snapshot) markSeen.mutate({ tab, upTo: snapshot.ate });
    }
    setReadBoundaries((prev) => {
      const copy = { ...prev };
      if (tab === "pensamentos") delete copy.pensamentos;
      if (tab === "diario") delete copy.diario;
      if (tab === "livro") delete copy.mortuario;
      return copy;
    });
    if (tab === "objetos") {
      // Saiu da Coleção: a foto de itens novos desta visita se
      // desfaz; na próxima abertura, o marcador do servidor manda.
      setColecaoNovos(null);
      setColecaoVistos(new Set());
    }
    setTab(next);
    // Celular: os botões ficam fixos e o resto rola; ao trocar de aba, a
    // rolagem vai para o começo do conteúdo da aba aberta (o Mortuário
    // tem a própria ida até as mensagens novas, no efeito acima).
    if (next !== "livro" && !window.matchMedia("(min-width: 1024px)").matches) {
      requestAnimationFrame(() => {
        const main = mainRef.current;
        const content = contentRef.current;
        if (!main || !content) return;
        main.scrollTop = Math.max(
          0,
          main.scrollTop +
            content.getBoundingClientRect().top -
            main.getBoundingClientRect().top -
            medirCabecalhoFixo() -
            8,
        );
      });
    }
  };

  const alternarPausa = useMutation({
    mutationFn: (pausar: boolean) => api.alternarPausa({ pausar }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["world"] });
    },
  });
  // Salva a escolha de som no servidor (ver somSincronizadoRef): se
  // falhar, a cópia deste aparelho continua valendo nesta visita e o
  // próximo toque tenta salvar de novo.
  const salvarPreferenciaSom = useMutation({
    mutationFn: (args: { camada: "sons" | "ambiente"; ligado: boolean }) =>
      api.salvarPreferenciaSom(args),
    onError: () => {
      // Silencioso de propósito: preferência de som não vira aviso na tela.
    },
  });
  const skipSleep = useMutation({
    mutationFn: () => api.skipSleep({}),
    onSuccess: (w) => {
      setWorld(w);
      setSonoAviso("");
    },
    onError: () =>
      setSonoAviso("Não consegui pular o sono agora. Tenta de novo?"),
  });
  const goToPlace = useMutation({
    mutationFn: (sceneId: "cemiterio" | "casinha" | "caverna" | "capela" | "floresta" | "salao" | "praia" | "rua" | "rio" | "cais" | "cidade") =>
      api.goToPlace({ sceneId }),
    onSuccess: ({ ok, aviso: a, world: w }) => {
      setWorld(w);
      setIndoPara("");
      setLugaresAviso(ok ? (a ?? "") : (a ?? `${quem} não foi para lá agora.`));
    },
    onError: () => {
      setIndoPara("");
      setLugaresAviso(`Não consegui mandar ${quem} ir agora. Tenta de novo?`);
    },
  });
  const cuidar = useMutation({
    mutationFn: (necessidade: NeedKey) => api.cuidarNecessidade({ necessidade }),
    onSuccess: ({ ok, aviso, world: w }) => {
      // Sem linha de ação abaixo das barrinhas (Rafa, 23/12/2026):
      // sucesso não escreve nada ali — só erro aparece, e em aviso
      // de erro, nunca como frase do que ele foi fazer. Recusa do
      // servidor (ok=false: barrinha já cheia, já cuidando disso)
      // também aparece como aviso (correção de 24/12/2026): antes o
      // clique era engolido em silêncio e parecia que o botão —
      // principalmente o do Lazer — não funcionava.
      setWorld(w);
      setCuidadoLocal(null);
      setCuidadoAviso(ok ? "" : (aviso ?? `Não consegui mandar ${quem} se cuidar agora. Tenta de novo?`));
    },
    onError: () => {
      setCuidadoLocal(null);
      setCuidadoAviso(`Não consegui mandar ${quem} se cuidar agora. Tenta de novo?`);
    },
  });
  // Clicou num objeto de necessidade: fecha o popup na hora e manda
  // cuidar daquela — ele acata e vai, mesmo travado (Rafa,
  // 23/12/2026). Se o servidor recusar, o popup volta com o aviso.
  const mandarCuidar = (necessidade: NeedKey) => {
    if (data?.desmaiado) return;
    // Som do objeto na hora do clique: TODOS os objetos interativos
    // usam o mesmo som, o toque suave da cama (Rafa, 23/12/2026).
    unlockAudio();
    somManualRef.current = { key: necessidade, at: Date.now() };
    playNeedSound(necessidade);
    setCuidadoAviso("");
    setCuidadoLocal(necessidade);
    cuidar.mutate(necessidade);
  };
  const responderNavy = useMutation({
    mutationFn: (resposta: number) => api.responderNavy({ resposta }),
    onSuccess: ({ ok, acertou, fala, aviso, world: w }) => {
      setWorld(w);
      if (ok && acertou != null && fala) {
        setNavyResultado({ acertou, fala });
        setNavyResposta("");
        setNavyErro("");
      } else {
        setNavyErro(aviso ?? "A Navy não fez nenhuma conta agora.");
      }
    },
    onError: () =>
      setNavyErro("Não consegui entregar sua resposta para a Navy. Tenta de novo?"),
  });
  const reiniciar = useMutation({
    mutationFn: () => api.resetWorld({}),
    onSuccess: (w) => {
      setWorld(w);
      setConfirmandoReiniciar(false);
      setReverFinalEm(null);
      setFinalPopupFechado(false);
      setDesmaioPopupFechado(false);
      setCuidadoLocal(null);
      setAdjetivos(["", "", ""]);
      setAdjetivosError("");
      setAdjetivoErros([null, null, null]);
      setTab("pensamentos");
    },
    onError: (error) => {
      setConfirmandoReiniciar(false);
      setAviso(
        error instanceof Error && error.message.includes("Dia 6")
          ? "Nova alma libera a partir do Dia 6."
          : "Não consegui chamar uma nova alma agora. Tenta de novo?",
      );
    },
  });
  const comecarVida = useMutation({
    mutationFn: (args: {
      adjetivo1: string;
      adjetivo2: string;
      adjetivo3: string;
      guardiaoTitulo?: "guardiao" | "guardia";
    }) => api.submitAdjetivos(args),
    onSuccess: ({ ok, aviso, invalidos, world: w }) => {
      setWorld(w);
      if (ok) {
        setAdjetivosError("");
        setAdjetivoErros([null, null, null]);
        return;
      }
      // Recusa estruturada do servidor: circula em vermelho cada
      // campo que não é adjetivo, com o motivo embaixo dele, e foca
      // o primeiro para a correção começar por ele.
      const erros: Array<string | null> = [null, null, null];
      for (const invalido of invalidos) {
        if (invalido.indice >= 0 && invalido.indice < 3) {
          erros[invalido.indice] = invalido.mensagem;
        }
      }
      setAdjetivoErros(erros);
      setAdjetivosError(
        aviso ??
          `Não consegui começar a vida ${doQuem} agora. Confere os adjetivos e tenta de novo?`,
      );
      const primeiro = invalidos[0];
      if (primeiro) adjetivoInputsRef.current[primeiro.indice]?.focus();
    },
    onError: () => {
      // Falha de verdade (rede/servidor): aviso nosso, em português —
      // nunca a mensagem genérica em inglês do erro lançado.
      setAdjetivosError(
        "Não consegui conferir os adjetivos agora. Tenta de novo em instantes?",
      );
    },
  });
  const escolherGuardiao = useMutation({
    mutationFn: (titulo: "guardiao" | "guardia") => api.chooseGuardianTitle({ titulo }),
    onSuccess: (w) => {
      setWorld(w);
      setGuardiaoError("");
    },
    onError: () =>
      setGuardiaoError("Não consegui guardar sua escolha agora. Tenta de novo?"),
  });
  const decide = useMutation({
    mutationFn: (args: { sceneId: "caverna" | "capela" | "floresta" | "salao" | "praia" | "rua" | "rio" | "cais" | "cidade"; allow: boolean }) =>
      api.decidePermission(args),
    onSuccess: ({ ok, aviso: a, world: w }, args) => {
      setWorld(w);
      setAviso(
        ok
          ? args.allow
            ? `Permissão concedida para sempre. ${quem} explora quando decidir — e pode voltar sempre que quiser.`
            : `Tudo bem: ${quem} não entra. O cartão fica só com o Sim, para quando você mudar de ideia.`
          : (a ?? ""),
      );
    },
    onError: () => setAviso("Não consegui registrar sua decisão. Tenta de novo?"),
  });

  // Pedido de objeto por cliques: ela clica em 1 dos 3 objetos
  // sorteados e ele recebe o objeto como presente.
  const concederObjeto = useMutation({
    mutationFn: (kind: string) => api.concederObjetoPedido({ kind }),
    onSuccess: ({ ok, aviso: a, world: w }) => {
      setWorld(w);
      setAviso(
        ok
          ? `Pronto! ${quem} recebeu o objeto do pedido dele.`
          : (a ?? ""),
      );
    },
    onError: () => setAviso("Não consegui entregar esse objeto. Tenta de novo?"),
  });

  // Opção a mais do pedido de objeto (Rafa, 26/12/2026): não
  // conceder nada — o pedido se encerra sem ele ganhar objeto nenhum.
  const negarObjeto = useMutation({
    mutationFn: () => api.negarObjetoPedido({}),
    onSuccess: ({ ok, aviso: a, world: w }) => {
      setWorld(w);
      setAviso(
        ok
          ? `Tudo bem: você não concedeu nada desta vez e o pedido ${doQuem} se encerrou.`
          : (a ?? ""),
      );
    },
    onError: () => setAviso("Não consegui encerrar o pedido. Tenta de novo?"),
  });

  const react = useMutation({
    mutationFn: (args: { target: ReactionTarget; emoji: ReactionEmoji }) =>
      api.react({
        targetType: args.target.targetType,
        targetKey: args.target.targetKey,
        emoji: args.emoji,
      }),
    onSuccess: ({ ok, world: w }) => {
      setWorld(w);
      setReactionMenu(null);
      if (!ok) {
        setReactionError("Esse balão já tem uma reação para sempre.");
      }
    },
    onError: () => {
      setReactionMenu(null);
      setReactionError("Não consegui guardar sua reação agora. Tenta de novo?");
    },
  });
  const markReactionAnimated = useMutation({
    mutationFn: (reactionId: number) => api.markReactionAnimated({ reactionId }),
    onSuccess: (w) => setWorld(w),
    onError: () => {
      // Se não marcar agora, a animação pode repetir ao recarregar; a
      // reação em si já está guardada para sempre.
    },
  });

  const markMilestoneCelebrated = useMutation({
    mutationFn: (milestoneId: number) => api.markMilestoneCelebrated({ milestoneId }),
    onSuccess: (w) => setWorld(w),
    onError: () => {
      // Se não marcar agora, a comemoração pode repetir ao recarregar; o
      // marco em si já está guardado na linha do tempo.
    },
  });

  // Fila das animações de reação: toda reação pendente (recém-feita, ou
  // feita com ele dormindo / em outra visita) entra na fila uma vez e
  // toca na cena uma de cada vez, quando ele estiver acordado.
  const reacoesPendentes = data?.reacoes;
  useEffect(() => {
    if (!reacoesPendentes) return;
    const novas = reacoesPendentes.filter(
      (r) => r.pendente && !queuedReactionIdsRef.current.has(r.id),
    );
    if (novas.length === 0) return;
    for (const r of novas) queuedReactionIdsRef.current.add(r.id);
    setReactionQueue((queue) => [
      ...queue,
      ...novas.map((r) => ({ id: r.id, emoji: r.emoji })),
    ]);
  }, [reacoesPendentes]);
  const atividadeAtual = data?.atividade;
  useEffect(() => {
    if (activeReaction || reactionQueue.length === 0) return;
    if (!atividadeAtual || atividadeAtual === "dormindo") return;
    const [next, ...rest] = reactionQueue;
    if (!next) return;
    setActiveReaction(next);
    setReactionQueue(rest);
  }, [activeReaction, reactionQueue, atividadeAtual]);
  const markReactionAnimatedMutate = markReactionAnimated.mutate;
  useEffect(() => {
    if (!activeReaction) return;
    const id = setTimeout(() => {
      markReactionAnimatedMutate(activeReaction.id);
      setActiveReaction(null);
    }, reactionDurationMs(activeReaction.emoji));
    return () => clearTimeout(id);
  }, [activeReaction, markReactionAnimatedMutate]);

  // Marco novo (nunca retroativo) comemora na cena uma vez, acordado:
  // pulo com brilho e o título do marco sobre a cena.
  const marcosPendentes = data?.progressao.marcos;
  useEffect(() => {
    if (!marcosPendentes || activeCelebration || activeReaction) return;
    if (!atividadeAtual || atividadeAtual === "dormindo") return;
    const proximo = marcosPendentes.find(
      (m) => !m.celebrado && !m.retroativo && !queuedCelebrationIdsRef.current.has(m.id),
    );
    if (!proximo) return;
    queuedCelebrationIdsRef.current.add(proximo.id);
    setActiveCelebration({ id: proximo.id, title: proximo.title });
  }, [marcosPendentes, activeCelebration, activeReaction, atividadeAtual]);
  const markMilestoneCelebratedMutate = markMilestoneCelebrated.mutate;
  useEffect(() => {
    if (!activeCelebration) return;
    const id = setTimeout(() => {
      markMilestoneCelebratedMutate(activeCelebration.id);
      setActiveCelebration(null);
    }, CELEBRATION_MS);
    return () => clearTimeout(id);
  }, [activeCelebration, markMilestoneCelebratedMutate]);

  // Som do objeto quando ELE decide sozinho: a atividade virou
  // banheiro/banho/comendo/lazer e ninguém acabou de clicar naquela
  // necessidade — toca o som único dos objetos (o toque suave da
  // cama) uma vez, na virada. A primeira
  // leitura (abrir a página no meio de um cuidado) não toca nada.
  // Dormir é silencioso aqui de propósito: o toque suave da cama só
  // sai quando a Guardiã manda ele dormir.
  const atividadeParaSom = data?.atividade;
  const desmaiadoParaSom = data?.desmaiado;
  const pausadoParaSom = data?.tempoPausado;
  useEffect(() => {
    if (!atividadeParaSom) return;
    const anterior = ultimaAtividadeRef.current;
    ultimaAtividadeRef.current = atividadeParaSom;
    if (anterior == null || anterior === atividadeParaSom) return;
    if (desmaiadoParaSom || pausadoParaSom) return;
    const key = needSoundForActivity(atividadeParaSom);
    if (!key || key === "sono") return;
    const manual = somManualRef.current;
    if (manual && manual.key === key && Date.now() - manual.at < 12_000) return;
    playNeedSound(key);
  }, [atividadeParaSom, desmaiadoParaSom, pausadoParaSom]);

  // Áudio liberado em QUALQUER gesto (Rafa, 23/12/2026: "o som não tá
  // saindo"): antes o destrave só acontecia em alguns botões, e no
  // celular o contexto de áudio ficava suspenso e a trilha de fundo
  // nunca começava — botão nenhum tinha som. Agora todo toque/clique/
  // tecla na página destrava as duas camadas, e voltar para a aba
  // retoma a trilha se o navegador tiver pausado o elemento.
  // EXCEÇÃO (Rafa, 23/12/2026): o botão Pausar/Retomar tempo NÃO
  // destrava áudio — pausar é para parar, e era esse clique que fazia
  // a música começar quando ela era o primeiro toque da visita.
  useEffect(() => {
    const onGesture = (event: Event) => {
      const alvo = event.target;
      if (
        alvo instanceof Element &&
        alvo.closest("[data-botao-tempo]")
      ) {
        return;
      }
      unlockAudio();
    };
    window.addEventListener("pointerdown", onGesture, { capture: true });
    window.addEventListener("touchend", onGesture, { capture: true });
    window.addEventListener("keydown", onGesture, { capture: true });
    const onVisible = () => {
      if (document.visibilityState === "visible") resumeAmbient();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pointerdown", onGesture, { capture: true });
      window.removeEventListener("touchend", onGesture, { capture: true });
      window.removeEventListener("keydown", onGesture, { capture: true });
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Abas e botões NÃO têm som (regra da Guardiã): o som de clique
  // existe só como sinal de nova dica encontrada, no efeito abaixo.
  // Nova dica encontrada: quando o contador de novidades dos
  // Familiares sobe (encontro novo registrado), toca o som de botão
  // para a Guardiã perceber sem precisar ficar olhando.
  const novidadesFamiliares = data?.novidades.familiares;
  const prevNovidadesFamiliaresRef = useRef<number | null>(null);
  useEffect(() => {
    if (novidadesFamiliares == null) return;
    const prev = prevNovidadesFamiliaresRef.current;
    prevNovidadesFamiliaresRef.current = novidadesFamiliares;
    if (prev != null && novidadesFamiliares > prev) playUiClick();
  }, [novidadesFamiliares]);

  // Restaura a preferência de som salva no servidor, uma vez por
  // visita, assim que o mundinho carrega: se ela desligou a música
  // (ou os sons) numa visita anterior, continua desligado aqui, mesmo
  // que a cópia deste aparelho tenha se perdido. Se ela já tocou num
  // botão de som nesta visita, vale o toque dela e nada é restaurado
  // por cima. Camada null no servidor = ela nunca salvou aquela
  // camada; a cópia do aparelho segue valendo.
  const preferenciasSom = data?.preferenciasSom;
  const salvarPreferenciaSomMutate = salvarPreferenciaSom.mutate;
  useEffect(() => {
    if (!preferenciasSom || somSincronizadoRef.current) return;
    somSincronizadoRef.current = true;
    if (somTocadoRef.current) return;
    if (
      preferenciasSom.ambiente != null &&
      preferenciasSom.ambiente !== ambienteLigado
    ) {
      setAmbienteLigado(preferenciasSom.ambiente);
      persistAmbientEnabled(preferenciasSom.ambiente);
    }
    if (preferenciasSom.sons != null && preferenciasSom.sons !== sonsLigados) {
      setSonsLigados(preferenciasSom.sons);
      persistSoundEnabled(preferenciasSom.sons);
    }
  }, [preferenciasSom, ambienteLigado, sonsLigados]);

  const alternarSons = () => {
    unlockAudio();
    const next = !sonsLigados;
    somTocadoRef.current = true;
    setSonsLigados(next);
    persistSoundEnabled(next);
    salvarPreferenciaSomMutate({ camada: "sons", ligado: next });
  };

  const alternarAmbiente = () => {
    unlockAudio();
    const next = !ambienteLigado;
    somTocadoRef.current = true;
    setAmbienteLigado(next);
    persistAmbientEnabled(next);
    salvarPreferenciaSomMutate({ camada: "ambiente", ligado: next });
  };

  // Mortuário, Livro do Fantasma e Identidade: aba aberta = aba vista, o
  // contador zera no servidor. Pensamentos e Diário NÃO: neles vale o
  // snapshot congelado — só marcam lido ao sair, e só até o snapshot.
  const novidadesAbaAberta =
    tab === "pensamentos" || tab === "diario" ? 0 : (data?.novidades[tab] ?? 0);
  const markSeenPending = markSeen.isPending;
  const markSeenMutate = markSeen.mutate;
  useEffect(() => {
    if (novidadesAbaAberta > 0 && !markSeenPending) markSeenMutate({ tab });
  }, [novidadesAbaAberta, tab, markSeenPending, markSeenMutate]);

  useEffect(() => {
    if (!reactionMenu) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setReactionMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reactionMenu]);

  if (world.isPending) {
    return (
      <OneScreen maxWidth="96rem" className="bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <OneScreen.Fill className="flex flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="floaty text-5xl" aria-hidden>
            👻
          </div>
          <p className="font-pixel text-2xl text-[var(--lilac)]">Acordando na Praça do Cemitério…</p>
        </OneScreen.Fill>
      </OneScreen>
    );
  }

  if (world.isError || !data || !clock) {
    return (
      <OneScreen maxWidth="96rem" className="bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <OneScreen.Fill className="flex flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="font-pixel text-2xl text-[var(--lilac)]">A névoa cobriu o mundinho…</p>
          <p className="text-sm text-[var(--dim)]">Não consegui espiar o cemitério agora.</p>
          <button
            type="button"
            onClick={() => world.refetch()}
            className="rounded-full bg-[var(--violet)] px-5 py-2 font-bold text-white"
          >
            Espiar de novo
          </button>
        </OneScreen.Fill>
      </OneScreen>
    );
  }

  const worried =
    !data.desmaiado &&
    NEED_META.some((n) => data.necessidades[n.key].status === "urgente");
  // Necessidade abaixo de 30%: carinha triste, sem sorrir (Rafa,
  // 23/12/2026; era 40%, virou 30% em 24/12/2026) — mesmo antes do
  // travamento dos 20%.
  const triste =
    !data.desmaiado &&
    NEED_META.some((n) => data.necessidades[n.key].value < 30);
  const pedidoPermissao = data.desmaiado ? null : data.pedidoPermissao;
  const cuidandoAgora = ["dormindo", "comendo", "banheiro", "banho", "lazer"].includes(
    data.atividade,
  );
  // Lugares comanda: o dropdown mostra onde ele está (ou para onde está
  // indo, enquanto a viagem acontece) e selecionar outro lugar manda
  // ele ir para lá na hora. Só aparecem lugares que ele já descobriu E
  // estão desbloqueados — lugar desconhecido não aparece de jeito
  // nenhum, nem nome, nem silhueta, nem "???". Cemitério e casinha,
  // desbloqueados por padrão, aparecem desde o começo.
  const discoveredPlaces = data.cenarios.filter((c) => c.status === "liberado");
  const consultedPlace =
    discoveredPlaces.find((c) => c.id === indoPara) ??
    discoveredPlaces.find((c) => c.aqui) ??
    discoveredPlaces[0];
  // Pedido aguardando resposta no Mortuário (Rafa, 24/12/2026):
  // permissão para explorar lugar novo NÃO vira mensagem (é só o
  // cartão Sim/Não dentro da aba) e o pedido de objeto também mora
  // só no cartão — nenhum dos dois entrava no contador verde de
  // novidades, então no celular ela não tinha como saber que ele
  // pediu algo sem abrir o Mortuário. Agora pedido em aberto é
  // notificação própria e persistente: selo rosa "Pedido!" no botão
  // do Mortuário (a barra de abas fica fixa no topo do celular) e
  // faixa tocável sobre a cena (que também fica fixa no celular),
  // até ela responder — ler as mensagens não apaga, porque o que
  // espera é a resposta dela, não a leitura.
  const pedidoAguardando =
    !data.desmaiado &&
    ((pedidoPermissao != null && !pedidoPermissao.negado) ||
      data.pedidoObjetos != null ||
      data.pedidoAguardandoResposta != null);
  // O selo some quando ela abre o Mortuário — mas só no celular,
  // onde a aba aberta ocupa a tela toda e os cartões ficam na frente
  // dela. No web (Rafa, 24/12/2026: "no web o selo pedido tbm
  // existe") as duas colunas deixam o Mortuário aberto ao lado da
  // cena e um pedido novo cai no fim do chat, fora da vista: lá o
  // selo e a faixa ficam visíveis mesmo com a aba aberta, até ela
  // responder.
  const seloPedido =
    pedidoAguardando && (tab !== "livro" || isDesktopLayout);
  // Marca-texto roxo: linha de base efetiva (a local, ao sair da aba, vence a
  // do servidor até ela confirmar). Traço acima da linha está marcado.
  const marcas = identidadeDesmarcadaAte ?? data.identidadeMarcas;
  const nomeMarcado = data.nome != null && data.nome !== marcas.nome;
  const preferenciaMarcada = (p: World["preferencias"][number]) =>
    p.updatedAt > marcas.preferenciaEm;
  const fragmentoMarcado = (f: World["fragmentos"][number]) => f.id > marcas.fragmentoId;
  const marcaTexto =
    "rounded-md bg-[#7c3aed]/60 px-2 py-1 -mx-2 text-white shadow-[inset_0_-0.6em_0_rgba(196,181,253,0.45)]";
  // Reações já feitas, por balão: emoji fixo, sem menu de novo.
  const reactionByTarget = new Map(
    data.reacoes.map((r) => [`${r.targetType}:${r.targetKey}`, r.emoji]),
  );
  const reactionOf = (target: ReactionTarget) =>
    reactionByTarget.get(`${target.targetType}:${target.targetKey}`);
  const openReactionMenu = (target: ReactionTarget, x: number, y: number) => {
    if (data.desmaiado) return; // desmaiado: nada interativo, só observar
    if (reactionOf(target)) return; // já reagido: não abre de novo
    setReactionError("");
    setReactionMenu({
      target,
      x: Math.max(8, Math.min(x, window.innerWidth - 296)),
      y: Math.max(8, Math.min(y, window.innerHeight - 84)),
      // Carimbo da abertura (correção do celular, Rafa, 24/12/2026):
      // no toque longo, o clique que o dedo solta logo depois de
      // abrir caía no fundo e fechava a barra no mesmo gesto — ela
      // aparecia e sumia. Com o carimbo, o fundo ignora o clique do
      // próprio gesto que abriu; a barra fica aberta até a Guardiã
      // escolher uma reação ou tocar fora de verdade.
      openedAt: Date.now(),
    });
  };
  const cancelLongPress = () => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  };
  // Botão direito (mouse) e toque longo (celular) abrem o menu sem o
  // menu do navegador; teclado também (Menu, Shift+F10 ou Enter/Espaço no
  // balão focado). Balão já reagido não abre nada.
  const reactionHandlers = (target: ReactionTarget) => ({
    role: "group" as const,
    tabIndex: reactionOf(target) ? undefined : 0,
    "aria-label": reactionOf(target)
      ? `${target.label}. Sua reação: ${reactionOf(target)}`
      : `${target.label}. Botão direito ou toque longo para reagir uma vez.`,
    onContextMenu: (event: MouseEvent) => {
      event.preventDefault();
      cancelLongPress();
      openReactionMenu(target, event.clientX, event.clientY);
    },
    onPointerDown: (event: PointerEvent) => {
      if (event.pointerType === "mouse" || reactionOf(target)) return;
      cancelLongPress();
      const { clientX, clientY } = event;
      longPressRef.current = {
        x: clientX,
        y: clientY,
        timer: window.setTimeout(() => {
          longPressRef.current = null;
          openReactionMenu(target, clientX, clientY);
        }, 550),
      };
    },
    onPointerMove: (event: PointerEvent) => {
      const press = longPressRef.current;
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) {
        cancelLongPress();
      }
    },
    onPointerUp: cancelLongPress,
    onPointerCancel: cancelLongPress,
    onKeyDown: (event: KeyboardEvent) => {
      if (
        event.key === "ContextMenu" ||
        (event.shiftKey && event.key === "F10") ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
        openReactionMenu(target, rect.left + rect.width / 2 - 140, rect.bottom - 8);
      }
    },
  });
  const reactionBadge = (target: ReactionTarget) => {
    const emoji = reactionOf(target);
    if (!emoji) return null;
    return (
      <span
        role="img"
        aria-label={`Sua reação: ${emoji}`}
        title={`Sua reação: ${emoji}`}
        className="badge-pop pointer-events-none absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[#120a26]/90 text-lg shadow-[0_0_12px_rgba(124,58,237,0.55)]"
      >
        {emoji}
      </span>
    );
  };

  // Campos extras da Identidade (cor, país, animal) moram em "Quem ele
  // era", abaixo dos 8 — não duplicam em Gostos/Desgostos/Pendências.
  const ehCampoExtraIdentidade = (itemKey: string) =>
    itemKey === "cor-favorita" ||
    itemKey === "pais-onde-viveu" ||
    itemKey === "animal-favorito";
  const gostos = data.preferencias.filter(
    (p) => p.sentiment === "gosto" && !ehCampoExtraIdentidade(p.itemKey),
  );
  const desgostos = data.preferencias.filter(
    (p) => p.sentiment === "desgosto" && !ehCampoExtraIdentidade(p.itemKey),
  );
  const descobrindo = data.preferencias.filter(
    (p) =>
      p.sentiment === "descobrindo" &&
      !ehCampoExtraIdentidade(p.itemKey) &&
      // Nome já descoberto: os nomes testados antes não ficam mais
      // como dúvida aberta. Idade e como morreu, idem.
      !(p.itemKey.startsWith("nome-possivel-") && data.nome) &&
      !(
        p.itemKey === "idade-que-eu-tinha" &&
        data.progressao.perguntas.some((q) => q.key === "idade" && q.valor)
      ) &&
      !(
        p.itemKey === "como-eu-morri" &&
        data.progressao.perguntas.some((q) => q.key === "morte" && q.valor)
      ),
  );
  // "Quem ele era (quando viveu)": os oito campos da verdade única dele,
  // descobertos sozinho — exibição binária e limpa (pedido da Rafa): só
  // "Ainda descobrindo" ou "Descoberto" seguido do valor, sem detalhes.
  const quemEleEra = data.progressao.perguntas.map((pergunta) => ({
    key: pergunta.key,
    rotulo:
      pergunta.key === "quemAmava"
        ? `Quem ${quem} mais amava em vida`
        : pergunta.rotulo,
    resolvida: pergunta.valor != null,
    estado: pergunta.valor ? `Descoberto — ${reduzirDiminutivos(pergunta.valor)}` : "Ainda descobrindo",
    descoberta: pergunta.descoberta,
  }));
  // Campos extras abaixo dos 8 (Rafa, 23/12/2026): Cor favorita (só
  // entre as cores das rosas do jardim), País em que viveu e Animal
  // favorito (sempre um animal NPC do jogo: gato, coruja, bode ou
  // sapo) — os dois últimos saíram do backlog para ela ver como fica.
  // Nenhum deles entra nos 8 do final nem na barra "Se conhecendo":
  // quem já transcendeu não volta atrás por campo novo.
  const campoExtra = (
    key: string,
    rotulo: string,
    itemKey: string,
    lugar: string | null,
  ) => {
    const pref = data.preferencias.find((p) => p.itemKey === itemKey);
    const valor = pref
      ? pref.label.replace(new RegExp(`^${rotulo}:\\s*`), "")
      : null;
    return {
      key,
      rotulo,
      resolvida: valor != null,
      estado: valor ? `Descoberto — ${valor}` : "Ainda descobrindo",
      descoberta: pref
        ? {
            dia: pref.ghostDay,
            hora: null,
            lugar,
            como: pref.note,
            // Quem confirmou (Rafa, 24/12/2026): o servidor só
            // preenche confirmador no País em que viveu — cor e
            // animal ele descobre sozinho, sem confirmar.
            confirmador: pref.confirmador
              ? { quem: pref.confirmador, ghostDay: pref.ghostDay }
              : null,
            fontes: [] as Array<{ quem: string; pista: string; ghostDay: number }>,
            memorias: [] as Array<{ titulo: string; ghostDay: number }>,
            conclusao: pref.note,
          }
        : null,
    };
  };
  const quemEleEraComCor = [
    ...quemEleEra,
    campoExtra("corFavorita", "Cor favorita", "cor-favorita", "Praça do Cemitério"),
    campoExtra("pais", "País em que viveu", "pais-onde-viveu", null),
    campoExtra("animalFavorito", "Animal favorito", "animal-favorito", null),
  ];
  const progressao = data.progressao;
  // Descobertas (Rafa, 23/12/2026): só dica de objeto, dica de
  // identidade, lugar novo, NPC novo e gosto/desgosto de NPC — o
  // servidor já monta só isso.
  const descobertasIdentidade = data.descobertas;
  const objetoEmFoco =
    data.catalogoObjetos.find((o) => o.kind === objetoSelecionado) ??
    data.catalogoObjetos.find((o) => o.descoberto) ??
    null;
  const visitaAguardando = progressao.npcs.find((n) => n.status === "aguardando") ?? null;
  // Visita recém-conversada: nada de popup com a fala dele no canto da
  // cena (Rafa, 23/12/2026) — a conversa fica registrada nos
  // Familiares. Sobre a cena só o aviso verde de pista guardada,
  // apontando para a aba Identidade, fechável.
  const visitaDialogo =
    [...progressao.npcs]
      .reverse()
      .find(
        (n) =>
          n.status === "conhecido" && n.presente &&
          n.pista != null &&
          n.interagiuEm != null &&
          nowMs - n.interagiuEm < 45_000 &&
          n.id !== dialogoFechadoId,
      ) ?? null;

  // Clique no aviso "Pista guardada" (Rafa, 25/12/2026): abre a aba
  // Identidade já com o item da pista expandido e rolado até ela.
  // A pista mora nas Descobertas como "Dica de <familiar>", com id
  // 100000 + id do encontro que a contou (mesma conta do servidor).
  const abrirPistaGuardada = () => {
    if (!visitaDialogo) return;
    const encontro =
      [...visitaDialogo.encontros]
        .reverse()
        .find(
          (e) => e.pista != null && e.pergunta === visitaDialogo.pergunta,
        ) ??
      [...visitaDialogo.encontros].reverse().find((e) => e.pista != null) ??
      null;
    const alvoId = encontro ? 100000 + encontro.id : null;
    const indice =
      alvoId != null
        ? descobertasIdentidade.findIndex((d) => d.id === alvoId)
        : -1;
    if (indice >= 0) {
      setExpandedIdentity((prev) =>
        new Set(prev).add(`identidade-descoberta-${indice}`),
      );
      setFocoPistaKey(`identidade-descoberta-${indice}`);
      setPistaDestacadaKey(`identidade-descoberta-${indice}`);
    }
    setDialogoFechadoId(visitaDialogo.id);
    openTab("identidade");
  };

  // Final do jogo (descobriu os 8 itens de quem ele era): as fases
  // derivam de finalEm no relógio da tela, para a animação andar suave
  // entre as buscas de 5s — 0–6s transcendendo onde estiver, depois
  // Praça do Cemitério e ida à covinha, concluído aos 16s descansando
  // em paz. O servidor confirma as mesmas fases no advanceWorld.
  // Rever a transcendência só existe depois do final de verdade, com
  // a Guardiã tendo escolhido continuar observando: a revisão manda
  // na cena, sem tocar no estado gravado. Com ele vivo, nada disso.
  const emReverFinal = reverFinalEm != null && data.finalEstado === "concluido";
  const finalEmEfetivo = emReverFinal ? reverFinalEm : data.finalEm;
  const finalEstadoEfetivo = emReverFinal
    ? ("transcendendo" as const)
    : data.finalEstado;
  const finalDecorrido =
    finalEstadoEfetivo && finalEmEfetivo != null
      ? Math.max(0, nowMs - finalEmEfetivo)
      : 0;
  const finalVisualEstado: "transcendendo" | "seguindo" | "concluido" | null =
    !finalEstadoEfetivo
      ? null
      : finalDecorrido >= 16_000 || finalEstadoEfetivo === "concluido"
        ? "concluido"
        : finalDecorrido >= 6_000
          ? "seguindo"
          : "transcendendo";
  const lugarDaConsulta =
    finalVisualEstado === "concluido" && lugarConsultado
      ? discoveredPlaces.find((place) => place.id === lugarConsultado)
      : undefined;
  const cenaFinalId =
    lugarDaConsulta?.id ??
    (finalVisualEstado && finalVisualEstado !== "transcendendo"
      ? "cemiterio"
      : data.cenarioAtual.id);
  const cenaFinalNome =
    lugarDaConsulta?.nome ??
    (finalVisualEstado && finalVisualEstado !== "transcendendo"
      ? "Praça do Cemitério"
      : data.cenarioAtual.nome);
  // Descansando em paz, o que ele carregava já aparece no chão ao lado
  // da covinha (o servidor grava o mesmo na transição para concluído).
  let carregadosFinal = 0;
  const objetosCena =
    finalVisualEstado === "concluido"
      ? data.objetos.map((obj) => {
          if (
            obj.state !== "carregando" && obj.state !== "usando" &&
            obj.state !== "nas_costas" && obj.state !== "na_bolsa"
          ) {
            return obj;
          }
          const i = carregadosFinal++;
          return {
            ...obj,
            state: "no_chao" as const,
            carrySlot: null,
            sceneId: "cemiterio",
            spot: "ao lado da covinha",
            x: 196 + (i % 4) * 13,
            y: 176 + Math.floor(i / 4) * 8,
          };
        })
      : data.objetos;
  // Disse "não" no popup do resumo: a praça fica estável, só com os
  // vaga-lumes, e o Nova alma começa a piscar até ela clicar.
  const novaAlmaPiscando =
    (finalVisualEstado === "concluido" && finalPopupFechado) ||
    (data.desmaiado && desmaioPopupFechado);
  const doSeu = doSeuFantasminha(data.nome, data.genero);
  const oSeu = oSeuFantasminha(data.nome, data.genero);
  // Resumo da história dele no popup do final, montado só dos 8 itens
  // de "Quem ele era (quando viveu)".
  const valorFinal = (key: string) =>
    progressao.perguntas.find((pergunta) => pergunta.key === key)?.valor ?? null;
  const minusculaInicial = (valor: string | null) =>
    valor ? valor.charAt(0).toLocaleLowerCase("pt-BR") + valor.slice(1) : "";
  const valorResumo = (key: string) =>
    valorFinal(key) ?? "ainda descobrindo";

  // Reiniciar em destaque, mas só habilita a partir do Dia 6 do relógio
  // dele: Dias 1 a 5 ele fica visível, esmaecido e sem abrir o popup.
  // História concluída libera na hora, mesmo antes do Dia 6.
  const reiniciarLiberado =
    clock.dia >= 6 || finalVisualEstado === "concluido" || data.desmaiado;

  return (
    <OneScreen maxWidth="96rem" className="bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {/* Necessidade a 20% trava a tela (Rafa, 23/12/2026; era 30%,
          virou 20% em 24/12/2026): ele é dependente, não se cuida
          sozinho. O popup só sai quando a Guardiã manda cuidar e a
          barrinha volta a subir. */}
      {data.desmaiado && !desmaioPopupFechado && !confirmandoReiniciar && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Ah, não!"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-[#120a26]/82 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-sm rounded-3xl border-2 border-[#fb7185]/80 bg-[var(--surface)] p-5 text-center shadow-[0_0_44px_rgba(251,113,133,0.45)]">
            <Ghost size={40} aria-hidden className="mx-auto text-[var(--lilac)]" />
            <p className="font-pixel mt-2 text-4xl leading-tight text-[#fecdd3]">
              Ah, não!
            </p>
            <p className="mt-2 text-base font-bold leading-relaxed">
              {nomeExibido} desmaiou por falta de cuidados {doGuardiao}. E{" "}
              {feminino ? "ela" : "ele"} não deve acordar tão cedo. Até o
              pós vida demanda atenção! Agora é hora de cuidar de uma nova
              alma...
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => setConfirmandoReiniciar(true)}
                className="nova-alma-piscando flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--violet)] px-4 py-2.5 text-base font-extrabold text-white transition active:scale-95"
              >
                Nova alma
              </button>
              <button
                type="button"
                onClick={() => {
                  setDesmaioPopupFechado(true);
                  try {
                    if (data.desmaiadoEm != null) {
                      window.localStorage.setItem(
                        `fantasminha:desmaio-popup-fechado:${data.desmaiadoEm}`,
                        "1",
                      );
                    }
                  } catch {
                    // Fecha só nesta visita mesmo.
                  }
                }}
                className="flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--border)] px-4 py-2 text-sm font-bold text-[var(--text)] transition active:scale-95"
              >
                Ficar olhando
              </button>
            </div>
          </div>
        </div>
      )}
      {!data.tempoPausado &&
        !data.finalEstado &&
        !data.desmaiado &&
        !data.aguardandoAdjetivos &&
        cuidadoLocal == null &&
        !cuidandoAgora &&
        NEED_META.some((n) => data.necessidades[n.key].value <= 20) && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Preciso me cuidar! Não consigo fazer mais nada agora!"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#120a26]/78 p-4 backdrop-blur-[2px]"
          >
            <div className="w-full max-w-sm rounded-3xl border-2 border-[#fb7185]/80 bg-[var(--surface)] p-5 text-center shadow-[0_0_44px_rgba(251,113,133,0.45)]">
              <Ghost size={40} aria-hidden className="mx-auto text-[var(--lilac)]" />
              <p className="font-pixel mt-2 text-3xl leading-tight text-[#fecdd3]">
                Preciso me cuidar!
              </p>
              <p className="mt-1 text-base font-bold leading-snug">
                Não consigo fazer mais nada agora!
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                {quem} não se cuida sozinho — manda {quem} cuidar agora
                para destravar.
              </p>
              <div className="mt-4 space-y-2">
                {NEED_META.filter(
                  (n) => data.necessidades[n.key].value <= 20,
                ).map((meta) => {
                  const Icon = meta.icon;
                  return (
                    <button
                      key={meta.key}
                      type="button"
                      disabled={cuidar.isPending}
                      onClick={() => mandarCuidar(meta.key)}
                      aria-label={`${meta.item}: mandar ${quem} ${meta.acao} agora. ${meta.label} em ${data.necessidades[meta.key].value}%`}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--violet)] px-4 py-2.5 text-base font-extrabold text-white shadow-[0_0_18px_rgba(124,58,237,0.55)] transition active:scale-95 disabled:opacity-70"
                    >
                      <Icon size={18} aria-hidden />
                      {`${meta.item}: ${meta.acao} (${data.necessidades[meta.key].value}%)`}
                    </button>
                  );
                })}
              </div>
              {cuidadoAviso && (
                <p role="status" className="mt-3 text-sm font-bold text-rose-200">
                  {cuidadoAviso}
                </p>
              )}
            </div>
          </div>
        )}
      <OneScreen.Fill>
        <main
          ref={mainRef}
          style={
            {
              ...(isDesktopLayout && sceneFrameSize
                ? {
                    gridTemplateColumns: `minmax(0, ${sceneFrameSize.width}px) minmax(300px, 1fr)`,
                  }
                : {}),
            } as CSSProperties
          }
          className="flex h-full min-h-0 flex-col overflow-x-hidden overflow-y-auto overscroll-contain max-lg:gap-0 max-lg:px-0 max-lg:py-0 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.85fr)] lg:grid-rows-1 lg:gap-4 lg:overflow-hidden lg:px-4 lg:py-3"
        >
          {/* Web e mobile separados (pedido da Rafa):
              - Celular: só a cena e os botões das abas ficam fixos no topo;
                todo o resto (nome, necessidades, Lugares e o conteúdo da
                aba) rola por baixo. As duas seções viram display:contents
                e as peças se reordenam: cena, botões, resto.
              - PC: grade de duas colunas como sempre, cena ajustável pelas
                bordas e rolagem interna em cada aba. */}
          <section aria-label={`O mundinho ${doQuem}`} className="max-lg:contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-col lg:gap-2 lg:overflow-hidden">
            <div
              ref={sceneWrapRef}
              className="max-lg:sticky max-lg:top-0 max-lg:z-40 max-lg:order-1 max-lg:shrink-0 max-lg:bg-[var(--bg)] lg:contents"
            >
            <div
              ref={sceneFrameRef}
              style={
                isDesktopLayout && sceneFrameSize
                  ? {
                      width: sceneFrameSize.width,
                      height: sceneFrameSize.height,
                      maxWidth: "100%",
                    }
                  : undefined
              }
              className={`relative aspect-[8/5] w-full shrink-0 overflow-hidden border-2 bg-[#120a26] shadow-[0_0_40px_rgba(124,58,237,0.35)] max-lg:mx-auto max-lg:h-[var(--cena-mobile-altura)] max-lg:w-[calc(var(--cena-mobile-altura)*8/5)] max-lg:max-w-full max-lg:rounded-none max-lg:border-x-0 max-lg:border-t-0 lg:aspect-auto lg:min-h-[280px] lg:rounded-[var(--radius)] ${
                sceneResizing
                  ? "border-[var(--lilac)] shadow-[0_0_46px_rgba(124,58,237,0.65)]"
                  : "border-[var(--border)]"
              } ${sceneFrameSize ? "lg:flex-none" : "lg:flex-1"}`}
            >
              <Scene
                activity={
                  finalVisualEstado === "concluido"
                    ? "dormindo"
                    : finalVisualEstado === "transcendendo"
                      ? "lazer"
                      : finalVisualEstado === "seguindo"
                        ? "vagando"
                        : data.atividade
                }
                hour={clock.hora}
                worried={finalVisualEstado || data.desmaiado ? false : worried}
                triste={finalVisualEstado || data.desmaiado ? false : triste}
                desmaiado={data.desmaiado}
                sceneId={cenaFinalId as SceneId}
                sceneName={cenaFinalNome}
                objects={objetosCena}
                reaction={finalVisualEstado || data.desmaiado ? null : activeReaction}
                npcs={progressao.npcs}
                celebration={finalVisualEstado || data.desmaiado ? null : activeCelebration}
                finalEstado={finalEstadoEfetivo}
                finalEm={finalEmEfetivo}
                currentSpotId={data.currentSpotId}
                currentSpotUntil={data.currentSpotUntil}
                navyBarrado={!data.desmaiado && data.navyDesafio != null}
                navyLiberado={data.navyLiberado}
                pausado={data.tempoPausado}
              />
              {/* Itens interativos da Casa Assombrada: clicar na
                  geladeira, privada, banheira, lareira ou
                  cama manda ele cuidar daquela necessidade agora. */}
              {cenaFinalId === "casinha" && !finalVisualEstado && !data.desmaiado && !data.aguardandoAdjetivos &&
                (
                  [
                    { key: "sono", left: "7.5%", top: "23%", width: "15.6%", height: "18%" },
                    { key: "banheiro", left: "55%", top: "23%", width: "7.5%", height: "14%" },
                    { key: "banho", left: "78.7%", top: "22%", width: "13.8%", height: "26%" },
                    { key: "lazer", left: "8.5%", top: "58%", width: "14%", height: "15%" },
                    { key: "fome", left: "55%", top: "60%", width: "10.6%", height: "19%" },
                  ] as Array<{ key: NeedKey; left: string; top: string; width: string; height: string }>
                ).map((hotspot) => {
                  const meta = NEED_META.find((m) => m.key === hotspot.key) as (typeof NEED_META)[number];
                  const need = data.necessidades[hotspot.key];
                  return (
                    <button
                      key={hotspot.key}
                      type="button"
                      disabled={cuidar.isPending || data.tempoPausado || data.desmaiado}
                      onClick={() => mandarCuidar(hotspot.key)}
                      aria-label={`${meta.item}: mandar ${quem} ${meta.acao} agora. ${meta.label} em ${need.value}%${need.efeito ? ` — ele está ${need.efeito}` : ""}`}
                      title={`${meta.item} — clique para mandar ${quem} ${meta.acao}`}
                      style={{
                        left: hotspot.left,
                        top: hotspot.top,
                        width: hotspot.width,
                        height: hotspot.height,
                      }}
                      className="absolute z-10 min-h-0 rounded-lg bg-transparent transition hover:bg-[var(--accent)]/15 hover:shadow-[inset_0_0_0_2px_rgba(94,234,212,0.65)] focus:outline-none focus-visible:bg-[var(--accent)]/15 focus-visible:shadow-[inset_0_0_0_2px_rgba(94,234,212,0.9)] active:bg-[var(--accent)]/25 disabled:opacity-60"
                    />
                  );
                })}
              {/* Localização e relógio um pouco menores (pedido da Rafa),
                  ainda legíveis no PC e no celular na VT323 original. */}
              <div className="absolute left-2 top-2 inline-flex max-w-[32%] items-center gap-1 rounded-full bg-[#120a26]/80 px-2 py-0.5 font-bold text-[var(--lilac)] sm:max-w-[calc(100%-8.25rem)]">
                <MapPin size={13} className={ICONE_TITULO} aria-hidden />
                <span className="font-pixel truncate text-base leading-none sm:text-lg">
                  {cenaFinalNome}
                </span>
              </div>
              <div className="absolute right-2 top-2 flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#120a26]/80 px-2 py-0.5 font-bold text-[var(--lilac)]">
                <Clock3 size={13} className={ICONE_TITULO} aria-hidden />
                <span className="font-pixel text-base leading-none sm:text-lg">
                  Dia {clock.dia} · {clock.relogio}
                </span>
              </div>
              {/* Pausar tempo (Rafa, 23/12/2026): botão no canto
                  superior, no meio da tela. Congela tudo — relógio,
                  cena, necessidades, decisões e familiares — até
                  retomar, de onde parou. NÃO destrava áudio (nem no
                  clique, nem pelo ouvinte global de gestos, que
                  ignora quem tem data-botao-tempo): pausar é para
                  parar, e era esse clique que fazia a música começar
                  quando ela era o primeiro toque da visita. */}
              <div className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 items-center gap-1.5">
                <button
                  type="button"
                  data-botao-tempo="true"
                  disabled={alternarPausa.isPending || data.desmaiado}
                  onClick={() => {
                    alternarPausa.mutate(!data.tempoPausado);
                  }}
                  aria-label={data.tempoPausado ? "Retomar tempo" : "Pausar tempo"}
                  aria-pressed={data.tempoPausado}
                  className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-xs font-extrabold shadow transition active:scale-95 disabled:opacity-70 sm:gap-1.5 sm:px-3 sm:text-sm ${
                    data.tempoPausado
                      ? "border-[#2ee66b]/80 bg-[#052e16]/92 text-[#bbf7d0] shadow-[0_0_18px_rgba(46,230,107,0.45)]"
                      : "border-[var(--border)] bg-[#120a26]/85 text-[var(--lilac)] hover:bg-[#120a26]/95"
                  }`}
                >
                  {data.tempoPausado ? (
                    <Play size={15} aria-hidden />
                  ) : (
                    <Pause size={15} aria-hidden />
                  )}
                  {data.tempoPausado ? "Retomar tempo" : "Pausar tempo"}
                </button>
                {/* Sons de interação: liga/desliga só essa camada
                    (objetos da casinha, cliques e o riso dele). O som
                    de fundo tem o botão dele, logo ao lado. */}
                <button
                  type="button"
                  onClick={alternarSons}
                  aria-label={sonsLigados ? "Desligar sons" : "Ligar sons"}
                  aria-pressed={sonsLigados}
                  title={sonsLigados ? "Sons ligados — toque para desligar" : "Sons desligados — toque para ligar"}
                  className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-full border px-2 py-1 shadow transition active:scale-95 ${
                    sonsLigados
                      ? "border-[var(--border)] bg-[#120a26]/85 text-[var(--accent)] hover:bg-[#120a26]/95"
                      : "border-[var(--border)] bg-[#120a26]/85 text-[var(--dim)] opacity-75 hover:bg-[#120a26]/95"
                  }`}
                >
                  {sonsLigados ? (
                    <Volume2 size={15} aria-hidden />
                  ) : (
                    <VolumeX size={15} aria-hidden />
                  )}
                </button>
                {/* Som de fundo: camada ambiente separada, com botão
                    próprio. A trilha salva toca em loop, a mesma em
                    todos os cenários por enquanto. */}
                <button
                  type="button"
                  onClick={alternarAmbiente}
                  aria-label={ambienteLigado ? "Desligar som de fundo" : "Ligar som de fundo"}
                  aria-pressed={ambienteLigado}
                  title={ambienteLigado ? "Som de fundo ligado — toque para desligar" : "Som de fundo desligado — toque para ligar"}
                  className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-full border px-2 py-1 shadow transition active:scale-95 ${
                    ambienteLigado
                      ? "border-[var(--border)] bg-[#120a26]/85 text-[var(--accent-2)] hover:bg-[#120a26]/95"
                      : "border-[var(--border)] bg-[#120a26]/85 text-[var(--dim)] opacity-75 hover:bg-[#120a26]/95"
                  }`}
                >
                  <Music size={15} aria-hidden />
                </button>
              </div>
              {!data.desmaiado && activeCelebration && (
                <div
                  role="status"
                  className="badge-pop absolute left-1/2 top-10 z-10 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-full border border-[#2ee66b]/70 bg-[#120a26]/90 px-3.5 py-1.5 text-center shadow-[0_0_20px_rgba(46,230,107,0.45)]"
                >
                  <span className="font-pixel text-lg leading-none text-[#bbf7d0]">
                    Marco da alma: {activeCelebration.title}
                  </span>
                </div>
              )}
              {/* Pedido aguardando no Mortuário (Rafa, 24/12/2026):
                  faixa tocável sobre a cena — a cena fica fixa no
                  topo do celular, então a notificação fica visível
                  no mobile sem ela precisar abrir aba nenhuma.
                  Tocar abre o Mortuário, onde estão os cartões de
                  resposta (Sim/Não da permissão, objetos do pedido).
                  Some quando ela responde; no celular, some também
                  ao abrir o Mortuário — no web ela fica mesmo com a
                  aba aberta, porque lá o Mortuário aberto não põe os
                  cartões na frente dela. */}
              {seloPedido && !data.aguardandoAdjetivos && (
                <button
                  type="button"
                  onClick={() => openTab("livro")}
                  aria-label={`${quem} pediu algo no Mortuário e está aguardando sua resposta. Abrir o Mortuário.`}
                  className="badge-pop pulse-soft absolute bottom-2 left-1/2 z-30 inline-flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#f472b6]/80 bg-[#120a26]/92 px-3.5 py-1.5 text-xs font-extrabold text-[#fbcfe8] shadow-[0_0_18px_rgba(244,114,182,0.55)] transition active:scale-95"
                >
                  <Bell size={14} aria-hidden />
                  <span className="truncate">
                    {quem} pediu algo no Mortuário — toque para responder
                  </span>
                </button>
              )}
              {!data.desmaiado && !finalVisualEstado && visitaAguardando && !visitaDialogo && visitaAguardando.sceneId === data.cenarioAtual.id && (
                <div
                  role="status"
                  className="absolute bottom-2 right-2 z-10 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full border border-[#2ee66b]/60 bg-[#120a26]/85 px-3 py-1.5 text-xs font-extrabold text-[#bbf7d0]"
                >
                  <Heart size={14} aria-hidden className={ICONE_TITULO} />
                  <span className="truncate">
                    {visitaAguardando.nome} está esperando para conversar
                  </span>
                </div>
              )}
              {!data.desmaiado && !finalVisualEstado && visitaDialogo && (
                <div
                  role="status"
                  aria-label="Pista guardada"
                  className="absolute bottom-2 left-2 z-10 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-2xl border border-[#2ee66b]/60 bg-[#120a26]/90 py-1.5 pl-3.5 pr-1.5 shadow-[0_0_18px_rgba(46,230,107,0.35)]"
                >
                  <button
                    type="button"
                    onClick={abrirPistaGuardada}
                    aria-label={`Pista guardada sobre ${{ nome: "Nome", idade: "Idade", profissao: "Profissão", ondeMorava: "Onde morava", quemAmava: `Quem ${quem} mais amava em vida`, sonho: "Um sonho que tinha", anoMorte: "Ano em que morreu", morte: "Como morreu", genero: `Quem ${quem} era` }[visitaDialogo.pergunta ?? "nome"]}. Abrir a pista na aba Identidade.`}
                    className="min-w-0 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-[#2ee66b]"
                  >
                    <span className="block text-xs font-bold leading-snug text-[#bbf7d0] underline decoration-[#2ee66b]/60 decoration-dotted underline-offset-2">
                      Pista guardada · {{ nome: "Nome", idade: "Idade", profissao: "Profissão", ondeMorava: "Onde morava", quemAmava: `Quem ${quem} mais amava em vida`, sonho: "Um sonho que tinha", anoMorte: "Ano em que morreu", morte: "Como morreu", genero: `Quem ${quem} era` }[visitaDialogo.pergunta ?? "nome"]} · confira na aba Identidade
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Fechar o aviso da pista guardada"
                    onClick={() => setDialogoFechadoId(visitaDialogo.id)}
                    className="shrink-0 rounded-full p-1 text-[#bbf7d0]/70 hover:text-[#bbf7d0]"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </div>
              )}
              {/* Só durante o sono (inclusive na cama da casinha): pula
                  até ele acordar, com resposta visual imediata ao clique. */}
              {!data.desmaiado && !finalVisualEstado && data.atividade === "dormindo" && (
                <button
                  type="button"
                  disabled={skipSleep.isPending || data.tempoPausado}
                  onClick={() => {
                    unlockAudio();
                    setSonoAviso("");
                    skipSleep.mutate();
                  }}
                  aria-label={`Pular o sono até ${quem} acordar`}
                  aria-live="polite"
                  className="absolute bottom-2 left-2 z-20 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--violet)] px-3.5 py-1.5 text-sm font-extrabold text-white shadow-[0_0_18px_rgba(124,58,237,0.65)] transition active:scale-95 disabled:opacity-70"
                >
                  <MoonStar
                    size={16}
                    aria-hidden
                    className={skipSleep.isPending ? "pulse-soft" : undefined}
                  />
                  {skipSleep.isPending ? "Pulando o sono…" : "Pular o sono?"}
                </button>
              )}
              {sonoAviso && (
                <p
                  role="status"
                  className="absolute bottom-14 left-2 z-20 max-w-[calc(100%-1rem)] rounded-full border border-[#fb7185]/60 bg-[#120a26]/92 px-3 py-1.5 text-xs font-extrabold text-rose-200 shadow"
                >
                  {sonoAviso}
                </p>
              )}
              {/* Agradecimento da despedida, visível na cena enquanto ele
                  transcende e vai para a covinha (no final de verdade, a
                  mesma gratidão também fica registrada no Mortuário). */}
              {finalVisualEstado &&
                finalVisualEstado !== "concluido" && (
                  <p
                    role="status"
                    className="badge-pop absolute left-1/2 top-10 z-20 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-full border border-[#2ee66b]/70 bg-[#120a26]/92 px-3.5 py-1.5 text-center shadow-[0_0_20px_rgba(46,230,107,0.45)]"
                  >
                    <span className="font-pixel text-lg leading-none text-[#bbf7d0]">
                      {feminino ? "Obrigada" : "Obrigado"} por tudo,{" "}
                      {guardiaoNome} 🖤
                    </span>
                  </p>
                )}
              {/* Rever a transcendência: só depois que ele transcendeu
                  de verdade e a Guardiã escolheu continuar observando
                  ("Não, ficar olhando" no popup do resumo, que fecha o
                  popup e deixa a praça estável). Com ele vivo, este
                  botão não existe — nada de testar transcendência. */}
              {!data.aguardandoAdjetivos &&
                (emReverFinal ||
                  (data.finalEstado === "concluido" && finalPopupFechado)) && (
                <button
                  type="button"
                  aria-label={
                    emReverFinal
                      ? "Sair da revisão da transcendência"
                      : `Rever a transcendência ${doQuem}`
                  }
                  onClick={() => {
                    if (emReverFinal) {
                      setReverFinalEm(null);
                      setFinalPopupFechado(true);
                    } else {
                      setFinalPopupFechado(false);
                      setReverFinalEm(Date.now());
                    }
                  }}
                  className="absolute bottom-2 right-2 z-20 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#2ee66b]/60 bg-[#120a26]/88 px-3 py-1 text-xs font-extrabold text-[#bbf7d0] shadow-[0_0_16px_rgba(46,230,107,0.35)] transition hover:brightness-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <Sparkles size={14} aria-hidden />
                  {emReverFinal ? "Sair da revisão" : "Rever transcendência"}
                </button>
              )}
              {emReverFinal && (
                <p
                  role="status"
                  className="absolute bottom-12 right-2 z-20 max-w-[calc(100%-1rem)] rounded-full border border-[var(--border)] bg-[#120a26]/88 px-3 py-1 text-[11px] font-bold leading-tight text-[var(--lilac)]"
                >
                  Revendo a transcendência {doQuem}
                </p>
              )}
              {/* Alças nas bordas, só no PC: puxar muda o tamanho da tela
                  da cena; o mapa inteiro continua cabendo nela, sem zoom.
                  No celular não há alça: a imagem é fixa, na largura
                  máxima que a tela do telefone permite. */}
              <button
                type="button"
                {...sceneResizeHandleProps("right")}
                aria-label={`Puxar a borda direita para mudar o tamanho da tela ${doQuem}`}
                title="Arraste para mudar o tamanho da tela · dois cliques voltam ao padrão"
                className={`absolute right-0 top-1/2 z-30 hidden h-28 lg:flex min-h-0 w-7 -translate-y-1/2 cursor-ew-resize touch-none select-none items-center justify-center rounded-l-full outline-none transition focus-visible:bg-[var(--violet)]/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                  sceneResizing === "right"
                    ? "bg-[var(--violet)]/45"
                    : "bg-transparent hover:bg-[var(--violet)]/30"
                }`}
              >
                <span
                  aria-hidden
                  className="h-14 w-1.5 rounded-full bg-[var(--lilac)]/85 shadow-[0_0_10px_rgba(196,181,253,0.8)]"
                />
              </button>
              <button
                type="button"
                {...sceneResizeHandleProps("bottom")}
                aria-label={`Puxar a borda de baixo para mudar o tamanho da tela ${doQuem}`}
                title="Arraste para mudar o tamanho da tela · dois cliques voltam ao padrão"
                className={`absolute bottom-0 left-1/2 z-30 hidden h-7 lg:flex min-h-0 w-28 -translate-x-1/2 cursor-ns-resize touch-none select-none items-center justify-center rounded-t-full outline-none transition focus-visible:bg-[var(--violet)]/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                  sceneResizing === "bottom"
                    ? "bg-[var(--violet)]/45"
                    : "bg-transparent hover:bg-[var(--violet)]/30"
                }`}
              >
                <span
                  aria-hidden
                  className="h-1.5 w-14 rounded-full bg-[var(--lilac)]/85 shadow-[0_0_10px_rgba(196,181,253,0.8)]"
                />
              </button>
              <button
                type="button"
                {...sceneResizeHandleProps("corner")}
                aria-label={`Puxar o canto para mudar o tamanho da tela ${doQuem}`}
                title="Arraste para mudar o tamanho da tela · dois cliques voltam ao padrão"
                className={`absolute bottom-0 right-0 z-40 hidden h-10 lg:flex min-h-0 w-10 cursor-nwse-resize touch-none select-none items-end justify-end rounded-tl-2xl p-1.5 outline-none transition focus-visible:bg-[var(--violet)]/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
                  sceneResizing === "corner"
                    ? "bg-[var(--violet)]/45"
                    : "bg-transparent hover:bg-[var(--violet)]/30"
                }`}
              >
                <span aria-hidden className="relative block h-4 w-4">
                  <span className="absolute bottom-0 right-0 h-4 w-1.5 rounded-full bg-[var(--lilac)]/90 shadow-[0_0_10px_rgba(196,181,253,0.8)]" />
                  <span className="absolute bottom-0 right-0 h-1.5 w-4 rounded-full bg-[var(--lilac)]/90 shadow-[0_0_10px_rgba(196,181,253,0.8)]" />
                </span>
              </button>
            </div>
            </div>

            <div className="shrink-0 max-lg:order-3 max-lg:mx-2 max-lg:mt-2">
              <div className="flex items-center gap-x-2.5">
                <h1 className="font-pixel shrink-0 text-2xl leading-none text-[var(--text)] lg:text-3xl">
                  {nomeExibido}
                </h1>
                {!data.nome && (
                  <span className="min-w-0 truncate text-xs font-semibold text-[var(--dim)]">
                    Ainda sem nome
                  </span>
                )}
                <span className="relative ml-auto inline-flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-disabled={!reiniciarLiberado}
                    aria-label={
                      reiniciarLiberado ? "Nova alma" : "Nova alma (libera no Dia 6)"
                    }
                    title={reiniciarLiberado ? undefined : "Libera no Dia 6"}
                    onClick={() => {
                      if (emReverFinal) {
                        setReverFinalEm(null);
                        setDicaReiniciar(false);
                        setConfirmandoReiniciar(true);
                        return;
                      }
                      if (!reiniciarLiberado) {
                        setDicaReiniciar(true);
                        return;
                      }
                      setDicaReiniciar(false);
                      setConfirmandoReiniciar(true);
                    }}
                    className={
                      reiniciarLiberado
                        ? `inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--lilac)]/70 bg-[var(--violet)] px-3.5 py-1.5 text-sm font-extrabold text-white shadow-[0_0_16px_rgba(124,58,237,0.55)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]${novaAlmaPiscando ? " nova-alma-piscando" : ""}`
                        : "inline-flex min-h-9 cursor-not-allowed items-center gap-1.5 rounded-full border border-[var(--border)] bg-[#4c348f]/55 px-3.5 py-1.5 text-sm font-extrabold text-[var(--lilac)] opacity-70 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    }
                  >
                    <RotateCcw size={15} aria-hidden />
                    Nova alma
                  </button>
                  {dicaReiniciar && !reiniciarLiberado && (
                    <span
                      role="status"
                      className="absolute right-0 top-full z-20 mt-1.5 w-max max-w-[70vw] rounded-full border border-[var(--border)] bg-[#120a26]/95 px-3 py-1 text-xs font-bold text-[var(--lilac)] shadow-[0_0_14px_rgba(124,58,237,0.5)]"
                    >
                      Libera no Dia 6
                    </span>
                  )}
                </span>
              </div>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-tight text-[var(--lilac)]">
                <span className="min-w-0 truncate">{data.atividadeLabel}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm text-[var(--accent)]">
                  <Heart size={13} aria-hidden /> {data.humor}
                </span>
              </p>
            </div>

            {/* Necessidades com efeito real: barrinha baixa muda o
                comportamento dele, e clicar nela (ou no item na cena
                da casinha) manda ele resolver agora. */}
            <div className="shrink-0 max-lg:order-4 max-lg:mx-2 max-lg:mt-2">
            <ul aria-label="Necessidades" className="grid grid-cols-5 gap-2">
              {NEED_META.map(({ key, label, icon: Icon, color, item, acao }) => {
                const need = data.necessidades[key];
                // Cor da barrinha (Rafa, 23/12/2026): vermelho no
                // crítico, amarelo na média, azul no ok. O ícone
                // mantém a cor própria de cada necessidade.
                const barColor =
                  need.nivel === "limite" || need.nivel === "apertando"
                    ? "#ef4444"
                    : need.nivel === "incomodando"
                      ? "#facc15"
                      : "#38bdf8";
                return (
                  <li key={key} className="min-w-0">
                    <button
                      type="button"
                      disabled={cuidar.isPending || finalVisualEstado != null || data.desmaiado || data.aguardandoAdjetivos}
                      onClick={() => mandarCuidar(key)}
                      aria-label={`${item}: mandar ${quem} ${acao} agora. ${label} em ${need.value}%${need.efeito ? ` — ele está ${need.efeito}` : ""}`}
                      title={`${item} — clique para mandar ${quem} ${acao}${need.efeito ? `. Agora ele está ${need.efeito}` : ""}`}
                      className="block w-full min-w-0 rounded-lg px-0.5 py-0.5 text-left transition hover:bg-[var(--surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] active:scale-[0.97] disabled:opacity-60"
                    >
                      <span className="flex items-center gap-1 text-[13px] font-bold leading-tight sm:text-xs">
                        <Icon
                          size={13}
                          style={{ color }}
                          className="hidden shrink-0 min-[440px]:inline"
                          aria-hidden
                        />
                        <span>{label}</span>
                      </span>
                      <span
                        className="mt-1 block h-3 overflow-hidden rounded-sm border border-[#120a26] bg-[#120a26]"
                        role="progressbar"
                        aria-label={`${label}: ${need.value}%, ${need.status}`}
                        aria-valuenow={need.value}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span
                          className="need-bar block h-full"
                          style={{ width: `${need.value}%`, ["--bar-color" as string]: barColor }}
                        />
                      </span>
                      <span
                        className={`mt-0.5 flex flex-row gap-1 whitespace-nowrap text-[12px] leading-tight min-[560px]:text-[13px] ${
                          need.nivel === "limite" || need.nivel === "apertando"
                            ? "pulse-soft font-extrabold text-rose-300"
                            : need.nivel === "incomodando"
                              ? "font-extrabold text-amber-300"
                              : "font-semibold text-[var(--dim)]"
                        }`}
                      >
                        <span>{need.value}%</span>
                        <span>
                          {need.nivel === "limite"
                            ? "Limite"
                            : need.nivel === "apertando"
                              ? "Urgente"
                              : need.nivel === "incomodando"
                                ? "Atenção"
                                : "Bem"}
                        </span>
                      </span>
                      <span className="block truncate text-[11px] font-bold leading-tight text-[var(--lilac)]">
                        {item}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {(() => {
              if (cuidadoAviso) {
                // Só erro chega aqui agora (sucesso limpa o aviso):
                // aviso de erro em rosa, nunca a linha azul de ação.
                return (
                  <p role="alert" className="mt-1 text-xs font-bold leading-snug text-rose-300">
                    {cuidadoAviso}
                  </p>
                );
              }
              if (data.desmaiado) {
                return (
                  <p role="status" className="mt-1 text-xs font-bold leading-snug text-rose-300">
                    {nomeExibido} desmaiou por falta de cuidados {doGuardiao} e
                    não levanta mais nesta vida. Agora é hora de cuidar de uma
                    nova alma...
                  </p>
                );
              }
              return null;
            })()}
            </div>

            {/* Lugares comanda: selecionar um lugar desbloqueado manda
                ele ir para lá na hora (para tudo, inclusive dormir). */}
            <div className="shrink-0 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1 max-lg:order-5 max-lg:mx-2 max-lg:mt-2 lg:py-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="lugares-descobertos"
                  className="inline-flex shrink-0 items-center gap-1.5 font-pixel text-lg leading-none text-[var(--lilac)]"
                >
                  <MapPin size={16} className={ICONE_TITULO} aria-hidden /> Lugares
                </label>
                <select
                  id="lugares-descobertos"
                  aria-label={`Mandar ${quem} ir para um lugar que já conhece`}
                  title={`Selecionar manda ${quem} ir para lá`}
                  value={
                    finalVisualEstado === "concluido"
                      ? (lugarConsultado || "cemiterio")
                      : finalVisualEstado && finalVisualEstado !== "transcendendo"
                        ? "cemiterio"
                        : (consultedPlace?.id ?? "")
                  }
                  disabled={
                    data.desmaiado ||
                    goToPlace.isPending ||
                    (finalVisualEstado != null && finalVisualEstado !== "concluido")
                  }
                  onChange={(e) => {
                    const sceneId = e.target.value as
                      | "cemiterio"
                      | "casinha"
                      | "caverna"
                      | "capela"
                      | "floresta"
                      | "salao"
                      | "praia"
                      | "rua"
                      | "rio"
                      | "cais"
                      | "cidade";
                    const place = discoveredPlaces.find((p) => p.id === sceneId);
                    if (data.desmaiado) return;
                    if (!place || place.status !== "liberado") return;
                    if (finalVisualEstado === "concluido") {
                      // Ele descansou em paz: selecionar só consulta o
                      // lugar visualmente, sem tirar ele da covinha.
                      setLugarConsultado(sceneId);
                      setLugaresAviso(
                        sceneId === "cemiterio"
                          ? ""
                          : `Consultando ${place.nome} — ${nomeExibido} continua descansando em paz na Praça do Cemitério.`,
                      );
                      return;
                    }
                    if (place.aqui) return;
                    unlockAudio();
                    setIndoPara(sceneId);
                    setLugaresAviso("");
                    goToPlace.mutate(sceneId);
                  }}
                  className="min-h-9 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[#120a26] px-2 text-sm font-bold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                >
                  {discoveredPlaces.map((place) => (
                    <option key={place.id} value={place.id}>
                      {place.nome}
                    </option>
                  ))}
                </select>
              </div>
              {lugaresAviso && (
                <p role="status" className="mt-1 text-xs font-bold leading-snug text-[var(--accent)]">
                  {lugaresAviso}
                </p>
              )}
              {consultedPlace && (
                <p className="mt-1 hidden min-h-7 text-xs font-semibold leading-snug text-[var(--dim)] lg:block">
                  {finalVisualEstado === "concluido"
                    ? `${nomeExibido} descansou em paz na Praça do Cemitério.`
                    : finalVisualEstado
                      ? `${nomeExibido} descobriu tudo e está seguindo para a covinha ${doQuem}.`
                      : goToPlace.isPending
                        ? `${quem} está indo para ${consultedPlace.nome}…`
                        : sceneStatusLabel(consultedPlace.status, consultedPlace.aqui, quem)}
                  {consultedPlace.visitas > 0 && consultedPlace.id !== "cemiterio"
                    ? ` · ${consultedPlace.visitas} visita${consultedPlace.visitas > 1 ? "s" : ""}`
                    : ""}
                  {finalVisualEstado
                    ? ""
                    : ` · Selecionar outro lugar manda ${quem} ir para lá`}
                </p>
              )}
            </div>

            {/* Objetos e mochila FORA da página inicial (Rafa,
                24/12/2026): o painel "Objetos do Fantasminha" (mãos,
                mochila nas costas, armário e a lista de objetos) saiu
                da página inicial e foi para o backlog. Os objetos
                continuam na aba Coleção e no mundinho — só não moram
                mais aqui embaixo da cena. */}
          </section>

          {/* Coluna das abas: mesmo tamanho, rolagem interna */}
          <section
            aria-label={`Pensamentos, mortuário, ${livroLabel} e registros`}
            className="max-lg:contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-col"
          >
            <div
              ref={tablistWrapRef}
              className="max-lg:sticky max-lg:top-[var(--cena-mobile-altura)] max-lg:z-30 max-lg:order-2 max-lg:shrink-0 max-lg:bg-[var(--bg)] max-lg:px-2 max-lg:pb-2 max-lg:pt-2 lg:contents"
            >
            <div
              role="tablist"
              aria-label="Seções do mundinho"
              className="flex shrink-0 flex-wrap justify-center gap-1 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-1.5 pb-1.5 pt-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_4px_14px_rgba(10,4,28,0.35)]"
            >
              {tabs.map(({ id, label, icon: Icon }, index) => {
                // Aba aberta está sendo vista: o contador dela não soma.
                const novas = tab === id ? 0 : data.novidades[id];
                // Pedido dele aguardando resposta: notificação própria
                // no botão do Mortuário, visível no celular (a barra
                // de abas fica fixa no topo) e no web, e persistente
                // até ela responder — não some com a leitura das
                // mensagens, porque o pedido de permissão nem
                // mensagem é, e o de objeto espera o clique dela.
                // No web o selo fica mesmo com o Mortuário aberto
                // (seloPedido): a aba aberta na coluna do lado não
                // garante que ela viu o cartão no fim do chat.
                const pedidoAqui = id === "livro" && seloPedido;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    aria-label={
                      pedidoAqui
                        ? `${label}: ${quem} pediu algo e está aguardando sua resposta`
                        : novas > 0
                          ? `${label}, ${novas} ${novas === 1 ? "atualização nova" : "atualizações novas"}`
                          : label
                    }
                    onClick={() => openTab(id)}
                    className={`relative flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border px-0 py-1 text-center tracking-tight text-[10px] font-semibold leading-[1.05] transition basis-[calc((100%-0.75rem)/4)] grow min-[520px]:text-[11px] min-[1280px]:text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 active:translate-y-px ${
                      tab === id
                        ? "border-white/25 bg-gradient-to-b from-[#9668f5] to-[var(--violet)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-2px_4px_rgba(46,16,101,0.45),0_3px_8px_rgba(10,4,28,0.5)] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_1px_3px_rgba(10,4,28,0.5)]"
                        : "border-white/10 bg-gradient-to-b from-[var(--surface-2)] to-[#2e1c5c] text-[var(--dim)] shadow-[inset_0_1px_0_rgba(255,255,255,0.13),inset_0_-2px_4px_rgba(18,10,38,0.4),0_2px_5px_rgba(10,4,28,0.45)] hover:border-white/20 hover:text-[var(--text)] hover:brightness-110 active:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(10,4,28,0.45)]"
                    }`}
                  >
                    {/* Linha branca dividindo cada item do menu
                        (some no começo de cada fileira). */}
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute -left-[3px] top-1/2 h-[55%] w-px -translate-y-1/2 rounded-full bg-white/35 ${
                        index % 4 === 0 ? "hidden" : ""
                      }`}
                    />
                    <Icon size={13} className={ICONE_TITULO} aria-hidden />
                    <span className="max-w-full text-center [overflow-wrap:normal] [word-break:normal]">
                      {label}
                    </span>
                    {pedidoAqui ? (
                      <span
                        aria-hidden
                        className="badge-pop pulse-soft absolute -right-1 -top-2 z-10 flex h-[22px] items-center justify-center rounded-full bg-[#f472b6] px-1.5 text-[11px] font-extrabold leading-none text-white shadow-[0_0_12px_rgba(244,114,182,0.8)] ring-2 ring-[var(--bg)]"
                      >
                        Pedido!
                      </span>
                    ) : (
                      novas > 0 && (
                        <span
                          aria-hidden
                          className="badge-pop absolute -right-1 -top-1.5 z-10 flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#2ee66b] px-1 text-[13px] font-extrabold leading-none text-[#06351a] shadow-[0_0_10px_rgba(46,230,107,0.65)] ring-2 ring-[var(--bg)]"
                        >
                          {novas > 99 ? "99+" : novas}
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
            </div>

            <div
              ref={contentRef}
              className="mt-2 flex min-h-0 flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] max-lg:relative max-lg:z-0 max-lg:order-6 max-lg:mx-2 max-lg:mb-4 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1"
            >
              {tab === "pensamentos" && (
                <div className="min-h-0 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                  <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                    <Brain size={18} className={ICONE_TITULO} aria-hidden /> Pensamentos{" "}
                    {doNome(data.nome, data.genero)}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                    Os pensamentos {doSeu} ficam todos registrados aqui. Você pode clicar
                    com o botão direito neles para reagir ao pensamento. Suas reações
                    moldam os comportamentos e ações {doSeu}. Apenas uma reação por
                    pensamento!
                  </p>
                  <ol className="mt-3 space-y-0">
                    {thoughtBlocks.map((block, index) => {
                      const faixa = readBoundaries.pensamentos;
                      const isNovo = (id: number) =>
                        faixa != null && id > faixa.antes && id <= faixa.ate;
                      const unread = block.lines.some((line) => isNovo(line.id));
                      const prevBlock = thoughtBlocks[index - 1];
                      const prevUnread = prevBlock
                        ? prevBlock.lines.some((line) => isNovo(line.id))
                        : false;
                      // Divisor acima do bloco novo: imediatamente antes do
                      // primeiro não lido, na ordem de leitura da lista.
                      const showDivider = unread && !prevUnread;
                      const target: ReactionTarget = {
                        targetType: "pensamento",
                        targetKey: block.key,
                        label: `Pensamento do Dia ${block.ghostDay} às ${block.ghostClock}`,
                      };
                      return (
                      <Fragment key={block.key}>
                      {showDivider && (
                        <li key={`${block.key}-divisor`} aria-label="Novos pensamentos abaixo" className="relative flex items-center gap-3 pb-4">
                          <span className="h-0.5 flex-1 rounded bg-[#2ee66b]/70" aria-hidden />
                          <span className="shrink-0 rounded-full bg-[#2ee66b] px-3 py-1 text-xs font-extrabold leading-none text-[#06351a]">
                            Novos pensamentos
                          </span>
                          <span className="h-0.5 flex-1 rounded bg-[#2ee66b]/70" aria-hidden />
                        </li>
                      )}
                      <li className="relative flex gap-3 pb-4 last:pb-0">
                        {index < thoughtBlocks.length - 1 && (
                          <span
                            className="absolute left-[5px] top-4 h-full w-0.5 bg-[var(--border)]"
                            aria-hidden
                          />
                        )}
                        <span
                          className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full border-2 border-[var(--bg)] ${
                            unread ? "bg-[#2ee66b]" : "bg-[#6b6480]"
                          }`}
                          aria-hidden
                        />
                        <div
                          {...reactionHandlers(target)}
                          className={`min-w-0 flex-1 select-none rounded-xl focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                            reactionOf(target) ? "pr-11" : ""
                          } ${
                            unread
                              ? "border border-[var(--violet)] bg-[var(--surface-2)]/70 px-2.5 py-2 shadow-[0_0_14px_rgba(124,58,237,0.35)]"
                              : "px-2.5 py-2 opacity-60 saturate-50"
                          }`}
                        >
                          <p className="font-pixel text-base leading-none text-[var(--accent)]">
                            Dia {block.ghostDay} · {block.ghostClock}
                            {block.spot ? (
                              <span className="text-[var(--lilac)]">
                                {" "}
                                — {sentenceCase(block.spot)}
                              </span>
                            ) : null}
                          </p>
                          {block.lines.map((line) =>
                            line.entryType === "pensamento" ? (
                              <p key={line.id} className="mt-1 text-base leading-normal">
                                💭 “{tidyText(line.text)}”
                              </p>
                            ) : (
                              <p key={line.id} className="mt-1 text-base leading-normal">
                                {tidyText(line.text)}
                              </p>
                            ),
                          )}
                          {block.context && (
                            <p className="mt-1 text-xs font-semibold italic leading-snug text-[var(--dim)]">
                              {tidyText(block.context)}
                            </p>
                          )}
                        </div>
                        {reactionBadge(target)}
                      </li>
                      </Fragment>
                      );
                    })}
                    {thoughtBlocks.length === 0 && (
                      <li className="text-sm text-[var(--dim)]">
                        Nenhum pensamento registrado ainda. {quem} acabou de acordar — já já a
                        cabeça {doQuem} enche de histórias.
                      </li>
                    )}
                  </ol>
                </div>
              )}

              {tab === "livro" && (
                <div className="flex min-h-0 flex-col bg-[#241547] max-lg:shrink-0 max-lg:rounded-[var(--radius)] lg:flex-1">
                  <div className="shrink-0 px-3.5 pt-3.5">
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <BookOpen size={18} className={ICONE_TITULO} aria-hidden /> Mortuário
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                      {pedidoPermissao && !pedidoPermissao.negado
                        ? `${quem} pediu permissão para explorar um lugar novo — e não manda mais nada aqui até você responder Sim ou Não.`
                        : data.pedidoObjetos
                          ? `${quem} fez o pedido desta vida: escolha um dos três objetos do cartão para dar a ${feminino ? "ela" : "ele"}.`
                          : `Aqui ${quem} escreve o que vive. Pedido dele aparece em cartão com botões — nada de responder escrevendo.`}
                    </p>
                  </div>
                  <div ref={bookRef} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                    {data.mensagens.map((m, index) => {
                      const faixa = readBoundaries.mortuario;
                      const isNovo = (id: number) =>
                        faixa != null && id > faixa.antes && id <= faixa.ate;
                      // Esmaecimento das mensagens antigas (Rafa, 24/12/2026):
                      // igual a Pensamentos e Diário, mensagem já lida nas
                      // visitas anteriores fica apagadinha; a nova, não.
                      const antiga = faixa != null && m.id <= faixa.antes;
                      const isFirstUnread =
                        m.sender === "fantasminha" &&
                        isNovo(m.id) &&
                        !data.mensagens
                          .slice(0, index)
                          .some((prev) => prev.sender === "fantasminha" && isNovo(prev.id));
                      return (
                        <Fragment key={m.id}>
                          {isFirstUnread && (
                            <div
                              data-novas-mensagens
                              aria-label="Novas mensagens abaixo"
                              className="flex items-center gap-3 py-1"
                            >
                              <span className="h-0.5 flex-1 rounded bg-[#2ee66b]/70" aria-hidden />
                              <span className="shrink-0 rounded-full bg-[#2ee66b] px-3 py-1 text-xs font-extrabold leading-none text-[#06351a]">
                                Novas mensagens
                              </span>
                              <span className="h-0.5 flex-1 rounded bg-[#2ee66b]/70" aria-hidden />
                            </div>
                          )}
                          {m.sender === "guardia" ? (
                        <div className={`flex flex-col items-end ${antiga ? "opacity-60 saturate-50" : ""}`}>
                          <div className="max-w-[88%] whitespace-pre-line rounded-2xl rounded-br-sm border border-white/25 bg-gradient-to-b from-[#9668f5] to-[var(--violet)] px-3.5 py-2.5 text-base leading-normal text-white shadow-[0_0_14px_rgba(124,58,237,0.4)]">
                            {m.text}
                          </div>
                          <span className="mt-1 font-pixel text-base leading-none text-[var(--accent)]">
                            {guardiaoNome} · Dia {m.ghostDay} · {m.ghostClock}
                          </span>
                        </div>
                      ) : (
                        <div className={`flex flex-col items-start ${antiga ? "opacity-60 saturate-50" : ""}`}>
                          <div
                            {...reactionHandlers({
                              targetType: "mortuario",
                              targetKey: String(m.id),
                              label: `Mensagem ${doQuem} no Mortuário`,
                              // Pedido de permissão só tem joinha:
                              // 👍 sim, 👎 não (Rafa, 24/12/2026).
                              emojis:
                                m.kind === "permissao"
                                  ? (["👍", "👎"] as ReactionEmoji[])
                                  : undefined,
                            })}
                            className="relative max-w-[88%] rounded-2xl rounded-bl-sm border border-[var(--violet)]/50 bg-[#ede9fe] px-3.5 py-2.5 text-base leading-normal text-[#2e1065] shadow-[0_0_14px_rgba(124,58,237,0.3)]"
                          >
                            {reactionBadge({
                              targetType: "mortuario",
                              targetKey: String(m.id),
                              label: `Mensagem ${doQuem} no Mortuário`,
                              emojis:
                                m.kind === "permissao"
                                  ? (["👍", "👎"] as ReactionEmoji[])
                                  : undefined,
                            })}
                            {(m.kind === "pedido" || m.kind === "permissao") && (
                              <span className="mb-1 inline-block rounded-full bg-[#f472b6] px-2 py-0.5 text-[13px] font-extrabold uppercase tracking-wide text-white">
                                {m.kind === "permissao" ? "Pedido de permissão" : `Pedido ${doQuem}`}
                              </span>
                            )}
                            <p className="whitespace-pre-line">{tidyRecordText(m.text)}</p>
                          </div>
                          <span className="mt-1 font-pixel text-base leading-none text-[var(--accent)]">
                            {nomeExibido} · Dia {m.ghostDay} · {m.ghostClock}
                          </span>
                        </div>
                          )}
                        </Fragment>
                      );
                    })}
                    {/* Cartões de pedido e aviso no FIM do fluxo (Rafa,
                        24/12/2026): o Mortuário é um chat cronológico — o
                        mais novo fica embaixo. No topo, um pedido novo
                        parecia notificação antiga. */}
                    {pedidoPermissao && (
                      <div className="rounded-[var(--radius)] border-2 border-[var(--accent-2)] bg-[var(--surface)] p-3.5">
                        <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                          <Lock size={18} className={ICONE_TITULO} aria-hidden /> {quem} pediu permissão
                        </h2>
                        <p className="mt-2 text-base leading-relaxed">
                          {tidyRecordText(pedidoPermissao.texto)}
                        </p>
                        {pedidoPermissao.negado ? (
                          <p className="mt-2 text-base leading-relaxed">
                            Você respondeu <strong>não</strong> por enquanto:{" "}
                            {quem} não entra em{" "}
                            <strong>{pedidoPermissao.sceneNome}</strong>. Se
                            mudar de ideia, o sim fica aqui esperando — é só
                            tocar nele.
                          </p>
                        ) : (
                          <p className="mt-2 text-base leading-relaxed">
                            {quem} quer explorar{" "}
                            <strong>{pedidoPermissao.sceneNome}</strong> — e não
                            entra sem o seu sim. Enquanto espera,{" "}
                            {quem} não manda mais nada aqui.
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={decide.isPending}
                            onClick={() => {
                              unlockAudio();
                              decide.mutate({
                                sceneId: pedidoPermissao.sceneId as "caverna" | "capela" | "floresta" | "salao" | "praia" | "rua" | "rio" | "cais" | "cidade",
                                allow: true,
                              });
                            }}
                            aria-label={`Sim: permitir que ${quem} explore ${pedidoPermissao.sceneNome}`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 font-extrabold text-[var(--on-accent)] transition disabled:opacity-50"
                          >
                            <span aria-hidden className="text-xl leading-none">👍</span> Sim
                          </button>
                          {!pedidoPermissao.negado && (
                            <button
                              type="button"
                              disabled={decide.isPending}
                              onClick={() => {
                                unlockAudio();
                                decide.mutate({
                                  sceneId: pedidoPermissao.sceneId as "caverna" | "capela" | "floresta" | "salao" | "praia" | "rua" | "rio" | "cais" | "cidade",
                                  allow: false,
                                });
                              }}
                              aria-label={`Não: não permitir por enquanto que ${quem} explore ${pedidoPermissao.sceneNome}`}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] px-5 font-bold text-[var(--text)] transition disabled:opacity-50"
                            >
                              <span aria-hidden className="text-xl leading-none">👎</span> Não
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {data.pedidoObjetos && (
                      <div className="rounded-[var(--radius)] border-2 border-[var(--violet)] bg-[var(--surface)] p-3.5">
                        <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                          <Package size={18} className={ICONE_TITULO} aria-hidden /> O pedido {doQuem}
                        </h2>
                        <p className="mt-2 text-base leading-relaxed">
                          {quem} pediu uma coisa nesta vida. O mundinho
                          sorteou três objetos que {quem} ainda não tem —
                          toque em um para dar a {feminino ? "ela" : "ele"},
                          ou não conceda nada desta vez:
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {data.pedidoObjetos.map((opcao) => (
                            <button
                              key={opcao.kind}
                              type="button"
                              disabled={concederObjeto.isPending || negarObjeto.isPending}
                              onClick={() => {
                                unlockAudio();
                                concederObjeto.mutate(opcao.kind);
                              }}
                              aria-label={`Dar ${opcao.label} para ${quem}`}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 font-extrabold text-[var(--on-accent)] transition disabled:opacity-50"
                            >
                              <Package size={16} aria-hidden /> {opcao.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={concederObjeto.isPending || negarObjeto.isPending}
                            onClick={() => {
                              unlockAudio();
                              negarObjeto.mutate();
                            }}
                            aria-label={`Não conceder nada para ${quem} neste pedido`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 font-bold text-[var(--text)] transition disabled:opacity-50"
                          >
                            <PackageX size={16} aria-hidden /> Não conceder nada
                          </button>
                        </div>
                      </div>
                    )}
                    {aviso && (
                      <p role="status" className="text-sm font-semibold text-[var(--accent)]">
                        {aviso}
                      </p>
                    )}
                  </div>
                  {/* Sem chat escrito para pedido (Rafa, 23/12/2026):
                      permissão se responde no cartão, com joinha pra
                      cima (sim) ou pra baixo (não), e o pedido de
                      objeto, clicando em 1 dos 3 objetos sorteados —
                      ou em "Não conceder nada" (Rafa, 26/12/2026),
                      que encerra o pedido sem dar objeto nenhum.
                      O Mortuário é o livro onde ele escreve — a Guardiã
                      não escreve mais nele. */}
                  <p className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--dim)]">
                    {data.desmaiado
                      ? `${nomeExibido} desmaiou e não responde mais nesta vida.`
                      : `Aqui o fantasminha se comunica com você, ${guardiaoNome}!`}
                  </p>
                </div>
              )}

              {tab === "livroFantasma" && (
                <div className="min-h-0 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                  <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                    <BookMarked size={18} className={ICONE_TITULO} aria-hidden /> {livroLabel}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                    Aqui você checa as histórias que {oSeu} escreve no dia a dia. No
                    pós-vida, todos registram em texto aquilo que pensam, idealizam, ou
                    que já viveram e nem sabem. Fique de olho para aprender mais sobre a
                    vida {doSeu}!
                  </p>
                  {data.historias.length === 0 ? (
                    <div className="mt-6 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface-2)] p-4 text-center">
                      <div className="floaty text-4xl" aria-hidden>
                        👻
                      </div>
                      <p className="mt-2 font-pixel text-xl leading-tight text-[var(--lilac)]">
                        Nenhuma história escrita ainda
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                        A cabeça {doQuem} já está cheia de histórias piscando igual vaga-lume —
                        personagens e mundos inventados por {quem}, esperando a vez de serem
                        escritos. Quando uma não sair da cabeça {doQuem}, ela aparece aqui.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {data.historias.map((historia) => {
                        const target: ReactionTarget = {
                          targetType: "historia",
                          targetKey: String(historia.id),
                          label: `História “${historia.title}”`,
                        };
                        return (
                        <article
                          key={historia.id}
                          {...reactionHandlers(target)}
                          className="relative select-none rounded-xl border border-[var(--violet)]/60 bg-[var(--surface-2)]/70 p-4 shadow-[0_0_14px_rgba(124,58,237,0.25)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                        >
                          {reactionBadge(target)}
                          <div className={`flex flex-wrap items-center gap-2 ${reactionOf(target) ? "pr-11" : ""}`}>
                            <span
                              className={
                                historia.kind === "memoria"
                                  ? "rounded-full bg-[#2ee66b] px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-[#06351a] shadow-[0_0_10px_rgba(46,230,107,0.45)]"
                                  : "rounded-full bg-[var(--violet)] px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-white"
                              }
                            >
                              {historia.kind === "memoria"
                                ? "Fragmento de Memória"
                                : historia.kind === "continuacao"
                                  ? "Continuação"
                                  : historia.kind === "rascunho"
                                    ? "Rascunho de história"
                                    : "História"}
                            </span>
                            <span className="font-pixel text-base leading-none text-[var(--accent)]">
                              {(() => {
                                const carimbo = carimboLivro(historia, clock);
                                return `Dia ${carimbo.dia} · ${carimbo.hora}`;
                              })()}
                            </span>
                          </div>
                          <h3 className="mt-2 flex items-center gap-2 font-pixel text-2xl leading-tight text-[var(--text)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-4">
                            <BookMarked size={20} className={ICONE_TITULO} aria-hidden />
                            <span className="min-w-0">{reduzirDiminutivos(historia.title)}</span>
                          </h3>
                          <div className="mt-2 space-y-2.5 text-base leading-relaxed">
                            {reduzirDiminutivos(historia.body).split("\n\n").map((paragraph, i) => (
                              <p key={i}>{paragraph}</p>
                            ))}
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === "diario" && (
                <div className="min-h-0 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                  <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                    <ScrollText size={18} className={ICONE_TITULO} aria-hidden /> Diário do cemitério
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--dim)]">
                    As decisões que {data.nome ?? "Fantasminha"} toma{" "}
                    {feminino ? "sozinha" : "sozinho"} para sobreviver — e viver.
                  </p>
                  <ul className="mt-3 space-y-2.5">
                    {diarioEventos.map((e, index) => {
                      const faixa = readBoundaries.diario;
                      const unread = faixa != null && e.id > faixa.antes && e.id <= faixa.ate;
                      const prevEvent = diarioEventos[index - 1];
                      const prevUnread =
                        prevEvent != null &&
                        faixa != null &&
                        prevEvent.id > faixa.antes &&
                        prevEvent.id <= faixa.ate;
                      const showDivider = unread && !prevUnread;
                      return (
                        <Fragment key={e.id}>
                          {showDivider && (
                            <li
                              aria-label="Novo abaixo"
                              className="flex items-center gap-3 py-1"
                            >
                              <span className="h-0.5 flex-1 rounded bg-[#2ee66b]/70" aria-hidden />
                              <span className="shrink-0 rounded-full bg-[#2ee66b] px-3 py-1 text-xs font-extrabold leading-none text-[#06351a]">
                                Novo
                              </span>
                              <span className="h-0.5 flex-1 rounded bg-[#2ee66b]/70" aria-hidden />
                            </li>
                          )}
                          {/* Bloco único alinhado à esquerda: carimbo em
                              fonte pixel e texto corrido na mesma linha,
                              sem indentação de continuação. */}
                          <li
                            className={`rounded-xl px-2.5 py-2 text-base leading-normal ${
                              unread
                                ? "border border-[var(--violet)] bg-[var(--surface-2)]/70 shadow-[0_0_14px_rgba(124,58,237,0.35)]"
                                : "opacity-60 saturate-50"
                            }`}
                          >
                            <span
                              className={`font-pixel text-base ${
                                unread ? "text-[var(--accent)]" : "text-[#9a93ad]"
                              }`}
                            >
                              D{e.ghostDay} {e.ghostClock}
                            </span>{" "}
                            {tidyText(e.text)}
                          </li>
                        </Fragment>
                      );
                    })}
                    {diarioEventos.length === 0 && (
                      <li className="text-sm text-[var(--dim)]">
                        Nada por aqui ainda. {quem} acabou de acordar.
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {tab === "familiares" && (
                <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Heart size={18} className={ICONE_TITULO} aria-hidden /> Familiares
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                      Os familiares são parte da história{" "}
                      {data.nome ? `de ${data.nome}` : "do seu Fantasminha"}. Eles contam
                      histórias, relembram o passado, e podem ajudar {nomeExibido} a
                      descobrir mais sobre {quem}.
                    </p>
                  </div>
                  {progressao.npcs.length === 0 ? (
                    <p className="text-sm leading-relaxed text-[var(--dim)]">
                      Nenhum familiar descoberto ainda. Quando o primeiro aparecer no cemitério
                      e {quem} for falar com o familiar, o familiar ganha uma página aqui.
                    </p>
                  ) : (
                    <>
                      <div
                        role="tablist"
                        aria-label="Familiares descobertos"
                        className="flex flex-wrap gap-1.5"
                      >
                        {progressao.npcs.map((npc) => {
                          const selecionado =
                            (progressao.npcs.find((n) => n.key === familiarSelecionado) ??
                              progressao.npcs[0])?.key === npc.key;
                          return (
                            <button
                              key={npc.id}
                              type="button"
                              role="tab"
                              aria-selected={selecionado}
                              aria-label={`${npc.nome}${npc.status === "aguardando" ? ", aguardando conversa hoje" : ", morando no cenário"}`}
                              onClick={() => setFamiliarSelecionado(npc.key)}
                              className={`relative inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-extrabold transition ${
                                selecionado
                                  ? "border border-white/25 bg-gradient-to-b from-[#9668f5] to-[var(--violet)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_3px_8px_rgba(10,4,28,0.5)]"
                                  : "border border-white/10 bg-gradient-to-b from-[var(--surface-2)] to-[#2e1c5c] text-[var(--dim)] shadow-[inset_0_1px_0_rgba(255,255,255,0.13),0_2px_5px_rgba(10,4,28,0.45)] hover:text-[var(--text)] hover:brightness-110"
                              }`}
                            >
                              {npc.nome}
                              {npc.status === "aguardando" && (
                                <span
                                  aria-hidden
                                  className="h-2 w-2 rounded-full bg-[#2ee66b] shadow-[0_0_8px_rgba(46,230,107,0.8)]"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {(() => {
                        const npc =
                          progressao.npcs.find((n) => n.key === familiarSelecionado) ??
                          progressao.npcs[0];
                        if (!npc) return null;
                        return (
                          <div>
                            <h3 className="inline-flex items-center gap-2 font-pixel text-2xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-4 underline-offset-4">
                              <Heart size={20} className={ICONE_TITULO} aria-hidden /> {npc.nome}
                            </h3>
                            <p className="mt-3 rounded-xl border border-[var(--violet)]/60 bg-[var(--surface-2)]/70 px-3 py-2.5 text-base leading-relaxed shadow-[0_0_14px_rgba(124,58,237,0.22)]">
                              <Heart size={15} className={`${ICONE_TITULO} mr-1 inline-block -translate-y-0.5`} aria-hidden />
                              <strong className="font-extrabold text-[var(--dim)]">Sobre:</strong>{" "}
                              {npc.sobre}
                            </p>
                            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                              <MapPin size={14} className={ICONE_TITULO} aria-hidden />
                              {sentenceCase(reduzirDiminutivos(npc.spot))} · {npc.sceneNome}
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                              {npc.status === "aguardando" ? (
                                <>
                                  <span
                                    aria-hidden
                                    className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#2ee66b] align-middle shadow-[0_0_8px_rgba(46,230,107,0.8)]"
                                  />
                                  <strong className="font-extrabold text-[#bbf7d0]">
                                    Aguardando conversa hoje
                                  </strong>
                                </>
                              ) : (
                                <>
                                  {npc.encontros.length}{" "}
                                  {npc.encontros.length === 1 ? "encontro" : "encontros"}
                                </>
                              )}
                            </p>
                            <h4 className="mt-4 inline-flex items-center gap-2 font-pixel text-lg leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                              <Lightbulb size={16} className={ICONE_TITULO} aria-hidden /> Encontros e dicas
                            </h4>
                            {npc.encontros.length === 0 && npc.dialogo.length > 0 ? (
                              <div className="mt-3 rounded-xl border border-[var(--violet)]/60 bg-[var(--surface-2)]/70 px-3 py-2.5 shadow-[0_0_14px_rgba(124,58,237,0.22)]">
                                <p className="font-pixel text-base leading-none text-[var(--accent)]">
                                  Primeira conversa
                                  {npc.ghostDay != null
                                    ? ` · Dia ${npc.ghostDay}${npc.ghostClock ? ` · ${npc.ghostClock}` : ""}`
                                    : ""}
                                </p>
                                <div className="mt-2 space-y-1.5">
                                  {npc.dialogo.map((linha, i) => (
                                    <p key={i} className="text-sm leading-snug">
                                      <strong>{linha.quem}:</strong>{" "}
                                      <span className="text-[var(--dim)]">
                                        “{textoComDicaVerde(linha.texto, [npc.pista])}”
                                      </span>
                                    </p>
                                  ))}
                                </div>
                              </div>
                            ) : npc.encontros.length === 0 ? (
                              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                                Ainda não conversaram. {quem} vai até lá quando entrar
                                em {npc.sceneNome} — falar com o familiar é a prioridade
                                do dia.
                              </p>
                            ) : (
                              <ol className="mt-3 space-y-3" aria-label={`Encontros com ${npc.nome}`}>
                                {[...npc.encontros].reverse().map((encontro) => {
                                  // Encontro com o Feiticeiro não tem dica:
                                  // ele odeia o Fantasminha, ameaça ele
                                  // gratuitamente e nunca ajuda — a vaga
                                  // do dia se perde (Rafa, 23/12/2026).
                                  // Contou onde um objeto está, teve
                                  // dica — nunca "Sem dica", e sem linha
                                  // nenhuma marcando isso (Rafa,
                                  // 23/12/2026): a fala verde já conta.
                                  const dicaItem = encontro.dicaObjeto != null;
                                  const semDica = encontro.pista == null && !dicaItem;
                                  // A dica destacada entra na ordem da conversa:
                                  // logo depois da fala em que o familiar a solta.
                                  const indiceDica = (() => {
                                    if (semDica) return encontro.dialogo.length - 1;
                                    const textoDica = encontro.pista ?? encontro.dicaObjeto;
                                    const comPista = textoDica
                                      ? encontro.dialogo.findIndex((linha) =>
                                          linha.texto.includes(textoDica),
                                        )
                                      : -1;
                                    if (comPista >= 0) return comPista;
                                    const doFamiliar = encontro.dialogo.findIndex(
                                      (linha) => linha.quem === npc.nome,
                                    );
                                    return doFamiliar >= 0
                                      ? doFamiliar
                                      : encontro.dialogo.length - 1;
                                  })();
                                  return (
                                  <li
                                    key={encontro.id}
                                    className="rounded-xl border border-[var(--violet)]/60 bg-[var(--surface-2)]/70 px-3 py-2.5 shadow-[0_0_14px_rgba(124,58,237,0.22)]"
                                  >
                                    <p className="font-pixel text-base leading-none text-[var(--accent)]">
                                      Dia {encontro.ghostDay} · {encontro.ghostClock}
                                    </p>
                                    <div className="mt-2 space-y-1.5">
                                      {encontro.dialogo.map((linha, i) => (
                                        <div key={i} className="space-y-1.5">
                                          <p className="text-sm leading-snug">
                                            <strong>{linha.quem}:</strong>{" "}
                                            <span className="text-[var(--dim)]">
                                              “{textoComDicaVerde(linha.texto, [
                                                encontro.pista,
                                                encontro.dicaObjeto,
                                              ])}”
                                            </span>
                                          </p>
                                          {i === indiceDica && semDica && (
                                            <p className="text-sm leading-relaxed">
                                              <strong className="text-[#fda4af]">Sem dica</strong>{" "}
                                              <span className="text-[var(--dim)]">
                                                {npc.key === "galo" || npc.key === "galinha"
                                                  ? "· só pó pó, assustado."
                                                  : npc.key === "sapo"
                                                    ? "· só coaxo."
                                                    : npc.key === "feiticeiro"
                                                      ? "· só ameaça. Ele nunca dá dica."
                                                      : "· só conversa hoje."}
                                              </span>
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </li>
                                  );
                                })}
                              </ol>
                            )}
                            {npc.encontros.length > 0 && (
                              <p className="mt-3 text-sm italic leading-snug text-[var(--dim)]">
                                {reduzirDiminutivos(npc.descansoTexto)}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}

              {tab === "objetos" && (
                <div className="min-h-0 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex lg:flex-1 lg:flex-col lg:overflow-hidden">
                  <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                    <Package size={18} className={ICONE_TITULO} aria-hidden /> Coleção{" "}
                    {doNome(data.nome, data.genero)}
                  </h2>
                  {/* Topo da aba (descrição, contador e cartão do objeto):
                      no PC ele encolhe e rola por dentro se a tela for
                      baixa, para a grade abaixo nunca ser cortada —
                      sempre pelo menos 3 linhas de itens visíveis
                      antes da rolagem da grade (Rafa, 23/12/2026). */}
                  <div className="lg:min-h-0 lg:shrink lg:overflow-y-auto lg:overscroll-contain">
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                    Objetos da vida — ou quase isso — {doNome(data.nome, data.genero)}.
                    Alguns podem ter relação com quem {quem} foi na terra.
                  </p>
                  <p className="mt-1.5 text-sm leading-snug text-[var(--dim)]">
                    <strong className="text-[var(--accent)]">
                      {progressao.colecao.objetosEncontrados}/
                      {progressao.colecao.objetosTotal} objetos encontrados
                    </strong>
                    . Passe o mouse num objeto para ver a descrição dele na caixa de cima;
                    tocando num objeto, a descrição fica fixada lá em cima. Os
                    que {quem} ainda não descobriu são só sombra.
                  </p>
                  <p className="mt-1 text-xs font-semibold leading-snug text-[var(--dim)]">
                    {inventorySummary(data)}
                  </p>
                  {/* Descrição do objeto sob o mouse/toque: cartão fixo no topo
                      da aba, para aparecer na hora sem cobrir a grade. */}
                  {/* Altura FIXA com rolagem interna: a descrição não pode
                      crescer no hover e empurrar a grade — era isso que
                      fazia os objetos tremerem e a descrição sobrepor a
                      grade (Rafa, 23/12/2026). */}
                  <div
                    id="colecao-descricao"
                    aria-live="polite"
                    className="mt-3 h-32 shrink-0 overflow-y-auto overscroll-contain rounded-xl border border-[var(--violet)]/60 bg-[#241447] px-3 py-2.5 shadow-[0_0_14px_rgba(124,58,237,0.25)]"
                  >
                    {objetoEmFoco?.descoberto ? (
                      <>
                        <p className="font-pixel text-lg leading-tight text-[var(--lilac)]">
                          {objetoEmFoco.label}
                          {objetoEmFoco.ghostDay != null && (
                            <span className="text-sm text-[var(--dim)]">
                              {" "}
                              · encontrado no Dia {objetoEmFoco.ghostDay}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">
                          {reduzirDiminutivos(objetoEmFoco.descricao ?? "")}
                        </p>
                        {objetoEmFoco.funcao && (
                          <p className="mt-1 text-sm font-bold text-[var(--accent)]">
                            Função nesta vida: {objetoEmFoco.funcao}
                          </p>
                        )}
                        {objetoEmFoco.localizacao && (
                          <p className="mt-1 text-xs font-semibold leading-snug text-[var(--dim)]">
                            Agora: {reduzirDiminutivos(objetoEmFoco.localizacao)}
                          </p>
                        )}
                      </>
                    ) : objetoEmFoco ? (
                      <>
                        <p className="font-pixel text-lg leading-tight text-[var(--lilac)]">
                          ??? · só uma sombra
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                          {quem} ainda não descobriu esse objeto. Quando achar, a
                          sombra ganha cor, nome e história aqui.
                        </p>
                      </>
                    ) : (
                      <p className="text-sm leading-relaxed text-[var(--dim)]">
                        Nenhum objeto descoberto ainda. Explorando os lugares,{" "}
                        {quem} vai achando tesouros — e cada sombra aqui ganha
                        cor.
                      </p>
                    )}
                  </div>
                  </div>
                  {/* Pelo menos 3 linhas de objetos sempre visíveis
                      antes da rolagem; o resto rola dentro da grade
                      (Rafa, 23/12/2026). Item de 6,75rem + respiro de
                      0,5rem: 3 linhas = 21,25rem, e a caixa da grade
                      guarda 21,5rem no mínimo, sem encolher nunca. */}
                  <div className="mt-3 h-[21.5rem] min-h-[21.5rem] shrink-0 overflow-y-auto overscroll-contain lg:h-auto lg:flex-1">
                  <ul
                    aria-label={`Objetos ${doQuem}, descobertos e sombras`}
                    className="grid grid-cols-3 gap-2 min-[480px]:grid-cols-4"
                  >
                    {data.catalogoObjetos.map((objeto) => {
                      const emFoco = objetoEmFoco?.kind === objeto.kind;
                      // Item novo (Rafa, 25/12/2026): fundo verde até
                      // a Guardiã visualizar — clicar marca visto e
                      // o fundo volta ao roxo normal.
                      const novoNaoVisto =
                        objeto.descoberto &&
                        !!colecaoNovos?.has(objeto.kind) &&
                        !colecaoVistos.has(objeto.kind);
                      return (
                        <li key={objeto.kind} className="min-w-0">
                          <button
                            type="button"
                            aria-pressed={emFoco}
                            aria-label={
                              objeto.descoberto
                                ? `${objeto.label}, objeto descoberto${novoNaoVisto ? " novo" : ""}. Ver descrição`
                                : "Objeto ainda não descoberto, só uma sombra"
                            }
                            onMouseEnter={() => setObjetoSelecionado(objeto.kind)}
                            onFocus={() => setObjetoSelecionado(objeto.kind)}
                            onClick={() => {
                              setObjetoSelecionado(objeto.kind);
                              // Visualizou o item: o fundo verde de
                              // item novo sai nesta visita.
                              setColecaoVistos((prev) =>
                                prev.has(objeto.kind)
                                  ? prev
                                  : new Set(prev).add(objeto.kind),
                              );
                              // Sem box no meio da grade (Rafa,
                              // 26/12/2026): a descrição fica fixada
                              // no cartão de cima e a tela rola até
                              // ele para a Guardiã ler.
                              requestAnimationFrame(() => {
                                const cartao =
                                  document.getElementById("colecao-descricao");
                                if (!cartao) return;
                                const main = mainRef.current;
                                if (
                                  main &&
                                  !window.matchMedia("(min-width: 1024px)").matches
                                ) {
                                  main.scrollTo({
                                    top: Math.max(
                                      0,
                                      main.scrollTop +
                                        cartao.getBoundingClientRect().top -
                                        main.getBoundingClientRect().top -
                                        medirCabecalhoFixo() -
                                        8,
                                    ),
                                    behavior: "smooth",
                                  });
                                } else {
                                  cartao.scrollIntoView({
                                    behavior: "smooth",
                                    block: "start",
                                  });
                                }
                              });
                            }}
                            className={`flex h-[6.75rem] w-full flex-col items-center rounded-xl border px-1.5 pb-1.5 pt-1 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                              novoNaoVisto
                                ? "border-[#2ee66b]/70 bg-[#2ee66b]/15 shadow-[0_0_14px_rgba(46,230,107,0.35)] hover:border-[#2ee66b]"
                                : emFoco
                                  ? "border-[var(--accent)] bg-[var(--surface-2)] shadow-[0_0_14px_rgba(94,234,212,0.35)]"
                                  : "border-[var(--violet)]/50 bg-[var(--surface-2)]/70 shadow-[0_0_12px_rgba(124,58,237,0.18)] hover:border-[var(--lilac)]"
                            }`}
                          >
                            <span
                              aria-hidden
                              className="flex items-center justify-center rounded-full bg-[radial-gradient(circle,rgba(196,181,253,0.22),transparent_70%)] [&>canvas]:h-11 [&>canvas]:w-11"
                            >
                              <ObjectSprite
                                kind={objeto.kind}
                                descoberto={objeto.descoberto}
                              />
                            </span>
                            <span
                              className={`mt-0.5 block min-h-7 text-xs font-bold leading-tight ${
                                objeto.descoberto
                                  ? "text-[var(--text)]"
                                  : "text-[var(--dim)]"
                              }`}
                            >
                              {objeto.descoberto ? objeto.label : "???"}
                            </span>
                            <span className="block text-[11px] font-semibold leading-tight text-[var(--dim)]">
                              {objeto.descoberto
                                ? objeto.ghostDay != null
                                  ? `Dia ${objeto.ghostDay}`
                                  : "Descoberto"
                                : "Ainda não descoberto"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  </div>
                </div>
              )}

              {tab === "identidade" && (
                <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                  <div>
                    {/* Sem capítulos (Rafa, 24/12/2026): a vida dele é
                        linear, ele só vive — a Identidade abre direto
                        na barra "Se conhecendo". */}
                    <h2 className="font-pixel flex items-center gap-2 text-2xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-4 underline-offset-4">
                      <Sparkles size={20} className={ICONE_TITULO} aria-hidden />
                      <span className="min-w-0">Identidade</span>
                    </h2>
                    <div className="mt-3">
                      <div className="flex items-baseline justify-between gap-2 text-sm font-bold">
                        <span className="inline-flex items-center gap-1.5">
                        <Sprout size={14} className={ICONE_TITULO} aria-hidden /> Se conhecendo
                      </span>
                        <span className="text-[var(--dim)]">
                          {progressao.seConhecendo.toLocaleString("pt-BR", {
                            maximumFractionDigits: 1,
                          })}
                          %
                        </span>
                      </div>
                      <div
                        className="mt-1 h-3.5 overflow-hidden rounded-sm border border-[#120a26] bg-[#120a26]"
                        role="progressbar"
                        aria-label={`Se conhecendo: ${progressao.seConhecendo.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
                        aria-valuenow={progressao.seConhecendo}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="need-bar h-full"
                          style={{
                            width: `${progressao.seConhecendo}%`,
                            ["--bar-color" as string]: "#2ee66b",
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                        Enche com o que {quem} descobre{" "}
                        {feminino ? "sozinha" : "sozinho"} <em>“vivendo”</em>.
                      </p>
                    </div>
                  </div>
                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Ghost size={18} className={ICONE_TITULO} aria-hidden /> Quem {quem} é (até agora)
                    </h2>
                    {/* Bloco único alinhado à esquerda, igual ao "Sobre" dos
                        Familiares: rótulo em destaque e conteúdo na mesma
                        linha corrida, sem indentação de continuação. */}
                    <div className="mt-3 space-y-2">
                      <p className="text-base leading-relaxed">
                        <strong className="font-extrabold text-[var(--dim)]">Nome:</strong>{" "}
                        <span className={nomeMarcado ? marcaTexto : undefined}>
                          {nomeMarcado && <span className="sr-only">Novo: </span>}
                          {data.nome ??
                            `Ainda não sabe — e vai descobrir ${feminino ? "sozinha" : "sozinho"}, testando e vivendo`}
                        </span>
                      </p>
                      <p className="text-base leading-relaxed">
                        <strong className="font-extrabold text-[var(--dim)]">
                          Personalidade:
                        </strong>{" "}
                        <span>
                          {data.adjetivos.length === 3 ? (
                            <>
                              <strong>
                                {data.adjetivos[0]}, {data.adjetivos[1]} e {data.adjetivos[2]}
                              </strong>{" "}
                              — são os 3 adjetivos que definem quem {quem} é
                              nesta vida, sem base fixa por baixo deles; e a
                              personalidade evolui vivendo
                            </>
                          ) : (
                            "Definida pelos 3 adjetivos escolhidos no começo da vida"
                          )}
                        </span>
                      </p>
                      <p className="text-base leading-relaxed">
                        <strong className="font-extrabold text-[var(--dim)]">Dias de pós vida:</strong>{" "}
                        <span>Dia {clock.dia}</span>
                      </p>
                    </div>

                    <h3 className="mt-4 inline-flex items-center gap-2 font-pixel text-lg leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <History size={16} className={ICONE_TITULO} aria-hidden /> Quem {quem} era (quando viveu)
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                      Um resumo de quem {oFantasminha(data.nome, data.genero)} era quando
                      viveu. Aqui ficam os dados bases. A missão{" "}
                      {doFantasminha(data.nome, data.genero)} é encontrar todos esses dados
                      e se reconhecer.
                    </p>
                    <ul className="mt-2.5 space-y-2" aria-label={`Quem ${quem} era quando viveu`}>
                      {quemEleEraComCor.map((pergunta) => {
                        const expandido =
                          pergunta.resolvida && !!camposExpandidos[pergunta.key];
                        // Cor favorita e animal favorito ele descobre
                        // sozinho (Rafa, 24/12/2026): sem confirmador.
                        const descobriuSozinho =
                          pergunta.key === "corFavorita" ||
                          pergunta.key === "animalFavorito";
                        const cabecalho = (
                          <>
                            <span
                              aria-hidden
                              className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                                pergunta.resolvida
                                  ? "bg-[#2ee66b] shadow-[0_0_8px_rgba(46,230,107,0.9)]"
                                  : "bg-[var(--lilac)] pulse-soft"
                              }`}
                            />
                            <span className="min-w-0 flex-1 text-left text-sm leading-relaxed">
                              <strong>{pergunta.rotulo}:</strong>{" "}
                              <span
                                className={
                                  pergunta.resolvida
                                    ? "font-semibold text-[#bbf7d0]"
                                    : "text-[var(--dim)]"
                                }
                              >
                                {pergunta.estado}
                              </span>
                            </span>
                            {pergunta.resolvida && (
                              <ChevronRight
                                size={18}
                                aria-hidden
                                className={`mt-0.5 shrink-0 text-[#2ee66b] transition-transform ${
                                  expandido ? "rotate-90" : ""
                                }`}
                              />
                            )}
                          </>
                        );
                        return (
                          <li
                            key={pergunta.key}
                            className={`rounded-xl border px-3 py-2 ${
                              pergunta.resolvida
                                ? "border-[#2ee66b]/70 bg-[#2ee66b]/15 shadow-[0_0_14px_rgba(46,230,107,0.35)]"
                                : "border-[var(--violet)]/50 bg-[var(--surface-2)]/70 shadow-[0_0_12px_rgba(124,58,237,0.18)]"
                            }`}
                          >
                            {pergunta.resolvida ? (
                              <button
                                type="button"
                                aria-expanded={expandido}
                                aria-label={`${pergunta.rotulo}: ${pergunta.estado}. ${
                                  expandido ? "Fechar" : "Abrir"
                                } como ${quem} descobriu`}
                                onClick={() =>
                                  setCamposExpandidos((atual) => ({
                                    ...atual,
                                    [pergunta.key]: !atual[pergunta.key],
                                  }))
                                }
                                className="flex w-full items-start gap-2.5 text-left"
                              >
                                {cabecalho}
                              </button>
                            ) : (
                              <div className="flex items-start gap-2.5">{cabecalho}</div>
                            )}
                            {expandido && pergunta.descoberta && (
                              <div className="mt-2.5 space-y-2.5 border-t border-[#2ee66b]/30 pt-2.5 text-sm leading-relaxed">
                                <p>
                                  <strong className="font-extrabold text-[#bbf7d0]">
                                    Como {quem} descobriu:
                                  </strong>{" "}
                                  {reduzirDiminutivos(pergunta.descoberta.como)}
                                </p>
                                <div>
                                  <p>
                                    <strong className="font-extrabold text-[#bbf7d0]">
                                      Quem confirmou:
                                    </strong>
                                  </p>
                                  {pergunta.descoberta.confirmador ? (
                                    <p className="mt-1">
                                      <strong>{pergunta.descoberta.confirmador.quem}</strong>{" "}
                                      <span className="text-[var(--dim)]">
                                        (Dia {pergunta.descoberta.confirmador.ghostDay})
                                      </span>{" "}
                                      — confirmou.
                                    </p>
                                  ) : pergunta.descoberta.fontes.length === 0 &&
                                    pergunta.descoberta.memorias.length === 0 ? (
                                    <p className="mt-1 text-[var(--dim)]">
                                      {descobriuSozinho
                                        ? `Ninguém precisou confirmar — foi ${quem}, vivendo e descobrindo ${feminino ? "sozinha" : "sozinho"}.`
                                        : `Foi ${quem}, vivendo e juntando pedaços.`}
                                    </p>
                                  ) : null}
                                  {(pergunta.descoberta.fontes.length > 0 ||
                                    pergunta.descoberta.memorias.length > 0) && (
                                    <ul className="mt-1 space-y-1.5">
                                      {pergunta.descoberta.fontes.map((fonte, i) => (
                                        <li key={`fonte-${i}`}>
                                          <strong>{fonte.quem}</strong>{" "}
                                          <span className="text-[var(--dim)]">
                                            (Dia {fonte.ghostDay}):
                                          </span>{" "}
                                          “{reduzirDiminutivos(fonte.pista)}”
                                        </li>
                                      ))}
                                      {pergunta.descoberta.memorias.map((memoria, i) => (
                                        <li key={`memoria-${i}`}>
                                          <strong>Fragmento de Memória</strong>{" "}
                                          <span className="text-[var(--dim)]">
                                            (Dia {memoria.ghostDay}):
                                          </span>{" "}
                                          “{reduzirDiminutivos(memoria.titulo)}” — história que{" "}
                                          {quem} achou que inventou,
                                          mas era lembrança.
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                                <p>
                                  <strong className="font-extrabold text-[#bbf7d0]">
                                    Como chegou à conclusão:
                                  </strong>{" "}
                                  “{reduzirDiminutivos(pergunta.descoberta.conclusao)}”
                                  {(pergunta.descoberta.dia != null ||
                                    pergunta.descoberta.lugar) && (
                                    <span className="text-[var(--dim)]">
                                      {" "}
                                      —{" "}
                                      {pergunta.descoberta.dia != null &&
                                        `Dia ${pergunta.descoberta.dia}`}
                                      {pergunta.descoberta.hora &&
                                        ` · ${pergunta.descoberta.hora}`}
                                      {pergunta.descoberta.lugar &&
                                        `, em ${reduzirDiminutivos(pergunta.descoberta.lugar)}`}
                                    </span>
                                  )}
                                </p>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Package size={18} className={ICONE_TITULO} aria-hidden /> Coleção
                    </h2>
                    <ul className="mt-3 grid grid-cols-2 gap-2" aria-label="Coleção">
                      {(
                        [
                          [
                            "Objetos encontrados",
                            `${progressao.colecao.objetosEncontrados}/${progressao.colecao.objetosTotal}`,
                          ],
                          [
                            "Lugares encontrados",
                            `${progressao.colecao.lugaresDescobertos}/${progressao.colecao.lugaresTotal}`,
                          ],
                          [
                            "Familiares encontrados",
                            `${progressao.colecao.familiaresEncontrados}/${progressao.colecao.familiaresTotal}`,
                          ],
                          ["Histórias escritas", progressao.colecao.historiasEscritas],
                          ["Fragmentos de Memória", progressao.colecao.fragmentosMemoria],
                          ["Dias de vida", progressao.colecao.diasDeVida],
                          ["Encontros com familiares", progressao.colecao.visitas],
                        ] as Array<[string, string | number]>
                      ).map(([label, valor]) => (
                        <li
                          key={label}
                          className="rounded-xl border border-[var(--violet)]/50 bg-[var(--surface-2)]/70 px-3 py-2 shadow-[0_0_12px_rgba(124,58,237,0.18)]"
                        >
                          <span className="font-pixel block text-2xl leading-none text-[var(--accent)]">{valor}</span>
                          <span className="mt-0.5 block text-xs font-bold leading-tight text-[var(--dim)]">{label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Milestone size={18} className={ICONE_TITULO} aria-hidden /> Marcos da alma
                    </h2>
                    {progressao.marcos.length === 0 ? (
                      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                        Nenhum marco ainda. Os momentos grandes da vida {doQuem} vão ficar
                        registrados aqui, com dia e hora.
                      </p>
                    ) : (
                      <ol className="mt-3 space-y-0" aria-label="Marcos da alma">
                        {[...progressao.marcos].reverse().map((marco, index, arr) => (
                          <li key={marco.id} className="relative flex gap-3 pb-3 last:pb-0">
                            {index < arr.length - 1 && (
                              <span aria-hidden className="absolute left-[5px] top-4 h-full w-0.5 bg-[var(--border)]" />
                            )}
                            <span
                              aria-hidden
                              className={`relative z-10 mt-1.5 h-3 w-3 shrink-0 rounded-full border-2 border-[#120a26] ${marco.retroativo ? "bg-[var(--lilac)]" : "bg-[#2ee66b]"}`}
                            />
                            <span className="min-w-0">
                              <span className="block text-base font-bold leading-snug">{tidyRecordText(marco.title)}</span>
                              <span className="block text-xs font-semibold text-[var(--dim)]">
                                Dia {marco.ghostDay} · {marco.ghostClock}
                              </span>
                              <span className="block text-sm leading-snug text-[var(--dim)]">{tidyRecordText(marco.detail)}</span>
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Compass size={18} className={ICONE_TITULO} aria-hidden /> Vontades{" "}
                      {doQuem}
                    </h2>
                    <ul className="mt-3 space-y-2">
                      <IdentityItem
                        id="identidade-impulsos"
                        title={`Impulsos que puxam as decisões ${doQuem}`}
                        marcaTexto={marcaTexto}
                        expanded={expandedIdentity.has("identidade-impulsos")}
                        onToggle={() => toggleIdentityItem("identidade-impulsos")}
                      >
                        <p className="text-sm leading-relaxed text-[var(--dim)]">
                          Além das barras, são esses impulsos que puxam as decisões{" "}
                          {doQuem}: crescem com o tempo e sossegam quando {quem} vive aquilo.
                          A felicidade sobe e desce com o retorno {doGuardiao}: elogio e reação boa
                          animam e dão vontade de continuar e repetir; crítica murcha e
                          desencoraja. {quem} aprende com isso sem deixar de decidir{" "}
                          {feminino ? "sozinha" : "sozinho"}.
                        </p>
                        <ul
                          aria-label={`Impulsos internos ${doQuem} e felicidade`}
                          className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5"
                        >
                          {(
                            [
                              ["curiosidade", "Curiosidade", "#5eead4"],
                              ["identidade", "Identidade", "#c4b5fd"],
                              ["criacao", "Criação", "#f9a8d4"],
                              ["aconchego", "Aconchego", "#fbbf24"],
                            ] as const
                          ).map(([key, label, color]) => (
                            <li key={key} className="min-w-0">
                              <div className="flex items-baseline justify-between gap-2 text-xs font-bold">
                                <span>{label}</span>
                                <span className="text-[var(--dim)]">{data.impulsos[key]}%</span>
                              </div>
                              <div
                                className="mt-1 h-2.5 overflow-hidden rounded-sm border border-[#120a26] bg-[#120a26]"
                                role="progressbar"
                                aria-label={`${label}: ${data.impulsos[key]}%`}
                                aria-valuenow={data.impulsos[key]}
                                aria-valuemin={0}
                                aria-valuemax={100}
                              >
                                <div
                                  className="need-bar h-full"
                                  style={{
                                    width: `${data.impulsos[key]}%`,
                                    ["--bar-color" as string]: color,
                                  }}
                                />
                              </div>
                            </li>
                          ))}
                          <li className="min-w-0">
                            <div className="flex items-baseline justify-between gap-2 text-xs font-bold">
                              <span>Felicidade</span>
                              <span className="text-[var(--dim)]">{data.felicidade}%</span>
                            </div>
                            <div
                              className="mt-1 h-2.5 overflow-hidden rounded-sm border border-[#120a26] bg-[#120a26]"
                              role="progressbar"
                              aria-label={`Felicidade: ${data.felicidade}%`}
                              aria-valuenow={data.felicidade}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <div
                                className="need-bar h-full"
                                style={{
                                  width: `${data.felicidade}%`,
                                  ["--bar-color" as string]: "#2ee66b",
                                }}
                              />
                            </div>
                          </li>
                        </ul>
                      </IdentityItem>
                    </ul>
                    {descobertasIdentidade.length > 0 && (
                      <>
                        <h3 className="mt-4 inline-flex items-center gap-2 font-pixel text-lg leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                          <Search size={16} className={ICONE_TITULO} aria-hidden />{" "}
                          Descobertas
                        </h3>
                        <ul className="mt-2.5 space-y-2">
                          {descobertasIdentidade.map((descoberta, index) => (
                            <IdentityItem
                              key={`${descoberta.title}-${index}`}
                              id={`identidade-descoberta-${index}`}
                              title={<strong>{reduzirDiminutivos(descoberta.title)}</strong>}
                              marcaTexto={marcaTexto}
                              destacado={pistaDestacadaKey === `identidade-descoberta-${index}`}
                              expanded={expandedIdentity.has(`identidade-descoberta-${index}`)}
                              onToggle={() =>
                                toggleIdentityItem(`identidade-descoberta-${index}`)
                              }
                            >
                              <p className="text-xs font-semibold text-[var(--dim)]">
                                Dia {descoberta.ghostDay} ·{" "}
                                {descoberta.sceneNome}, {reduzirDiminutivos(descoberta.spot)}
                              </p>
                              <p className="mt-1 text-sm text-[var(--dim)]">
                                {reduzirDiminutivos(descoberta.detail)}
                              </p>
                            </IdentityItem>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>

                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Heart size={18} className={ICONE_TITULO} aria-hidden /> Gostos
                    </h2>
                    {gostos.length === 0 ? (
                      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                        {quem} ainda está descobrindo do que gosta.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {gostos.map((gosto) => (
                          <IdentityItem
                            key={gosto.id}
                            id={`identidade-preferencia-${gosto.id}`}
                            title={<strong>{reduzirDiminutivos(gosto.label)}</strong>}
                            marked={preferenciaMarcada(gosto)}
                            marcaTexto={marcaTexto}
                            expanded={expandedIdentity.has(`identidade-preferencia-${gosto.id}`)}
                            onToggle={() =>
                              toggleIdentityItem(`identidade-preferencia-${gosto.id}`)
                            }
                          >
                            <p className="text-xs font-semibold text-[var(--dim)]">
                              Descoberto no Dia {gosto.ghostDay}
                            </p>
                            <p className="mt-1 text-sm text-[var(--dim)]">{reduzirDiminutivos(gosto.note)}</p>
                          </IdentityItem>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <HeartCrack size={18} className={ICONE_TITULO} aria-hidden /> Desgostos
                    </h2>
                    {desgostos.length === 0 ? (
                      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                        Nenhum desgosto descoberto ainda. {quem} vai preenchendo enquanto vive —
                        sem inventar certeza onde ainda é dúvida.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {desgostos.map((desgosto) => (
                          <IdentityItem
                            key={desgosto.id}
                            id={`identidade-preferencia-${desgosto.id}`}
                            title={<strong>{reduzirDiminutivos(desgosto.label)}</strong>}
                            marked={preferenciaMarcada(desgosto)}
                            marcaTexto={marcaTexto}
                            expanded={expandedIdentity.has(
                              `identidade-preferencia-${desgosto.id}`,
                            )}
                            onToggle={() =>
                              toggleIdentityItem(`identidade-preferencia-${desgosto.id}`)
                            }
                          >
                            <p className="text-xs font-semibold text-[var(--dim)]">
                              Descoberto no Dia {desgosto.ghostDay}
                            </p>
                            <p className="mt-1 text-sm text-[var(--dim)]">{reduzirDiminutivos(desgosto.note)}</p>
                          </IdentityItem>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                      <Sparkles size={18} className={ICONE_TITULO} aria-hidden /> Fragmentos que {quem} descobriu de si
                    </h2>
                    {data.fragmentos.length === 0 ? (
                      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                        Nenhum ainda. Vivendo — brincando, aprendendo e pensando — {quem} vai se
                        conhecendo, um fragmento por dia.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {data.fragmentos.map((f) => (
                          <IdentityItem
                            key={f.id}
                            id={`identidade-fragmento-${f.id}`}
                            title={
                              <span className="inline-flex items-center gap-1.5">
                                <Sparkles size={15} className={ICONE_TITULO} aria-hidden />
                                Fragmento do Dia {f.ghostDay}
                              </span>
                            }
                            marked={fragmentoMarcado(f)}
                            marcaTexto={marcaTexto}
                            expanded={expandedIdentity.has(`identidade-fragmento-${f.id}`)}
                            onToggle={() => toggleIdentityItem(`identidade-fragmento-${f.id}`)}
                          >
                            <p>{reduzirDiminutivos(f.text)}</p>
                          </IdentityItem>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {tab === "fantasminhas" && (
                <div className="min-h-0 overflow-y-auto overscroll-contain p-3.5 max-lg:shrink-0 max-lg:overflow-visible lg:flex-1">
                  <h2 className="inline-flex items-center gap-2 font-pixel text-xl leading-none text-[var(--lilac)] underline decoration-[var(--violet)] decoration-[3px] underline-offset-[5px]">
                    <Ghost size={18} className={ICONE_TITULO} aria-hidden /> Fantasminhas
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--dim)]">
                    Cada alma que você acompanhou, com o resumo da história dela. A
                    atual aparece primeiro; as que transcenderam e as encerradas
                    ficam guardadas aqui — as últimas 10 almas.
                  </p>
                  <ul className="mt-4 space-y-2.5">
                    {data.fantasminhas.map((alma) => {
                      const almaId = alma.atual ? "atual" : `alma-${alma.id}`;
                      const nomeAlma =
                        alma.nome ??
                        (alma.numero != null
                          ? `Fantasminha ${alma.numero}`
                          : "Fantasminha");
                      const camposDescobertos = alma.campos.filter(
                        (campo) => campo.valor != null,
                      );
                      return (
                        <IdentityItem
                          key={almaId}
                          id={`fantasminhas-${almaId}`}
                          title={
                            <span className="inline-flex flex-wrap items-center gap-2">
                              <strong>{nomeAlma}</strong>
                              <span
                                className={
                                  alma.desfecho === "transcendeu"
                                    ? "rounded-full bg-[#2ee66b] px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-[#06351a]"
                                    : alma.desfecho === "desmaiou"
                                      ? "rounded-full bg-[#fb7185] px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-[#4c0519]"
                                      : alma.desfecho === "vivendo"
                                      ? "rounded-full bg-[var(--violet)] px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-white"
                                      : "rounded-full bg-[#3b2a6b] px-2 py-0.5 text-[13px] font-extrabold tracking-wide text-[var(--lilac)]"
                                }
                              >
                                {alma.desfecho === "transcendeu"
                                  ? "Transcendeu"
                                  : alma.desfecho === "desmaiou"
                                    ? "Desmaiou por falta de cuidados"
                                    : alma.desfecho === "vivendo"
                                    ? "Vivendo agora"
                                    : "História encerrada"}
                              </span>
                            </span>
                          }
                          marcaTexto={marcaTexto}
                          expanded={expandedAlmas.has(almaId)}
                          onToggle={() => toggleAlma(almaId)}
                        >
                          <div className="flex items-start gap-3">
                            <GhostPortrait
                              objetoKind={alma.objetoMaisSegurado?.kind ?? null}
                              objetoLabel={alma.objetoMaisSegurado?.label ?? null}
                              customizacao={alma.customizacao}
                            />
                            <div className="min-w-0">
                              <p className="font-pixel text-base leading-tight text-[var(--accent)]">
                                {alma.diasVividos === 1
                                  ? "1 dia de vida"
                                  : `${alma.diasVividos} dias de vida`}
                                {" · "}
                                {alma.descobertos} de 11 dados descobertos
                              </p>
                              {alma.adjetivos.length > 0 && (
                                <p className="mt-1 text-sm text-[var(--dim)]">
                                  Começou sendo {alma.adjetivos.join(", ")}.
                                </p>
                              )}
                              {alma.objetoMaisSegurado && (
                                <p className="mt-1 text-sm text-[var(--dim)]">
                                  Objeto que mais segurou:{" "}
                                  <strong className="text-[var(--text)]">
                                    {reduzirDiminutivos(alma.objetoMaisSegurado.label)}
                                  </strong>
                                  {alma.objetoMaisSegurado.vezes > 1
                                    ? ` (pegou ${alma.objetoMaisSegurado.vezes} vezes)`
                                    : ""}
                                  .
                                </p>
                              )}
                            </div>
                          </div>
                          <p className="mt-2 text-base leading-relaxed">
                            {reduzirDiminutivos(alma.resumo)}
                          </p>
                          {camposDescobertos.length > 0 && (
                            <dl className="mt-3 grid grid-cols-2 gap-2">
                              {camposDescobertos.map((campo) => (
                                <div
                                  key={campo.key}
                                  className="rounded-xl border border-[#2ee66b]/35 bg-[#123524]/45 px-3 py-2"
                                >
                                  <dt className="text-xs font-bold leading-tight text-[#86efac]">
                                    {campo.rotulo}
                                  </dt>
                                  <dd className="mt-0.5 text-sm font-extrabold leading-snug text-[var(--text)]">
                                    {reduzirDiminutivos(campo.valor ?? "")}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </IdentityItem>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </main>
        {reactionMenu && (
          <div
            className="fixed inset-0 z-50"
            role="presentation"
            onClick={() => {
              // O clique do gesto que ABRIU a barra (soltar o dedo
              // do toque longo) não fecha: ela fica aberta até a
              // Guardiã escolher uma reação ou fechar de verdade.
              if (Date.now() - reactionMenu.openedAt < 450) return;
              setReactionMenu(null);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              if (Date.now() - reactionMenu.openedAt < 450) return;
              setReactionMenu(null);
            }}
          >
            <div
              role="menu"
              aria-label={`Reagir a ${reactionMenu.target.label.toLowerCase()} — uma vez, para sempre`}
              aria-busy={react.isPending}
              className="badge-pop fixed flex items-center gap-1 rounded-full border-2 border-[var(--border)] bg-[#1b1035]/95 p-1.5 shadow-[0_0_24px_rgba(124,58,237,0.6)]"
              style={{ left: reactionMenu.x, top: reactionMenu.y }}
              onClick={(event) => event.stopPropagation()}
            >
              {(reactionMenu.target.emojis ?? REACTION_EMOJIS).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  role="menuitem"
                  disabled={react.isPending}
                  aria-label={
                    reactionMenu.target.emojis
                      ? emoji === "👍"
                        ? "Reagir com 👍: sim"
                        : "Reagir com 👎: não"
                      : `Reagir com ${emoji}`
                  }
                  onClick={() => {
                    unlockAudio();
                    react.mutate({ target: reactionMenu.target, emoji });
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-2xl transition hover:bg-[var(--violet)] focus-visible:bg-[var(--violet)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-50"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}
        {reactionError && (
          <p
            role="alert"
            className="fixed bottom-safe-offset-4 left-1/2 z-50 w-max max-w-[92vw] -translate-x-1/2 rounded-full border border-rose-300/50 bg-[#1b1035]/95 px-4 py-2 text-center text-sm font-semibold text-rose-200 shadow"
          >
            {reactionError}
          </p>
        )}

        {/* Navy, a Guardiã da Caverna de Cristais: na primeira entrada ela
            barra ele brava, na boca da caverna, e a Guardiã resolve a
            conta no popup. Errou: ele é expulso de volta à tela
            anterior e pode tentar de novo depois. Acertou: entrada livre
            para sempre e ela vira energética e sorridente com ele. */}
        {!data.desmaiado && (data.navyDesafio || navyResultado) && !data.aguardandoAdjetivos && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#120a26]/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={
              navyResultado
                ? "A Navy respondeu"
                : "A Navy barrou a entrada da caverna com uma conta"
            }
          >
            <div className="w-full max-w-sm rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_0_44px_rgba(124,58,237,0.55)]">
              <h2 className="inline-flex items-center gap-2 font-pixel text-2xl leading-none text-[var(--lilac)]">
                <Sparkles size={20} className={ICONE_TITULO} aria-hidden /> Navy, a
                Guardiã da caverna
              </h2>
              {navyResultado ? (
                <>
                  <p className="mt-3 text-base leading-relaxed text-[var(--text)]">
                    <strong className="font-pixel text-lg text-[var(--lilac)]">
                      Navy:
                    </strong>{" "}
                    “{navyResultado.fala}”
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                    {navyResultado.acertou
                      ? `${data.nome ?? "Fantasminha"} pode entrar na Caverna de Cristais sempre que quiser agora — e a Navy virou toda sorridente com ${quem}.`
                      : `${data.nome ?? "Fantasminha"} foi ${feminino ? "expulsa" : "expulso"} de volta para ${data.cenarioAtual.nome}. Pode tentar entrar de novo depois — a Navy faz outra conta.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setNavyResultado(null)}
                    className="mt-5 min-h-11 w-full rounded-lg bg-[var(--violet)] px-3 font-extrabold text-white shadow-[0_0_16px_rgba(124,58,237,0.55)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {navyResultado.acertou ? "Explorar a caverna" : "Tá bem..."}
                  </button>
                </>
              ) : data.navyDesafio ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const texto = navyResposta.trim();
                    if (!/^-?\d+$/.test(texto)) {
                      setNavyErro("Escreve um número para responder à Navy.");
                      return;
                    }
                    setNavyErro("");
                    responderNavy.mutate(Number.parseInt(texto, 10));
                  }}
                >
                  <p className="mt-3 text-base leading-relaxed text-[var(--text)]">
                    <strong className="font-pixel text-lg text-[var(--lilac)]">
                      Navy:
                    </strong>{" "}
                    “Ei! Parado aí! Eu sou a Navy, Guardiã desta caverna, e não
                    deixo qualquer um entrar. Quer passar? Então prova que você é
                    especial.”
                  </p>
                  <p className="mt-4 text-center font-pixel text-3xl leading-tight text-[var(--text)]">
                    {data.navyDesafio.pergunta}
                  </p>
                  <div className="mt-4">
                    <label
                      htmlFor="resposta-navy"
                      className="text-sm font-bold text-[var(--text)]"
                    >
                      Sua resposta
                    </label>
                    <input
                      id="resposta-navy"
                      {...FIELDS.responderNavy.resposta}
                      type="text"
                      inputMode="numeric"
                      pattern="-?[0-9]*"
                      value={navyResposta}
                      onChange={(event) => {
                        const bruto = event.target.value.replace(/[^\d-]/g, "");
                        const inteiro = bruto.startsWith("-")
                          ? `-${bruto.slice(1).replace(/-/g, "")}`
                          : bruto.replace(/-/g, "");
                        setNavyResposta(inteiro);
                        setNavyErro("");
                      }}
                      placeholder="Escreva aqui..."
                      autoComplete="off"
                      autoFocus
                      className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[#120a26] px-3 text-center text-lg font-extrabold text-[var(--text)] placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                    {quem} está {feminino ? "parada" : "parado"} na boca da caverna, olhando para você,
                    esperando ajuda com a conta.
                  </p>
                  {navyErro && (
                    <p role="alert" className="mt-3 text-sm font-semibold text-rose-300">
                      {navyErro}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={responderNavy.isPending}
                    className="mt-5 min-h-11 w-full rounded-lg bg-[var(--violet)] px-3 font-extrabold text-white shadow-[0_0_16px_rgba(124,58,237,0.55)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
                  >
                    {responderNavy.isPending ? "Respondendo..." : "Responder"}
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        )}

        {/* Final: ele transcendeu, agradeceu, entrou na covinha e
            descansou em paz. O popup resume a história dele pelos 8
            itens de quem ele era e pergunta se quer continuar com uma
            nova alma; se não, a praça fica estável só com os
            vaga-lumes e o Nova alma fica piscando. */}
        {finalVisualEstado === "concluido" && !finalPopupFechado && !confirmandoReiniciar && (
          <div
            className="fixed inset-0 z-[55] flex items-center justify-center bg-[#120a26]/75 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${nomeExibido} encontrou todas as respostas`}
          >
            <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-[var(--radius)] border-2 border-[#2ee66b]/60 bg-[var(--surface)] p-5 text-center shadow-[0_0_44px_rgba(46,230,107,0.35)]">
              <p className="font-pixel text-3xl leading-tight text-[#bbf7d0]">
                {nomeExibido} encontrou todas as respostas 🖤
              </p>
              <p className="mt-3 text-base leading-relaxed text-[var(--text)]">
                {nomeExibido}, {valorResumo("idade")},{" "}
                {minusculaInicial(valorResumo("profissao"))}. Morava{" "}
                {minusculaInicial(valorResumo("ondeMorava"))}, quem{" "}
                {quem} mais amava era{" "}
                {minusculaInicial(valorResumo("quemAmava"))} e sonhava{" "}
                {minusculaInicial(valorResumo("sonho"))}. Partiu em{" "}
                {valorResumo("anoMorte")}.{" "}
                {valorFinal("morte") ?? "Como morreu: ainda descobrindo."}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-left">
                {quemEleEra.map((campo) => (
                  <div
                    key={campo.key}
                    className="rounded-xl border border-[#2ee66b]/35 bg-[#123524]/45 px-3 py-2"
                  >
                    <dt className="text-xs font-bold leading-tight text-[#86efac]">
                      {campo.rotulo}
                    </dt>
                    <dd className="mt-0.5 text-sm font-extrabold leading-snug text-[var(--text)]">
                      {valorResumo(campo.key)}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-base leading-relaxed text-[var(--text)]">
                Depois de descobrir tudo isso {feminino ? "sozinha" : "sozinho"},{" "}
                {quem} agradeceu {aoGuardiao}, entrou na covinha {doQuem}, ao lado
                da cova da vizinha, e descansou em paz.
              </p>
              <p className="mt-3 font-pixel text-xl leading-tight text-[var(--lilac)]">
                Quer continuar com uma nova alma?
              </p>
              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    // Continuar observando: fecha o popup, a praça fica
                    // estável e só então aparece o Rever transcendência.
                    setReverFinalEm(null);
                    setFinalPopupFechado(true);
                    try {
                      if (data.finalEm != null) {
                        window.localStorage.setItem(
                          `fantasminha:final-popup-fechado:${data.finalEm}`,
                          "1",
                        );
                      }
                    } catch {
                      // Sem armazenamento local, fecha só nesta visita.
                    }
                  }}
                  className="min-h-11 flex-1 rounded-lg border border-[var(--border)] bg-[#120a26] px-3 font-bold text-[var(--text)] transition hover:border-[var(--lilac)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Não, ficar olhando
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReverFinalEm(null);
                    setConfirmandoReiniciar(true);
                  }}
                  className="min-h-11 flex-1 rounded-full bg-[var(--violet)] px-3 font-extrabold text-white shadow-[0_0_16px_rgba(124,58,237,0.55)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Sim, nova alma
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Reiniciar: confirmação antes de qualquer coisa; cancelar não muda nada */}
        {confirmandoReiniciar && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#120a26]/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar nova alma"
          >
            <div className="w-full max-w-sm rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_0_40px_rgba(124,58,237,0.45)]">
              <p className="text-base leading-relaxed text-[var(--text)]">
                Tem certeza que deseja acompanhar outro fantasminha? A história atual será
                encerrada. O resumo dela fica guardado na aba Fantasminhas.
              </p>
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmandoReiniciar(false)}
                  disabled={reiniciar.isPending}
                  className="min-h-11 flex-1 rounded-lg border border-[var(--border)] bg-[#120a26] px-3 font-bold text-[var(--text)] transition hover:border-[var(--lilac)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => reiniciar.mutate()}
                  disabled={reiniciar.isPending}
                  className="min-h-11 flex-1 rounded-lg bg-[var(--violet)] px-3 font-bold text-white transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
                >
                  {reiniciar.isPending ? "Chamando a nova alma…" : "Nova alma"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Escolha única O Guardião/A Guardiã numa vida já em andamento:
            aparece uma vez, sem reiniciar nada, e vale para todas as runs. */}
        {!data.aguardandoAdjetivos && guardiaoTitulo == null && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#120a26]/85 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Escolher como ${quem} vai te chamar`}
          >
            <div className="w-full max-w-sm rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_0_40px_rgba(124,58,237,0.45)]">
              <h2 className="inline-flex items-center gap-2 font-pixel text-2xl leading-none text-[var(--lilac)]">
                <Ghost size={20} className={ICONE_TITULO} aria-hidden /> Como {quem} vai te chamar?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                {quem} te chama pelo Mortuário e pensa em você assim. Essa escolha é feita uma
                única vez e vale para sempre, em todas as vidas {doQuem}.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {(
                  [
                    ["guardiao", "O Guardião"],
                    ["guardia", "A Guardiã"],
                  ] as const
                ).map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    disabled={escolherGuardiao.isPending}
                    onClick={() => escolherGuardiao.mutate(valor)}
                    className="min-h-12 rounded-lg border-2 border-[var(--border)] bg-[#120a26] px-3 font-extrabold text-[var(--text)] transition hover:border-[#2ee66b] hover:bg-[var(--violet)] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
              {guardiaoError && (
                <p role="alert" className="mt-3 text-sm font-semibold text-rose-300">
                  {guardiaoError}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Caixa inicial: 3 adjetivos para a vida nova começar. Só
            aparece em Nova alma ou na primeira vez — sem prévia e
            sem botão para abrir no meio da run (Rafa, 23/12/2026). */}
        {data.aguardandoAdjetivos && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#120a26]/85 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Escolher os 3 adjetivos do Fantasminha"
          >
            <form
              noValidate
              className="w-full max-w-sm rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_0_40px_rgba(124,58,237,0.45)]"
              onSubmit={(event) => {
                event.preventDefault();
                const [a1 = "", a2 = "", a3 = ""] = adjetivos.map((a) => a.trim());
                // Validação local com o mesmo feedback visual da
                // recusa do servidor: campo errado circulado em
                // vermelho, motivo embaixo dele, foco no primeiro.
                const errosLocais: Array<string | null> = [a1, a2, a3].map((a) =>
                  !a
                    ? "Adjetivo inválido: preencha este campo."
                    : !/^[\p{L}][\p{L}\s'-]*$/u.test(a)
                      ? "Adjetivo inválido: use só letras — acentos pode!"
                      : null,
                );
                if (errosLocais.some((erro) => erro != null)) {
                  setAdjetivoErros(errosLocais);
                  setAdjetivosError(
                    !a1 || !a2 || !a3
                      ? `Preencha os 3 adjetivos para a vida ${doQuem} começar — o que falta está circulado em vermelho.`
                      : "O que está circulado em vermelho não vale como adjetivo: use só letras — acentos pode!",
                  );
                  const primeiro = errosLocais.findIndex((erro) => erro != null);
                  if (primeiro >= 0) adjetivoInputsRef.current[primeiro]?.focus();
                  return;
                }
                setAdjetivoErros([null, null, null]);
                if (guardiaoTitulo == null && guardiaoEscolha == null) {
                  setAdjetivosError(`Escolha como ${quem} vai te chamar: O Guardião ou A Guardiã.`);
                  return;
                }
                comecarVida.mutate({
                  adjetivo1: a1,
                  adjetivo2: a2,
                  adjetivo3: a3,
                  ...(guardiaoTitulo == null && guardiaoEscolha
                    ? { guardiaoTitulo: guardiaoEscolha }
                    : {}),
                });
              }}
            >
              <h2 className="inline-flex items-center gap-2 font-pixel text-2xl leading-none text-[var(--lilac)]">
                <Ghost size={20} className={ICONE_TITULO} aria-hidden /> Um fantasminha novo acordou
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                Escolha 3 adjetivos para {quem}: eles compõem a personalidade inicial{" "}
                {doQuem} e influenciam o jeito de viver, pensar e decidir. Depois, a
                personalidade evolui com a vida. Vale adjetivo de verdade, que descreve um
                jeito de ser — palavra que não existe ou que não é adjetivo não entra.
              </p>
              <div className="mt-4 space-y-2.5">
                {([0, 1, 2] as const).map((i) => {
                  const erroCampo = adjetivoErros[i] ?? null;
                  return (
                    <div key={i}>
                      <label
                        htmlFor={`adjetivo-${i + 1}`}
                        className={`text-sm font-bold ${
                          erroCampo ? "text-red-300" : "text-[var(--text)]"
                        }`}
                      >
                        Adjetivo {i + 1}
                      </label>
                      <input
                        ref={(el) => {
                          adjetivoInputsRef.current[i] = el;
                        }}
                        id={`adjetivo-${i + 1}`}
                        {...(i === 0
                          ? FIELDS.submitAdjetivos.adjetivo1
                          : i === 1
                            ? FIELDS.submitAdjetivos.adjetivo2
                            : FIELDS.submitAdjetivos.adjetivo3)}
                        value={adjetivos[i] ?? ""}
                        aria-invalid={erroCampo != null}
                        aria-describedby={
                          erroCampo ? `adjetivo-${i + 1}-erro` : undefined
                        }
                        onChange={(event) => {
                          const next = [...adjetivos];
                          next[i] = event.target.value;
                          setAdjetivos(next);
                          // Corrigir o campo tira o círculo vermelho
                          // dele; o aviso geral só some quando nenhum
                          // campo estiver mais circulado.
                          if (erroCampo) {
                            const erros = [...adjetivoErros];
                            erros[i] = null;
                            setAdjetivoErros(erros);
                            if (erros.every((erro) => erro == null)) {
                              setAdjetivosError("");
                            }
                          } else {
                            setAdjetivosError("");
                          }
                        }}
                        placeholder={["ex.: sonhador", "ex.: teimoso", "ex.: carinhoso"][i]}
                        autoComplete="off"
                        className={`mt-1 min-h-11 w-full rounded-lg bg-[#120a26] px-3 text-base text-[var(--text)] placeholder:text-[var(--dim)] focus:outline-none ${
                          erroCampo
                            ? "border-2 border-red-500 shadow-[0_0_0_3px_rgba(239,68,68,0.35)] focus:border-red-400"
                            : "border border-[var(--border)] focus:border-[var(--accent)]"
                        }`}
                      />
                      {erroCampo && (
                        <p
                          id={`adjetivo-${i + 1}-erro`}
                          className="mt-1 text-sm font-semibold text-red-300"
                        >
                          {erroCampo}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {guardiaoTitulo == null && (
                <fieldset className="mt-4">
                  <legend className="text-sm font-bold text-[var(--text)]">
                    Como {quem} vai te chamar?
                  </legend>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                    Essa escolha vale para sempre, em todas as vidas {doQuem}.
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    {(
                      [
                        ["guardiao", "O Guardião"],
                        ["guardia", "A Guardiã"],
                      ] as const
                    ).map(([valor, rotulo]) => (
                      <button
                        key={valor}
                        type="button"
                        aria-pressed={guardiaoEscolha === valor}
                        onClick={() => {
                          setGuardiaoEscolha(valor);
                          setAdjetivosError("");
                        }}
                        className={`min-h-11 rounded-lg border-2 px-3 font-extrabold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                          guardiaoEscolha === valor
                            ? "border-[#2ee66b] bg-[var(--violet)] text-white"
                            : "border-[var(--border)] bg-[#120a26] text-[var(--text)] hover:border-[var(--lilac)]"
                        }`}
                      >
                        {rotulo}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              {adjetivosError && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-500/70 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-200"
                >
                  {adjetivosError}
                </p>
              )}
              <button
                type="submit"
                disabled={comecarVida.isPending}
                className="mt-5 min-h-11 w-full rounded-lg bg-[var(--violet)] px-3 font-bold text-white transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
              >
                {comecarVida.isPending
                  ? "Conferindo os adjetivos…"
                  : `Começar a vida ${doQuem}`}
              </button>
            </form>
          </div>
        )}
      </OneScreen.Fill>
    </OneScreen>
  );
}
