// À quels régimes les voyants s'allument. Le détail des seuils est dans l'ESP32.
export type ShiftProfile = 'road' | 'standstill-test';

export interface ShiftSettings {
  profile: ShiftProfile;
  /** Le régime où passer la vitesse. null si le programme en place ne sait pas encore le régler */
  shiftRpm: number | null;
}

// Les mêmes limites sont dans shift_settings.h : l'ESP32 refuse le reste.
const MIN_SHIFT_RPM = 3000;
const MAX_SHIFT_RPM = 9000;
const SHIFT_RPM_STEP = 100;

export const SHIFT_RPM_CHOICES: readonly number[] = Array.from(
  { length: (MAX_SHIFT_RPM - MIN_SHIFT_RPM) / SHIFT_RPM_STEP + 1 },
  (_, index) => MIN_SHIFT_RPM + index * SHIFT_RPM_STEP,
);

// Le réglage est gardé par l'ESP32, pas par le téléphone : les LED le suivent aussi.
export interface ShiftSettingsStore {
  /** null si le programme en place n'a aucun réglage */
  read(): Promise<ShiftSettings | null>;
  chooseProfile(profile: ShiftProfile): Promise<void>;
  chooseShiftRpm(rpm: number): Promise<void>;
}
