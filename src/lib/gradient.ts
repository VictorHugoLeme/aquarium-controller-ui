// Gradiente estático ao longo da luminária. Compartilhado pela UI e pela API.
import { corRGBWParaCss, isCorRGBW, normalizarCorRGBW } from "@/lib/color";

export const GRADIENT_MIN_STOPS = 2;
export const GRADIENT_MAX_STOPS = 8; // espelha GRADIENTE_MAX_STOPS no firmware
export const GRADIENT_NAME_MAX = 40;

export interface GradientStop {
  /** posição 0..1 (0 = esquerda, 1 = direita da luminária) */
  p: number;
  /** cor #rrggbbww */
  c: string;
}

export interface GradientPreset {
  id: string;
  name: string;
  brilho: number;
  stops: GradientStop[];
  sortOrder: number;
  updatedAt: string;
}

export interface GradientPresetInput {
  name: string;
  brilho: number;
  stops: GradientStop[];
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function ordenarStops<T extends GradientStop>(stops: T[]): T[] {
  return [...stops].sort((a, b) => a.p - b.p);
}

export function validarStops(raw: unknown): ValidationResult<GradientStop[]> {
  if (!Array.isArray(raw)) return { ok: false, error: "stops deve ser uma lista" };
  if (raw.length < GRADIENT_MIN_STOPS || raw.length > GRADIENT_MAX_STOPS) {
    return {
      ok: false,
      error: `O gradiente precisa de ${GRADIENT_MIN_STOPS} a ${GRADIENT_MAX_STOPS} paradas`,
    };
  }
  const stops: GradientStop[] = [];
  for (const item of raw) {
    const p = (item as { p?: unknown })?.p;
    const c = (item as { c?: unknown })?.c;
    if (typeof p !== "number" || !Number.isFinite(p) || p < 0 || p > 1) {
      return { ok: false, error: "Posição da parada deve estar entre 0 e 1" };
    }
    if (!isCorRGBW(c)) return { ok: false, error: "Cor inválida (use #RRGGBB ou #RRGGBBAA)" };
    stops.push({ p: Math.round(p * 1000) / 1000, c: normalizarCorRGBW(c) });
  }
  return { ok: true, value: ordenarStops(stops) };
}

export function validarPresetInput(raw: unknown): ValidationResult<GradientPresetInput> {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Payload inválido" };
  const body = raw as Record<string, unknown>;

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 1 || name.length > GRADIENT_NAME_MAX) {
    return { ok: false, error: `Nome deve ter de 1 a ${GRADIENT_NAME_MAX} caracteres` };
  }

  const brilho = body.brilho;
  if (typeof brilho !== "number" || !Number.isInteger(brilho) || brilho < 0 || brilho > 100) {
    return { ok: false, error: "Brilho deve ser um inteiro de 0 a 100" };
  }

  const stops = validarStops(body.stops);
  if (!stops.ok) return stops;

  return { ok: true, value: { name, brilho, stops: stops.value } };
}

/** CSS linear-gradient aproximando as cores RGBW reais da fita. */
export function gradienteParaCss(stops: GradientStop[]): string {
  const ordenadas = ordenarStops(stops);
  if (ordenadas.length === 0) return "transparent";
  const partes = ordenadas.map((s) => `${corRGBWParaCss(s.c)} ${(s.p * 100).toFixed(1)}%`);
  return `linear-gradient(90deg, ${partes.join(", ")})`;
}

/** Payload MQTT do firmware: {"cmd":"set_gradiente","brilho":..,"stops":[{p,c}]} */
export function payloadSetGradiente(stops: GradientStop[], brilho: number) {
  return {
    brilho: Math.round(brilho),
    stops: ordenarStops(stops).map((s) => ({ p: Number(s.p.toFixed(3)), c: normalizarCorRGBW(s.c) })),
  };
}
