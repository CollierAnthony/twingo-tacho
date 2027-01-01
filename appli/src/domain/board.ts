import type { ProgramInstaller } from './programInstaller';
import type { ShiftSettingsStore } from './shiftSettings';

// La carte connectée : ce qu'on peut y régler et y installer.
export interface Board {
  readonly programInstaller: ProgramInstaller;
  readonly shiftSettings: ShiftSettingsStore;
}
