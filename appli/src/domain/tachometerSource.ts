import type { Board } from './board';
import type { CarReply } from './carReply';

export type TachometerReading =
  | { kind: 'engine-silent' }
  | { kind: 'rpm'; rpm: number; litLamps: number };

// Octets échangés entre l'ESP32 et la voiture, pour comprendre une panne.
export interface ExchangeLog {
  wakeUp: string;
  latest: string;
}

export type TachometerFailure = 'unsupported' | 'no-device' | 'unreachable' | 'link-lost';

export class TachometerError extends Error {
  readonly failure: TachometerFailure;

  constructor(failure: TachometerFailure, options?: ErrorOptions) {
    super(failure, options);
    this.name = 'TachometerError';
    this.failure = failure;
  }
}

export interface TachometerListener {
  onReading(reading: TachometerReading): void;
  /** Une réponse de la voiture, quelle que soit la mesure. Un ancien programme n'en envoie pas. */
  onReply(reply: CarReply): void;
  onFailure(failure: TachometerFailure): void;
}

// D'où viennent les valeurs ? L'affichage n'a pas à le savoir.
export interface TachometerSource {
  /** @throws {TachometerError} si la connexion n'aboutit pas */
  start(listener: TachometerListener): Promise<void>;
  stop(): void;
  readExchangeLog(): Promise<ExchangeLog>;
  /** null quand il n'y a pas de carte derrière, comme dans la démo */
  readonly board: Board | null;
}
