// Sons de interação do mundinho (backlog — Rafa, 23/12/2026).
//
// DUAS CAMADAS DE SOM, cada uma com o seu botão e a sua escolha guardada
// neste aparelho (Rafa, 23/12/2026):
//
// 1. Sons de interação — todos CRIADOS aqui, sintetizados na hora com
//    Web Audio: nenhum arquivo, nenhuma fonte externa, nada baixado.
//    TODOS os objetos interativos usam o MESMO som: o toque suave
//    da cama (Sono) — dois tons suaves descendo, como uma respiração
//    encostando no travesseiro (Rafa, 23/12/2026: "poe o mesmo som
//    da cama pra todos os objetos interativos"). Vale para privada,
//    geladeira, banheira, tapete e cama, tanto no clique da Guardiã
//    quanto quando ele usa o objeto sozinho. As sínteses próprias
//    de cada objeto (descarga, vidro, chuveiro, riso) ficam no
//    arquivo, sem uso, caso a Guardiã queira voltar atrás.
//
// Abas e botões não têm som de clique nenhum. O único outro som
// desta camada é o aviso de dica nova encontrada (playUiClick),
// que toca sozinho quando surge dica nova — nunca num clique.
//
// 2. Som de fundo (ambiente) — a trilha salva pela Rafa
//    (fantasminha-trilha-ambiente-30s-v2.mp3, 30s, sem plim plim),
//    embutida no artefato e tocada em loop contínuo pelo Web Audio
//    (a rota do elemento <audio> ficava muda no Android dela; a do
//    Web Audio é a mesma dos sons de interação, que ela ouve).
//    Por enquanto a MESMA trilha serve para todos os cenários. Ela
//    tem botão próprio: ligar/desligar o ambiente não mexe nos sons
//    de interação, e desligar os sons de interação não para o ambiente.
//
// Regras:
// - Nada toca sozinho antes da primeira interação da Guardiã na
//   página (o navegador bloqueia áudio sem gesto — o contexto só
//   nasce/resume num gesto dela; o ambiente começa no primeiro gesto
//   se estiver ligado).
// - Cada botão liga/desliga só a sua camada e a escolha fica guardada
//   neste aparelho. Desligada, aquela camada não sai som nenhum.
// - Tudo baixinho por padrão: o som acompanha a cena, não cobre o
//   mundinho.

import trilhaAmbienteUrl from "./assets/trilha-ambiente.mp3";

const STORAGE_KEY = "fantasminha:sons";
const AMBIENT_STORAGE_KEY = "fantasminha:som-de-fundo";

export type NeedSoundKey = "fome" | "banheiro" | "banho" | "lazer" | "sono";

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let enabledCache: boolean | null = null;

export function soundEnabled(): boolean {
  if (enabledCache != null) return enabledCache;
  try {
    enabledCache = window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    enabledCache = true;
  }
  return enabledCache;
}

export function setSoundEnabled(on: boolean): void {
  enabledCache = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Sem guardar neste aparelho, a escolha vale só nesta visita.
  }
  if (!on) stopAllLoops();
  if (on) ensureContext();
}

