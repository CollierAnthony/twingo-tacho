import { PublishedProgramCatalogue } from './publishedProgramCatalogue';

const CATALOGUE = {
  version: 'v2',
  programs: [{ name: 'voiture', description: 'Pour rouler', file: 'voiture.bin', size: 4 }],
};

function online(files: Record<string, BodyInit>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = files[url.replace('./programmes/', '')];
      return body === undefined ? new Response('404', { status: 404 }) : new Response(body);
    }),
  );
  return new PublishedProgramCatalogue('./programmes');
}

describe('PublishedProgramCatalogue', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('donne les programmes en ligne et télécharge celui qu’on choisit', async () => {
    const catalogue = online({
      'catalogue.json': JSON.stringify(CATALOGUE),
      'voiture.bin': Uint8Array.of(0xe9, 1, 2, 3),
    });
    const programs = await catalogue.list();
    expect(programs).toEqual([{ name: 'voiture', version: 'v2', description: 'Pour rouler', sizeInBytes: 4 }]);
    await expect(catalogue.download(programs[0]!)).resolves.toEqual(Uint8Array.of(0xe9, 1, 2, 3));
  });

  it('refuse un fichier tronqué ou qui n’est pas un programme', async () => {
    for (const content of [Uint8Array.of(0xe9, 1, 2), Uint8Array.of(0x3c, 1, 2, 3)]) {
      const catalogue = online({ 'catalogue.json': JSON.stringify(CATALOGUE), 'voiture.bin': content });
      const programs = await catalogue.list();
      await expect(catalogue.download(programs[0]!)).rejects.toThrow('abîmé');
    }
  });

  it('échoue si rien n’est en ligne', async () => {
    await expect(online({}).list()).rejects.toThrow('404');
  });
});
