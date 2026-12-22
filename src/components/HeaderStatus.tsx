import { AquariumTelemetry } from "@/types/aquarium";

interface Props {
  status: "online" | "connecting" | "local";
  /** Estado do ESP via Last Will (aquario/online); null = desconhecido */
  deviceOnline: boolean | null;
  telemetry: AquariumTelemetry;
}

export function HeaderStatus({ status, deviceOnline, telemetry }: Props) {
  const statusMap =
    status === "online" && deviceOnline === false
      ? { label: "Controlador Offline", dot: "#f87171" }
      : {
          online: { label: "Controlador Online", dot: "#4ade80" },
          connecting: { label: "Conectando...", dot: "#fbbf24" },
          local: { label: "Modo Bancada", dot: "#8b929e" },
        }[status];
  const sensorFalhou = telemetry.sensorOk === false;

  return (
    <header className="flex items-center justify-between py-2">
      <div>
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: statusMap.dot }}
          />
          <span className="text-xs font-medium tracking-wide text-[#8b929e] uppercase">
            {statusMap.label}
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#e6e8ec] mt-0.5">
          Aquário Plantado
        </h1>
      </div>

      <div className="soft-card rounded-2xl px-4 py-2.5 flex items-center gap-3">
        <div className="text-right">
          <p className="text-[11px] text-[#8b929e]">Água</p>
          {sensorFalhou ? (
            <p
              className="font-mono text-sm font-semibold text-[#f87171]"
              title="DS18B20 sem leitura: aquecedor e chiller desligados por segurança"
            >
              Sensor falhou
            </p>
          ) : (
            <p className="font-mono text-lg font-semibold text-[#e6e8ec]">
              {telemetry.temp.toFixed(1)}°C
            </p>
          )}
        </div>
        <span
          className="w-2.5 h-2.5 rounded-full"
          style={{
            backgroundColor: telemetry.chiller
              ? "#38bdf8"
              : telemetry.aquecedor
              ? "#fb923c"
              : "#2e333d",
          }}
          title={telemetry.chiller ? "Chiller Ativo" : telemetry.aquecedor ? "Aquecedor Ativo" : "Estável"}
        />
      </div>
    </header>
  );
}