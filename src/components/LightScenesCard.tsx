"use client";

import { useState } from "react";
import { PhotoperiodConfig } from "@/types/aquarium";
import { ColorPicker } from "@/components/ColorPicker";
import {
  DEFAULT_GRADIENT_STOPS,
  GradientPayload,
  GradientSceneEditor,
} from "@/components/GradientSceneEditor";
import { normalizarCorRGBW } from "@/lib/color";
import { payloadSetGradiente } from "@/lib/gradient";

type SceneName =
  | "circadiano"
  | "manual"
  | "nuvens"
  | "spot"
  | "manutencao"
  | "tempestade"
  | "gradiente";

interface LightScenesCardProps {
  config: PhotoperiodConfig;
  activeCena?: number; // 0: Circadiano, 1: Manual Full, 2: Spot, 3: Nuvens, 4: Manutenção, 5: Tempestade, 6: Gradiente
  onChangeConfig: (next: PhotoperiodConfig) => void;
  onToggleNuvensAuto?: (nextValue: boolean) => void;
  onCommand: (cmd: string, extraPayload?: Record<string, unknown>) => void;
}

const CENA_INDEX_TO_NAME: Record<number, SceneName> = {
  0: "circadiano",
  1: "manual",
  2: "spot",
  3: "nuvens",
  4: "manutencao",
  5: "tempestade",
  6: "gradiente",
};

const CENAS_DISPONIVEIS: ReadonlyArray<{
  id: SceneName;
  titulo: string;
  subtitulo: string;
}> = [
  {
    id: "circadiano",
    titulo: "Ciclo Solar",
    subtitulo: "Curva automática 24h",
  },
  {
    id: "manual",
    titulo: "Manual",
    subtitulo: "Brilho e cor fixos",
  },
  {
    id: "spot",
    titulo: "Foco (Spot)",
    subtitulo: "Destaque localizado",
  },
  {
    id: "nuvens",
    titulo: "Nuvens",
    subtitulo: "Passagem contínua",
  },
  {
    id: "manutencao",
    titulo: "Manutenção",
    subtitulo: "Branco neutro para TPA",
  },
  {
    id: "tempestade",
    titulo: "Tempestade",
    subtitulo: "Nublado + relâmpagos",
  },
  {
    id: "gradiente",
    titulo: "Gradiente",
    subtitulo: "Cores ao longo da luminária",
  },
];

