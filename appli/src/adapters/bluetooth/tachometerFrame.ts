import type { TachometerReading } from '../../domain/tachometerSource';

// Message de 4 octets écrit par l'ESP32 (tachometer_frame.h) :
//   0      1 si le régime est connu, 0 si le moteur ne répond pas
//   1 et 2 régime en tr/min, octet de poids faible d'abord
//   3      nombre de voyants allumés
export function decodeTachometerFrame(frame: DataView): TachometerReading {
  const isEngineHeard = frame.getUint8(0) === 1;
  if (!isEngineHeard) return { kind: 'engine-silent' };
  return { kind: 'rpm', rpm: frame.getUint16(1, true), litLamps: frame.getUint8(3) };
}
