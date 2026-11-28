import { AquariumTelemetry, PhotoperiodConfig } from "@/types/aquarium";

interface Props {
    telemetry: AquariumTelemetry;
    config: PhotoperiodConfig;
    onCommand: (cmd: string) => void;
    onChangeConfig: (next: PhotoperiodConfig) => void;
}

export function RelaysControlView({ telemetry, config, onCommand, onChangeConfig }: Props) {
    const outlets = [
        { id: "toggle_filtro", name: "Filtro Canister", active: telemetry.filtro, accent: "#38bdf8" },
        { id: "toggle_co2", name: "Solenoide CO₂", active: telemetry.co2, accent: "#6ee7b7" },
        { id: "toggle_aquecedor", name: "Aquecedor", active: telemetry.aquecedor, accent: "#fb923c" },
        { id: "toggle_chiller", name: "Chiller Peltier", active: telemetry.chiller, accent: "#22d3ee" },

    ];

    const label = (telemetry: AquariumTelemetry) => {
        if (telemetry.chiller) return "Resfriando";
        if (telemetry.aquecedor) return "Aquecendo"
        return "Standby"
    }

    return (
        <div className="space-y-5">
            {/* Grade 2x2 das 4 Tomadas AC */}
            <section className="grid grid-cols-2 gap-4">
                {outlets.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => onCommand(item.id)}
                        className={`rounded-3xl p-5 text-left flex flex-col justify-between h-32 ${item.active ? "soft-btn-active" : "soft-btn"
                            }`}
                    >
                        <div className="flex items-center justify-between w-full">
                            <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: item.active ? item.accent : "#383e4a" }}
                            />
                            <span className="font-mono text-[11px] text-[#8b929e]">
                                {item.active ? "ON" : "OFF"}
                            </span>
                        </div>
                        <p className="text-sm font-medium text-[#e6e8ec]">{item.name}</p>
                    </button>
                ))}
            </section>

            {/* Termostato Duplo (Aquecedor + Chiller Peltier) */}
            <section className="soft-card rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-[#e6e8ec]">Termostato & Chiller</h2>
                        <p className="text-xs text-[#8b929e]">Histerese ±{config.histerese.toFixed(1)}°C</p>
                    </div>
                    <span className="font-mono text-lg font-semibold text-[#e6e8ec]">
                        {config.tempAlvo.toFixed(1)}°C
                    </span>
                </div>

                <input
                    type="range"
                    min={22}
                    max={29}
                    step={0.5}
                    value={config.tempAlvo}
                    onChange={(e) => onChangeConfig({ ...config, tempAlvo: Number(e.target.value) })}
                    className="soft-slider w-full"
                />

                <div className="flex items-center justify-between text-xs text-[#8b929e] pt-1">
                    <span>Chiller Peltier</span>
                    <span className="font-mono text-[#e6e8ec]">
                        {label(telemetry)}
                    </span>
                </div>
            </section>
        </div>
    );
}