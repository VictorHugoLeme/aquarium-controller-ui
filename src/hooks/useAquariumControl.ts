"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import mqtt, { MqttClient } from "mqtt";
import {
  AquariumTelemetry,
  PhotoperiodConfig,
  TelemetryHistoryPoint,
} from "@/types/aquarium";

export type HistoryRange = "12h" | "24h" | "7d" | "30d" | "90d";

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

interface MqttSessionCreds {
  url: string;
  username?: string;
  password?: string;
}

interface TelemetrySeriesResponse {
  points: Array<{
    recordedAt: string;
    temp: number;
    brilho: number;
    filtro: boolean;
    co2: boolean;
    aquecedor: boolean;
    chiller: boolean;
  }>;
}

export function useAquariumControl() {
  const [status, setStatus] = useState<"online" | "connecting" | "local">("local");
  const [needsAuth, setNeedsAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<AquariumTelemetry>(DEFAULT_TELEMETRY);
  const [config, setConfig] = useState<PhotoperiodConfig>(DEFAULT_CONFIG);
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>([]);

  const clientRef = useRef<MqttClient | null>(null);
  const initialConfigLoaded = useRef(false);

  const loadHistoryFromSupabase = useCallback(async (range: HistoryRange = "24h") => {
    try {
      const res = await fetch(`/api/telemetry/series?range=${range}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) return;

      const data = (await res.json()) as TelemetrySeriesResponse;

      if (Array.isArray(data.points) && data.points.length > 0) {
        const mapped: TelemetryHistoryPoint[] = data.points.map((pt) => {
          const dt = new Date(pt.recordedAt);
          return {
            minuteOfDay: dt.getHours() * 60 + dt.getMinutes(),
            temp: Number(pt.temp),
            aquecedor: Boolean(pt.aquecedor),
            chiller: Boolean(pt.chiller),
            co2: Boolean(pt.co2),
            luzBrilho: Number(pt.brilho ?? 0),
          };
        });
        setHistory(mapped);
      }
    } catch {
      // Mantém o histórico atual em caso de falha transitória
    }
  }, []);

  const disconnectMqtt = useCallback(() => {
    if (clientRef.current) {
      clientRef.current.end(true);
      clientRef.current = null;
    }
  }, []);

  const connectMqtt = useCallback(async () => {
    disconnectMqtt();
    setStatus("connecting");

    try {
      const res = await fetch("/api/mqtt/session", { cache: "no-store" });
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
      await loadHistoryFromSupabase("24h");
      const creds = (await res.json()) as MqttSessionCreds;

      const client = mqtt.connect(creds.url, {
        username: creds.username || undefined,
        password: creds.password || undefined,
        reconnectPeriod: 5000,
        clean: true,
      });
      clientRef.current = client;

      client.on("connect", () => {
        setStatus("online");
        client.subscribe("aquario/status");
        client.subscribe("aquario/config");
      });

      client.on("reconnect", () => setStatus("connecting"));
      client.on("offline", () => setStatus("connecting"));
      client.on("error", () => setStatus("connecting"));

      client.on("message", (topic, message) => {
        try {
          const parsed = JSON.parse(message.toString());

          if (topic === "aquario/status" && parsed && typeof parsed === "object") {
            setTelemetry((prev) => {
              const next: AquariumTelemetry = { ...prev, ...parsed };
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
          } else if (
            topic === "aquario/config" &&
            parsed &&
            typeof parsed === "object" &&
            !initialConfigLoaded.current
          ) {
            setConfig((prev) => ({
              ...DEFAULT_CONFIG,
              ...prev,
              ...parsed,
              autoLuz: Boolean(parsed.autoLuz ?? prev.autoLuz ?? DEFAULT_CONFIG.autoLuz),
              nuvensAuto: Boolean(
                parsed.nuvensAuto ?? prev.nuvensAuto ?? DEFAULT_CONFIG.nuvensAuto
              ),
            }));
            initialConfigLoaded.current = true;
          }
        } catch {
          // Ignora payload malformado
        }
      });
    } catch {
      setStatus("connecting");
    }
  }, [disconnectMqtt, loadHistoryFromSupabase]);

  useEffect(() => {
    connectMqtt();
    return () => disconnectMqtt();
  }, [connectMqtt, disconnectMqtt]);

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
      await connectMqtt();
      return true;
    },
    [connectMqtt]
  );

  const logout = useCallback(async () => {
    disconnectMqtt();
    await fetch("/api/auth/logout", { method: "POST" });
    setNeedsAuth(true);
    setStatus("connecting");
  }, [disconnectMqtt]);

  const sendCommand = useCallback(
    async (cmd: string, extraPayload: Record<string, unknown> = {}) => {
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

      if (!clientRef.current || !clientRef.current.connected) return;
      clientRef.current.publish(
        "aquario/cmd",
        JSON.stringify({ cmd, ...extraPayload })
      );
    },
    []
  );

  const saveConfigToEsp = useCallback(async (nextConfig: PhotoperiodConfig) => {
    setConfig(nextConfig);
    initialConfigLoaded.current = true;

    if (!clientRef.current || !clientRef.current.connected) return;
    clientRef.current.publish("aquario/config", JSON.stringify(nextConfig), {
      retain: true,
    });
    clientRef.current.publish(
      "aquario/cmd",
      JSON.stringify({ cmd: "set_fotoperiodo", ...nextConfig })
    );
  }, []);

  return {
    status,
    needsAuth,
    authError,
    loginWithPassword,
    logout,
    telemetry,
    config,
    history,
    refreshHistory: loadHistoryFromSupabase,
    setConfig,
    sendCommand,
    saveConfigToEsp,
  };
}