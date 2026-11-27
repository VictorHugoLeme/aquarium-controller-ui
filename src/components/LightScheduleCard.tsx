import { PhotoperiodConfig } from "@/types/aquarium";
import { hhmmToMinutes, minutesToHHMM } from "@/lib/solarMath";

interface Props {
  config: PhotoperiodConfig;
  onChange: (next: PhotoperiodConfig) => void;
}

export function LightScheduleCard({ config, onChange }: Props) {
  const update = <K extends keyof PhotoperiodConfig>(key: K, val: PhotoperiodConfig[K]) => {
    onChange({ ...config, [key]: val });
  };

  return (
    <section className="soft-card rounded-3xl p-5 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#e6e8ec]">Iluminação SK6812</h2>
          <p className="text-xs text-[#8b929e]">Transição solar natural e limite de potência</p>
        </div>

        <button
          type="button"
          onClick={() => update("autoLuz", !config.autoLuz)}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium ${
            config.autoLuz ? "soft-btn-active text-[#e6e8ec]" : "soft-btn text-[#8b929e]"
          }`}
        >
          {config.autoLuz ? "Automático" : "Manual"}
        </button>
      </div>

      {/* Intensidade máxima (proteção fonte 5V 10A) */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs">
          <span className="text-[#8b929e]">Intensidade Máxima (Platô)</span>
          <span className="font-mono font-semibold text-[#e6e8ec]">{config.maxBrilho}%</span>
        </div>
        <input
          type="range"
          min={15}
          max={85}
          value={config.maxBrilho}
          onChange={(e) => update("maxBrilho", Number(e.target.value))}
          className="soft-slider w-full"
        />
      </div>

      {/* Rampa Matutina e Vespertina */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="soft-inset rounded-2xl p-3.5 space-y-3">
          <p className="text-xs font-medium text-[#e08e55]">Nascer do Sol</p>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#8b929e]">Início</span>
            <input
              type="time"
              value={minutesToHHMM(config.minInicioManha)}
              onChange={(e) => update("minInicioManha", hhmmToMinutes(e.target.value))}
              className="bg-[#232730] text-[#e6e8ec] font-mono text-xs px-2.5 py-1 rounded-lg outline-none"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#8b929e]">
              <span>Duração Fade</span>
              <span className="font-mono text-[#e6e8ec]">{config.duracaoManha} min</span>
            </div>
            <input
              type="range"
              min={15}
              max={150}
              step={15}
              value={config.duracaoManha}
              onChange={(e) => update("duracaoManha", Number(e.target.value))}
              className="soft-slider w-full"
            />
          </div>
        </div>

        <div className="soft-inset rounded-2xl p-3.5 space-y-3">
          <p className="text-xs font-medium text-[#d96b43]">Pôr do Sol</p>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#8b929e]">Início Fade</span>
            <input
              type="time"
              value={minutesToHHMM(config.minInicioTarde)}
              onChange={(e) => update("minInicioTarde", hhmmToMinutes(e.target.value))}
              className="bg-[#232730] text-[#e6e8ec] font-mono text-xs px-2.5 py-1 rounded-lg outline-none"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#8b929e]">
              <span>Duração Fade</span>
              <span className="font-mono text-[#e6e8ec]">{config.duracaoTarde} min</span>
            </div>
            <input
              type="range"
              min={15}
              max={150}
              step={15}
              value={config.duracaoTarde}
              onChange={(e) => update("duracaoTarde", Number(e.target.value))}
              className="soft-slider w-full"
            />
          </div>
        </div>
      </div>

      {/* Luz Lunar */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <p className="text-xs font-medium text-[#e6e8ec]">Luz Lunar até {minutesToHHMM(config.minFimNoturno)}</p>
          <p className="text-[11px] text-[#8b929e]">Intensidade residual: {config.brilhoNoturno}%</p>
        </div>
        <input
          type="range"
          min={0}
          max={15}
          value={config.brilhoNoturno}
          onChange={(e) => update("brilhoNoturno", Number(e.target.value))}
          className="soft-slider w-28"
        />
      </div>
    </section>
  );
}