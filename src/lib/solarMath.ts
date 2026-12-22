import type { PhotoperiodConfig } from "@/types/aquarium";
import { type RGBW, corRGBWParaCss, hexParaRGBW, normalizarCorRGBW, rgbwParaHex } from "@/lib/color";

// =============================================================================
// Espelho da iluminação circadiana do firmware (aquarium-esp32):
//   - timing:  src/lighting.cpp → LightingEngine::calcularPixelCircadiano
//   - cores:   src/circadian_colors.cpp → NASCER / POR
// Avaliado no LED central (x = 0,5), com o sol varrendo da esquerda p/ direita.
// Ao alterar constantes/tabelas no firmware, altere aqui também.
// =============================================================================

const DESLOCAMENTO_NASCER_MIN = 45; // DURACAO_DESLOCAMENTO_NASCER
const DESLOCAMENTO_POR_MIN = 60; // DURACAO_DESLOCAMENTO_POR
const APAGAR_NOTURNO_MIN = 20; // DURACAO_APAGAR_NOTURNO
const X_CENTRAL = 0.5;
const COR_NOTURNA = "#0000ff00"; // C_NOTURNO

type Keyframe = { p: number; cor: "plato" | "noite" | { r: number; g: number; b: number; wFrac: number } };

export const SUNRISE_KEYFRAMES: Keyframe[] = [
  { p: 0.0, cor: { r: 0xff, g: 0x28, b: 0x00, wFrac: 0.0 } }, // brasa
  { p: 0.25, cor: { r: 0xff, g: 0x6a, b: 0x08, wFrac: 0.0 } }, // laranja
  { p: 0.5, cor: { r: 0xff, g: 0xa8, b: 0x48, wFrac: 0.15 } }, // dourado
  { p: 0.75, cor: { r: 0xff, g: 0xd8, b: 0xa8, wFrac: 0.6 } }, // branco quente
  { p: 1.0, cor: "plato" },
];

export const SUNSET_KEYFRAMES: Keyframe[] = [
  { p: 0.0, cor: "plato" },
  { p: 0.25, cor: { r: 0xff, g: 0xd8, b: 0xa8, wFrac: 0.6 } }, // branco quente
  { p: 0.5, cor: { r: 0xff, g: 0xa0, b: 0x40, wFrac: 0.1 } }, // dourado
  { p: 0.7, cor: { r: 0xff, g: 0x4a, b: 0x10, wFrac: 0.0 } }, // laranja-avermelhado
  { p: 0.85, cor: { r: 0x2a, g: 0x1c, b: 0x78, wFrac: 0.0 } }, // índigo (hora azul)
  { p: 1.0, cor: "noite" },
];

function avaliarKeyframes(kfs: Keyframe[], progresso: number, plato: RGBW, noite: RGBW): RGBW {
  const cor = (k: Keyframe): RGBW =>
    k.cor === "plato"
      ? plato
      : k.cor === "noite"
      ? noite
      : { r: k.cor.r, g: k.cor.g, b: k.cor.b, w: Math.round(plato.w * k.cor.wFrac) };

  const x = Math.max(0, Math.min(1, Number.isFinite(progresso) ? progresso : 0));
  if (x <= kfs[0].p) return cor(kfs[0]);
  for (let i = 1; i < kfs.length; i++) {
    if (x <= kfs[i].p) {
      const a = cor(kfs[i - 1]);
      const b = cor(kfs[i]);
      const faixa = kfs[i].p - kfs[i - 1].p;
      const t = faixa > 0 ? (x - kfs[i - 1].p) / faixa : 1;
      const l = (u: number, v: number) => Math.round(u + (v - u) * t);
      return { r: l(a.r, b.r), g: l(a.g, b.g), b: l(a.b, b.b), w: l(a.w, b.w) };
    }
  }
  return cor(kfs[kfs.length - 1]);
}

const smoothstep = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

const norm1440 = (m: number) => ((m % 1440) + 1440) % 1440;

/** Mesma regra do firmware (minutoNaJanela): janela [início, fim) que pode cruzar a meia-noite. */
export function minutoNaJanela(minuto: number, inicio: number, fim: number): boolean {
  const m = norm1440(minuto);
  const i = norm1440(inicio);
  const f = norm1440(fim);
  if (i === f) return false;
  return i < f ? m >= i && m < f : m >= i || m < f;
}

