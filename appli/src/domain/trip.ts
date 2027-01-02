export interface Trip {
  id: number;
  startedAt: Date;
  durationMs: number;
}

// Les trajets restent dans le téléphone. Rien ne part ailleurs sans un geste.
export interface TripStore {
  create(startedAt: Date): Promise<number>;
  append(id: number, lines: readonly string[], durationMs: number): Promise<void>;
  /** Du plus récent au plus ancien */
  list(): Promise<Trip[]>;
  /** Tout le contenu, prêt à être envoyé */
  read(id: number): Promise<string>;
  remove(id: number): Promise<void>;
}
