import type { Tachometer } from '../application/useTachometer';
import type { TachometerFailure } from '../domain/tachometerSource';

const FAILURE_MESSAGES: Record<TachometerFailure, string> = {
  unsupported: 'Le Bluetooth n’est pas accessible ici. Ouvre la page dans Chrome sur Android, en HTTPS.',
  'no-device':
    'Aucun appareil choisi. Si la liste était vide : l’ESP32 est-il alimenté, et le Bluetooth du téléphone allumé ?',
  unreachable: 'L’ESP32 est visible, mais la connexion échoue. Débranche-le, rebranche-le, puis réessaie.',
  'link-lost': 'Liaison perdue avec l’ESP32.',
};

export function statusMessage(tachometer: Tachometer): string {
  switch (tachometer.status) {
    case 'idle':
      return 'Pas connectée';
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
      return tachometer.reading.rpm > 0 ? 'Connectée, moteur tournant' : 'Connectée, moteur arrêté';
  }
}
