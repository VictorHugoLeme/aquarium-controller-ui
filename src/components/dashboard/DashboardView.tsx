import {
  AquariumTelemetry,
  PhotoperiodConfig,
  TelemetryHistoryPoint,
} from "@/types/aquarium";
import type { HistoryRange } from "@/hooks/useAquariumControl";
import { ThermalTargetCard } from "./ThermalTargetCard";
import { CircadianRingCard } from "./CircadianRingCard";
import { TelemetryTimelineChart } from "./TelemetryTimelineChart";

interface DashboardViewProps {
  telemetry: AquariumTelemetry;
  config: PhotoperiodConfig;
  history: TelemetryHistoryPoint[];
  currentMinute: number;
  onChangeRange?: (range: HistoryRange) => void;
}

export function DashboardView({
  telemetry,
  config,
  history,
  currentMinute,
  onChangeRange,
}: DashboardViewProps) {
  const quickStates = [
    { label: "Filtro", active: telemetry.filtro, color: "#38bdf8" },
    { label: "CO₂", active: telemetry.co2, color: "#6ee7b7" },
    { label: "Aquecedor", active: telemetry.aquecedor, color: "#fb923c" },
    { label: "Chiller", active: telemetry.chiller, color: "#22d3ee" },
  ];

  // Estimativa de corrente na fonte 5V 10A: 68 LEDs SK6812 (NUM_LEDS no firmware)
  // a ~60 mA cada no máximo, + ~0,35 A de base (ESP32 e periféricos)
  const NUM_LEDS = 68;
  const estimatedAmps = (0.35 + (telemetry.brilho / 100) * NUM_LEDS * 0.06).toFixed(1);

  return (
    <div className="space-y-5">
      {/* Pílulas de estado rápido + carga estimada da fonte */}
      <div className="soft-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          {quickStates.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5 text-xs">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: item.active ? item.color : "#343944" }}
              />
              <span className={item.active ? "text-[#e6e8ec]" : "text-[#5a606b]"}>
                {item.label}
              </span>
            </div>
          ))}
        </div>

        <span className="font-mono text-[11px] text-[#8b929e]">
          Fonte 5V: ~{estimatedAmps}A / 10A
        </span>
      </div>

      {/* Linha 1: Temperatura vs Setpoint + Gráfico Redondo Luz & CO2 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <ThermalTargetCard telemetry={telemetry} config={config} />
        <CircadianRingCard
          config={config}
          currentMinute={currentMinute}
          telemetry={telemetry}
        />
      </div>

      {/* Linha 2: Histórico temporal combinado */}
      <TelemetryTimelineChart
        history={history}
        config={config}
        onChangeRange={onChangeRange}
      />
    </div>
  );
}