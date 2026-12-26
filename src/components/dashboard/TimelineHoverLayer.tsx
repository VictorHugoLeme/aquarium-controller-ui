"use client";

import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { TelemetryHistoryPoint } from "@/types/aquarium";

interface HoverTrack {
  label: string;
  color: string;
  isOn: (p: TelemetryHistoryPoint) => boolean;
  valueText: (p: TelemetryHistoryPoint) => string;
}

interface TimelineHoverLayerProps {
  history: TelemetryHistoryPoint[];
  tracks: ReadonlyArray<HoverTrack>;
  width: number;
  height: number;
  /** Limites verticais da mira, em unidades do viewBox */
  top: number;
  bottom: number;
  toX: (idx: number) => number;
  toY: (temp: number) => number;
}

interface HoverState {
  // Guarda o instante, não o índice: leituras ao vivo deslocam os índices
  ts: number;
  // Conversão viewBox → pixels (o SVG é centralizado quando sobra largura)
  scale: number;
  offsetX: number;
}

const TOOLTIP_GAP = 12;

const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Índice da leitura mais próxima de `ts` (busca binária; histórico em ordem crescente) */
function nearestIndex(history: TelemetryHistoryPoint[], ts: number): number {
  let lo = 0;
  let hi = history.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (history[mid].ts < ts) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && ts - history[lo - 1].ts <= history[lo].ts - ts ? lo - 1 : lo;
}

/**
 * Mira e tooltip sobrepostos ao gráfico. Fica em componente próprio para que
 * mover o ponteiro não re-renderize os milhares de segmentos das trilhas.
 */
export function TimelineHoverLayer({
  history,
  tracks,
  width,
  height,
  top,
  bottom,
  toX,
  toY,
}: TimelineHoverLayerProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<HoverState | null>(null);

  const lastIdx = history.length - 1;
  const found = hover ? nearestIndex(history, hover.ts) : -1;
  // A leitura pode ter saído da janela (troca de período ou corte ao vivo)
  const idx = hover && history[found].ts === hover.ts ? found : -1;
  const point = idx >= 0 ? history[idx] : null;

  const measure = () => {
    const rect = layerRef.current!.getBoundingClientRect();
    const scale = Math.min(rect.width / width, rect.height / height);
    return { rect, scale, offsetX: (rect.width - width * scale) / 2 };
  };

  const showIndex = (next: number) => {
    const { scale, offsetX } = measure();
    setHover({ ts: history[next].ts, scale, offsetX });
  };

  const handlePointer = (e: PointerEvent) => {
    const { rect, scale, offsetX } = measure();
    const x = (e.clientX - rect.left - offsetX) / scale;
    const x0 = toX(0);
    const ratio = (x - x0) / (toX(lastIdx) - x0 || 1);
    const target = history[0].ts + ratio * (history[lastIdx].ts - history[0].ts);
    const ts = history[nearestIndex(history, target)].ts;
    setHover((prev) =>
      prev?.ts === ts && prev.scale === scale && prev.offsetX === offsetX
        ? prev
        : { ts, scale, offsetX }
    );
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setHover(null);
      return;
    }
    const current = idx >= 0 ? idx : lastIdx;
    const step = e.shiftKey ? 10 : 1;
    let next: number;
    if (e.key === "ArrowLeft") next = current - step;
    else if (e.key === "ArrowRight") next = current + step;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = lastIdx;
    else return;
    e.preventDefault();
    showIndex(Math.max(0, Math.min(lastIdx, next)));
  };

  const x = point ? toX(idx) : 0;
  const flip = x > width / 2;
  const pxX = hover ? hover.offsetX + x * hover.scale : 0;
  const time = point ? timeFormat.format(point.ts) : "";
  const date = point ? dateFormat.format(point.ts) : "";

  return (
    <div
      ref={layerRef}
      role="slider"
      tabIndex={0}
      aria-label="Leituras do histórico"
      aria-valuemin={0}
      aria-valuemax={lastIdx}
      aria-valuenow={idx >= 0 ? idx : lastIdx}
      aria-valuetext={
        point
          ? `${date}, ${time}: ${point.temp.toFixed(2)} °C, ${tracks
              .map((t) => `${t.label} ${t.valueText(point)}`)
              .join(", ")}`
          : undefined
      }
      className="absolute inset-0 cursor-crosshair touch-pan-y select-none rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-[#5a606b]"
      onPointerDown={handlePointer}
      onPointerMove={handlePointer}
      onPointerLeave={(e) => {
        // No toque, o tooltip permanece após soltar o dedo (some ao tocar fora)
        if (e.pointerType !== "touch") setHover(null);
      }}
      onPointerCancel={() => setHover(null)}
      onFocus={() => {
        if (!hover) showIndex(lastIdx);
      }}
      onBlur={() => setHover(null)}
      onKeyDown={handleKeyDown}
    >
      {point && (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full overflow-visible pointer-events-none"
            aria-hidden="true"
          >
            <line x1={x} y1={top} x2={x} y2={bottom} stroke="#8b929e" strokeWidth="1" />
            <circle
              cx={x}
              cy={toY(point.temp)}
              r="4.5"
              fill="#e6e8ec"
              stroke="#101215"
              strokeWidth="2"
            />
          </svg>

          <div
            data-testid="timeline-tooltip"
            className="absolute top-0 z-10 w-max pointer-events-none rounded-xl border border-[#383e4a] bg-[#1b1e24] px-3 py-2 text-[11px] shadow-lg"
            style={{
              left: flip ? pxX - TOOLTIP_GAP : pxX + TOOLTIP_GAP,
              transform: flip ? "translateX(-100%)" : undefined,
            }}
          >
            <p className="font-mono text-sm font-semibold text-[#e6e8ec]">{time}</p>
            <p className="text-[#8b929e]">{date}</p>
            <dl className="mt-1.5 space-y-0.5 border-t border-[#383e4a] pt-1.5">
              <div className="flex items-center gap-2">
                <span className="h-0.5 w-2.5 rounded-full bg-[#e6e8ec]" />
                <dt className="text-[#8b929e]">Temp.</dt>
                <dd className="ml-auto pl-3 font-mono font-semibold text-[#e6e8ec]">
                  {point.temp.toFixed(2)} °C
                </dd>
              </div>
              {tracks.map((track) => (
                <div key={track.label} className="flex items-center gap-2">
                  <span
                    className="h-0.5 w-2.5 rounded-full"
                    style={{ backgroundColor: track.color }}
                  />
                  <dt className="text-[#8b929e]">{track.label}</dt>
                  <dd
                    className={`ml-auto pl-3 font-mono ${
                      track.isOn(point) ? "font-semibold text-[#e6e8ec]" : "text-[#8b929e]"
                    }`}
                  >
                    {track.valueText(point)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      )}
    </div>
  );
}
