"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  AquariumTelemetry,
  PhotoperiodConfig,
  TelemetryHistoryPoint,
} from "@/types/aquarium";
import { evaluateSolarState } from "@/lib/solarMath";

export const DEFAULT_CONFIG: PhotoperiodConfig = {
  autoLuz: true,
  nuvensAuto: true,
  maxBrilho: 100,
  corPlato: "#e2e8f0",
  minInicioPlato: 9 * 60,        // 09:00
  minFimPlato: 17 * 60,          // 17:00
  duracaoFadeIn: 60,             // 60 min antes do platô
  duracaoFadeOut: 90,            // 90 min após o platô
  minFimNoturno: 21 * 60,        // 21:00
  brilhoNoturno: 10,
  co2Auto: true,
  co2AntecipacaoMin: 60,
  co2DesligarAntesMin: 45,
  tempAlvo: 25.5,
  histerese: 0.4,
};

const DEFAULT_TELEMETRY: AquariumTelemetry = {
  temp: 25.4,
  brilho: 68,
  autoLuz: true,
  luzLigada: true,
  filtro: true,
  co2: true,
  aquecedor: false,
  chiller: false,
  cena: 0,
  chaves: [1, 1, 1, 1],
};

function parseBlynkPinPayload<T>(rawText: string, pinKey: "V0" | "V2"): T | null {
  if (!rawText || !rawText.startsWith("{")) return null;
  const outer = JSON.parse(rawText);
  const innerRaw = typeof outer[pinKey] === "string" ? outer[pinKey] : null;
  return (innerRaw && innerRaw.startsWith("{") ? JSON.parse(innerRaw) : outer) as T;
}

function buildInitialHistory(cfg: PhotoperiodConfig): TelemetryHistoryPoint[] {
  const points: TelemetryHistoryPoint[] = [];
  for (let m = 0; m < 1440; m += 30) {
    const solar = evaluateSolarState(m, cfg);
    const ambientWave = Math.sin(((m - 480) / 1440) * Math.PI * 2) * 0.45;
    const temp = Number((cfg.tempAlvo + ambientWave).toFixed(1));

    points.push({
      minuteOfDay: m,
      temp,
      aquecedor: temp < cfg.tempAlvo - cfg.histerese + 0.1,
      chiller: temp > cfg.tempAlvo + cfg.histerese - 0.1,
      co2: solar.co2Active,
      luzBrilho: Math.round(solar.brightness),
    });
  }
  return points;
}

