"use client";

import {
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  HSV,
  RGBW_PRESETS,
  corRGBWParaCss,
  hexParaRGBW,
  hsvParaRgb,
  isCorRGBW,
  normalizarCorRGBW,
  rgbParaHsv,
  rgbwParaHex,
} from "@/lib/color";

// ---------------------------------------------------------------------------
// Cores recentes compartilhadas entre todos os pickers (localStorage)
// ---------------------------------------------------------------------------
const RECENTES_KEY = "aquario:coresRecentes";
const RECENTES_MAX = 8;
const listeners = new Set<() => void>();
let recentesCache: string[] | null = null;

function lerRecentes(): string[] {
  if (recentesCache) return recentesCache;
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTES_KEY) || "[]");
    recentesCache = Array.isArray(raw) ? raw.filter(isCorRGBW).slice(0, RECENTES_MAX) : [];
  } catch {
    recentesCache = [];
  }
  return recentesCache;
}

function adicionarRecente(hex: string) {
  const atual = lerRecentes().filter((c) => c !== hex);
  recentesCache = [hex, ...atual].slice(0, RECENTES_MAX);
  try {
    localStorage.setItem(RECENTES_KEY, JSON.stringify(recentesCache));
  } catch {
    // modo privado / quota: mantém só em memória
  }
  listeners.forEach((l) => l());
}

function subscribeRecentes(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === RECENTES_KEY) {
      recentesCache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const SEM_RECENTES: string[] = [];
function useCoresRecentes() {
  return useSyncExternalStore(subscribeRecentes, lerRecentes, () => SEM_RECENTES);
}

// ---------------------------------------------------------------------------
// Superfície arrastável (1D ou 2D) com pointer capture + teclado
// ---------------------------------------------------------------------------
interface DragSurfaceProps {
  className: string;
  style?: React.CSSProperties;
  label: string;
  valueText: string;
  /** valor principal 0..100 para leitores de tela */
  valueNow: number;
  /** recebe coordenadas normalizadas 0..1 (y = 0 no topo) */
  onDrag: (x: number, y: number) => void;
  onRelease: () => void;
  onKey: (dx: number, dy: number) => void;
  children: ReactNode;
}

function DragSurface({
  className,
  style,
  label,
  valueText,
  valueNow,
  onDrag,
  onRelease,
  onKey,
  children,
}: DragSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const emit = (e: PointerEvent<HTMLDivElement>) => {
    const rect = ref.current!.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onDrag(x, y);
  };

  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const passo = e.shiftKey ? 0.1 : 0.02;
    const mapa: Record<string, [number, number]> = {
      ArrowLeft: [-passo, 0],
      ArrowRight: [passo, 0],
      ArrowUp: [0, -passo],
      ArrowDown: [0, passo],
    };
    const delta = mapa[e.key];
    if (!delta) return;
    e.preventDefault();
    onKey(delta[0], delta[1]);
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuetext={valueText}
      aria-valuenow={Math.round(valueNow)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`relative touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-[#6ee7b7]/60 ${className}`}
      style={style}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        emit(e);
      }}
      onPointerMove={(e) => dragging.current && emit(e)}
      onPointerUp={() => {
        if (!dragging.current) return;
        dragging.current = false;
        onRelease();
      }}
      onPointerCancel={() => {
        dragging.current = false;
        onRelease();
      }}
      onKeyDown={handleKey}
      onKeyUp={(e) => e.key.startsWith("Arrow") && onRelease()}
    >
      {children}
    </div>
  );
}

const Thumb = ({ x, y, cor }: { x: number; y: number; cor: string }) => (
  <span
    className="pointer-events-none absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5),0_2px_6px_rgba(0,0,0,0.5)]"
    style={{ left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: cor }}
  />
);

// ---------------------------------------------------------------------------
// ColorPicker
// ---------------------------------------------------------------------------
export interface ColorPickerProps {
  label: string;
  /** #RRGGBBAA — AA é o canal W (branco), não transparência */
  value: string;
  /** Chamado continuamente durante o arraste (só atualizar a UI) */
  onChange: (nextHex8: string) => void;
  /** Chamado ao soltar / escolher amostra / aplicar hex (enviar ao ESP aqui) */
  onCommit?: (finalHex8: string) => void;
  /** Esconde o rótulo/hex do gatilho (ex.: uso compacto em listas) */
  compact?: boolean;
}

