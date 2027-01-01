import type { Tachometer } from '../application/useTachometer';
import type { Engine } from '../domain/engine';
import type { Program } from '../domain/program';
import type { TachometerFailure } from '../domain/tachometerSource';

const FAILURE_MESSAGES: Record<TachometerFailure, string> = {
  unsupported: 'Le Bluetooth n’est pas accessible ici. Ouvre la page dans Chrome sur Android, en HTTPS.',
  'no-device':
    'Aucun appareil choisi. Si la liste était vide : l’ESP32 est-il alimenté, et le Bluetooth du téléphone allumé ?',
  unreachable: 'L’ESP32 est visible, mais la connexion échoue. Débranche-le, rebranche-le, puis réessaie.',
  'link-lost': 'Liaison perdue avec l’ESP32.',
};

export function statusMessage(tachometer: Tachometer, engine: Engine, program: Program | null | undefined): string {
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
      return tachometer.reading.kind === 'engine-silent'
        ? 'Connecté à l’ESP32. J’attends le moteur : mets le contact.'
        : ['Connecté', program?.name].filter(Boolean).join(', programme ');
  }
}
