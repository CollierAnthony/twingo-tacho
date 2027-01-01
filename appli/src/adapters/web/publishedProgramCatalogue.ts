import type { PublishedProgram } from '../../domain/program';
import type { ProgramCatalogue } from '../../domain/programInstaller';

// Le fichier écrit par esp32/scripts/export_programs.py.
interface CatalogueDto {
  version: string;
  programs: { name: string; description: string; file: string; size: number }[];
}

const FIRST_BYTE_OF_A_PROGRAM = 0xe9;

// Les programmes sont mis en ligne à côté de l'appli, par la même chaîne.
export class PublishedProgramCatalogue implements ProgramCatalogue {
  private files = new Map<string, string>();

  constructor(private readonly folder: string) {}

  async list(): Promise<PublishedProgram[]> {
    const response = await this.fetch('catalogue.json');
    const { version, programs } = (await response.json()) as CatalogueDto;
    this.files = new Map(programs.map(({ name, file }) => [name, file]));
    return programs.map(({ name, description, size }) => ({ name, version, description, sizeInBytes: size }));
  }

  async download(program: PublishedProgram): Promise<Uint8Array> {
    const file = this.files.get(program.name);
    if (!file) throw new Error(`Programme inconnu : ${program.name}`);
    const binary = new Uint8Array(await (await this.fetch(file)).arrayBuffer());
    // Une page d'erreur ou un fichier d'une autre version ne doit pas partir vers l'ESP32.
    if (binary.length !== program.sizeInBytes || binary[0] !== FIRST_BYTE_OF_A_PROGRAM) {
      throw new Error(`Programme abîmé : ${file}`);
    }
    return binary;
  }

  private async fetch(file: string): Promise<Response> {
    const response = await fetch(`${this.folder}/${file}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${file} : ${response.status}`);
    return response;
  }
}
