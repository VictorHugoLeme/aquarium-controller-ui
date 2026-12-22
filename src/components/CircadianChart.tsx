"use client";

import { useEffect, useRef, useState } from "react";
import { PhotoperiodConfig } from "@/types/aquarium";
import {
  DEMO_TIMEOUT_MS,
  demoMinute,
  evaluateSolarState,
  minutesToHHMM,
} from "@/lib/solarMath";

interface Props {
  config: PhotoperiodConfig;
  simMinute: number;
  onChangeSimMinute: (min: number) => void;
  /** Demo rápida ativa no ESP (telemetria "demo") */
  demoAtivo?: boolean;
  onToggleDemo?: (ligar: boolean) => void;
}

export function CircadianChart({
  config,
  simMinute,
  onChangeSimMinute,
  demoAtivo = false,
  onToggleDemo,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Instante (local) em que a demo começou: aproxima o relógio acelerado do ESP
  const [demoDesde, setDemoDesde] = useState<number | null>(null);
  const [agora, setAgora] = useState(0);
  const [demoAnterior, setDemoAnterior] = useState(demoAtivo);
  if (demoAtivo !== demoAnterior) {
    setDemoAnterior(demoAtivo);
    if (!demoAtivo) setDemoDesde(null);
  }

  useEffect(() => {
    if (!demoAtivo) return;
    const tick = () => {
      const t = Date.now();
      setAgora(t);
      setDemoDesde((d) => d ?? t);
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 250);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [demoAtivo]);

  const decorrido = demoDesde !== null ? Math.max(0, agora - demoDesde) : 0;
  const restanteS = Math.max(0, Math.ceil((DEMO_TIMEOUT_MS - decorrido) / 1000));
  const cursorMinute = demoAtivo && demoDesde !== null ? demoMinute(config, decorrido) : simMinute;
  const current = evaluateSolarState(cursorMinute, config);

  const width = 600;
  const height = 200;
  const padX = 16;
  const padTop = 20;
  const chartBottom = 144;
  const chartH = chartBottom - padTop;

  const co2BarY = 156;
  const co2BarH = 10;

  const chartW = width - padX * 2;
  const toX = (min: number) => padX + (min / 1440) * chartW;
  const toY = (bri: number) => padTop + chartH - (bri / 100) * chartH;

  // Amostra a curva solar a cada 10 minutos, preservando a cor individual de cada trecho
  const step = 10;
  const samples: { min: number; x: number; y: number; color: string; bri: number }[] = [];
  for (let m = 0; m <= 1440; m += step) {
    const st = evaluateSolarState(m, config);
    samples.push({
      min: m,
      x: toX(m),
      y: toY(st.brightness),
      color: st.cssColor,
      bri: st.brightness,
    });
  }

  const handlePointer = (clientX: number) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onChangeSimMinute(Math.round((ratio * 1440) / 5) * 5);
  };

  const co2X1 = toX(current.co2StartMin);
  const co2X2 = toX(current.co2EndMin);
  const cursorX = toX(cursorMinute);
  const cursorY = toY(current.brightness);

  return (
    <section className="soft-card rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: current.cssColor }}
          />
          <div>
            <p className="text-xs text-[#8b929e]">Perfil Circadiano 24h</p>
            <p className="text-sm font-medium text-[#e6e8ec]">{current.phaseLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-medium"
            style={{
              backgroundColor: current.co2Active ? "#192b24" : "#232730",
              color: current.co2Active ? "#6ee7b7" : "#8b929e",
            }}
          >
            CO₂ {current.co2Active ? "Ligado" : "Desligado"}
          </span>
          <span className="font-mono text-sm font-semibold text-[#e6e8ec]">
            {minutesToHHMM(cursorMinute)} • {Math.round(current.brightness)}%
          </span>
        </div>
      </div>

      {onToggleDemo && (
        <div className="flex items-center justify-between gap-3 text-[11px]">
          <span className="text-[#8b929e]">
            {demoAtivo
              ? `Demo na luminária: 24 h em 60 s • desliga em ${Math.floor(restanteS / 60)}:${String(restanteS % 60).padStart(2, "0")}`
              : "Ver o ciclo completo na luminária em 60 s (CO₂ e termostato não são afetados)"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={demoAtivo}
            aria-label="Demo rápida do ciclo circadiano"
            onClick={() => onToggleDemo(!demoAtivo)}
            className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-full font-medium transition ${
              demoAtivo ? "soft-btn-active text-[#fbbf24]" : "soft-btn text-[#8b929e]"
            }`}
          >
            <span>Demo</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                demoAtivo ? "bg-[#fbbf24]/30" : "bg-[#101215]"
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
                  demoAtivo ? "translate-x-3.5 bg-[#fbbf24]" : "translate-x-0.5 bg-[#5a606b]"
                }`}
              />
            </span>
          </button>
        </div>
      )}

      <div className="soft-inset rounded-2xl p-3 select-none touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-48 overflow-visible cursor-ew-resize"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) handlePointer(e.clientX);
          }}
        >
          {/* Linha de base sutil do eixo de luz */}
          <line
            x1={padX}
            y1={chartBottom}
            x2={width - padX}
            y2={chartBottom}
            stroke="#1e222a"
            strokeWidth="1.5"
          />

          {/* Segmentos da curva solar com cores reais por horário (sem preenchimento/gradiente) */}
          {samples.slice(0, -1).map((pt, idx) => {
            const next = samples[idx + 1];
            return (
              <line
                key={pt.min}
                x1={pt.x}
                y1={pt.y}
                x2={next.x}
                y2={next.y}
                stroke={pt.color}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            );
          })}

          {/* Trilho de fundo da barra horizontal de CO2 (24h) */}
          <rect
            x={padX}
            y={co2BarY}
            width={chartW}
            height={co2BarH}
            rx={5}
            fill="#191c22"
          />

          {/* Barra horizontal indicando janela em que o CO2 está ligado */}
          {co2X2 > co2X1 && (
            <rect
              x={co2X1}
              y={co2BarY}
              width={co2X2 - co2X1}
              height={co2BarH}
              rx={5}
              fill="#34d399"
            />
          )}

          {/* Marcador vertical do horário selecionado */}
          <line
            x1={cursorX}
            y1={padTop - 6}
            x2={cursorX}
            y2={co2BarY + co2BarH + 2}
            stroke="#5a606b"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />

          {/* Ponto indicador sobre a curva solar */}
          <circle cx={cursorX} cy={cursorY} r="5.5" fill={current.cssColor} />

          {/* Rótulos horários na base */}
          {[0, 360, 720, 1080, 1440].map((m) => (
            <text
              key={m}
              x={toX(m)}
              y={height - 4}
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