// Contexto compartilhado pelas duas camadas, sem olhar o botão de
// nenhuma delas: quem chama decide se a sua camada está ligada. A
// camada ambiente usa esta versão direto — ela tem botão próprio e
// NÃO pode ficar muda só porque os sons de interação estão off.
function ensureContextRaw(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.55;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

function ensureContext(): AudioContext | null {
  if (!soundEnabled()) return null;
  return ensureContextRaw();
}

// Instante do último som de interação tocado: a interface usa para não
// empilhar o clique genérico de botão em cima do som próprio que o
// botão já tocou (aba, enviar, cuidado, decisão...).
let lastSoundAt = 0;

function markSound(): void {
  lastSoundAt = Date.now();
}

export function soundPlayedWithin(ms: number): boolean {
  return Date.now() - lastSoundAt < ms;
}

// Chamar num gesto da Guardiã (clique/toque) para liberar o áudio.
export function unlockAudio(): void {
  ensureContext();
  startAmbientIfEnabled();
}

// --- Camada ambiente: a trilha de fundo em loop ------------------------------
//
// A trilha salva (30s) em loop contínuo, decodificada e tocada pelo
// Web Audio — a mesma saída dos sons de interação (ver
// startAmbientIfEnabled). A mesma trilha toca em todos os cenários
// por enquanto — trocar de cenário não reinicia nem troca a música.
// Volume próprio, baixinho, por baixo dos sons de interação.

let ambientAudio: HTMLAudioElement | null = null;
let ambientEnabledCache: boolean | null = null;

export function ambientEnabled(): boolean {
  if (ambientEnabledCache != null) return ambientEnabledCache;
  try {
    ambientEnabledCache =
      window.localStorage.getItem(AMBIENT_STORAGE_KEY) !== "off";
  } catch {
    ambientEnabledCache = true;
  }
  return ambientEnabledCache;
}

export function setAmbientEnabled(on: boolean): void {
  ambientEnabledCache = on;
  try {
    window.localStorage.setItem(AMBIENT_STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Sem guardar neste aparelho, a escolha vale só nesta visita.
  }
  if (on) {
    startAmbientIfEnabled();
  } else {
    stopAmbientSource();
    if (ambientAudio) ambientAudio.pause();
  }
}

// A trilha toca pelo Web Audio (Rafa, 23/12/2026: "som ambiente ainda
// não funciona"): o elemento <audio> ficava mudo no Android dela mesmo
// com o botão ligado e o arquivo carregando — enquanto os sons de
// interação, sintetizados pelo Web Audio, ela ouvia normal. Então a
// trilha agora segue a MESMA rota que funciona no aparelho dela: o
// mp3 é buscado uma vez, decodificado e tocado em loop pelo contexto
// compartilhado, com ganho próprio baixinho. O elemento <audio> fica
// só de reserva, para se a decodificação falhar naquele aparelho.
let ambientBuffer: AudioBuffer | null = null;
let ambientSource: AudioBufferSourceNode | null = null;
let ambientGainNode: GainNode | null = null;
let ambientLoading = false;
let ambientElementFallback = false;

function stopAmbientSource(): void {
  if (ambientSource) {
    try {
      ambientSource.stop();
    } catch {
      // Fonte já parada: nada a fazer.
    }
    ambientSource.disconnect();
    ambientSource = null;
  }
  if (ambientGainNode) {
    ambientGainNode.disconnect();
    ambientGainNode = null;
  }
}

function startAmbientBuffer(ctx: AudioContext): void {
  if (!ambientBuffer || ambientSource) return;
  ambientGainNode = ctx.createGain();
  ambientGainNode.gain.value = 0.35;
  ambientGainNode.connect(ctx.destination);
  ambientSource = ctx.createBufferSource();
  ambientSource.buffer = ambientBuffer;
  ambientSource.loop = true;
  ambientSource.connect(ambientGainNode);
  ambientSource.start();
}

function startAmbientElementFallback(): void {
  try {
    if (ambientAudio && ambientAudio.error) {
      // O elemento quebrou (arquivo não carregou neste aparelho):
      // descarta para a próxima tentativa nascer do zero, em vez de
      // insistir para sempre num elemento morto.
      ambientAudio = null;
    }
    if (!ambientAudio) {
      ambientAudio = new Audio(trilhaAmbienteUrl);
      ambientAudio.loop = true;
      ambientAudio.preload = "auto";
      ambientAudio.volume = 0.4;
      ambientAudio.addEventListener("error", () => {
        ambientAudio = null;
      });
    }
    if (ambientAudio.paused) {
      // Sem gesto da Guardiã o navegador recusa: fica para o próximo
      // unlockAudio, sem erro na tela.
      void ambientAudio.play().catch(() => undefined);
    }
  } catch {
    // Aparelho sem áudio: o mundinho segue em silêncio.
  }
}

function startAmbientIfEnabled(): void {
  if (!ambientEnabled()) return;
  if (ambientElementFallback) {
    startAmbientElementFallback();
    return;
  }
  const ctx = ensureContextRaw();
  if (!ctx) {
    ambientElementFallback = true;
    startAmbientElementFallback();
    return;
  }
  if (ambientBuffer) {
    startAmbientBuffer(ctx);
    return;
  }
  if (ambientLoading) return;
  ambientLoading = true;
  fetch(trilhaAmbienteUrl)
    .then((resposta) => {
      if (!resposta.ok) throw new Error("trilha não carregou");
      return resposta.arrayBuffer();
    })
    .then((bytes) => ctx.decodeAudioData(bytes))
    .then((decodificado) => {
      ambientBuffer = decodificado;
      ambientLoading = false;
      if (ambientEnabled()) startAmbientBuffer(ctx);
    })
    .catch(() => {
      ambientLoading = false;
      ambientElementFallback = true;
      if (ambientEnabled()) startAmbientElementFallback();
    });
}

// Volta da aba/aplicativo para o primeiro plano: se a trilha estava
// ligada e o navegador pausou o elemento, ela retoma daqui.
export function resumeAmbient(): void {
  startAmbientIfEnabled();
}

function now(ctx: AudioContext): number {
  return ctx.currentTime;
}

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function envGain(
  ctx: AudioContext,
  t0: number,
  peak: number,
  attack: number,
  decayToZeroAt: number,
): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, decayToZeroAt);
  gain.connect(masterGain ?? ctx.destination);
  return gain;
}

