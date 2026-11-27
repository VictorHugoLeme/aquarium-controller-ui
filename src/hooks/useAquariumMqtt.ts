"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import mqtt, { MqttClient } from "mqtt";
import { AquariumTelemetry, PhotoperiodConfig } from "@/types/aquarium";

const DEFAULT_CONFIG: PhotoperiodConfig = {
  autoLuz: true,
  maxBrilho: 70,
  minInicioManha: 7 * 60 + 30,
  duracaoManha: 60,
  minInicioTarde: 16 * 60 + 30,
  duracaoTarde: 90,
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
  extra: false,
};

export function useAquariumMqtt() {
  const clientRef = useRef<MqttClient | null>(null);
  const [status, setStatus] = useState<"online" | "connecting" | "local">("local");
  const [telemetry, setTelemetry] = useState<AquariumTelemetry>(DEFAULT_TELEMETRY);
  const [config, setConfig] = useState<PhotoperiodConfig>(DEFAULT_CONFIG);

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
          setTelemetry((prev) => ({ ...prev, ...data }));
        } else if (topic === "aquario/config") {
          setConfig((prev) => ({ ...prev, ...data }));
        }
      } catch {
        // Ignora payloads malformados
      }
    });

    return () => {
      client.end();
    };
  }, []);

  const sendCommand = useCallback((cmd: string, extraPayload: Record<string, unknown> = {}) => {
    const payload = JSON.stringify({ cmd, ...extraPayload });
    if (clientRef.current?.connected) {
      clientRef.current.publish("aquario/cmd", payload);
    }

    // Atualização otimista local
    setTelemetry((prev) => {
      if (cmd === "toggle_filtro") return { ...prev, filtro: !prev.filtro };
      if (cmd === "toggle_co2") return { ...prev, co2: !prev.co2 };
      if (cmd === "toggle_aquecedor") return { ...prev, aquecedor: !prev.aquecedor };
      if (cmd === "toggle_extra") return { ...prev, extra: !prev.extra };
      if (cmd === "toggle_luz") return { ...prev, autoLuz: false, luzLigada: !prev.luzLigada };
      if (cmd === "auto_luz") return { ...prev, autoLuz: true };
      return prev;
    });
  }, []);

  const saveConfigToEsp = useCallback((nextConfig: PhotoperiodConfig) => {
    setConfig(nextConfig);
    const payload = JSON.stringify({ cmd: "set_fotoperiodo", ...nextConfig });
    if (clientRef.current?.connected) {
      clientRef.current.publish("aquario/cmd", payload);
      clientRef.current.publish("aquario/config", JSON.stringify(nextConfig), { retain: true });
    }
  }, []);

  return { status, telemetry, config, setConfig, sendCommand, saveConfigToEsp };
}