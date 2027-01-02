const CLOCK_PERIOD_MS = 0x10000;
// Au-delà, l'horloge a pu faire un tour sans qu'on le voie.
const MAX_GAP_MS = CLOCK_PERIOD_MS / 2;

// L'ESP32 date ses réponses sur deux octets, et son horloge repart de zéro quand il
// redémarre. On déroule ces heures sur celle du téléphone, sans jamais revenir en arrière.
export class Esp32Clock {
  private latest: { clockMs: number; atMs: number; heardAtMs: number } | null = null;

  /** À appeler à chaque connexion : l'ESP32 a pu redémarrer. */
  restart(): void {
    this.latest = null;
  }

  /** @param heardAtMs l'heure du téléphone, quand le message est arrivé */
  toTimeline(clockMs: number, heardAtMs: number): number {
    const { latest } = this;
    const isContinued = latest !== null && heardAtMs - latest.heardAtMs < MAX_GAP_MS;
    const atMs = isContinued ? latest.atMs + ((clockMs - latest.clockMs + CLOCK_PERIOD_MS) % CLOCK_PERIOD_MS) : heardAtMs;
    this.latest = { clockMs, atMs, heardAtMs };
    return atMs;
  }
}
