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
  maxBrilho: 100,
  corPlato: "#e2e8f0",
  minInicioPlato: 9 * 60,        // 09:00
  minFimPlato: 17 * 60,          // 17:00
  duracaoFadeIn: 60,             // 60 min antes do platô
  duracaoFadeOut: 90,            // 90 min após o platô
  minFimNoturno: 21 * 60,        // 21:00
  brilhoNoturno: 5,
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
};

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

  // Evita sobrescrever edições locais com o V2 após o carregamento inicial
  const initialConfigLoaded = useRef(false);

  const server = process.env.NEXT_PUBLIC_BLYNK_SERVER || "blynk.cloud";
  const token = process.env.NEXT_PUBLIC_BLYNK_TOKEN;

  // 1. Carrega a configuração salva (V2) apenas UMA VEZ ao abrir a página
  useEffect(() => {
    if (!token || initialConfigLoaded.current) return;

    fetch(`https://${server}/external/api/get?token=${token}&V2`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.text() : null))
      .then((rawV2) => {
        if (rawV2 && rawV2.startsWith("{") && !initialConfigLoaded.current) {
          const cfgData = JSON.parse(rawV2);
          setConfig((prev) => ({
            ...DEFAULT_CONFIG,
            ...prev,
            ...cfgData,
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
        }
      })
      .catch(() => {
        // Mantém DEFAULT_CONFIG em caso de falha transitória
      });
  }, [server, token]);

  // 2. Polling único do V0 (apenas quando a aba está visível)
  const fetchBlynkState = useCallback(async () => {
    if (!token) {
      setStatus("local");
      return;
    }

    // Não gasta cota do Blynk se a aba estiver em segundo plano ou tela bloqueada
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }

    try {
      const resTelemetry = await fetch(
        `https://${server}/external/api/get?token=${token}&V0`,
        { cache: "no-store" }
      );

      if (resTelemetry.ok) {
        setStatus("online");
        const rawV0 = await resTelemetry.text();
        if (rawV0 && rawV0.startsWith("{")) {
          const data = JSON.parse(rawV0);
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
  }, [server, token]);

  useEffect(() => {
    if (!token) {
      setStatus("local");
      return;
    }

    setStatus("connecting");
    fetchBlynkState();

    // Polling lento: cada GET conta na cota do Blynk
    const delay = 1000 * 60;
    const interval = setInterval(fetchBlynkState, delay);

    // Atualiza imediatamente ao voltar para a aba
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchBlynkState();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [token, fetchBlynkState]);

  const sendCommand = useCallback(
    async (cmd: string, extraPayload: Record<string, unknown> = {}) => {
      // Atualização otimista imediata na UI
      setTelemetry((prev) => {
        if (cmd === "toggle_filtro") return { ...prev, filtro: !prev.filtro };
        if (cmd === "toggle_co2") return { ...prev, co2: !prev.co2 };
        if (cmd === "toggle_aquecedor") return { ...prev, aquecedor: !prev.aquecedor };
        if (cmd === "toggle_chiller") return { ...prev, chiller: !prev.chiller };
        if (cmd === "toggle_luz")
          return { ...prev, autoLuz: false, luzLigada: !prev.luzLigada };
        if (cmd === "auto_luz") return { ...prev, autoLuz: true };
        return prev;
      });

      if (!token) return;

      const payload = encodeURIComponent(JSON.stringify({ cmd, ...extraPayload }));
      try {
        await fetch(`https://${server}/external/api/update?token=${token}&V1=${payload}`);
        setTimeout(fetchBlynkState, 800);
      } catch {
        // Ignora erro transitório de rede
      }
    },
    [server, token, fetchBlynkState]
  );

  const saveConfigToEsp = useCallback(
    async (nextConfig: PhotoperiodConfig) => {
      setConfig(nextConfig);
      initialConfigLoaded.current = true;

      if (!token) return;

      const cmdPayload = encodeURIComponent(
        JSON.stringify({ cmd: "set_fotoperiodo", ...nextConfig })
      );
      const cfgPayload = encodeURIComponent(JSON.stringify(nextConfig));

      try {
        await Promise.all([
          fetch(`https://${server}/external/api/update?token=${token}&V2=${cfgPayload}`),
          fetch(`https://${server}/external/api/update?token=${token}&V1=${cmdPayload}`),
        ]);
      } catch {
        // Ignora erro transitório de rede
      }
    },
    [server, token]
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