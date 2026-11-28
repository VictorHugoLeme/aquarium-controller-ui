import { AquariumTelemetry, PhotoperiodConfig } from "@/types/aquarium";

interface ThermalTargetCardProps {
  telemetry: AquariumTelemetry;
  config: PhotoperiodConfig;
}

export function ThermalTargetCard({ telemetry, config }: ThermalTargetCardProps) {
  const minBand = config.tempAlvo - config.histerese;
  const maxBand = config.tempAlvo + config.histerese;
  const delta = telemetry.temp - config.tempAlvo;

  // Escala visual centrada no setpoint (±1.5°C de amplitude total)
  const span = 1.5;
  const clampPct = (val: number) =>
    Math.max(4, Math.min(96, 50 + ((val - config.tempAlvo) / span) * 50));

  const currentPct = clampPct(telemetry.temp);
  const bandLeftPct = clampPct(minBand);
  const bandWidthPct = clampPct(maxBand) - bandLeftPct;

  const statusLabel = telemetry.chiller
    ? "Chiller Resfriando"
    : telemetry.aquecedor
    ? "Aquecedor Ligado"
    : "Dentro da Faixa Ideal";

  const statusColor = telemetry.chiller
    ? "#38bdf8"
    : telemetry.aquecedor
    ? "#fb923c"
    : "#6ee7b7";

  return (
    <section className="soft-card rounded-3xl p-5 flex flex-col justify-between space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-[#8b929e]">Regulação Térmica</p>
          <p className="text-sm font-medium mt-0.5" style={{ color: statusColor }}>
            {statusLabel}
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-[#232730] text-[#8b929e]">
          Alvo {config.tempAlvo.toFixed(1)}°C
        </span>
      </div>

      <div className="flex items-baseline justify-between">
        <span className="font-mono text-3xl font-semibold text-[#e6e8ec]">
          {telemetry.temp.toFixed(1)}°C
        </span>
        <span className="font-mono text-xs text-[#8b929e]">
          {delta >= 0 ? `+${delta.toFixed(1)}°C` : `${delta.toFixed(1)}°C`} do alvo
        </span>
      </div>

      {/* Régua fosca de desvio térmico com banda de histerese */}
      <div className="space-y-2">
        <div className="soft-inset h-4 rounded-full relative overflow-hidden">
          {/* Banda morta (histerese) */}
          <div
            className="absolute top-0 bottom-0 bg-[#232730]"
            style={{ left: `${bandLeftPct}%`, width: `${bandWidthPct}%` }}
          />
          {/* Marcador central do Setpoint */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#5a606b]"
            style={{ left: "50%" }}
          />
          {/* Indicador da temperatura atual */}
          <div
            className="absolute top-1 bottom-1 w-2 rounded-full transition-all duration-300"
            style={{
              left: `calc(${currentPct}% - 4px)`,
              backgroundColor: statusColor,
            }}
          />
        </div>

        <div className="flex justify-between font-mono text-[10px] text-[#5a606b]">
          <span>Aquec. {minBand.toFixed(1)}°</span>
          <span>Alvo {config.tempAlvo.toFixed(1)}°</span>
          <span>Chiller {maxBand.toFixed(1)}°</span>
        </div>
      </div>
    </section>
  );
}