export function useAquariumBlynk() {
  const [status, setStatus] = useState<"online" | "connecting" | "local">("local");
  const [telemetry, setTelemetry] = useState<AquariumTelemetry>(DEFAULT_TELEMETRY);
  const [config, setConfig] = useState<PhotoperiodConfig>(DEFAULT_CONFIG);
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>(() =>
    buildInitialHistory(DEFAULT_CONFIG)
  );

  const initialConfigLoaded = useRef(false);
  // Protege a atualização otimista contra leituras antigas logo após um clique
  const ignorePollingUntil = useRef<number>(0);
  const pendingTimeouts = useRef<ReturnType<typeof setTimeout>[]>([]);

  const server = process.env.NEXT_PUBLIC_BLYNK_SERVER || "blynk.cloud";
  const token = process.env.NEXT_PUBLIC_BLYNK_TOKEN;

  // 1. Carrega a configuração salva (V2) apenas UMA VEZ ao abrir a página
  useEffect(() => {
    if (!token || initialConfigLoaded.current) return;

    fetch(`https://${server}/external/api/get?token=${token}&V2&_t=${Date.now()}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.text() : null))
      .then((rawV2) => {
        if (!rawV2 || initialConfigLoaded.current) return;
        const cfgData = parseBlynkPinPayload<Partial<PhotoperiodConfig>>(rawV2, "V2");
        if (!cfgData) return;

        setConfig((prev) => ({
          ...DEFAULT_CONFIG,
          ...prev,
          ...cfgData,
          autoLuz: Boolean(cfgData.autoLuz ?? prev.autoLuz ?? DEFAULT_CONFIG.autoLuz),
          nuvensAuto: Boolean(
            cfgData.nuvensAuto ?? prev.nuvensAuto ?? DEFAULT_CONFIG.nuvensAuto
          ),
          minInicioPlato: Number(
            cfgData.minInicioPlato ?? prev.minInicioPlato ?? DEFAULT_CONFIG.minInicioPlato
          ),
          minFimPlato: Number(
            cfgData.minFimPlato ?? prev.minFimPlato ?? DEFAULT_CONFIG.minFimPlato
          ),
          duracaoFadeIn: Number(
            cfgData.duracaoFadeIn ?? prev.duracaoFadeIn ?? DEFAULT_CONFIG.duracaoFadeIn
          ),
          duracaoFadeOut: Number(
            cfgData.duracaoFadeOut ?? prev.duracaoFadeOut ?? DEFAULT_CONFIG.duracaoFadeOut
          ),
        }));
        initialConfigLoaded.current = true;
      })
      .catch(() => {
        // Mantém DEFAULT_CONFIG em caso de falha transitória
      });
  }, [server, token]);

  // 2. Polling do V0 com proteção contra cache e contra race condition pós-comando
  const fetchBlynkState = useCallback(
    async (force = false) => {
      if (!token) {
        setStatus("local");
        return;
      }

      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      if (!force && Date.now() < ignorePollingUntil.current) {
        return;
      }

      try {
        const resTelemetry = await fetch(
          `https://${server}/external/api/get?token=${token}&V0&_t=${Date.now()}`,
          { cache: "no-store" }
        );

        if (resTelemetry.ok) {
          setStatus("online");
          const rawV0 = await resTelemetry.text();
          const data = parseBlynkPinPayload<Partial<AquariumTelemetry>>(rawV0, "V0");

          if (data) {
            setTelemetry((prev) => {
              const next = { ...prev, ...data };
              const now = new Date();
              const minuteOfDay = now.getHours() * 60 + now.getMinutes();

              setHistory((prevHist) => [
                ...prevHist.slice(-95),
                {
                  minuteOfDay,
                  temp: Number(next.temp),
                  aquecedor: Boolean(next.aquecedor),
                  chiller: Boolean(next.chiller),
                  co2: Boolean(next.co2),
                  luzBrilho: Number(next.brilho ?? 0),
                },
              ]);

              return next;
            });
          }
        } else {
          setStatus("connecting");
        }
      } catch {
        setStatus("connecting");
      }
    },
    [server, token]
  );

  useEffect(() => {
    if (!token) {
      setStatus("local");
      return;
    }

    setStatus("connecting");
    fetchBlynkState(true);

    const interval = setInterval(() => fetchBlynkState(false), 12000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchBlynkState(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      pendingTimeouts.current.forEach(clearTimeout);
    };
  }, [token, fetchBlynkState]);

  const sendCommand = useCallback(
    async (cmd: string, extraPayload: Record<string, unknown> = {}) => {
      ignorePollingUntil.current = Date.now() + 3500;

      pendingTimeouts.current.forEach(clearTimeout);
      pendingTimeouts.current = [];

      // Atualização otimista imediata na UI (< 16ms)
      setTelemetry((prev) => {
        if (cmd === "toggle_filtro") return { ...prev, filtro: !prev.filtro };
        if (cmd === "toggle_co2") return { ...prev, co2: !prev.co2 };
        if (cmd === "toggle_aquecedor") return { ...prev, aquecedor: !prev.aquecedor };
        if (cmd === "toggle_chiller") return { ...prev, chiller: !prev.chiller };
        if (cmd === "toggle_luz")
          return { ...prev, autoLuz: false, luzLigada: !prev.luzLigada };
        if (cmd === "auto_luz") return { ...prev, autoLuz: true, cena: 0 };
        if (cmd === "set_spot") return { ...prev, autoLuz: false, luzLigada: true, cena: 2 };
        if (cmd === "set_cena") {
          const nome = String(extraPayload.nome ?? "");
          const mapaCenas: Record<string, number> = {
            circadiano: 0,
            spot: 2,
            nuvens: 3,
            manutencao: 4,
            tempestade: 5,
          };
          const cena = mapaCenas[nome] ?? prev.cena;
          return {
            ...prev,
            autoLuz: nome === "circadiano",
            luzLigada: true,
            cena,
          };
        }
        return prev;
      });

      if (!token) return;

      const payload = encodeURIComponent(JSON.stringify({ cmd, ...extraPayload }));
      try {
        await fetch(
          `https://${server}/external/api/update?token=${token}&V1=${payload}&_t=${Date.now()}`,
          { cache: "no-store" }
        );

        const t1 = setTimeout(() => fetchBlynkState(true), 1200);
        const t2 = setTimeout(() => fetchBlynkState(true), 2800);
        pendingTimeouts.current.push(t1, t2);
      } catch {
        fetchBlynkState(true);
      }
    },
    [server, token, fetchBlynkState]
  );

  const saveConfigToEsp = useCallback(
    async (nextConfig: PhotoperiodConfig) => {
      const { V2: _ignored, ...cleanConfig } = nextConfig as PhotoperiodConfig & { V2?: unknown };
      setConfig(cleanConfig);
      initialConfigLoaded.current = true;
      ignorePollingUntil.current = Date.now() + 3500;
  
      if (!token) return;
  
      const cmdPayload = encodeURIComponent(
        JSON.stringify({ cmd: "set_fotoperiodo", ...cleanConfig })
      );
  
      try {
        await fetch(
          `https://${server}/external/api/update?token=${token}&V1=${cmdPayload}&_t=${Date.now()}`
        );
        const t1 = setTimeout(() => fetchBlynkState(true), 1400);
        pendingTimeouts.current.push(t1);
      } catch {
        // Ignora erro transitório de rede
      }
    },
    [server, token, fetchBlynkState]
  );

  return {
    status,
    telemetry,
    config,
    history,
    setConfig,
    sendCommand,
    saveConfigToEsp,
  };
}