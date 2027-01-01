import type { Program } from '../../domain/program';
import type { InstallFailure } from '../../domain/programInstaller';
import type { ShiftProfile } from '../../domain/shiftSettings';

// Messages d'entretien, décrits dans maintenance_messages.h côté ESP32 (et les numéros
// dans firmware_update.h et shift_profile.h) : les deux côtés changent ensemble.

const REQUEST_UPDATE = 1;
const CANCEL_UPDATE = 2;
const CHOOSE_SHIFT_PROFILE = 3;

const SHIFT_PROFILES: readonly ShiftProfile[] = ['road', 'standstill-test'];

export function encodeUpdateRequest(sizeInBytes: number): Uint8Array<ArrayBuffer> {
  const message = new Uint8Array(5);
  message[0] = REQUEST_UPDATE;
  new DataView(message.buffer).setUint32(1, sizeInBytes, true);
  return message;
}

export function encodeUpdateCancel(): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(CANCEL_UPDATE);
}

export function encodeShiftProfileChoice(profile: ShiftProfile): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(CHOOSE_SHIFT_PROFILE, SHIFT_PROFILES.indexOf(profile));
}

export interface DeviceDescription {
  program: Program;
  /** null avant les voyants réglables : la ligne manque */
  shiftProfile: ShiftProfile | null;
}

// Une information par ligne.
export function decodeDeviceDescription(text: string): DeviceDescription {
  const [name = '', version = '', profile = ''] = text.split('\n');
  return {
    program: { name, version },
    shiftProfile: profile === '' ? null : (SHIFT_PROFILES[Number(profile)] ?? null),
  };
}

export type UpdateStatus =
  | { phase: 'idle' | 'waiting-for-button' | 'receiving' | 'installed' }
  | { phase: 'failed'; failure: InstallFailure };

const PHASES = ['idle', 'waiting-for-button', 'receiving', 'installed'] as const;

const FAILURES: Record<number, InstallFailure> = {
  1: 'button-not-pressed',
  2: 'too-large',
  3: 'stalled',
  4: 'write-failed',
  5: 'invalid-program',
};

export function decodeUpdateStatus(frame: DataView): UpdateStatus {
  const phase = PHASES[frame.getUint8(0)];
  if (phase) return { phase };
  return { phase: 'failed', failure: FAILURES[frame.getUint8(1)] ?? 'write-failed' };
}
