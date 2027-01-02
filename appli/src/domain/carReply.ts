import type { MeasureName, Measures } from './measure';

export type CarFact =
  | { kind: 'rpm'; rpm: number }
  | { kind: 'measure'; name: MeasureName; value: number }
  | { kind: 'fault-summary'; faultCount: number; isWarningLampOn: boolean }
  | { kind: 'faults'; codes: readonly string[] }
  | { kind: 'at-fault'; conditions: FaultConditions };

// Ce que le calculateur a figé au moment du premier défaut.
export interface FaultConditions extends Measures {
  rpm?: number;
}

export interface CarReply {
  /** Heure de la réponse, en millisecondes depuis un départ quelconque */
  atMs: number;
  /** La réponse telle que la voiture l'a donnée, à enregistrer : un décodage faux se corrige après coup */
  raw: string;
  /** Vide si l'appli ne sait pas la traduire */
  facts: readonly CarFact[];
}