// --- Sons de interface (curtos e baixos) -----------------------------------
//
// Abas e botões NÃO têm som de clique (Rafa, 23/12/2026, reforçado no
// print das abas): não existe mais som de troca de aba, de pop de
// botão nem de envio — clicar em Pensamentos, Mortuário, Livro,
// Diário, Familiares, Coleção, Identidade, Fantasminhas ou em
// qualquer botão é silencioso. O único som desta seção é o
// playUiClick abaixo, que NÃO toca em clique nenhum: ele é só o
// aviso sonoro de que uma dica nova foi encontrada.

export function playUiClick(): void {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  markSound();
  const t = now(ctx);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(660, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.06);
  const gain = envGain(ctx, t, 0.14, 0.008, t + 0.09);
  osc.connect(gain);
  osc.start(t);
  osc.stop(t + 0.1);
}

export function playSleepSoft(): void {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  markSound();
  const t = now(ctx);
  // Dois tons suaves descendo, como uma respiração encostando no travesseiro.
  [392, 329.63].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const start = t + i * 0.16;
    const gain = envGain(ctx, start, 0.09, 0.03, start + 0.34);
    osc.connect(gain);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

// --- Privada: descarga ------------------------------------------------------
//
// Refeita com referência de síntese de descarga em Web Audio (Rafa,
// 23/12/2026: o som anterior não parecia descarga): a receita clássica
// é ruído filtrado com varredura + gorjeio modulado + bolhas. Aqui:
// alavanca, jorro inicial subindo, enxurrada principal descendo de
// filtro, gorjeio de bolhas no vaso (AM rápida + "glug" descendo) e,
// no fim, o chiado baixinho da caixa enchendo de novo, fechando com o
// baque macio da boia. Dura ~4s, que nem uma descarga de verdade.

export function playFlush(): void {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  markSound();
  const t = now(ctx);

  // 1. Alavanca: estalo seco e curto.
  const clickOsc = ctx.createOscillator();
  clickOsc.type = "square";
  clickOsc.frequency.value = 210;
  const clickGain = envGain(ctx, t, 0.07, 0.004, t + 0.06);
  clickOsc.connect(clickGain);
  clickOsc.start(t);
  clickOsc.stop(t + 0.07);
  const clickNoise = ctx.createBufferSource();
  clickNoise.buffer = noiseBuffer(ctx, 0.05);
  const clickNoiseFilter = ctx.createBiquadFilter();
  clickNoiseFilter.type = "highpass";
  clickNoiseFilter.frequency.value = 2500;
  const clickNoiseGain = envGain(ctx, t, 0.05, 0.003, t + 0.05);
  clickNoise.connect(clickNoiseFilter);
  clickNoiseFilter.connect(clickNoiseGain);
  clickNoise.start(t);
  clickNoise.stop(t + 0.06);

  // 2. Jorro inicial: o ruído sobe rápido de filtro e de volume, que
  // nem a água sendo puxada de uma vez.
  const surge = ctx.createBufferSource();
  surge.buffer = noiseBuffer(ctx, 0.55);
  const surgeFilter = ctx.createBiquadFilter();
  surgeFilter.type = "bandpass";
  surgeFilter.Q.value = 0.8;
  surgeFilter.frequency.setValueAtTime(500, t + 0.03);
  surgeFilter.frequency.exponentialRampToValueAtTime(1900, t + 0.3);
  const surgeGain = ctx.createGain();
  surgeGain.gain.setValueAtTime(0.0001, t + 0.03);
  surgeGain.gain.exponentialRampToValueAtTime(0.3, t + 0.16);
  surgeGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  surge.connect(surgeFilter);
  surgeFilter.connect(surgeGain);
  surgeGain.connect(masterGain);
  surge.start(t + 0.03);
  surge.stop(t + 0.56);

  // 3. Enxurrada principal: ruído largo, filtro descendo enquanto a
  // água gira e some pelo cano (~1,6s).
  const rush = ctx.createBufferSource();
  rush.buffer = noiseBuffer(ctx, 1.9);
  const rushFilter = ctx.createBiquadFilter();
  rushFilter.type = "lowpass";
  rushFilter.Q.value = 0.6;
  rushFilter.frequency.setValueAtTime(2600, t + 0.12);
  rushFilter.frequency.exponentialRampToValueAtTime(420, t + 1.5);
  const rushGain = ctx.createGain();
  rushGain.gain.setValueAtTime(0.0001, t + 0.12);
  rushGain.gain.exponentialRampToValueAtTime(0.34, t + 0.3);
  rushGain.gain.setValueAtTime(0.34, t + 0.9);
  rushGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.95);
  rush.connect(rushFilter);
  rushFilter.connect(rushGain);
  rushGain.connect(masterGain);
  rush.start(t + 0.12);
  rush.stop(t + 2.0);

  // 4. Gorjeio: ruído grave com o volume tremendo rápido (bolhas
  // subindo na água do vaso) + três "glug" de bolha descendo de tom.
  const gurgle = ctx.createBufferSource();
  gurgle.buffer = noiseBuffer(ctx, 1.5);
  const gurgleFilter = ctx.createBiquadFilter();
  gurgleFilter.type = "bandpass";
  gurgleFilter.frequency.value = 380;
  gurgleFilter.Q.value = 1.1;
  const gurgleGain = ctx.createGain();
  gurgleGain.gain.setValueAtTime(0.0001, t + 0.35);
  gurgleGain.gain.exponentialRampToValueAtTime(0.16, t + 0.55);
  gurgleGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
  const gurgleLfo = ctx.createOscillator();
  gurgleLfo.type = "sine";
  gurgleLfo.frequency.value = 9;
  const gurgleLfoGain = ctx.createGain();
  gurgleLfoGain.gain.value = 0.07;
  gurgleLfo.connect(gurgleLfoGain);
  gurgleLfoGain.connect(gurgleGain.gain);
  gurgle.connect(gurgleFilter);
  gurgleFilter.connect(gurgleGain);
  gurgleGain.connect(masterGain);
  gurgle.start(t + 0.35);
  gurgle.stop(t + 1.85);
  gurgleLfo.start(t + 0.35);
  gurgleLfo.stop(t + 1.85);
  const glugs: Array<{ at: number; from: number }> = [
    { at: 0.55, from: 300 },
    { at: 0.95, from: 250 },
    { at: 1.35, from: 205 },
  ];
  for (const glug of glugs) {
    const start = t + glug.at;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(glug.from, start);
    osc.frequency.exponentialRampToValueAtTime(glug.from * 0.38, start + 0.16);
    const gain = envGain(ctx, start, 0.075, 0.02, start + 0.2);
    osc.connect(gain);
    osc.start(start);
    osc.stop(start + 0.22);
  }

  // 5. A caixa enchendo de novo: chiado fino e baixinho por ~1,8s,
  // fechando com o baque macio da boia assentando.
  const refill = ctx.createBufferSource();
  refill.buffer = noiseBuffer(ctx, 1.9);
  const refillFilter = ctx.createBiquadFilter();
  refillFilter.type = "highpass";
  refillFilter.frequency.value = 3200;
  const refillGain = ctx.createGain();
  refillGain.gain.setValueAtTime(0.0001, t + 1.7);
  refillGain.gain.exponentialRampToValueAtTime(0.045, t + 2.0);
  refillGain.gain.setValueAtTime(0.045, t + 3.2);
  refillGain.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
  refill.connect(refillFilter);
  refillFilter.connect(refillGain);
  refillGain.connect(masterGain);
  refill.start(t + 1.7);
  refill.stop(t + 3.65);
  const flap = ctx.createOscillator();
  flap.type = "sine";
  flap.frequency.setValueAtTime(120, t + 3.55);
  flap.frequency.exponentialRampToValueAtTime(64, t + 3.68);
  const flapGain = envGain(ctx, t + 3.55, 0.09, 0.006, t + 3.72);
  flap.connect(flapGain);
  flap.start(t + 3.55);
  flap.stop(t + 3.74);
}

