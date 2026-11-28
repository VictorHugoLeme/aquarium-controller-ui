"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import mqtt, { MqttClient } from "mqtt";
import {
  AquariumTelemetry,
  PhotoperiodConfig,
  TelemetryHistoryPoint,
} from "@/types/aquarium";
import { evaluateSolarState } from "@/lib/solarMath";

export const DEFAULT_CONFIG: PhotoperiodConfig = {
  autoLuz: true,
  maxBrilho: 70,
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

// Gera 48 amostras (a cada 30 min) para popular o gráfico imediatamente em modo bancada
function buildInitialHistory(cfg: PhotoperiodConfig): TelemetryHistoryPoint[] {
  const points: TelemetryHistoryPoint[] = [];
  for (let m = 0; m < 1440; m += 30) {
    const solar = evaluateSolarState(m, cfg);
    // Simula leve aquecimento durante o pleno sol e atuação do aquecedor na madrugada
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

export function useAquariumMqtt() {
  const clientRef = useRef<MqttClient | null>(null);
  const [status, setStatus] = useState<"online" | "connecting" | "local">("local");
  const [telemetry, setTelemetry] = useState<AquariumTelemetry>(DEFAULT_TELEMETRY);
  const [config, setConfig] = useState<PhotoperiodConfig>(DEFAULT_CONFIG);
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>(() =>
    buildInitialHistory(DEFAULT_CONFIG)
  );

  useEffect(() => {
    const brokerUrl = process.env.NEXT_PUBLIC_MQTT_URL;
    if (!brokerUrl) {
      setStatus("local");
      return;
    }

    setStatus("connecting");
    const client = mqtt.connect(brokerUrl, {
      username: process.env.NEXT_PUBLIC_MQTT_USER,
      password: process.env.NEXT_PUBLIC_MQTT_PASS,
      reconnectPeriod: 4000,
    });

    clientRef.current = client;

    client.on("connect", () => {
      setStatus("online");
      client.subscribe(["aquario/telemetria", "aquario/config"]);
    });

    client.on("reconnect", () => setStatus("connecting"));
    client.on("offline", () => setStatus("connecting"));

    client.on("message", (topic, payload) => {
      try {
        const data = JSON.parse(payload.toString());

        if (topic === "aquario/telemetria") {
          setTelemetry((prev) => {
            const next = { ...prev, ...data };
            const now = new Date();
            const minuteOfDay = now.getHours() * 60 + now.getMinutes();

            // Acrescenta a nova leitura real ao histórico (mantendo até 96 pontos)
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
        } else if (topic === "aquario/config") {
          setConfig((prev) => ({
            ...DEFAULT_CONFIG,
            ...prev,
            ...data,
            minInicioPlato: Number(
              data.minInicioPlato ?? prev.minInicioPlato ?? DEFAULT_CONFIG.minInicioPlato
            ),
            minFimPlato: Number(
              data.minFimPlato ?? prev.minFimPlato ?? DEFAULT_CONFIG.minFimPlato
            ),
            duracaoFadeIn: Number(
              data.duracaoFadeIn ?? prev.duracaoFadeIn ?? DEFAULT_CONFIG.duracaoFadeIn
            ),
            duracaoFadeOut: Number(
              data.duracaoFadeOut ?? prev.duracaoFadeOut ?? DEFAULT_CONFIG.duracaoFadeOut
            ),
          }));
        }
      } catch {
        // Ignora payloads malformados
      }
    });

    return () => {
      client.end();
    };
  }, []);

  const sendCommand = useCallback(
    (cmd: string, extraPayload: Record<string, unknown> = {}) => {
      const payload = JSON.stringify({ cmd, ...extraPayload });
      if (clientRef.current?.connected) {
        clientRef.current.publish("aquario/cmd", payload);
      }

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
    },
    []
  );

  const saveConfigToEsp = useCallback((nextConfig: PhotoperiodConfig) => {
    setConfig(nextConfig);
    const payload = JSON.stringify({ cmd: "set_fotoperiodo", ...nextConfig });
    if (clientRef.current?.connected) {
      clientRef.current.publish("aquario/cmd", payload);
      clientRef.current.publish("aquario/config", JSON.stringify(nextConfig), {
        retain: true,
      });
    }
  }, []);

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