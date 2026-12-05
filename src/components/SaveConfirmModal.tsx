"use client";

import { X, Check, RotateCcw } from "lucide-react";
import { PhotoperiodConfig } from "@/types/aquarium";
import { minutesToHHMM } from "@/lib/solarMath";

interface Props {
    open: boolean;
    savedConfig: PhotoperiodConfig;
    draftConfig: PhotoperiodConfig;
    onClose: () => void;
    onDiscard: () => void;
    onConfirm: () => void;
}

interface ConfigDiffItem {
    label: string;
    from: string;
    to: string;
}

function buildConfigDiff(prev: PhotoperiodConfig, next: PhotoperiodConfig): ConfigDiffItem[] {
    const changes: ConfigDiffItem[] = [];

    if (prev.autoLuz !== next.autoLuz) {
        changes.push({
            label: "Modo da Iluminação",
            from: prev.autoLuz ? "Automático Solar" : "Manual",
            to: next.autoLuz ? "Automático Solar" : "Manual",
        });
    }
    if (prev.maxBrilho !== next.maxBrilho) {
        changes.push({
            label: "Intensidade Máxima (Platô)",
            from: `${prev.maxBrilho}%`,
            to: `${next.maxBrilho}%`,
        });
    }
    if ((prev.corPlato || "#e2e8f0").toLowerCase() !== (next.corPlato || "#e2e8f0").toLowerCase()) {
        changes.push({
            label: "Cor do Platô",
            from: (prev.corPlato || "#e2e8f0").toUpperCase(),
            to: (next.corPlato || "#e2e8f0").toUpperCase(),
        });
    }
    if (prev.minInicioPlato !== next.minInicioPlato) {
        changes.push({
            label: "Início do Platô",
            from: minutesToHHMM(prev.minInicioPlato),
            to: minutesToHHMM(next.minInicioPlato),
        });
    }
    if (prev.minFimPlato !== next.minFimPlato) {
        changes.push({
            label: "Fim do Platô",
            from: minutesToHHMM(prev.minFimPlato),
            to: minutesToHHMM(next.minFimPlato),
        });
    }
    if (prev.duracaoFadeIn !== next.duracaoFadeIn) {
        changes.push({
            label: "Duração Fade In",
            from: `${prev.duracaoFadeIn} min`,
            to: `${next.duracaoFadeIn} min`,
        });
    }
    if (prev.duracaoFadeOut !== next.duracaoFadeOut) {
        changes.push({
            label: "Duração Fade Out",
            from: `${prev.duracaoFadeOut} min`,
            to: `${next.duracaoFadeOut} min`,
        });
    }
    if (prev.brilhoNoturno !== next.brilhoNoturno) {
        changes.push({
            label: "Intensidade Luz Lunar",
            from: `${prev.brilhoNoturno}%`,
            to: `${next.brilhoNoturno}%`,
        });
    }
    if (prev.co2Auto !== next.co2Auto) {
        changes.push({
            label: "Modo do CO₂",
            from: prev.co2Auto ? "Sincronizado" : "Manual",
            to: next.co2Auto ? "Sincronizado" : "Manual",
        });
    }
    if (prev.co2AntecipacaoMin !== next.co2AntecipacaoMin) {
        changes.push({
            label: "Antecipação do CO₂",
            from: `${prev.co2AntecipacaoMin} min`,
            to: `${next.co2AntecipacaoMin} min`,
        });
    }
    if (prev.co2DesligarAntesMin !== next.co2DesligarAntesMin) {
        changes.push({
            label: "Corte Antecipado do CO₂",
            from: `${prev.co2DesligarAntesMin} min`,
            to: `${next.co2DesligarAntesMin} min`,
        });
    }
    if (prev.tempAlvo !== next.tempAlvo) {
        changes.push({
            label: "Temperatura Alvo",
            from: `${prev.tempAlvo.toFixed(1)}°C`,
            to: `${next.tempAlvo.toFixed(1)}°C`,
        });
    }

    return changes;
}

export function SaveConfirmModal({
    open,
    savedConfig,
    draftConfig,
    onClose,
    onDiscard,
    onConfirm,
}: Props) {
    if (!open) return null;

    const changes = buildConfigDiff(savedConfig, draftConfig);

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-[#0b0c0e]/80 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-save-title"
        >
            <div className="w-full max-w-md soft-card rounded-3xl p-6 space-y-5">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h2 id="modal-save-title" className="text-base font-semibold text-[#e6e8ec]">
                            Gravar na Memória NVS
                        </h2>
                        <p className="text-xs text-[#8b929e] mt-0.5">
                            Estas alterações serão persistidas no ESP32 e aplicadas imediatamente.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fechar modal"
                        className="soft-btn p-2 rounded-full text-[#8b929e]"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="soft-inset rounded-2xl p-3.5 max-h-60 overflow-y-auto space-y-2.5">
                    {changes.length === 0 ? (
                        <p className="text-xs text-[#8b929e] text-center py-3">
                            Nenhuma alteração pendente.
                        </p>
                    ) : (
                        changes.map((item) => (
                            <div
                                key={item.label}
                                className="flex items-center justify-between text-xs py-1"
                            >
                                <span className="text-[#8b929e]">{item.label}</span>
                                <div className="font-mono flex items-center gap-2">
                                    <span className="text-[#5a606b] line-through">{item.from}</span>
                                    <span className="text-[#5a606b]">→</span>
                                    <span className="text-[#6ee7b7] font-semibold">{item.to}</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="flex items-center justify-between gap-2.5 pt-1">
                    <button
                        type="button"
                        onClick={onDiscard}
                        className="soft-btn px-4 py-2.5 rounded-full text-xs font-medium text-[#8b929e] flex items-center gap-1.5"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Descartar</span>
                    </button>

                    <button
                        type="button"
                        onClick={onConfirm}
                        className="soft-btn px-5 py-2.5 rounded-full text-xs font-semibold text-[#6ee7b7] flex items-center gap-1.5"
                    >
                        <Check className="w-4 h-4" />
                        <span>Confirmar e Gravar</span>
                    </button>
                </div>
            </div>
        </div>
    );
}