export function ColorPicker({ label, value, onChange, onCommit, compact }: ColorPickerProps) {
  const hex = normalizarCorRGBW(value);
  const { r, g, b, w } = hexParaRGBW(hex);

  const [open, setOpen] = useState(false);
  // HSV local preserva o matiz quando a cor fica cinza/preta (s=0 ou v=0)
  const [hsv, setHsv] = useState<HSV>(() => rgbParaHsv(r, g, b));
  const [ultimoHex, setUltimoHex] = useState(hex);
  const [hexTexto, setHexTexto] = useState(hex);
  const latest = useRef(hex);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dialogId = useId();
  const recentes = useCoresRecentes();

  // Valor alterado por fora (outro dispositivo, preset, reset): ressincroniza
  if (hex !== ultimoHex) {
    setUltimoHex(hex);
    setHexTexto(hex);
    const atualHsv = rgbwParaHex({ ...hsvParaRgb(hsv), w });
    if (atualHsv !== hex) setHsv(rgbParaHsv(r, g, b));
  }

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const onEsc = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open]);

  const emitir = (nextHsv: HSV, nextW = w) => {
    const next = rgbwParaHex({ ...hsvParaRgb(nextHsv), w: nextW });
    setHsv(nextHsv);
    latest.current = next;
    setUltimoHex(next);
    setHexTexto(next);
    onChange(next);
  };

  const commit = (h = latest.current) => {
    adicionarRecente(h);
    onCommit?.(h);
  };

  const escolher = (h: string) => {
    const n = normalizarCorRGBW(h);
    const c = hexParaRGBW(n);
    setHsv(rgbParaHsv(c.r, c.g, c.b));
    latest.current = n;
    setUltimoHex(n);
    setHexTexto(n);
    onChange(n);
    commit(n);
  };

  const aplicarHexTexto = () => {
    const t = hexTexto.trim();
    const comHash = t.startsWith("#") ? t : `#${t}`;
    if (isCorRGBW(comHash)) {
      if (normalizarCorRGBW(comHash) !== hex) escolher(comHash);
      else setHexTexto(hex);
    } else {
      setHexTexto(hex); // inválido: volta ao valor atual
    }
  };

  const corMatizPura = (() => {
    const c = hsvParaRgb({ h: hsv.h, s: 1, v: 1 });
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  })();
  const corCss = corRGBWParaCss(hex);
  const rgbCss = `rgb(${r}, ${g}, ${b})`;

  const amostra = (h: string, titulo: string) => (
    <button
      key={`${titulo}-${h}`}
      type="button"
      title={`${titulo} — ${h.toUpperCase()}`}
      aria-label={`${titulo} ${h}`}
      onClick={() => escolher(h)}
      className={`w-7 h-7 rounded-lg border transition-transform ${
        hex === h ? "border-[#e6e8ec] scale-110" : "border-[#2a2e36] hover:border-[#5a606b]"
      }`}
      style={{ background: corRGBWParaCss(h) }}
    />
  );

  return (
    <div className="relative">
      {/* Gatilho compacto */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        className="w-full flex items-center gap-3 rounded-xl soft-btn px-2.5 py-2 text-left hover:text-[#e6e8ec] transition"
      >
        <span
          className="w-8 h-8 shrink-0 rounded-lg border border-[#2a2e36] shadow-inner"
          style={{ background: corCss }}
        />
        {!compact && (
          <span className="flex-1 min-w-0">
            <span className="block text-[11px] text-[#8b929e] truncate">{label}</span>
            <span className="block font-mono text-xs text-[#e6e8ec] uppercase">{hex}</span>
          </span>
        )}
        <span
          className={`text-[#5a606b] text-xs transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          ▾
        </span>
      </button>

      {open && (
        <>
          {/* Fundo: escurece no celular; transparente no desktop (fecha ao clicar fora) */}
          <div
            className="fixed inset-0 z-40 bg-black/55 sm:bg-transparent"
            onClick={() => setOpen(false)}
            aria-hidden
          />

          <div
            ref={dialogRef}
            id={dialogId}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            className="fixed z-50 inset-x-0 bottom-0 rounded-t-3xl pb-[max(1rem,env(safe-area-inset-bottom))]
                       sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-80 sm:rounded-2xl sm:pb-4
                       soft-card border border-[#2a2e36] shadow-2xl p-4 space-y-4 outline-none"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[#2a2e36] sm:hidden" aria-hidden />

            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#e6e8ec]">{label}</p>
              <span
                className="w-14 h-6 rounded-md border border-[#2a2e36]"
                style={{ background: corCss }}
                title="Prévia aproximada (RGB + W)"
              />
            </div>

            {/* Saturação × Brilho */}
            <DragSurface
              className="h-40 sm:h-36 rounded-xl overflow-hidden cursor-crosshair"
              style={{
                backgroundColor: corMatizPura,
                backgroundImage:
                  "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
              }}
              label="Saturação e intensidade RGB"
              valueText={`Saturação ${Math.round(hsv.s * 100)}%, intensidade ${Math.round(hsv.v * 100)}%`}
              valueNow={hsv.v * 100}
              onDrag={(x, y) => emitir({ ...hsv, s: x, v: 1 - y })}
              onKey={(dx, dy) =>
                emitir({
                  ...hsv,
                  s: Math.min(1, Math.max(0, hsv.s + dx)),
                  v: Math.min(1, Math.max(0, hsv.v - dy)),
                })
              }
              onRelease={() => commit()}
            >
              <Thumb x={hsv.s} y={1 - hsv.v} cor={rgbCss} />
            </DragSurface>

            {/* Matiz */}
            <DragSurface
              className="h-4 rounded-full cursor-pointer"
              style={{
                background:
                  "linear-gradient(90deg, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00)",
              }}
              label="Matiz"
              valueText={`${Math.round(hsv.h)}°`}
              valueNow={(hsv.h / 360) * 100}
              onDrag={(x) => emitir({ ...hsv, h: x * 359.9 })}
              onKey={(dx) => emitir({ ...hsv, h: Math.min(359.9, Math.max(0, hsv.h + dx * 360)) })}
              onRelease={() => commit()}
            >
              <Thumb x={hsv.h / 360} y={0.5} cor={corMatizPura} />
            </DragSurface>

            {/* Canal W dedicado */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#8b929e]">Branco dedicado (W)</span>
                <span className="font-mono text-[#e6e8ec]">
                  {w}/255 · {Math.round((w / 255) * 100)}%
                </span>
              </div>
              <DragSurface
                className="h-4 rounded-full cursor-pointer"
                style={{ background: "linear-gradient(90deg, #15171b, #fff6e8)" }}
                label="Canal branco W"
                valueText={`${w} de 255`}
                valueNow={(w / 255) * 100}
                onDrag={(x) => emitir(hsv, Math.round(x * 255))}
                onKey={(dx) => emitir(hsv, Math.min(255, Math.max(0, Math.round(w + dx * 255))))}
                onRelease={() => commit()}
              >
                <Thumb x={w / 255} y={0.5} cor={corRGBWParaCss(rgbwParaHex({ r: 0, g: 0, b: 0, w }))} />
              </DragSurface>
            </div>

            {/* Hex */}
            <label className="flex items-center gap-2">
              <span className="text-[11px] text-[#8b929e] w-10">Hex</span>
              <input
                value={hexTexto}
                onChange={(e) => setHexTexto(e.target.value)}
                onBlur={aplicarHexTexto}
                onKeyDown={(e) => e.key === "Enter" && aplicarHexTexto()}
                spellCheck={false}
                maxLength={9}
                className="flex-1 bg-[#101215] border border-[#2a2e36] rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#e6e8ec] uppercase outline-none focus:border-[#5a606b]"
                aria-label="Código hexadecimal RRGGBBWW"
              />
            </label>

            {/* Amostras */}
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {RGBW_PRESETS.map((p) => amostra(p.hex, p.label))}
              </div>
              {recentes.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#5a606b]">Recentes</p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentes.map((h) => amostra(h, "Recente"))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full rounded-xl soft-btn-active py-2 text-xs font-semibold text-[#e6e8ec]"
            >
              OK
            </button>
          </div>
        </>
      )}
    </div>
  );
}
