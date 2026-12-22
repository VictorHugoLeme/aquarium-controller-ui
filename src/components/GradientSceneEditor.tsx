"use client";

import { useEffect, useRef, useState } from "react";
import { ColorPicker } from "@/components/ColorPicker";
import { useGradientPresets } from "@/hooks/useGradientPresets";
import { hexParaRGBW, rgbwParaHex } from "@/lib/color";
import {
  GRADIENT_MAX_STOPS,
  GRADIENT_MIN_STOPS,
  GRADIENT_NAME_MAX,
  GradientPreset,
  GradientStop,
  gradienteParaCss,
  ordenarStops,
  payloadSetGradiente,
} from "@/lib/gradient";

interface EditorStop extends GradientStop {
  key: number; // chave estável para o React durante a edição
}

export type GradientPayload = ReturnType<typeof payloadSetGradiente>;

interface GradientSceneEditorProps {
  /** Envia o gradiente ao ESP (set_gradiente) */
  onApply: (payload: GradientPayload) => void;
  /** Rascunho inicial (ex.: último gradiente enviado), para não perder a edição */
  initial?: GradientPayload;
}

export const DEFAULT_GRADIENT_STOPS: GradientStop[] = [
  { p: 0, c: "#0033ff00" },
  { p: 0.5, c: "#e2e8f080" },
  { p: 1, c: "#0033ff00" },
];

let nextKey = 1;
const comChave = (stops: GradientStop[]): EditorStop[] =>
  ordenarStops(stops).map((s) => ({ ...s, key: nextKey++ }));
const semChave = (stops: EditorStop[]): GradientStop[] =>
  ordenarStops(stops).map(({ p, c }) => ({ p, c }));

/** Cor interpolada (RGBW linear, igual ao firmware) numa posição x. */
function corEm(stops: GradientStop[], x: number): string {
  const s = ordenarStops(stops);
  if (x <= s[0].p) return s[0].c;
  if (x >= s[s.length - 1].p) return s[s.length - 1].c;
  for (let i = 1; i < s.length; i++) {
    if (x <= s[i].p) {
      const a = hexParaRGBW(s[i - 1].c);
      const b = hexParaRGBW(s[i].c);
      const faixa = s[i].p - s[i - 1].p;
      const t = faixa > 0 ? (x - s[i - 1].p) / faixa : 1;
      const lerp = (u: number, v: number) => u + (v - u) * t;
      return rgbwParaHex({ r: lerp(a.r, b.r), g: lerp(a.g, b.g), b: lerp(a.b, b.b), w: lerp(a.w, b.w) });
    }
  }
  return s[s.length - 1].c;
}

