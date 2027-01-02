import type { MeasureName } from '../domain/measure';

interface MeasureFormat {
  label: string;
  unit: string;
  decimals?: number;
  /** Une correction se lit avec son signe */
  isSigned?: boolean;
}

// Dans l'ordre où on veut les lire.
export const MEASURE_FORMATS: Record<MeasureName, MeasureFormat> = {
  speed: { label: 'Vitesse', unit: 'km/h' },
  engineLoad: { label: 'Charge moteur', unit: '%' },
  throttle: { label: 'Papillon', unit: '%' },
  coolantTemperature: { label: 'Eau', unit: '°C' },
  oilTemperature: { label: 'Huile', unit: '°C' },
  intakeAirTemperature: { label: 'Air à l’admission', unit: '°C' },
  intakePressure: { label: 'Pression d’admission', unit: 'kPa' },
  airFlow: { label: 'Débit d’air', unit: 'g/s', decimals: 1 },
  ignitionAdvance: { label: 'Avance à l’allumage', unit: 'degrés' },
  oxygenSensor: { label: 'Sonde à oxygène', unit: 'V', decimals: 2 },
  immediateFuelCorrection: { label: 'Correction immédiate', unit: '%', decimals: 1, isSigned: true },
  learnedFuelCorrection: { label: 'Correction apprise', unit: '%', decimals: 1, isSigned: true },
  fuelLevel: { label: 'Essence', unit: '%' },
  voltage: { label: 'Batterie', unit: 'V', decimals: 1 },
};

export const MEASURE_NAMES = Object.keys(MEASURE_FORMATS) as MeasureName[];

export function formatNumber(value: number, decimals = 0, isSigned = false): string {
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
    signDisplay: isSigned ? 'exceptZero' : 'auto',
  })
    .format(value)
    .replace('-', '−');
}

export function formatMeasure(name: MeasureName, value: number): string {
  const { decimals, isSigned } = MEASURE_FORMATS[name];
  return formatNumber(value, decimals, isSigned);
}

/** Le dernier chiffre d'un régime danserait : on arrondit à la dizaine. */
export function formatRpm(rpm: number): string {
  return String(Math.round(rpm / 10) * 10);
}
