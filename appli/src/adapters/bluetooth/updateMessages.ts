import type { InstallFailure } from '../../domain/programInstaller';

// Messages de mise à jour, décrits dans update_messages.h et firmware_update.h
// côté ESP32 : les deux changent ensemble.

const REQUEST = 1;
const CANCEL = 2;

export function encodeUpdateRequest(sizeInBytes: number): Uint8Array<ArrayBuffer> {
  const message = new Uint8Array(5);
  message[0] = REQUEST;
  new DataView(message.buffer).setUint32(1, sizeInBytes, true);
  return message;
}

export function encodeUpdateCancel(): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(CANCEL);
}

export type UpdateStatus =
  | { phase: 'idle' | 'waiting-for-button' | 'receiving' | 'installed' }
  | { phase: 'failed'; failure: InstallFailure };

const PHASES = ['idle', 'waiting-for-button', 'receiving', 'installed'] as const;

const FAILURES: Record<number, InstallFailure> = {
  1: 'button-not-pressed',
  2: 'too-large',
  3: 'interrupted',
  4: 'write-failed',
  5: 'invalid-program',
};

export function decodeUpdateStatus(frame: DataView): UpdateStatus {
  const phase = PHASES[frame.getUint8(0)];
  if (phase) return { phase };
  return { phase: 'failed', failure: FAILURES[frame.getUint8(1)] ?? 'write-failed' };
}
