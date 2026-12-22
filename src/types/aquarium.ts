export interface PhotoperiodConfig {
    autoLuz: boolean;
    nuvensAuto: boolean;
    maxBrilho: number;
    corPlato: string; // #RRGGBBAA — cor do pleno sol; AA é o canal W (branco), não transparência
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
    demo?: boolean;     // demo rápida do ciclo circadiano ativa no ESP
    sensorOk?: boolean; // false = DS18B20 em falha (aquecedor/chiller bloqueados no ESP)
  }
  
  export interface TelemetryHistoryPoint {
    ts: number;          // epoch em ms
    minuteOfDay: number; // 0 a 1439
    temp: number;        // °C lido pelo DS18B20
    aquecedor: boolean;
    chiller: boolean;
    co2: boolean;
    luzBrilho: number;   // 0 a 100%
  }