export function GradientSceneEditor({ onApply, initial }: GradientSceneEditorProps) {
  const { presets, status, error, busy, create, update, remove } = useGradientPresets();

  const [stops, setStops] = useState<EditorStop[]>(() =>
    comChave(initial?.stops ?? DEFAULT_GRADIENT_STOPS)
  );
  const [brilho, setBrilho] = useState(initial?.brilho ?? 80);
  const [nome, setNome] = useState("");
  const [presetAtivo, setPresetAtivo] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  // Envio ao ESP com debounce (evita rajadas de MQTT ao editar várias coisas)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aplicar = (nextStops: EditorStop[] = stops, nextBrilho: number = brilho) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onApply(payloadSetGradiente(semChave(nextStops), nextBrilho)), 200);
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 2500);
    return () => clearTimeout(id);
  }, [aviso]);

  const carregarPreset = (preset: GradientPreset) => {
    const novos = comChave(preset.stops);
    setStops(novos);
    setBrilho(preset.brilho);
    setNome(preset.name);
    setPresetAtivo(preset.id);
    setConfirmarExclusao(false);
    onApply(payloadSetGradiente(preset.stops, preset.brilho)); // um clique = aplica já
  };

  const alterarStop = (key: number, patch: Partial<GradientStop>) =>
    setStops((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  const removerStop = (key: number) => {
    if (stops.length <= GRADIENT_MIN_STOPS) return;
    const novos = stops.filter((s) => s.key !== key);
    setStops(novos);
    aplicar(novos);
  };

  // Nova parada no meio do maior intervalo, com a cor que já existe ali
  const adicionarStop = () => {
    if (stops.length >= GRADIENT_MAX_STOPS) return;
    const s = ordenarStops(stops);
    let melhor = { p: 0.5, gap: -1 };
    for (let i = 1; i < s.length; i++) {
      const gap = s[i].p - s[i - 1].p;
      if (gap > melhor.gap) melhor = { p: (s[i].p + s[i - 1].p) / 2, gap };
    }
    if (s[0].p > melhor.gap) melhor = { p: s[0].p / 2, gap: s[0].p };
    if (1 - s[s.length - 1].p > melhor.gap) melhor = { p: (1 + s[s.length - 1].p) / 2, gap: 1 };

    const p = Math.round(melhor.p * 100) / 100;
    const novos = [...stops, { p, c: corEm(semChave(stops), p), key: nextKey++ }];
    setStops(novos);
    aplicar(novos);
  };

  const input = () => ({ name: nome.trim(), brilho, stops: semChave(stops) });
  const nomeValido = nome.trim().length >= 1 && nome.trim().length <= GRADIENT_NAME_MAX;

  const salvarNovo = async () => {
    const criado = await create(input());
    if (criado) {
      setPresetAtivo(criado.id);
      setAviso("Preset salvo");
    }
  };

  const atualizar = async () => {
    if (!presetAtivo) return;
    if (await update(presetAtivo, input())) setAviso("Preset atualizado");
  };

  const excluir = async () => {
    if (!presetAtivo) return;
    if (!confirmarExclusao) {
      setConfirmarExclusao(true);
      return;
    }
    if (await remove(presetAtivo)) {
      setPresetAtivo(null);
      setConfirmarExclusao(false);
      setAviso("Preset excluído");
    }
  };

  const ordenadas = ordenarStops(stops);
  const cssPreview = gradienteParaCss(ordenadas);

  return (
    <div className="soft-inset rounded-2xl p-4 space-y-5">
      {/* Presets salvos: um clique aplica */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-[#e6e8ec]">Gradientes salvos</p>
          {aviso && <span className="text-[11px] text-[#6ee7b7]">{aviso}</span>}
        </div>

        {status === "loading" && <p className="text-[11px] text-[#5a606b]">Carregando…</p>}
        {status === "unavailable" && (
          <p className="text-[11px] text-[#8b929e]">
            Presets indisponíveis (banco não configurado). Você ainda pode editar e aplicar.
          </p>
        )}
        {status === "error" && (
          <p className="text-[11px] text-[#f87171]">{error ?? "Erro ao carregar presets"}</p>
        )}
        {status === "ready" && presets.length === 0 && (
          <p className="text-[11px] text-[#5a606b]">Nenhum preset ainda. Monte um abaixo e salve.</p>
        )}

        {presets.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {presets.map((preset) => {
              const ativo = preset.id === presetAtivo;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => carregarPreset(preset)}
                  className={`shrink-0 w-28 rounded-xl p-2 text-left transition ${
                    ativo ? "soft-btn-active" : "soft-btn hover:text-[#e6e8ec]"
                  }`}
                  title={`Aplicar "${preset.name}"`}
                >
                  <span
                    className="block h-5 rounded-md border border-[#2a2e36]"
                    style={{ background: gradienteParaCss(preset.stops), opacity: Math.max(0.35, preset.brilho / 100) }}
                  />
                  <span
                    className={`block mt-1.5 text-[11px] truncate ${ativo ? "text-[#e6e8ec]" : "text-[#8b929e]"}`}
                  >
                    {preset.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Prévia da luminária */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[11px] text-[#5a606b] font-mono">
          <span>Esquerda</span>
          <span>Direita</span>
        </div>
        <div className="relative h-8 rounded-xl border border-[#2a2e36] overflow-hidden bg-[#0b0c0e]">
          <div
            className="absolute inset-0"
            style={{ background: cssPreview, opacity: Math.max(0.2, brilho / 100) }}
          />
          {ordenadas.map((s) => (
            <span
              key={s.key}
              className="absolute top-0 bottom-0 w-px bg-white/40"
              style={{ left: `${s.p * 100}%` }}
              aria-hidden
            />
          ))}
        </div>
      </div>

      {/* Paradas */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#8b929e]">
            Paradas <span className="font-mono text-[#e6e8ec]">{stops.length}</span>/{GRADIENT_MAX_STOPS}
          </p>
          <button
            type="button"
            onClick={adicionarStop}
            disabled={stops.length >= GRADIENT_MAX_STOPS}
            className="rounded-full soft-btn px-3 py-1 text-[11px] text-[#e6e8ec] disabled:opacity-40"
          >
            + Parada
          </button>
        </div>

        {/* Ordem de inserção (não reordena sob o dedo ao arrastar a posição) */}
        {stops.map((s, idx) => (
          <div key={s.key} className="grid grid-cols-[1fr_auto] gap-2 items-center">
            <ColorPicker
              label={`Parada ${idx + 1} · ${Math.round(s.p * 100)}%`}
              value={s.c}
              onChange={(c) => alterarStop(s.key, { c })}
              onCommit={(c) =>
                aplicar(stops.map((x) => (x.key === s.key ? { ...x, c } : x)))
              }
            />
            <button
              type="button"
              onClick={() => removerStop(s.key)}
              disabled={stops.length <= GRADIENT_MIN_STOPS}
              className="w-9 h-9 rounded-xl soft-btn text-[#8b929e] hover:text-[#f87171] disabled:opacity-30 disabled:hover:text-[#8b929e]"
              aria-label={`Remover parada ${idx + 1}`}
              title="Remover parada"
            >
              ×
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(s.p * 100)}
              onChange={(e) => alterarStop(s.key, { p: Number(e.target.value) / 100 })}
              onMouseUp={() => aplicar()}
              onTouchEnd={() => aplicar()}
              onKeyUp={() => aplicar()}
              className="soft-slider w-full col-span-2"
              aria-label={`Posição da parada ${idx + 1}`}
            />
          </div>
        ))}
      </div>

      {/* Brilho */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-[#8b929e]">Brilho</span>
          <span className="font-mono font-semibold text-[#e6e8ec]">{brilho}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={brilho}
          onChange={(e) => setBrilho(Number(e.target.value))}
          onMouseUp={() => aplicar()}
          onTouchEnd={() => aplicar()}
          onKeyUp={() => aplicar()}
          className="soft-slider w-full"
          aria-label="Brilho do gradiente"
        />
      </div>

      {/* Salvar */}
      {status !== "unavailable" && (
        <div className="space-y-2 pt-1 border-t border-[#20232a]">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={GRADIENT_NAME_MAX}
            placeholder="Nome do preset (ex.: Lagoa azul)"
            className="w-full mt-3 bg-[#101215] border border-[#2a2e36] rounded-xl px-3 py-2 text-xs text-[#e6e8ec] outline-none focus:border-[#5a606b]"
            aria-label="Nome do preset"
          />
          {error && status === "ready" && <p className="text-[11px] text-[#f87171]">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={salvarNovo}
              disabled={busy || !nomeValido}
              className="rounded-xl soft-btn-active px-3.5 py-2 text-xs font-semibold text-[#e6e8ec] disabled:opacity-40"
            >
              Salvar como novo
            </button>
            {presetAtivo && (
              <>
                <button
                  type="button"
                  onClick={atualizar}
                  disabled={busy || !nomeValido}
                  className="rounded-xl soft-btn px-3.5 py-2 text-xs text-[#e6e8ec] disabled:opacity-40"
                >
                  Atualizar
                </button>
                <button
                  type="button"
                  onClick={excluir}
                  onBlur={() => setConfirmarExclusao(false)}
                  disabled={busy}
                  className={`rounded-xl px-3.5 py-2 text-xs disabled:opacity-40 ${
                    confirmarExclusao ? "bg-[#7f1d1d] text-[#fecaca]" : "soft-btn text-[#f87171]"
                  }`}
                >
                  {confirmarExclusao ? "Confirmar exclusão" : "Excluir"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
