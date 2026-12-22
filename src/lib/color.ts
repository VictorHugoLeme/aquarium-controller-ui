// Utilitários de cor RGBW. Formato canônico: "#rrggbbww" (minúsculo),
// onde o último byte é o canal W (branco) da fita SK6812 — nunca transparência.

export const RGBW_PRESETS = [
  { label: "Neutro", hex: "#e2e8f080" },
  { label: "Quente", hex: "#f0c89040" },
  { label: "Frio", hex: "#c8d8f060" },
  { label: "Rosa", hex: "#f0c0d840" },
  { label: "Azul Lunar", hex: "#0033ff00" },
  { label: "Ciano", hex: "#00c8ff10" },
  { label: "Âmbar", hex: "#ff780000" },
  { label: "Branco W", hex: "#000000ff" },
] as const;

const HEX8 = /^#[0-9a-fA-F]{8}$/;
const HEX6 = /^#[0-9a-fA-F]{6}$/;

export function isCorRGBW(cor: unknown): cor is string {
  return typeof cor === "string" && (HEX8.test(cor) || HEX6.test(cor));
}

export function normalizarCorRGBW(cor: unknown, fallback = "#e2e8f080"): string {
  if (typeof cor !== "string") return fallback;
  if (HEX8.test(cor)) return cor.toLowerCase();
  if (HEX6.test(cor)) return `${cor.toLowerCase()}00`;
  return fallback;
}

export function byteHex(valor: number): string {
  return Math.max(0, Math.min(255, Math.round(valor)))
    .toString(16)
    .padStart(2, "0");
}

export interface RGBW {
  r: number;
  g: number;
  b: number;
  w: number;
}

export function hexParaRGBW(hex: string): RGBW {
  const h = normalizarCorRGBW(hex);
  return {
    r: Number.parseInt(h.slice(1, 3), 16),
    g: Number.parseInt(h.slice(3, 5), 16),
    b: Number.parseInt(h.slice(5, 7), 16),
    w: Number.parseInt(h.slice(7, 9), 16),
  };
}

export function rgbwParaHex({ r, g, b, w }: RGBW): string {
  return `#${byteHex(r)}${byteHex(g)}${byteHex(b)}${byteHex(w)}`;
}

/** h: 0..360, s/v: 0..1 */
export interface HSV {
  h: number;
  s: number;
  v: number;
}

export function rgbParaHsv(r: number, g: number, b: number): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvParaRgb({ h, s, v }: HSV): { r: number; g: number; b: number } {
  const c = v * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = v - c;
  return {
    r: Math.round((rgb[0] + m) * 255),
    g: Math.round((rgb[1] + m) * 255),
    b: Math.round((rgb[2] + m) * 255),
  };
}

/**
 * Aproximação visual de uma cor RGBW em CSS: o canal W clareia a cor RGB
 * em direção a um branco levemente quente (LED W da SK6812 ≈ 4000–6500K).
 */
export function corRGBWParaCss(hex: string): string {
  const { r, g, b, w } = hexParaRGBW(hex);
  const k = (w / 255) * 0.75;
  const mix = (c: number, alvo: number) => Math.round(c + (alvo - c) * k);
  return `rgb(${mix(r, 255)}, ${mix(g, 246)}, ${mix(b, 232)})`;
}
