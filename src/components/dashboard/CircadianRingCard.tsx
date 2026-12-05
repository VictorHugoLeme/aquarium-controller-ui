import { AquariumTelemetry, PhotoperiodConfig } from "@/types/aquarium";
import { evaluateSolarState, minutesToHHMM } from "@/lib/solarMath";

interface CircadianRingCardProps {
  config: PhotoperiodConfig;
  currentMinute: number;
  telemetry?: AquariumTelemetry;
}

function polarToCartesian(cx: number, cy: number, r: number, minuteOfDay: number) {
  const angleDeg = (minuteOfDay / 1440) * 360 - 90;
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startMin: number, endMin: number) {
  const safeEnd = endMin <= startMin ? startMin + 1 : endMin;
  const start = polarToCartesian(cx, cy, r, startMin);
  const end = polarToCartesian(cx, cy, r, safeEnd);
  const largeArc = safeEnd - startMin > 720 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function CircadianRingCard({
  config,
  currentMinute,
  telemetry,
}: CircadianRingCardProps) {
  const state = evaluateSolarState(currentMinute, config);
  // Prefere telemetria ao vivo quando disponível; senão o perfil solar teórico
  const displayBrightness = telemetry ? Number(telemetry.brilho) : state.brightness;
  const co2Active = telemetry ? Boolean(telemetry.co2) : state.co2Active;
  const cx = 100;
  const cy = 100;
  const outerR = 76;
  const innerR = 60;

  // Divide o dia em 72 arcos de 20 minutos para pintar as transições solares sem gradientes
  const segments: { d: string; color: string; active: boolean }[] = [];
  for (let m = 0; m < 1440; m += 20) {
    const s = evaluateSolarState(m + 10, config);
    segments.push({
      d: describeArc(cx, cy, outerR, m, m + 20.5),
      color: s.brightness > 0 ? s.hexColor : "#1e222a",
      active: s.brightness > 0,
    });
  }

  const co2Arc = describeArc(cx, cy, innerR, state.co2StartMin, state.co2EndMin);
  const pointer = polarToCartesian(cx, cy, outerR, currentMinute);

  return (
    <section className="soft-card rounded-3xl p-5 flex flex-col justify-between space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-[#8b929e]">Ciclo Luz & CO₂</p>
          <p className="text-sm font-medium text-[#e6e8ec] mt-0.5">{state.phaseLabel}</p>
        </div>
        <span
          className="text-[11px] font-medium px-2.5 py-1 rounded-full"
          style={{
            backgroundColor: co2Active ? "#192b24" : "#232730",
            color: co2Active ? "#6ee7b7" : "#8b929e",
          }}
        >
          CO₂ {co2Active ? "ON" : "OFF"}
        </span>
      </div>

      <div className="flex items-center justify-center py-1">
        <svg viewBox="0 0 200 200" className="w-44 h-44 overflow-visible">
          {/* Trilho base interno (24h CO2) */}
          <circle cx={cx} cy={cy} r={innerR} fill="none" stroke="#14161a" strokeWidth="7" />

          {/* Arco ativo de injeção de CO2 */}
          {state.co2EndMin > state.co2StartMin && (
            <path
              d={co2Arc}
              fill="none"
              stroke="#34d399"
              strokeWidth="7"
              strokeLinecap="round"
            />
          )}

          {/* Anel externo colorido por fase solar */}
          {segments.map((seg, i) => (
            <path
              key={i}
              d={seg.d}
              fill="none"
              stroke={seg.color}
              strokeWidth="10"
            />
          ))}

          {/* Marcador do horário atual sobre o anel */}
          <circle cx={pointer.x} cy={pointer.y} r="6.5" fill="#14161a" />
          <circle cx={pointer.x} cy={pointer.y} r="4" fill="#e6e8ec" />

          {/* Centro informativo */}
          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            fill="#e6e8ec"
            fontSize="18"
            fontWeight="600"
            className="font-mono"
          >
            {Math.round(displayBrightness)}%
          </text>
          <text
            x={cx}
            y={cy + 14}
            textAnchor="middle"
            fill="#8b929e"
            fontSize="11"
            className="font-mono"
          >
            {minutesToHHMM(currentMinute)}
          </text>
        </svg>
      </div>

    </section>
  );
}