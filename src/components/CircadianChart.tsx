"use client";

import { useRef } from "react";
import { PhotoperiodConfig } from "@/types/aquarium";
import { evaluateSolarState, minutesToHHMM } from "@/lib/solarMath";

interface Props {
  config: PhotoperiodConfig;
  simMinute: number;
  onChangeSimMinute: (min: number) => void;
}

export function CircadianChart({ config, simMinute, onChangeSimMinute }: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const current = evaluateSolarState(simMinute, config);

  const width = 600;
  const height = 180;
  const padX = 16;
  const padTop = 20;
  const padBottom = 28;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const toX = (min: number) => padX + (min / 1440) * chartW;
  const toY = (bri: number) => padTop + chartH - (bri / 100) * chartH;

  // Amostra 96 pontos (a cada 15 min) para construir a polilinha sólida
  const points: string[] = [];
  for (let m = 0; m <= 1440; m += 15) {
    const st = evaluateSolarState(m, config);
    points.push(`${toX(m).toFixed(1)},${toY(st.brightness).toFixed(1)}`);
  }
  const areaPoints = `${toX(0)},${toY(0)} ${points.join(" ")} ${toX(1440)},${toY(0)}`;

  const handlePointer = (clientX: number) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onChangeSimMinute(Math.round((ratio * 1440) / 5) * 5);
  };

  const co2X1 = toX(current.co2StartMin);
  const co2X2 = toX(current.co2EndMin);
  const cursorX = toX(simMinute);
  const cursorY = toY(current.brightness);

  return (
    <section className="soft-card rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-[#8b929e]">Perfil Circadiano 24h</p>
          <p className="text-sm font-medium text-[#e6e8ec] mt-0.5">{current.phaseLabel}</p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-medium"
            style={{
              backgroundColor: current.co2Active ? "#192b24" : "#232730",
              color: current.co2Active ? "#6ee7b7" : "#8b929e",
            }}
          >
            CO₂ {current.co2Active ? "Ativo" : "Off"}
          </span>
          <span className="font-mono text-sm font-semibold text-[#e6e8ec]">
            {minutesToHHMM(simMinute)} • {Math.round(current.brightness)}%
          </span>
        </div>
      </div>

      <div className="soft-inset rounded-2xl p-2 select-none touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible cursor-ew-resize"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) handlePointer(e.clientX);
          }}
        >
          {/* Faixa sólida de injeção de CO2 */}
          {co2X2 > co2X1 && (
            <rect
              x={co2X1}
              y={padTop}
              width={co2X2 - co2X1}
              height={chartH}
              rx={6}
              fill="#192822"
            />
          )}

          {/* Área sólida sob a curva solar */}
          <polygon points={areaPoints} fill="#232730" />

          {/* Linha da curva solar */}
          <polyline
            fill="none"
            stroke={current.hexColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
            points={points.join(" ")}
          />

          {/* Marcador do horário selecionado */}
          <line
            x1={cursorX}
            y1={padTop - 4}
            x2={cursorX}
            y2={padTop + chartH}
            stroke="#5a606b"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <circle cx={cursorX} cy={cursorY} r="5.5" fill={current.hexColor} />

          {/* Rótulos horários */}
          {[0, 360, 720, 1080, 1440].map((m) => (
            <text
              key={m}
              x={toX(m)}
              y={height - 6}
              textAnchor="middle"
              fill="#5a606b"
              fontSize="11"
              className="font-mono"
            >
              {m === 1440 ? "24:00" : minutesToHHMM(m)}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
}