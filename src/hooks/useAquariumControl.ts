"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import mqtt, { MqttClient } from "mqtt";
import {
  AquariumTelemetry,
  PhotoperiodConfig,
  TelemetryHistoryPoint,
} from "@/types/aquarium";

export type HistoryRange = "12h" | "24h" | "7d" | "30d" | "90d";

const RANGE_MS: Record<HistoryRange, number> = {
  "12h": 12 * 3600_000,
  "24h": 24 * 3600_000,
  "7d": 7 * 86400_000,
  "30d": 30 * 86400_000,
  "90d": 90 * 86400_000,
};

// Pontos ao vivo só são anexados nas janelas curtas; nas longas o
// histórico agregado do banco já tem a resolução adequada.
const LIVE_APPEND_RANGES = new Set<HistoryRange>(["12h", "24h"]);

const TOPIC_STATUS = "aquario/status";
const TOPIC_CONFIG = "aquario/config";
const TOPIC_CMD = "aquario/cmd";
const TOPIC_ONLINE = "aquario/online";

// Espelha os padrões do firmware (include/config.h → PhotoperiodConfig)
export const DEFAULT_CONFIG: PhotoperiodConfig = {
  autoLuz: true,
  nuvensAuto: true,
  maxBrilho: 100,
  corPlato: "#e2e8f000",
  minInicioPlato: 9 * 60,
  minFimPlato: 17 * 60,
  duracaoFadeIn: 60,
  duracaoFadeOut: 90,
  minFimNoturno: 21 * 60,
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

function toHistoryPoint(
  ts: number,
  data: { temp: number; aquecedor: boolean; chiller: boolean; co2: boolean; brilho?: number }
): TelemetryHistoryPoint {
  const dt = new Date(ts);
  return {
    ts,
    minuteOfDay: dt.getHours() * 60 + dt.getMinutes(),
    temp: Number(data.temp),
    aquecedor: Boolean(data.aquecedor),
    chiller: Boolean(data.chiller),
    co2: Boolean(data.co2),
    luzBrilho: Number(data.brilho ?? 0),
  };
}

export function useAquariumControl() {
  const [status, setStatus] = useState<"online" | "connecting" | "local">("connecting");
  // null = ainda não sabemos (nenhuma mensagem em aquario/online)
  const [deviceOnline, setDeviceOnline] = useState<boolean | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<AquariumTelemetry>(DEFAULT_TELEMETRY);
  // Última config confirmada pelo ESP (tópico retido aquario/config)
  const [config, setConfig] = useState<PhotoperiodConfig>(DEFAULT_CONFIG);
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>([]);

  const clientRef = useRef<MqttClient | null>(null);
  const rangeRef = useRef<HistoryRange>("24h");

  const loadHistoryFromSupabase = useCallback(async (range: HistoryRange = "24h") => {
    rangeRef.current = range;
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
      // Ignora resposta de um range que já foi trocado enquanto carregava
      if (rangeRef.current !== range || !Array.isArray(data.points)) return;

      setHistory(
        data.points.map((pt) => toHistoryPoint(new Date(pt.recordedAt).getTime(), pt))
      );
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
      setStatus("connecting");
      const creds = (await res.json()) as MqttSessionCreds;
      void loadHistoryFromSupabase(rangeRef.current);

      const client = mqtt.connect(creds.url, {
        username: creds.username || undefined,
        password: creds.password || undefined,
        reconnectPeriod: 5000,
        clean: true,
      });
      clientRef.current = client;

      client.on("connect", () => {
        setStatus("online");
        client.subscribe([TOPIC_STATUS, TOPIC_CONFIG, TOPIC_ONLINE]);
      });

      client.on("reconnect", () => setStatus("connecting"));
      client.on("offline", () => setStatus("connecting"));
      client.on("error", () => setStatus("connecting"));

      client.on("message", (topic, message, packet) => {
        const raw = message.toString();

        if (topic === TOPIC_ONLINE) {
          setDeviceOnline(raw.trim() === "1");
          return;
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return; // Ignora payload malformado
        }
        if (!parsed || typeof parsed !== "object") return;

        if (topic === TOPIC_STATUS) {
          const update = parsed as Partial<AquariumTelemetry>;
          setTelemetry((prev) => ({ ...prev, ...update }));

          // Mensagem retida = último estado conhecido, não uma leitura nova "de agora"
          // Demo rápida acelera o brilho: não é uma leitura real do aquário
          if (packet.retain || update.demo || !LIVE_APPEND_RANGES.has(rangeRef.current)) return;

          const now = Date.now();
          const cutoff = now - RANGE_MS[rangeRef.current];
          const point = toHistoryPoint(now, {
            temp: Number(update.temp),
            aquecedor: Boolean(update.aquecedor),
            chiller: Boolean(update.chiller),
            co2: Boolean(update.co2),
            brilho: update.brilho,
          });
          if (!Number.isFinite(point.temp)) return;

          setHistory((prev) => [...prev.filter((p) => p.ts >= cutoff), point]);
        } else if (topic === TOPIC_CONFIG) {
          const incoming = parsed as Partial<PhotoperiodConfig>;
          setConfig({ ...DEFAULT_CONFIG, ...incoming });
        }
      });
    } catch {
      setStatus("connecting");
    }
  }, [disconnectMqtt, loadHistoryFromSupabase]);

  useEffect(() => {
    // Agendado: no StrictMode o mount duplicado cancela o timer em vez de abrir 2 conexões
    const id = setTimeout(connectMqtt, 0);
    return () => {
      clearTimeout(id);
      disconnectMqtt();
    };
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
        // Aquecedor e chiller são mutuamente exclusivos no firmware
        if (cmd === "toggle_aquecedor") {
          const aquecedor = !prev.aquecedor;
          return { ...prev, aquecedor, chiller: aquecedor ? false : prev.chiller };
        }
        if (cmd === "toggle_chiller") {
          const chiller = !prev.chiller;
          return { ...prev, chiller, aquecedor: chiller ? false : prev.aquecedor };
        }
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
        if (cmd === "set_demo") {
          const on = Boolean(extraPayload.on);
          return on ? { ...prev, demo: true, autoLuz: true, luzLigada: true, cena: 0 } : { ...prev, demo: false };
        }
        if (cmd === "set_gradiente") {
          const br = Number(extraPayload.brilho ?? prev.brilho);
          return { ...prev, autoLuz: false, luzLigada: br > 0, brilho: br, cena: 6 };
        }
        if (cmd === "set_cena") {
          const mapaCenas: Record<string, number> = {
            circadiano: 0,
            manual: 1,
            spot: 2,
            nuvens: 3,
            manutencao: 4,
            tempestade: 5,
            gradiente: 6,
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
      clientRef.current.publish(TOPIC_CMD, JSON.stringify({ cmd, ...extraPayload }));
    },
    []
  );

  const saveConfigToEsp = useCallback(async (nextConfig: PhotoperiodConfig) => {
    setConfig(nextConfig);

    if (!clientRef.current || !clientRef.current.connected) return;
    // Retido: o ESP recebe mesmo se estiver offline agora (aplica ao reconectar).
    clientRef.current.publish(TOPIC_CONFIG, JSON.stringify(nextConfig), {
      retain: true,
      qos: 1,
    });
    // Comando: reseta overrides de CO2/aquecedor/chiller no ESP. O firmware
    // só regrava a flash se a config mudou, então o envio duplo não gasta NVS.
    clientRef.current.publish(
      TOPIC_CMD,
      JSON.stringify({ cmd: "set_fotoperiodo", ...nextConfig })
    );
  }, []);

  return {
    status,
    deviceOnline,
    needsAuth,
    authError,
    loginWithPassword,
    logout,
    telemetry,
    config,
    history,
    refreshHistory: loadHistoryFromSupabase,
    sendCommand,
    saveConfigToEsp,
  };
}