// --- Geladeira: vidro batendo ao abrir --------------------------------------
//
// Refeita com referência de síntese (Rafa, 23/12/2026: o som anterior
// não parecia geladeira abrindo): porta de geladeira de verdade tem
// três camadas — a vedação de borracha descolando com um sopro curto,
// o baque surdo da porta e, com o balanço, as garrafas de vidro
// tilintando umas nas outras. Vidro de verdade soa em parciais
// inarmônicos (1, 2,74 e 5,43× a fundamental) com queda rápida — é
// isso que separa "vidro" de "sinetinha". De fundo, bem baixinho, o
// zumbido do motor que aparece quando a porta abre.

export function playFridgeGlass(): void {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  markSound();
  const t = now(ctx);

  // 1. A vedação descola: sopro curto de ar + estalinho de borracha.
  const seal = ctx.createBufferSource();
  seal.buffer = noiseBuffer(ctx, 0.09);
  const sealFilter = ctx.createBiquadFilter();
  sealFilter.type = "bandpass";
  sealFilter.frequency.value = 850;
  sealFilter.Q.value = 0.7;
  const sealGain = envGain(ctx, t, 0.11, 0.006, t + 0.09);
  seal.connect(sealFilter);
  sealFilter.connect(sealGain);
  seal.start(t);
  seal.stop(t + 0.1);
  const pop = ctx.createOscillator();
  pop.type = "sine";
  pop.frequency.setValueAtTime(165, t);
  pop.frequency.exponentialRampToValueAtTime(68, t + 0.09);
  const popGain = envGain(ctx, t, 0.16, 0.005, t + 0.11);
  pop.connect(popGain);
  pop.start(t);
  pop.stop(t + 0.12);

  // 2. Baque surdo da porta chegando no fim do curso.
  const thud = ctx.createOscillator();
  thud.type = "sine";
  thud.frequency.setValueAtTime(118, t + 0.16);
  thud.frequency.exponentialRampToValueAtTime(64, t + 0.3);
  const thudGain = envGain(ctx, t + 0.16, 0.17, 0.006, t + 0.34);
  thud.connect(thudGain);
  thud.start(t + 0.16);
  thud.stop(t + 0.36);

  // 3. Zumbido do motor/compressor, baixinho, enquanto a porta está
  // aberta — some em ~1,2s.
  const hum = ctx.createOscillator();
  hum.type = "sine";
  hum.frequency.value = 110;
  const hum2 = ctx.createOscillator();
  hum2.type = "triangle";
  hum2.frequency.value = 220;
  const humGain = ctx.createGain();
  humGain.gain.setValueAtTime(0.0001, t + 0.1);
  humGain.gain.exponentialRampToValueAtTime(0.028, t + 0.35);
  humGain.gain.setValueAtTime(0.028, t + 0.9);
  humGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
  hum.connect(humGain);
  hum2.connect(humGain);
  humGain.connect(masterGain);
  hum.start(t + 0.1);
  hum.stop(t + 1.3);
  hum2.start(t + 0.1);
  hum2.stop(t + 1.3);

  // 4. Garrafas tilintando com o balanço da porta: parciais
  // inarmônicos de vidro, queda exponencial, alturas um pouco
  // diferentes a cada batida (garrafas diferentes).
  const clinks: Array<{ at: number; freq: number; peak: number }> = [
    { at: 0.13, freq: 1975, peak: 0.13 },
    { at: 0.17, freq: 2489, peak: 0.09 },
    { at: 0.3, freq: 1760, peak: 0.1 },
    { at: 0.47, freq: 2217, peak: 0.06 },
    { at: 0.52, freq: 2637, peak: 0.045 },
  ];
  for (const clink of clinks) {
    const start = t + clink.at;
    const partials: Array<{ ratio: number; peso: number; dur: number }> = [
      { ratio: 1, peso: 1, dur: 0.28 },
      { ratio: 2.74, peso: 0.42, dur: 0.16 },
      { ratio: 5.43, peso: 0.16, dur: 0.08 },
    ];
    for (const partial of partials) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = clink.freq * partial.ratio;
      const gain = envGain(
        ctx,
        start,
        clink.peak * partial.peso,
        0.003,
        start + partial.dur,
      );
      osc.connect(gain);
      osc.start(start);
      osc.stop(start + partial.dur + 0.02);
    }
  }
}