export interface SolarPointState {
  brightness: number;
  /** Cor RGBW calculada pelo firmware (#rrggbbww) */
  hexColor: string;
  /** Aproximação CSS da cor RGBW (inclui o canal W) */
  cssColor: string;
  phaseLabel: string;
  sunriseStartMin: number;
  sunsetEndMin: number;
  co2Active: boolean;
  co2StartMin: number;
  co2EndMin: number;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function evaluateSolarState(minuteOfDay: number, cfg: PhotoperiodConfig): SolarPointState {
  const plato = hexParaRGBW(normalizarCorRGBW(cfg.corPlato, "#e2e8f000"));
  const noite = hexParaRGBW(COR_NOTURNA);

  const sunriseStartMin =
    cfg.minInicioPlato - cfg.duracaoFadeIn - DESLOCAMENTO_NASCER_MIN + X_CENTRAL * DESLOCAMENTO_NASCER_MIN;
  const sunsetStartMin = cfg.minFimPlato + X_CENTRAL * DESLOCAMENTO_POR_MIN;
  const sunsetEndMin = sunsetStartMin + cfg.duracaoFadeOut;

  const co2StartMin = norm1440(cfg.minInicioPlato - cfg.co2AntecipacaoMin);
  const co2EndMin = norm1440(cfg.minFimPlato - cfg.co2DesligarAntesMin);
  const co2Active = cfg.co2Auto && minutoNaJanela(minuteOfDay, co2StartMin, co2EndMin);

  const result = (brightness: number, cor: RGBW, phaseLabel: string): SolarPointState => {
    const hexColor = rgbwParaHex(cor);
    return {
      brightness,
      hexColor,
      cssColor: brightness > 0.01 ? corRGBWParaCss(hexColor) : "#232730",
      phaseLabel,
      sunriseStartMin,
      sunsetEndMin,
      co2Active,
      co2StartMin,
      co2EndMin,
    };
  };

  const m = minuteOfDay;
  const apagado: RGBW = { r: 0, g: 0, b: 0, w: 0 };

  // Fim da luz noturna (apaga em 20 min)
  if (m >= cfg.minFimNoturno) {
    const pOff = Math.max(0, Math.min(1, (m - cfg.minFimNoturno) / APAGAR_NOTURNO_MIN));
    if (pOff >= 1) return result(0, apagado, "Repouso Noturno");
    const br = cfg.brilhoNoturno * (1 - smoothstep(pOff));
    return result(br, br <= 0.01 ? apagado : noite, "Luz Lunar • Apagando");
  }

  // Nascer do sol
  if (m < cfg.minInicioPlato) {
    if (m < sunriseStartMin) return result(0, apagado, "Repouso Noturno");
    const p = (m - sunriseStartMin) / Math.max(1, cfg.duracaoFadeIn);
    return result(
      smoothstep(p) * cfg.maxBrilho,
      avaliarKeyframes(SUNRISE_KEYFRAMES, p, plato, noite),
      p < 1 ? "Nascer do Sol" : "Platô • Pleno Sol"
    );
  }

  // Platô
  if (m < cfg.minFimPlato || m < sunsetStartMin) {
    return result(cfg.maxBrilho, plato, "Platô • Pleno Sol");
  }

  // Pôr do sol → luz noturna
  const p = Math.max(0, Math.min(1, (m - sunsetStartMin) / Math.max(1, cfg.duracaoFadeOut)));
  if (p >= 1) return result(cfg.brilhoNoturno, noite, "Luz Lunar");
  const queda = 1 - Math.pow(1 - p, 1.8);
  return result(
    cfg.maxBrilho - queda * (cfg.maxBrilho - cfg.brilhoNoturno),
    avaliarKeyframes(SUNSET_KEYFRAMES, p, plato, noite),
    p < 0.7 ? "Pôr do Sol" : "Crepúsculo"
  );
}

/** Minuto simulado da demo rápida no ESP (mesma fórmula de obterMinutoIluminacao). */
export const DEMO_DURACAO_MS = 60_000;
export const DEMO_TIMEOUT_MS = 10 * 60_000;
const DEMO_ANTECEDENCIA_MIN = 30;

export function demoMinute(cfg: PhotoperiodConfig, decorridoMs: number): number {
  const inicio = cfg.minInicioPlato - cfg.duracaoFadeIn - DESLOCAMENTO_NASCER_MIN - DEMO_ANTECEDENCIA_MIN;
  const noCiclo = ((decorridoMs % DEMO_DURACAO_MS) + DEMO_DURACAO_MS) % DEMO_DURACAO_MS;
  return norm1440(inicio + (noCiclo * 1440) / DEMO_DURACAO_MS);
}
