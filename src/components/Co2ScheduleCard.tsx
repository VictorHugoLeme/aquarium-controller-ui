import { PhotoperiodConfig } from "@/types/aquarium";
import { evaluateSolarState, minutesToHHMM } from "@/lib/solarMath";

interface Props {
  config: PhotoperiodConfig;
  onChange: (next: PhotoperiodConfig) => void;
}

export function Co2ScheduleCard({ config, onChange }: Props) {
  const solar = evaluateSolarState(720, config);

  return (
    <section className="soft-card rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#e6e8ec]">Injeção de CO₂</h2>
          <p className="text-xs text-[#8b929e]">
            Janela ativa: <span className="font-mono text-[#6ee7b7]">{minutesToHHMM(solar.co2StartMin)}</span> às{" "}
            <span className="font-mono text-[#6ee7b7]">{minutesToHHMM(solar.co2EndMin)}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange({ ...config, co2Auto: !config.co2Auto })}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium ${
            config.co2Auto ? "soft-btn-active text-[#6ee7b7]" : "soft-btn text-[#8b929e]"
          }`}
        >
          {config.co2Auto ? "Sincronizado" : "Manual"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-[#8b929e]">Antecipar antes do platô</span>
            <span className="font-mono text-[#e6e8ec]">{config.co2AntecipacaoMin} min</span>
          </div>
          <input
            type="range"
            min={0}
            max={120}
            step={15}
            value={config.co2AntecipacaoMin}
            onChange={(e) => onChange({ ...config, co2AntecipacaoMin: Number(e.target.value) })}
            className="soft-slider w-full"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-[#8b929e]">Cortar antes do pôr do sol</span>
            <span className="font-mono text-[#e6e8ec]">{config.co2DesligarAntesMin} min</span>
          </div>
          <input
            type="range"
            min={0}
            max={120}
            step={15}
            value={config.co2DesligarAntesMin}
            onChange={(e) => onChange({ ...config, co2DesligarAntesMin: Number(e.target.value) })}
            className="soft-slider w-full"
          />
        </div>
      </div>
    </section>
  );
}