// --- Banheira: água de chuveiro correndo -------------------------------------

let showerNodes: { source: AudioBufferSourceNode; gain: GainNode } | null =
  null;

function stopAllLoops(): void {
  if (showerNodes && audioCtx) {
    try {
      const t = audioCtx.currentTime;
      showerNodes.gain.gain.cancelScheduledValues(t);
      showerNodes.gain.gain.setValueAtTime(showerNodes.gain.gain.value, t);
      showerNodes.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      showerNodes.source.stop(t + 0.3);
    } catch {
      // Já parou.
    }
    showerNodes = null;
  }
}

export function playShower(): void {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  markSound();
  stopAllLoops();
  const t = now(ctx);
  const duration = 2.9;

  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, duration);
  source.loop = false;

  // Água correndo: ruído filtrado no meio-agudo, com respingo por cima.
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 2600;
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 480;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.2, t + 0.28);
  gain.gain.setValueAtTime(0.2, t + duration - 0.75);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  // Respingo: tremulação rápida e rasa no volume.
  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 11;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.028;
  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);

  source.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(masterGain);
  source.start(t);
  source.stop(t + duration);
  lfo.start(t);
  lfo.stop(t + duration);
  showerNodes = { source, gain };
  window.setTimeout(() => {
    if (showerNodes?.source === source) showerNodes = null;
  }, duration * 1000 + 60);
}

