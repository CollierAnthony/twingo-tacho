// À quels régimes les voyants s'allument. C'est l'ESP32 qui les allume, avec les mêmes
// règles (shift_settings.h) : ici, elles servent à montrer ce qu'un réglage va donner.
export type ShiftProfile = 'road' | 'standstill-test';

export interface ShiftSettings {
  profile: ShiftProfile;
  /** Le régime où passer la vitesse. null si le programme en place ne sait pas encore le régler */
  shiftRpm: number | null;
  /** Passer plus tôt tant que le moteur est froid. null si le programme en place ne sait pas le faire */
  protectsColdEngine: boolean | null;
}

// L'ESP32 refuse le reste.
export const MIN_SHIFT_RPM = 3000;
export const MAX_SHIFT_RPM = 9000;
export const SHIFT_RPM_STEP = 100;

export const WARM_ENGINE_CELSIUS = 60;
export const COLD_SHIFT_RPM = 3500;

const LAMP_PERCENTS = [73, 80, 85, 91, 95, 100];
const STANDSTILL_TEST_THRESHOLDS: readonly number[] = [1200, 1600, 2000, 2400, 2800, 3200];

/** Le régime qui allume chaque voyant. Au dernier, il faut passer la vitesse. */
export function lampThresholds(settings: ShiftSettings, usualShiftRpm: number, isEngineCold = false): readonly number[] {
  if (settings.profile === 'standstill-test') return STANDSTILL_TEST_THRESHOLDS;
  const warmShiftRpm = settings.shiftRpm ?? usualShiftRpm;
  const mustShiftEarly = isEngineCold && settings.protectsColdEngine === true;
  const shiftRpm = mustShiftEarly ? Math.min(COLD_SHIFT_RPM, warmShiftRpm) : warmShiftRpm;
  return LAMP_PERCENTS.map((percent) => Math.trunc((shiftRpm * percent) / 100));
}

// Le réglage est gardé par l'ESP32, pas par le téléphone : les LED le suivent aussi.
export interface ShiftSettingsStore {
  /** null si le programme en place n'a aucun réglage */
  read(): Promise<ShiftSettings | null>;
  chooseProfile(profile: ShiftProfile): Promise<void>;
  chooseShiftRpm(rpm: number): Promise<void>;
  chooseColdProtection(isOn: boolean): Promise<void>;
}
