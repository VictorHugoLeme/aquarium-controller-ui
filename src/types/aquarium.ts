export interface PhotoperiodConfig {
    autoLuz: boolean;
    maxBrilho: number;        // 10 a 85% (proteção da fonte 5V 10A)
    minInicioManha: number;   // Minutos desde 00:00 (ex: 450 = 07:30)
    duracaoManha: number;     // Duração do fade matutino em minutos
    minInicioTarde: number;   // Minutos desde 00:00 (ex: 990 = 16:30)
    duracaoTarde: number;     // Duração do fade vespertino em minutos
    minFimNoturno: number;    // Minutos desde 00:00 (ex: 1260 = 21:00)
    brilhoNoturno: number;    // 0 a 15%
    co2Auto: boolean;
    co2AntecipacaoMin: number; // Minutos antes do platô para ligar CO2
    co2DesligarAntesMin: number; // Minutos antes do pôr do sol para desligar CO2
    tempAlvo: number;         // °C (ex: 25.5)
    histerese: number;        // °C (ex: 0.4)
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
    extra: boolean;
  }