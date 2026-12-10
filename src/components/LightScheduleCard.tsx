import { PhotoperiodConfig } from "@/types/aquarium";
import { evaluateSolarState, hhmmToMinutes, minutesToHHMM } from "@/lib/solarMath";

interface LightScheduleCardProps {
  config: PhotoperiodConfig;
  onChange: (next: PhotoperiodConfig) => void;
}

// Formato: #RRGGBBAA. O byte AA representa o canal W do SK6812.
const COR_PLATO_PRESETS = [
  { label: "Neutro", hex: "#e2e8f080" },
  { label: "Quente", hex: "#f0c89040" },
  { label: "Frio", hex: "#c8d8f060" },
  { label: "Rosa", hex: "#f0c0d840" },
] as const;

function normalizarCorRGBW(cor: unknown): string {
  if (typeof cor !== "string") return "#e2e8f000";
  if (/^#[0-9a-fA-F]{8}$/.test(cor)) return cor;
  if (/^#[0-9a-fA-F]{6}$/.test(cor)) return `${cor}00`;
  return "#e2e8f000";
}

function byteHex(valor: number): string {
  return Math.max(0, Math.min(255, Math.round(valor)))
    .toString(16)
    .padStart(2, "0");
}

export function LightScheduleCard({ config, onChange }: LightScheduleCardProps) {
  const minInicioPlato = Number.isFinite(config.minInicioPlato) ? config.minInicioPlato : 540;
  const minFimPlato = Number.isFinite(config.minFimPlato) ? config.minFimPlato : 1020;
  const duracaoFadeIn = Number.isFinite(config.duracaoFadeIn) ? config.duracaoFadeIn : 60;
  const duracaoFadeOut = Number.isFinite(config.duracaoFadeOut) ? config.duracaoFadeOut : 90;
  const maxBrilho = Number.isFinite(config.maxBrilho) ? config.maxBrilho : 70;

  const corPlato = normalizarCorRGBW(config.corPlato);
  const corRGB = corPlato.slice(0, 7);
  const brilhoBranco = Number.parseInt(corPlato.slice(7, 9), 16);

  const brilhoNoturno = Number.isFinite(config.brilhoNoturno) ? config.brilhoNoturno : 5;
  const minFimNoturno = Number.isFinite(config.minFimNoturno) ? config.minFimNoturno : 1260;

  const safeConfig: PhotoperiodConfig = {
    ...config,
    minInicioPlato,
    minFimPlato,
    duracaoFadeIn,
    duracaoFadeOut,
    maxBrilho,
    corPlato,
    brilhoNoturno,
    minFimNoturno,
  };

  const update = <K extends keyof PhotoperiodConfig>(key: K, val: PhotoperiodConfig[K]) => {
    onChange({ ...safeConfig, [key]: val });
  };

  const atualizarRGB = (novoRGB: string) => {
    update("corPlato", `${novoRGB}${byteHex(brilhoBranco)}` as PhotoperiodConfig["corPlato"]);
  };

  const atualizarW = (novoW: number) => {
    update("corPlato", `${corRGB}${byteHex(novoW)}` as PhotoperiodConfig["corPlato"]);
  };

  const solar = evaluateSolarState(720, safeConfig);
  const platoMinutes = Math.max(0, minFimPlato - minInicioPlato);
  const platoHours = (platoMinutes / 60).toFixed(1).replace(".0", "");

  return (
    <section className="soft-card rounded-3xl p-5 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#e6e8ec]">Iluminação SK6812</h2>
          <p className="text-xs text-[#8b929e]">
            Platô de <span className="font-mono text-[#e6e8ec]">{platoHours}h</span> • Ciclo total{" "}
            <span className="font-mono text-[#e6e8ec]">
              {minutesToHHMM(solar.sunriseStartMin)}–{minutesToHHMM(solar.sunsetEndMin)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => update("autoLuz", !safeConfig.autoLuz)}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium ${
            safeConfig.autoLuz ? "soft-btn-active text-[#e6e8ec]" : "soft-btn text-[#8b929e]"
          }`}
        >
          {safeConfig.autoLuz ? "Automático" : "Manual"}
        </button>
      </div>

      {/* 1. Período de Platô (Pleno Sol) */}
      <div className="soft-inset rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-[#e6e8ec]">Período de Platô (Pleno Sol)</p>
          <span className="font-mono text-xs text-[#8b929e]">{platoHours}h de pico</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center justify-between bg-[#1b1e24] rounded-xl px-3 py-2">
            <span className="text-xs text-[#8b929e]">Início</span>
            <input
              type="time"
              value={minutesToHHMM(minInicioPlato)}
              onChange={(e) => {
                if (!e.target.value) return;
                const val = hhmmToMinutes(e.target.value);
                update("minInicioPlato", Math.min(val, minFimPlato - 30));
              }}
              className="bg-transparent text-[#e6e8ec] font-mono text-xs outline-none"
            />
          </div>

          <div className="flex items-center justify-between bg-[#1b1e24] rounded-xl px-3 py-2">
            <span className="text-xs text-[#8b929e]">Fim</span>
            <input
              type="time"
              value={minutesToHHMM(minFimPlato)}
              onChange={(e) => {
                if (!e.target.value) return;
                const val = hhmmToMinutes(e.target.value);
                update("minFimPlato", Math.max(val, minInicioPlato + 30));
              }}
              className="bg-transparent text-[#e6e8ec] font-mono text-xs outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#8b929e]">Intensidade do Platô</span>
            <span className="font-mono font-semibold text-[#e6e8ec]">{maxBrilho}%</span>
          </div>
          <input
            type="range"
            min={15}
            max={100}
            value={maxBrilho}
            onChange={(e) => update("maxBrilho", Number(e.target.value))}
            className="soft-slider w-full"
          />
        </div>

        {/* RGB + canal W independente */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#8b929e]">Cor do Platô (RGBW)</span>
            <span className="font-mono text-[#e6e8ec] uppercase">{corPlato}</span>
          </div>

          <div className="flex items-center gap-2">
            <label className="relative shrink-0 cursor-pointer">
              <span
                className="block w-9 h-9 rounded-xl border border-[#2a2e36] shadow-inner"
                style={{ backgroundColor: corRGB }}
              />
              <input
                type="color"
                value={corRGB}
                onChange={(e) => atualizarRGB(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer"
                aria-label="Escolher canais RGB da cor do platô"
              />
            </label>

            <div className="flex flex-wrap gap-1.5">
              {COR_PLATO_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  title={`${preset.label} — ${preset.hex}`}
                  onClick={() => update("corPlato", preset.hex as PhotoperiodConfig["corPlato"])}
                  className={`w-7 h-7 rounded-lg border transition-transform ${
                    corPlato.toLowerCase() === preset.hex
                      ? "border-[#e6e8ec] scale-110"
                      : "border-[#2a2e36] hover:border-[#5a606b]"
                  }`}
                  style={{ backgroundColor: preset.hex.slice(0, 7) }}
                  aria-label={`Preset ${preset.label}`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-[#8b929e]">Canal branco dedicado (W)</span>
              <span className="font-mono font-semibold text-[#e6e8ec]">
                {brilhoBranco}/255 · {Math.round((brilhoBranco / 255) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              step={1}
              value={brilhoBranco}
              onChange={(e) => atualizarW(Number(e.target.value))}
              className="soft-slider w-full"
              aria-label="Intensidade do canal branco W"
            />
            <p className="text-[10px] text-[#737b88]">
              W controla o LED branco do SK6812; não é transparência.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Duração de Fade In e Fade Out */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="soft-inset rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#e08e55]">Fade In (Amanhecer)</p>
            <span className="font-mono text-[11px] text-[#8b929e]">
              {minutesToHHMM(solar.sunriseStartMin)} → {minutesToHHMM(minInicioPlato)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-[#8b929e]">
            <span>Duração</span>
            <span className="font-mono text-[#e6e8ec]">{duracaoFadeIn} min</span>
          </div>
          <input
            type="range"
            min={0}
            max={180}
            step={15}
            value={duracaoFadeIn}
            onChange={(e) => update("duracaoFadeIn", Number(e.target.value))}
            className="soft-slider w-full"
          />
        </div>

        <div className="soft-inset rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#d96b43]">Fade Out (Anoitecer)</p>
            <span className="font-mono text-[11px] text-[#8b929e]">
              {minutesToHHMM(minFimPlato)} → {minutesToHHMM(solar.sunsetEndMin)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-[#8b929e]">
            <span>Duração</span>
            <span className="font-mono text-[#e6e8ec]">{duracaoFadeOut} min</span>
          </div>
          <input
            type="range"
            min={0}
            max={180}
            step={15}
            value={duracaoFadeOut}
            onChange={(e) => update("duracaoFadeOut", Number(e.target.value))}
            className="soft-slider w-full"
          />
        </div>
      </div>

      {/* 3. Luz Lunar */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <p className="text-xs font-medium text-[#e6e8ec]">
            Luz Lunar até {minutesToHHMM(minFimNoturno)}
          </p>
          <p className="text-[11px] text-[#8b929e]">Intensidade residual: {brilhoNoturno}%</p>
        </div>
        <input
          type="range"
          min={0}
          max={15}
          value={brilhoNoturno}
          onChange={(e) => update("brilhoNoturno", Number(e.target.value))}
          className="soft-slider w-28"
        />
      </div>
    </section>
  );
}
