import type { Program, PublishedProgram } from './program';

export type InstallStep =
  | { kind: 'waiting-for-button' }
  | { kind: 'sending'; progress: number } // de 0 à 1
  | { kind: 'restarting' };

export type InstallFailure =
  | 'cancelled'
  | 'download-failed'
  | 'button-not-pressed'
  | 'too-large'
  | 'interrupted'
  | 'stalled'
  | 'write-failed'
  | 'invalid-program'
  | 'not-reconnected'
  | 'rolled-back';

export class InstallError extends Error {
  readonly failure: InstallFailure;

  constructor(failure: InstallFailure, options?: ErrorOptions) {
    super(failure, options);
    this.name = 'InstallError';
    this.failure = failure;
  }
}

export interface InstallOptions {
  onStep(step: InstallStep): void;
  signal: AbortSignal;
}

export interface ProgramInstaller {
  /** null si le programme en place est trop ancien pour se mettre à jour sans câble */
  readInstalledProgram(): Promise<Program | null>;

  /**
   * Envoie le programme, attend le redémarrage et renvoie celui qui tourne ensuite.
   * @throws {InstallError}
   */
  install(binary: Uint8Array, options: InstallOptions): Promise<Program | null>;
}

// Les programmes que GitHub a compilés et mis en ligne.
export interface ProgramCatalogue {
  list(): Promise<PublishedProgram[]>;
  download(program: PublishedProgram): Promise<Uint8Array>;
}
