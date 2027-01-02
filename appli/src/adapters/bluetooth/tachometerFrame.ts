import type { TachometerReading } from '../../domain/tachometerSource';

export interface TachometerFrame {
  reading: TachometerReading;
  /** null si la voiture n'a rien répondu depuis le message précédent, ou si le programme est ancien */
  reply: { clockMs: number; bytes: Uint8Array } | null;
}

const REPLY_START = 6;

// Message écrit par l'ESP32 (tachometer_frame.h) :
//   0        1 si le régime est connu, 0 si le moteur ne répond pas
//   1 et 2   régime en tr/min, octet de poids faible d'abord
//   3        nombre de voyants allumés
// puis, seulement si la voiture vient de répondre :
//   4 et 5   l'heure de la réponse en millisecondes, qui repart de zéro toutes les 65 s
//   6 et +   la réponse, telle que la voiture l'a donnée
export function decodeTachometerFrame(frame: DataView): TachometerFrame {
  const isEngineHeard = frame.getUint8(0) === 1;
  return {
    reading: isEngineHeard
      ? { kind: 'rpm', rpm: frame.getUint16(1, true), litLamps: frame.getUint8(3) }
      : { kind: 'engine-silent' },
    reply:
      frame.byteLength > REPLY_START
        ? {
            clockMs: frame.getUint16(4, true),
            bytes: new Uint8Array(frame.buffer, frame.byteOffset + REPLY_START).slice(),
          }
        : null,
  };
}