export function LightScenesCard({
  config,
  activeCena,
  onChangeConfig,
  onToggleNuvensAuto,
  onCommand,
}: LightScenesCardProps) {
  const corInicial = normalizarCorRGBW(config.corPlato, "#e2e8f080");
  const [selectedScene, setSelectedScene] = useState<SceneName>("circadiano");

  // Parâmetros da Iluminação Manual
  const [manualBrilho, setManualBrilho] = useState<number>(config.maxBrilho ?? 70);
  const [manualCor, setManualCor] = useState<string>(corInicial);

  // Parâmetros configuráveis da cena Spot
  const [spotX, setSpotX] = useState<number>(50);
  const [spotLargura, setSpotLargura] = useState<number>(22);
  const [spotBrilho, setSpotBrilho] = useState<number>(85);
  const [spotFundo, setSpotFundo] = useState<number>(5);
  const [spotCor, setSpotCor] = useState<string>(corInicial);

  // Último gradiente enviado: retoma o rascunho ao reabrir a cena
  const [ultimoGradiente, setUltimoGradiente] = useState<GradientPayload>(() =>
    payloadSetGradiente(DEFAULT_GRADIENT_STOPS, 80)
  );
  const applyGradient = (payload: GradientPayload) => {
    setSelectedScene("gradiente");
    setUltimoGradiente(payload);
    onCommand("set_gradiente", payload);
  };

  const currentScene: SceneName =
    typeof activeCena === "number" && CENA_INDEX_TO_NAME[activeCena]
      ? CENA_INDEX_TO_NAME[activeCena]
      : config.autoLuz
      ? "circadiano"
      : selectedScene;

  const nuvensAuto = Boolean(config.nuvensAuto ?? true);

  const handleToggleNuvensAuto = () => {
    const nextValue = !nuvensAuto;
    const nextConfig = { ...config, nuvensAuto: nextValue };
    onChangeConfig(nextConfig);

    if (onToggleNuvensAuto) {
      onToggleNuvensAuto(nextValue);
    } else {
      onCommand("set_fotoperiodo", { ...nextConfig });
    }
  };

  const applyManualParams = (
    nextBrilho = manualBrilho,
    nextCor = manualCor
  ) => {
    setSelectedScene("manual");
    onCommand("set_manual", {
      brilho: nextBrilho,
      cor: normalizarCorRGBW(nextCor),
    });
  };

  const applySpotParams = (
    nextX = spotX,
    nextLargura = spotLargura,
    nextBrilho = spotBrilho,
    nextFundo = spotFundo,
    nextCor = spotCor
  ) => {
    setSelectedScene("spot");
    onCommand("set_spot", {
      x: Number((nextX / 100).toFixed(2)),
      largura: Number((nextLargura / 100).toFixed(2)),
      brilho: nextBrilho,
      fundo: nextFundo,
      cor: normalizarCorRGBW(nextCor),
    });
  };

  const handleSelectScene = (scene: SceneName) => {
    setSelectedScene(scene);

    if (scene === "manual") {
      applyManualParams(manualBrilho, manualCor);
      return;
    }

    if (scene === "spot") {
      applySpotParams(spotX, spotLargura, spotBrilho, spotFundo, spotCor);
      return;
    }

    if (scene === "gradiente") {
      applyGradient(ultimoGradiente);
      return;
    }

    onCommand("set_cena", { nome: scene });
  };

  return (
    <section className="soft-card rounded-3xl p-5 space-y-5">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#e6e8ec]">Cenas &amp; Atmosfera</h2>
          <p className="text-xs text-[#8b929e]">
            Modos visuais e efeitos climáticos
          </p>
        </div>

        {/* Seletor Switch com aplicação direta */}
        <button
          type="button"
          role="switch"
          aria-checked={nuvensAuto}
          aria-label="Alternar nuvens automáticas no ciclo circadiano"
          onClick={handleToggleNuvensAuto}
          className={`flex items-center gap-2.5 px-3.5 py-2 rounded-full text-xs font-medium transition ${
            nuvensAuto ? "soft-btn-active text-[#6ee7b7]" : "soft-btn text-[#8b929e]"
          }`}
          title="Ativa ou desativa a passagem suave de nuvens durante o ciclo solar automático"
        >
          <span>Nuvens Auto</span>
          <span
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              nuvensAuto ? "bg-[#10b981]/35" : "bg-[#101215]"
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
                nuvensAuto ? "translate-x-3.5 bg-[#6ee7b7]" : "translate-x-0.5 bg-[#5a606b]"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Grade de Seleção de Cenas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {CENAS_DISPONIVEIS.map((cena) => {
          const isActive = currentScene === cena.id;
          return (
            <button
              key={cena.id}
              type="button"
              onClick={() => handleSelectScene(cena.id)}
              className={`rounded-2xl p-3.5 text-left transition ${
                isActive
                  ? "soft-btn-active text-[#e6e8ec]"
                  : "soft-btn text-[#8b929e] hover:text-[#e6e8ec]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{cena.titulo}</span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    isActive ? "bg-[#6ee7b7]" : "bg-[#2a2e36]"
                  }`}
                />
              </div>
              <p className="text-[11px] text-[#8b929e] mt-1">{cena.subtitulo}</p>
            </button>
          );
        })}
      </div>

      {/* Painel de Configuração Contextual: Iluminação Manual */}
      {currentScene === "manual" && (
        <div className="soft-inset rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#e6e8ec]">Iluminação Manual</p>
            <span className="font-mono text-[11px] text-[#8b929e]">
              Intensidade {manualBrilho}%
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#8b929e]">Brilho Geral</span>
              <span className="font-mono font-semibold text-[#e6e8ec]">{manualBrilho}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={manualBrilho}
              onChange={(e) => setManualBrilho(Number(e.target.value))}
              onMouseUp={() => applyManualParams()}
              onTouchEnd={() => applyManualParams()}
              className="soft-slider w-full"
            />
          </div>

          <ColorPicker
            label="Cor da Luz (RGBW)"
            value={manualCor}
            onChange={setManualCor}
            onCommit={(finalHex) => applyManualParams(manualBrilho, finalHex)}
          />
        </div>
      )}

      {/* Painel de Configuração Contextual: Cena Spot */}
      {currentScene === "spot" && (
        <div className="soft-inset rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#e6e8ec]">Ajuste do Foco (Spot)</p>
            <span className="font-mono text-[11px] text-[#8b929e]">
              Posição {spotX}% • Abertura {spotLargura}%
            </span>
          </div>

          <div className="h-3 rounded-full bg-[#101215] overflow-hidden relative">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${Math.min(100, Math.max(12, spotLargura * 2))}%`,
                marginLeft: `${Math.max(
                  0,
                  Math.min(100 - Math.max(12, spotLargura * 2), spotX - spotLargura)
                )}%`,
                backgroundColor: spotCor.slice(0, 7),
                opacity: Math.max(0.25, spotBrilho / 100),
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#8b929e]">Posição Horizontal</span>
                <span className="font-mono text-[#e6e8ec]">{spotX}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={spotX}
                onChange={(e) => setSpotX(Number(e.target.value))}
                onMouseUp={() => applySpotParams()}
                onTouchEnd={() => applySpotParams()}
                className="soft-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#8b929e]">Abertura do Facho</span>
                <span className="font-mono text-[#e6e8ec]">{spotLargura}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                value={spotLargura}
                onChange={(e) => setSpotLargura(Number(e.target.value))}
                onMouseUp={() => applySpotParams()}
                onTouchEnd={() => applySpotParams()}
                className="soft-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#8b929e]">Brilho no Foco</span>
                <span className="font-mono text-[#e6e8ec]">{spotBrilho}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={spotBrilho}
                onChange={(e) => setSpotBrilho(Number(e.target.value))}
                onMouseUp={() => applySpotParams()}
                onTouchEnd={() => applySpotParams()}
                className="soft-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#8b929e]">Luz de Fundo (Azul)</span>
                <span className="font-mono text-[#e6e8ec]">{spotFundo}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={spotFundo}
                onChange={(e) => setSpotFundo(Number(e.target.value))}
                onMouseUp={() => applySpotParams()}
                onTouchEnd={() => applySpotParams()}
                className="soft-slider w-full"
              />
            </div>
          </div>

          <ColorPicker
            label="Cor do Foco (RGBW)"
            value={spotCor}
            onChange={setSpotCor}
            onCommit={(finalHex) =>
              applySpotParams(spotX, spotLargura, spotBrilho, spotFundo, finalHex)
            }
          />
        </div>
      )}

      {/* Painel de Configuração Contextual: Gradiente */}
      {currentScene === "gradiente" && (
        <GradientSceneEditor onApply={applyGradient} initial={ultimoGradiente} />
      )}
    </section>
  );
}