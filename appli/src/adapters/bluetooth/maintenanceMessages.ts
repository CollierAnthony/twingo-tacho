import type { Program } from '../../domain/program';
import type { InstallFailure } from '../../domain/programInstaller';
import type { ShiftProfile, ShiftSettings } from '../../domain/shiftSettings';

// Messages d'entretien, décrits dans maintenance_messages.h côté ESP32 (et les numéros
// dans firmware_update.h et shift_settings.h) : les deux côtés changent ensemble.

const REQUEST_UPDATE = 1;
const CANCEL_UPDATE = 2;
const CHOOSE_SHIFT_PROFILE = 3;
const CHOOSE_SHIFT_RPM = 4;
const CHOOSE_COLD_PROTECTION = 5;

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

export function encodeShiftRpmChoice(rpm: number): Uint8Array<ArrayBuffer> {
  const message = new Uint8Array(3);
  message[0] = CHOOSE_SHIFT_RPM;
  new DataView(message.buffer).setUint16(1, rpm, true);
  return message;
}

export function encodeColdProtectionChoice(isOn: boolean): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(CHOOSE_COLD_PROTECTION, isOn ? 1 : 0);
}

export interface DeviceDescription {
  program: Program;
  shiftSettings: ShiftSettings | null;
}

// Une information par ligne. Les dernières manquent dans les programmes plus anciens.
export function decodeDeviceDescription(text: string): DeviceDescription {
  const [name = '', version = '', profileNumber = '', shiftRpm = '', coldProtection = ''] = text.split('\n');
  const profile = profileNumber === '' ? undefined : SHIFT_PROFILES[Number(profileNumber)];
  return {
    program: { name, version },
    shiftSettings: profile
      ? {
          profile,
          shiftRpm: shiftRpm === '' ? null : Number(shiftRpm),
          protectsColdEngine: coldProtection === '' ? null : coldProtection === '1',
        }
      : null,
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
