import type { ExchangeLog, TachometerListener, TachometerSource } from '../../domain/tachometerSource';

const READING_INTERVAL_MS = 125; // la cadence attendue de la voiture : 8 lectures par seconde
const LAMP_THRESHOLDS = [4000, 4400, 4700, 5000, 5250, 5500];

// Ralenti, trois rapports, puis retour au ralenti.
const DRIVE: readonly (readonly [atMs: number, rpm: number])[] = [
  [0, 850],
  [1500, 850],
  [5000, 5700],
  [5500, 3200],
  [10500, 5700],
  [11000, 3900],
  [17500, 5700],
  [21000, 850],
];
const DRIVE_DURATION_MS = 21000;

export class DemoTachometerSource implements TachometerSource {
  readonly programInstaller = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  async start(listener: TachometerListener): Promise<void> {
    const startedAt = performance.now();
    this.timer = setInterval(() => {
      const rpm = rpmAt((performance.now() - startedAt) % DRIVE_DURATION_MS);
      const litLamps = LAMP_THRESHOLDS.filter((threshold) => rpm >= threshold).length;
      listener.onReading({ kind: 'rpm', rpm, litLamps });
    }, READING_INTERVAL_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async readExchangeLog(): Promise<ExchangeLog> {
    return { wakeUp: '', latest: '' };
  }
}

function rpmAt(elapsedMs: number): number {
  const nextIndex = DRIVE.findIndex(([atMs]) => atMs > elapsedMs);
  const from = DRIVE[nextIndex - 1];
  const to = DRIVE[nextIndex];
  if (!from || !to) return 0;
  const progress = (elapsedMs - from[0]) / (to[0] - from[0]);
  return Math.round(from[1] + progress * (to[1] - from[1]));
}
