import type { CarReply } from '../domain/carReply';
import type { TripStore } from '../domain/trip';

// Un plein d'essence ou une pause : le trajet suivant est un autre trajet.
const MAX_SILENCE_MS = 120_000;

// Enregistre tout ce que dit la voiture, tel quel. C'est ce qui permettra d'apprendre
// son rupteur et ses rapports, puis de corriger un calcul faux sans refaire la route.
export class TripRecorder {
  private trip: { id: Promise<number>; startedAtMs: number; lastAtMs: number } | null = null;
  private pendingLines: string[] = [];

  constructor(
    private readonly store: TripStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  record({ atMs, raw, facts }: CarReply): void {
    if (this.trip && atMs - this.trip.lastAtMs > MAX_SILENCE_MS) this.finish();
    if (!this.trip) {
      const isEngineRunning = facts.some((fact) => fact.kind === 'rpm' && fact.rpm > 0);
      if (!isEngineRunning) return;
      this.begin(atMs);
    }
    if (!this.trip) return;
    this.trip.lastAtMs = atMs;
    this.pendingLines.push(`${Math.round(atMs - this.trip.startedAtMs)};${raw}`);
  }

  /** À appeler toutes les quelques secondes, et quand l'appli passe en arrière-plan. */
  async save(): Promise<void> {
    if (!this.trip || this.pendingLines.length === 0) return;
    const { id, startedAtMs, lastAtMs } = this.trip;
    const lines = this.pendingLines;
    this.pendingLines = [];
    await this.store.append(await id, lines, Math.round(lastAtMs - startedAtMs));
  }

  async currentTripId(): Promise<number | null> {
    return this.trip ? this.trip.id : null;
  }

  finish(): void {
    void this.save().catch(() => undefined);
    this.trip = null;
    this.pendingLines = [];
  }

  private begin(atMs: number): void {
    const startedAt = this.now();
    this.trip = { id: this.store.create(startedAt), startedAtMs: atMs, lastAtMs: atMs };
    this.trip.id.catch(() => undefined); // mémoire pleine ou interdite : save() le dira
    this.pendingLines = ['# twingo-tacho trajet 1', `# ${startedAt.toISOString()}`, '# ms;réponse du calculateur'];
  }
}
