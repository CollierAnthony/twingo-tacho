import type { Tachometer } from '../application/useTachometer';
import type { Engine } from '../domain/engine';
import type { ShiftProfile } from '../domain/shiftSettings';
import type { TachometerFailure } from '../domain/tachometerSource';

const FAILURE_MESSAGES: Record<TachometerFailure, string> = {
  unsupported: 'Le Bluetooth n’est pas accessible ici. Ouvre la page dans Chrome sur Android, en HTTPS.',
  'no-device':
    'Aucun appareil choisi. Si la liste était vide : démarre le moteur ou appuie sur BOOT, car l’ESP32 dort peut-être. Le Bluetooth du téléphone est-il allumé ?',
  unreachable: 'L’ESP32 est visible, mais la connexion échoue. Débranche-le, rebranche-le, puis réessaie.',
  'link-lost': 'Liaison perdue avec l’ESP32.',
};

export function statusMessage(tachometer: Tachometer, engine: Engine, shiftProfile?: ShiftProfile): string {
  switch (tachometer.status) {
    case 'idle':
      return engine.name;
    case 'connecting':
      return 'Connexion…';
    case 'link-silent':
      return 'Liaison coupée, je me reconnecte…';
    case 'failed':
      return FAILURE_MESSAGES[tachometer.failure];
    case 'running':
      if (tachometer.reading.kind === 'engine-silent') {
        return 'Connecté à l’ESP32. J’attends le moteur : mets le contact.';
      }
      // L'ESP32 retient ce réglage : sans rappel, on prendrait la route avec.
      return shiftProfile === 'standstill-test' ? 'Connecté. Voyants réglés pour un test à l’arrêt.' : 'Connecté';
  }
}
