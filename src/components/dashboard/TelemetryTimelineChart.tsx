"use client";

import { useState } from "react";
import { PhotoperiodConfig, TelemetryHistoryPoint } from "@/types/aquarium";
import { minutesToHHMM } from "@/lib/solarMath";
import type { HistoryRange } from "@/hooks/useAquariumControl";

interface TelemetryTimelineChartProps {
  history: TelemetryHistoryPoint[];
  config: PhotoperiodConfig;
  onChangeRange?: (range: HistoryRange) => void;
}

const RANGES: ReadonlyArray<{ id: HistoryRange; label: string }> = [
  { id: "12h", label: "12h" },
  { id: "24h", label: "24h" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "90d", label: "90d" },
];

export function TelemetryTimelineChart({
  history,
  config,
  onChangeRange,
}: TelemetryTimelineChartProps) {
  const [selectedRange, setSelectedRange] = useState<HistoryRange>("24h");

  const width = 640;
  const height = 245;
  const padL = 36;
  const padR = 14;
  const padTop = 16;
  const tempBottom = 132;
  const tempH = tempBottom - padTop;
  const chartW = width - padL - padR;

  const handleRangeClick = (range: HistoryRange) => {
    setSelectedRange(range);
    onChangeRange?.(range);
  };

  if (history.length < 2) {
    return (
      <section className="soft-card rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#e6e8ec]">
              Histórico Térmico &amp; Acionamentos
            </h2>
            <p className="text-xs text-[#8b929e]">
              Correlação entre temperatura, fotoperíodo e relés
            </p>
          </div>

          {onChangeRange && (
            <div className="flex items-center gap-1 bg-[#101215] rounded-full p-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleRangeClick(r.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono transition ${selectedRange === r.id
                      ? "bg-[#232730] text-[#e6e8ec]"
                      : "text-[#5a606b] hover:text-[#8b929e]"
                    }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="soft-inset rounded-2xl p-6 text-center text-xs text-[#8b929e]">
          Aguardando pelo menos 2 leituras gravadas no Supabase para traçar a curva.
        </div>
      </section>
    );
  }

  const temps = history.map((h) => h.temp);
  const minT = Math.min(config.tempAlvo - 1.0, ...temps) - 0.2;
  const maxT = Math.max(config.tempAlvo + 1.0, ...temps) + 0.2;

  const toX = (idx: number) => padL + (idx / (history.length - 1)) * chartW;
  const toY = (t: number) =>
    tempBottom - ((t - minT) / Math.max(0.5, maxT - minT)) * tempH;

  const tempPoints = history
    .map((pt, idx) => `${toX(idx).toFixed(1)},${toY(pt.temp).toFixed(1)}`)
    .join(" ");

  const targetY = toY(config.tempAlvo);

  // Trilhas horizontais de eventos logo abaixo do gráfico de temperatura
  const tracks = [
    {
      label: "Luz",
      color: "#e2e8f0",
      isOn: (p: TelemetryHistoryPoint) => p.luzBrilho > 0,
      opacity: (p: TelemetryHistoryPoint) => Math.max(0.25, p.luzBrilho / 100),
      y: 148,
    },
    {
      label: "CO₂",
      color: "#34d399",
      isOn: (p: TelemetryHistoryPoint) => p.co2,
      opacity: () => 1,
      y: 166,
    },
    {
      label: "Aquec.",
      color: "#fb923c",
      isOn: (p: TelemetryHistoryPoint) => p.aquecedor,
      opacity: () => 1,
      y: 184,
    },
    {
      label: "Chiller",
      color: "#38bdf8",
      isOn: (p: TelemetryHistoryPoint) => p.chiller,
      opacity: () => 1,
      y: 202,
    },
  ];

  const slotW = chartW / (history.length - 1);
  const labelIndexes = Array.from(
    new Set([
      0,
      Math.floor(history.length * 0.25),
      Math.floor(history.length * 0.5),
      Math.floor(history.length * 0.75),
      history.length - 1,
    ])
  );

  return (
    <section className="soft-card rounded-3xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#e6e8ec]">
            Histórico Térmico &amp; Acionamentos
          </h2>
          <p className="text-xs text-[#8b929e]">
            Correlação entre temperatura, fotoperíodo e relés •{" "}
            <span className="font-mono text-[#e6e8ec]">{history.length} leituras</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onChangeRange && (
            <div className="flex items-center gap-1 bg-[#101215] rounded-full p-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleRangeClick(r.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono transition ${selectedRange === r.id
                      ? "bg-[#232730] text-[#e6e8ec]"
                      : "text-[#5a606b] hover:text-[#8b929e]"
                    }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 text-[11px] text-[#8b929e]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#e2e8f0]" /> Luz
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#34d399]" /> CO₂
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#fb923c]" /> Aquec.
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#38bdf8]" /> Chiller
            </span>
          </div>
        </div>
      </div>

      <div className="soft-inset rounded-2xl p-3">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
          {/* Eixo Y de temperatura */}
          {[maxT, config.tempAlvo, minT].map((val, i) => (
            <text
              key={i}
              x={padL - 6}
              y={toY(val) + 3}
              textAnchor="end"
              fill="#5a606b"
              fontSize="10"
              className="font-mono"
            >
              {val.toFixed(1)}°
            </text>
          ))}

          {/* Linha tracejada do Setpoint */}
          <line
            x1={padL}
            y1={targetY}
            x2={width - padR}
            y2={targetY}
            stroke="#383e4a"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />

          {/* Linha contínua de temperatura */}
          <polyline
            fill="none"
            stroke="#e6e8ec"
            strokeWidth="2.4"
            strokeLinejoin="round"
            points={tempPoints}
          />

          {/* Trilhas de acionamento sincronizadas no tempo */}
          {tracks.map((track) => (
            <g key={track.label}>
              <text
                x={padL - 6}
                y={track.y + 7}
                textAnchor="end"
                fill="#5a606b"
                fontSize="9.5"
                className="font-mono"
              >
                {track.label}
              </text>
              <rect
                x={padL}
                y={track.y}
                width={chartW}
                height={8}
                rx={4}
                fill="#191c22"
              />
              {history.slice(0, -1).map((pt, idx) =>
                track.isOn(pt) ? (
                  <rect
                    key={idx}
                    x={toX(idx)}
                    y={track.y}
                    width={Math.ceil(slotW)}
                    height={8}
                    rx={2}
                    fill={track.color}
                    opacity={track.opacity(pt)}
                  />
                ) : null
              )}
            </g>
          ))}

          {/* Rótulos horários na base */}
          {labelIndexes.map((idx) => (
            <text
              key={idx}
              x={toX(idx)}
              y={height - 4}
              textAnchor="middle"
              fill="#5a606b"
              fontSize="10"
              className="font-mono"
            >
              {minutesToHHMM(history[idx].minuteOfDay)}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
}