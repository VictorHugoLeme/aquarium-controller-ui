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
  maxBrilho: 70,
  corPlato: "#e6edf7",
  minInicioPlato: 9 * 60,
  minFimPlato: 17 * 60,
  duracaoFadeIn: 60,
  duracaoFadeOut: 90,
  minFimNoturno: 21 * 60,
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
  cena: 0,
  chaves: [1, 1, 1, 1],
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

function parseBlynkPinPayload<T>(
  rawText: string,
  pinKey: "V0" | "V2"
): Partial<T> | null {
  if (!rawText || !rawText.startsWith("{")) return null;
  const outer = JSON.parse(rawText) as Record<string, unknown>;
  const innerRaw = typeof outer[pinKey] === "string" ? (outer[pinKey] as string) : null;
  if (innerRaw && innerRaw.startsWith("{")) {
    return JSON.parse(innerRaw) as Partial<T>;
  }
  return outer as Partial<T>;
}

export function useAquariumBlynk() {
  const [status, setStatus] = useState<"online" | "connecting" | "local">("local");
  const [needsAuth, setNeedsAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<AquariumTelemetry>(DEFAULT_TELEMETRY);
  const [config, setConfig] = useState<PhotoperiodConfig>(DEFAULT_CONFIG);
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>(() =>
    buildInitialHistory(DEFAULT_CONFIG)
  );

  const initialConfigLoaded = useRef(false);
  const ignorePollingUntil = useRef(0);
  const pendingTimeouts = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearPendingTimeouts = useCallback(() => {
    pendingTimeouts.current.forEach((id) => clearTimeout(id));
    pendingTimeouts.current = [];
  }, []);

  const loadInitialConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/blynk?pin=V2", { cache: "no-store" });
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) return;

      const rawV2 = await res.text();
      const cfgData = parseBlynkPinPayload<PhotoperiodConfig>(rawV2, "V2");
      if (cfgData && !initialConfigLoaded.current) {
        const { V2: _ignored, ...cleanCfg } = cfgData as Partial<PhotoperiodConfig> & {
          V2?: unknown;
        };
        setConfig((prev) => ({
          ...DEFAULT_CONFIG,
          ...prev,
          ...cleanCfg,
          autoLuz: Boolean(cleanCfg.autoLuz ?? prev.autoLuz ?? DEFAULT_CONFIG.autoLuz),
          nuvensAuto: Boolean(
            cleanCfg.nuvensAuto ?? prev.nuvensAuto ?? DEFAULT_CONFIG.nuvensAuto
          ),
        }));
      }
    } catch {
      // Mantém config padrão em caso de falha transitória
    }
  }, []);

  const fetchBlynkState = useCallback(async (force = false) => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    if (!force && Date.now() < ignorePollingUntil.current) {
      return;
    }

    try {
      const res = await fetch("/api/blynk?pin=V0", { cache: "no-store" });

      if (res.status === 401) {
        setNeedsAuth(true);
        setStatus("connecting");
        return;
      }

      if (res.status === 503) {
        setNeedsAuth(false);
        setStatus("local");
        return;
      }

      if (!res.ok) {
        setStatus("connecting");
        return;
      }

      setNeedsAuth(false);
      setStatus("online");
      const rawV0 = await res.text();
      const data = parseBlynkPinPayload<AquariumTelemetry>(rawV0, "V0");

      if (data) {
        setTelemetry((prev) => {
          const next: AquariumTelemetry = { ...prev, ...data };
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
    } catch {
      setStatus("connecting");
    }
  }, []);

  useEffect(() => {
    loadInitialConfig();
    fetchBlynkState(true);

    const interval = setInterval(() => fetchBlynkState(false), 12000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchBlynkState(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      clearPendingTimeouts();
    };
  }, [loadInitialConfig, fetchBlynkState, clearPendingTimeouts]);

  const loginWithPassword = useCallback(
    async (password: string) => {
      setAuthError(null);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setAuthError(errData.error || "Senha incorreta.");
        return false;
      }

      setNeedsAuth(false);
      await loadInitialConfig();
      await fetchBlynkState(true);
      return true;
    },
    [loadInitialConfig, fetchBlynkState]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setNeedsAuth(true);
  }, []);

  const sendCommand = useCallback(
    async (cmd: string, extraPayload: Record<string, unknown> = {}) => {
      ignorePollingUntil.current = Date.now() + 3000;
      clearPendingTimeouts();

      setTelemetry((prev) => {
        if (cmd === "toggle_filtro") return { ...prev, filtro: !prev.filtro };
        if (cmd === "toggle_co2") return { ...prev, co2: !prev.co2 };
        if (cmd === "toggle_aquecedor") return { ...prev, aquecedor: !prev.aquecedor };
        if (cmd === "toggle_chiller") return { ...prev, chiller: !prev.chiller };
        if (cmd === "toggle_luz")
          return {
            ...prev,
            autoLuz: false,
            luzLigada: !prev.luzLigada,
            cena: !prev.luzLigada ? 1 : prev.cena,
          };
        if (cmd === "auto_luz") return { ...prev, autoLuz: true, cena: 0 };
        if (cmd === "set_manual") {
          const br = Number(extraPayload.brilho ?? prev.brilho);
          return {
            ...prev,
            autoLuz: false,
            luzLigada: br > 0,
            brilho: br,
            cena: 1,
          };
        }
        if (cmd === "set_spot") {
          return {
            ...prev,
            autoLuz: false,
            luzLigada: true,
            brilho: Number(extraPayload.brilho ?? prev.brilho),
            cena: 2,
          };
        }
        if (cmd === "set_cena") {
          const mapaCenas: Record<string, number> = {
            circadiano: 0,
            manual: 1,
            spot: 2,
            nuvens: 3,
            manutencao: 4,
            tempestade: 5,
          };
          const nome = String(extraPayload.nome ?? "circadiano");
          const idx = mapaCenas[nome] ?? 0;
          return {
            ...prev,
            autoLuz: idx === 0,
            luzLigada: true,
            cena: idx,
          };
        }
        return prev;
      });

      try {
        const res = await fetch("/api/blynk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pin: "V1",
            value: JSON.stringify({ cmd, ...extraPayload }),
          }),
        });

        if (res.status === 401) {
          setNeedsAuth(true);
          return;
        }

        const t1 = setTimeout(() => fetchBlynkState(true), 1200);
        const t2 = setTimeout(() => fetchBlynkState(true), 2500);
        pendingTimeouts.current.push(t1, t2);
      } catch {
        // Ignora falha transitória de rede
      }
    },
    [fetchBlynkState, clearPendingTimeouts]
  );

  const saveConfigToEsp = useCallback(
    async (nextConfig: PhotoperiodConfig) => {
      const { V2: _ignored, ...cleanConfig } = nextConfig as PhotoperiodConfig & {
        V2?: unknown;
      };
      setConfig(cleanConfig);
      initialConfigLoaded.current = true;
      ignorePollingUntil.current = Date.now() + 3500;
      clearPendingTimeouts();

      try {
        const res = await fetch("/api/blynk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pin: "V1",
            value: JSON.stringify({ cmd: "set_fotoperiodo", ...cleanConfig }),
          }),
        });

        if (res.status === 401) {
          setNeedsAuth(true);
          return;
        }

        const t1 = setTimeout(() => fetchBlynkState(true), 1400);
        pendingTimeouts.current.push(t1);
      } catch {
        // Ignora falha transitória de rede
      }
    },
    [fetchBlynkState, clearPendingTimeouts]
  );

  return {
    status,
    needsAuth,
    authError,
    loginWithPassword,
    logout,
    telemetry,
    config,
    history,
    setConfig,
    sendCommand,
    saveConfigToEsp,
  };
}