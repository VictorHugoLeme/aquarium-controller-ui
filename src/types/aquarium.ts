export interface PhotoperiodConfig {
    autoLuz: boolean;
    nuvensAuto: boolean;
    maxBrilho: number;
    corPlato: string; // hex #RRGGBB — cor do pleno sol
    minInicioPlato: number;
    minFimPlato: number;
    duracaoFadeIn: number;
    duracaoFadeOut: number;
    minFimNoturno: number;
    brilhoNoturno: number;
    co2Auto: boolean;
    co2AntecipacaoMin: number;
    co2DesligarAntesMin: number;
    tempAlvo: number;
    histerese: number;
  }
  
  export interface AquariumTelemetry {
    temp: number;
    brilho: number;
    autoLuz: boolean;
    luzLigada: boolean;
    filtro: boolean;
    co2: boolean;
    aquecedor: boolean;
    chiller: boolean;
    cena: number;
    chaves: number[],
  }
  
  export interface TelemetryHistoryPoint {
    minuteOfDay: number; // 0 a 1439
    temp: number;        // °C lido pelo DS18B20
    aquecedor: boolean;
    chiller: boolean;
    co2: boolean;
    luzBrilho: number;   // 0 a 100%
  }