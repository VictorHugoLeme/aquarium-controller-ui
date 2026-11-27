import { PhotoperiodConfig } from "@/types/aquarium";

export interface SolarPointState {
  brightness: number;
  hexColor: string;
  phaseLabel: string;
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

function lerpHex(hexA: string, hexB: string, t: number): string {
  const factor = Math.max(0, Math.min(1, t));
  const parse = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const r = Math.round(r1 + (r2 - r1) * factor);
  const g = Math.round(g1 + (g2 - g1) * factor);
  const b = Math.round(b1 + (b2 - b1) * factor);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function evaluateSolarState(
  minuteOfDay: number,
  cfg: PhotoperiodConfig
): SolarPointState {
  const fimManha = cfg.minInicioManha + cfg.duracaoManha;
  const fimTarde = cfg.minInicioTarde + cfg.duracaoTarde;
  const co2StartMin = Math.max(0, fimManha - cfg.co2AntecipacaoMin);
  const co2EndMin = Math.max(co2StartMin, cfg.minInicioTarde - cfg.co2DesligarAntesMin);
  const co2Active = minuteOfDay >= co2StartMin && minuteOfDay < co2EndMin;

  const cOff = "#232730";
  const cSunrise = "#e08e55";
  const cDay = "#e2e8f0";
  const cSunset = "#d96b43";
  const cMoon = "#5b7cfa";

  if (minuteOfDay < cfg.minInicioManha) {
    return { brightness: 0, hexColor: cOff, phaseLabel: "Repouso Noturno", co2Active, co2StartMin, co2EndMin };
  }
  if (minuteOfDay < fimManha) {
    const p = (minuteOfDay - cfg.minInicioManha) / Math.max(1, cfg.duracaoManha);
    return {
      brightness: p * cfg.maxBrilho,
      hexColor: lerpHex(cSunrise, cDay, p),
      phaseLabel: "Rampa Matutina",
      co2Active,
      co2StartMin,
      co2EndMin,
    };
  }
  if (minuteOfDay < cfg.minInicioTarde) {
    return {
      brightness: cfg.maxBrilho,
      hexColor: cDay,
      phaseLabel: "Pleno Sol",
      co2Active,
      co2StartMin,
      co2EndMin,
    };
  }
  if (minuteOfDay < fimTarde) {
    const p = (minuteOfDay - cfg.minInicioTarde) / Math.max(1, cfg.duracaoTarde);
    return {
      brightness: cfg.maxBrilho - p * (cfg.maxBrilho - cfg.brilhoNoturno),
      hexColor: lerpHex(cDay, cSunset, p),
      phaseLabel: "Rampa Vespertina",
      co2Active,
      co2StartMin,
      co2EndMin,
    };
  }
  if (minuteOfDay < cfg.minFimNoturno) {
    return {
      brightness: cfg.brilhoNoturno,
      hexColor: cMoon,
      phaseLabel: "Luz Lunar",
      co2Active,
      co2StartMin,
      co2EndMin,
    };
  }
  return { brightness: 0, hexColor: cOff, phaseLabel: "Repouso Noturno", co2Active, co2StartMin, co2EndMin };
}