// --- Tapete: o riso dele (voz única do Fantasminha) ---------------------------
//
// Riso genérico, unissex e baixinho. Refeito com referência de
// síntese de voz (Rafa, 23/12/2026: o riso anterior não parecia
// riso): cinco sílabas curtas com contorno de altura de riso de
// verdade, voz de serra passando por dois formantes (é o par de
// formantes que faz soar "voz" e não "apito"), vibrato rápido de
// riso contido e um fiapo de sopro em cada sílaba. Sempre igual:
// esta é a voz dele rindo, a mesma em toda run, e só toca no lazer
// do tapete — nunca vira fala nem outro personagem usa.

export function playGiggle(): void {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  markSound();
  const t = now(ctx);
  // Cinco sílabas de riso ("hi-hi-hi-hi-ha"): sobem um pouquinho no
  // meio e caem no fim, que nem riso de verdade. A última é mais
  // longa e mais baixa — o riso acabando.
  const syllables: Array<{ at: number; freq: number; dur: number; peak: number }> = [
    { at: 0, freq: 512, dur: 0.085, peak: 0.1 },
    { at: 0.105, freq: 548, dur: 0.085, peak: 0.115 },
    { at: 0.21, freq: 528, dur: 0.085, peak: 0.11 },
    { at: 0.315, freq: 486, dur: 0.09, peak: 0.1 },
    { at: 0.43, freq: 428, dur: 0.14, peak: 0.085 },
  ];
  for (const syl of syllables) {
    const start = t + syl.at;
    // Voz: serra (rica em harmônicos, que nem corda vocal) passando
    // por DOIS formantes — é o par de formantes que faz soar "voz"
    // e não "apito": um grave (~730 Hz, boca abrindo) e um médio
    // (~1090 Hz). Os dois deslizam um pouco dentro da sílaba.
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(syl.freq * 1.12, start);
    osc.frequency.exponentialRampToValueAtTime(syl.freq * 0.9, start + syl.dur);
    // Tremidinha do riso: vibrato rápido e raso na altura.
    const vibrato = ctx.createOscillator();
    vibrato.type = "sine";
    vibrato.frequency.value = 13;
    const vibratoGain = ctx.createGain();
    vibratoGain.gain.value = syl.freq * 0.018;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc.frequency);

    const formant1 = ctx.createBiquadFilter();
    formant1.type = "bandpass";
    formant1.Q.value = 1.1;
    formant1.frequency.setValueAtTime(690, start);
    formant1.frequency.exponentialRampToValueAtTime(760, start + syl.dur);
    const formant2 = ctx.createBiquadFilter();
    formant2.type = "bandpass";
    formant2.Q.value = 1.6;
    formant2.frequency.setValueAtTime(1150, start);
    formant2.frequency.exponentialRampToValueAtTime(1020, start + syl.dur);
    const formant1Gain = ctx.createGain();
    formant1Gain.gain.value = 0.85;
    const formant2Gain = ctx.createGain();
    formant2Gain.gain.value = 0.5;

    // Baixinho de propósito: é um risinho, não uma gargalhada.
    const gain = envGain(ctx, start, syl.peak, 0.014, start + syl.dur + 0.02);
    osc.connect(formant1);
    formant1.connect(formant1Gain);
    formant1Gain.connect(gain);
    osc.connect(formant2);
    formant2.connect(formant2Gain);
    formant2Gain.connect(gain);
    osc.start(start);
    osc.stop(start + syl.dur + 0.03);
    vibrato.start(start);
    vibrato.stop(start + syl.dur + 0.03);

    // Sopro da sílaba: um fiapo de ruído junto da voz, que nem o ar
    // escapando entre os dentes a cada "hi".
    const breath = ctx.createBufferSource();
    breath.buffer = noiseBuffer(ctx, syl.dur);
    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = "bandpass";
    breathFilter.frequency.value = 1600;
    breathFilter.Q.value = 0.7;
    const breathGain = envGain(ctx, start, syl.peak * 0.22, 0.01, start + syl.dur);
    breath.connect(breathFilter);
    breathFilter.connect(breathGain);
    breath.start(start);
    breath.stop(start + syl.dur + 0.01);
  }
  // Sopro final, quase um suspiro de quem acabou de rir.
  const breath = ctx.createBufferSource();
  breath.buffer = noiseBuffer(ctx, 0.18);
  const breathFilter = ctx.createBiquadFilter();
  breathFilter.type = "bandpass";
  breathFilter.frequency.value = 1300;
  breathFilter.Q.value = 0.6;
  const breathStart = t + 0.6;
  const breathGain = envGain(ctx, breathStart, 0.02, 0.025, breathStart + 0.18);
  breath.connect(breathFilter);
  breathFilter.connect(breathGain);
  breath.start(breathStart);
  breath.stop(breathStart + 0.19);
}

// --- Mapa necessidade → som do objeto ----------------------------------------
//
// Todos os objetos interativos tocam o MESMO som: o toque suave da
// cama (playSleepSoft), a pedido da Rafa (23/12/2026). O parâmetro
// fica só para quem chama não precisar mudar; o som não depende mais
// da necessidade. As sínteses próprias de cada objeto (descarga,
// vidro da geladeira, chuveiro, riso do tapete) continuam definidas
// acima, sem uso, para o caso de a Guardiã querer voltar atrás.

export function playNeedSound(_key: NeedSoundKey): void {
  playSleepSoft();
}

export function needSoundForActivity(
  activity: string,
): NeedSoundKey | null {
  switch (activity) {
    case "banheiro":
      return "banheiro";
    case "comendo":
      return "fome";
    case "banho":
      return "banho";
    case "lazer":
      return "lazer";
    case "dormindo":
      return "sono";
    default:
      return null;
  }
}
