// Le programme qui tourne sur l'ESP32.
export interface Program {
  name: string;
  version: string;
}

export interface PublishedProgram extends Program {
  description: string;
  sizeInBytes: number;
}

export type ProgramRelation = 'installed' | 'newer-version' | 'other-program';

export function relationTo(installed: Program, published: PublishedProgram): ProgramRelation {
  if (published.name !== installed.name) return 'other-program';
  return published.version === installed.version ? 'installed' : 'newer-version';
}

export function findUpdate(
  installed: Program,
  published: readonly PublishedProgram[],
): PublishedProgram | undefined {
  return published.find((program) => relationTo(installed, program) === 'newer-version');
}
