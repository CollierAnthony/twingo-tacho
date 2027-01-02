import type { CarProfile } from '../../domain/carProfile';
import type { CarFact } from '../../domain/carReply';
import type { MeasureName } from '../../domain/measure';
import { lampThresholds } from '../../domain/shiftSettings';
import type { ExchangeLog, TachometerListener, TachometerSource } from '../../domain/tachometerSource';

const READING_INTERVAL_MS = 125; // la cadence attendue de la voiture : 8 lectures par seconde

interface Waypoint {
  atMs: number;
  rpm: number;
  /** Le rapport engagé jusqu'au point suivant, 0 au point mort */
  gear: number;
  load: number;
}

// Ralenti, trois rapports tirés à fond, une allure stable en quatrième, puis retour au ralenti.
const DRIVE: readonly Waypoint[] = [
  { atMs: 0, rpm: 850, gear: 0, load: 24 },
  { atMs: 1500, rpm: 850, gear: 1, load: 92 },
  { atMs: 5000, rpm: 5200, gear: 0, load: 20 },
  { atMs: 5500, rpm: 2880, gear: 2, load: 92 },
  { atMs: 10500, rpm: 5200, gear: 0, load: 20 },
  { atMs: 11000, rpm: 3690, gear: 3, load: 88 },
  { atMs: 15000, rpm: 5200, gear: 0, load: 20 },
  { atMs: 15500, rpm: 2950, gear: 4, load: 34 },
  { atMs: 24000, rpm: 2920, gear: 0, load: 16 },
  { atMs: 27000, rpm: 850, gear: 0, load: 24 },
  { atMs: 29000, rpm: 850, gear: 0, load: 24 },
];
const DRIVE_DURATION_MS = 29000;

export class DemoTachometerSource implements TachometerSource {
  readonly board = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly profile: CarProfile) {}

  async start(listener: TachometerListener): Promise<void> {
    const thresholds = lampThresholds(
      { profile: 'road', shiftRpm: null, protectsColdEngine: null },
      this.profile.shiftRpm,
    );
    const startedAt = performance.now();
    this.timer = setInterval(() => {
      const atMs = performance.now();
      const moment = momentAt((atMs - startedAt) % DRIVE_DURATION_MS);
      const litLamps = thresholds.filter((threshold) => moment.rpm >= threshold).length;
      listener.onReply({ atMs, raw: '', facts: factsOf(moment, this.profile) });
      listener.onReading({ kind: 'rpm', rpm: moment.rpm, litLamps });
    }, READING_INTERVAL_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async readExchangeLog(): Promise<ExchangeLog> {
    return { wakeUp: '', latest: '' };
  }
}

function momentAt(elapsedMs: number): Waypoint {
  const nextIndex = DRIVE.findIndex(({ atMs }) => atMs > elapsedMs);
  const from = DRIVE[nextIndex - 1];
  const to = DRIVE[nextIndex];
  if (!from || !to) return { atMs: elapsedMs, rpm: 0, gear: 0, load: 0 };
  const progress = (elapsedMs - from.atMs) / (to.atMs - from.atMs);
  return { ...from, atMs: elapsedMs, rpm: Math.round(from.rpm + progress * (to.rpm - from.rpm)) };
}

function factsOf({ rpm, gear, load }: Waypoint, { kmhPer1000Rpm }: CarProfile): CarFact[] {
  const ratio = kmhPer1000Rpm[gear - 1];
  const measures: Partial<Record<MeasureName, number>> = {
    ...(ratio !== undefined && { speed: Math.round((rpm / 1000) * ratio) }),
    ...(rpm < 1000 && { speed: 0 }),
    engineLoad: load,
    throttle: 8 + load * 0.8,
    coolantTemperature: 89,
    intakeAirTemperature: 21,
    intakePressure: Math.round(22 + load * 0.76),
    ignitionAdvance: 8 + rpm / 250,
    oxygenSensor: 0.45 + 0.35 * Math.sin(rpm / 40),
    immediateFuelCorrection: 1.6,
    learnedFuelCorrection: -2.3,
    voltage: 14.2,
  };
  return [
    { kind: 'rpm', rpm },
    ...Object.entries(measures).map(([name, value]): CarFact => ({ kind: 'measure', name: name as MeasureName, value })),
    { kind: 'fault-summary', faultCount: 1, isWarningLampOn: false },
    { kind: 'faults', codes: ['P0130'] },
    { kind: 'at-fault', conditions: { rpm: 2280, speed: 80, coolantTemperature: 91, engineLoad: 34 } },
  ];
}
