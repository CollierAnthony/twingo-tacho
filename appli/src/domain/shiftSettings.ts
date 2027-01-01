// À quels régimes les voyants s'allument. Les seuils eux-mêmes sont dans l'ESP32.
export type ShiftProfile = 'road' | 'standstill-test';

// Le réglage est gardé par l'ESP32, pas par le téléphone : les LED le suivent aussi.
export interface ShiftSettings {
  /** null si le programme en place ne sait pas encore en changer */
  readProfile(): Promise<ShiftProfile | null>;
  chooseProfile(profile: ShiftProfile): Promise<void>;
}
