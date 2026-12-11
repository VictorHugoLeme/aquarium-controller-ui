"use client";

export const RGBW_PRESETS = [
  { label: "Neutro", hex: "#e2e8f080" },
  { label: "Quente", hex: "#f0c89040" },
  { label: "Frio", hex: "#c8d8f060" },
  { label: "Rosa", hex: "#f0c0d840" },
] as const;

export function normalizarCorRGBW(cor: unknown, fallback = "#e2e8f080"): string {
  if (typeof cor !== "string") return fallback;
  if (/^#[0-9a-fA-F]{8}$/.test(cor)) return cor.toLowerCase();
  if (/^#[0-9a-fA-F]{6}$/.test(cor)) return `${cor.toLowerCase()}00`;
  return fallback;
}

export function byteHex(valor: number): string {
  return Math.max(0, Math.min(255, Math.round(valor)))
    .toString(16)
    .padStart(2, "0");
}

interface RgbwColorPickerProps {
  label: string;
  value: string; // #RRGGBBAA
  onChange: (nextHex8: string) => void;
  onCommit?: (finalHex8: string) => void;
}

export function RgbwColorPicker({
  label,
  value,
  onChange,
  onCommit,
}: RgbwColorPickerProps) {
  const corNormalizada = normalizarCorRGBW(value);
  const corRGB = corNormalizada.slice(0, 7);
  const brilhoBranco = Number.parseInt(corNormalizada.slice(7, 9), 16);

  const atualizarRGB = (novoRGB: string) => {
    const next = `${novoRGB.toLowerCase()}${byteHex(brilhoBranco)}`;
    onChange(next);
    onCommit?.(next);
  };

  const atualizarW = (novoW: number) => {
    const next = `${corRGB}${byteHex(novoW)}`;
    onChange(next);
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#8b929e]">{label}</span>
        <span className="font-mono text-[#e6e8ec] uppercase">{corNormalizada}</span>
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
            aria-label={`Escolher canais RGB — ${label}`}
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {RGBW_PRESETS.map((preset) => (
            <button
              key={preset.hex}
              type="button"
              title={`${preset.label} — ${preset.hex}`}
              onClick={() => {
                onChange(preset.hex);
                onCommit?.(preset.hex);
              }}
              className={`w-7 h-7 rounded-lg border transition-transform ${
                corNormalizada === preset.hex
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
          onMouseUp={() => onCommit?.(corNormalizada)}
          onTouchEnd={() => onCommit?.(corNormalizada)}
          className="soft-slider w-full"
          aria-label="Intensidade do canal branco W"
        />
      </div>
    </div>
  );
}