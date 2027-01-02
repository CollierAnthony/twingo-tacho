import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TWINGO_60 } from '../domain/carProfile';
import type { CarFact } from '../domain/carReply';
import type { MeasureName } from '../domain/measure';
import type { PublishedProgram } from '../domain/program';
import { InstallError, type InstallOptions, type ProgramCatalogue, type ProgramInstaller } from '../domain/programInstaller';
import type { ShiftProfile, ShiftSettings, ShiftSettingsStore } from '../domain/shiftSettings';
import { TachometerError, type TachometerListener, type TachometerSource } from '../domain/tachometerSource';
import type { Trip, TripStore } from '../domain/trip';
import { App } from './App';

const published = (name: string, version: string): PublishedProgram => ({
  name,
  version,
  description: `Description de ${name}`,
  sizeInBytes: 4,
});

class FakeCatalogue implements ProgramCatalogue {
  programs = [published('voiture', 'v2'), published('table', 'v2')];
  async list() {
    return this.programs;
  }
  async download() {
    return Uint8Array.of(0xe9);
  }
}

class FakeInstaller implements ProgramInstaller {
  installed: { name: string; version: string } | null = { name: 'voiture', version: 'v1' };
  options!: InstallOptions;
  finish!: (program: { name: string; version: string }) => void;
  fail!: (error: InstallError) => void;

  async readInstalledProgram() {
    return this.installed;
  }
  install(_binary: Uint8Array, options: InstallOptions) {
    this.options = options;
    return new Promise<{ name: string; version: string }>((resolve, reject) => {
      this.finish = resolve;
      this.fail = reject;
    });
  }
}

class FakeShiftSettings implements ShiftSettingsStore {
  saved: ShiftSettings | null = { profile: 'road', shiftRpm: 5500, protectsColdEngine: true };
  isLinkCut = false;

  async read() {
    return this.saved;
  }
  async chooseProfile(profile: ShiftProfile) {
    this.save({ profile });
  }
  async chooseShiftRpm(shiftRpm: number) {
    this.save({ shiftRpm });
  }
  async chooseColdProtection(protectsColdEngine: boolean) {
    this.save({ protectsColdEngine });
  }
  private save(change: Partial<ShiftSettings>) {
    if (this.isLinkCut) throw new Error('liaison coupée');
    if (this.saved) this.saved = { ...this.saved, ...change };
  }
}

class FakeSource implements TachometerSource {
  board = { programInstaller: new FakeInstaller(), shiftSettings: new FakeShiftSettings() };
  listener!: TachometerListener;
  isStopped = false;
  refusal: TachometerError | null = null;

  async start(listener: TachometerListener) {
    if (this.refusal) throw this.refusal;
    this.listener = listener;
  }
  stop() {
    this.isStopped = true;
  }
  async readExchangeLog() {
    return { wakeUp: 'reveil 200 ms', latest: '' };
  }
}

class FakeTripStore implements TripStore {
  trips: Trip[] = [];
  contents = new Map<number, string>();

  async create(startedAt: Date) {
    const id = this.trips.length + 1;
    this.trips = [{ id, startedAt, durationMs: 0 }, ...this.trips];
    this.contents.set(id, '');
    return id;
  }
  async append(id: number, lines: readonly string[], durationMs: number) {
    this.contents.set(id, this.contents.get(id) + lines.join('\n'));
    this.trips = this.trips.map((trip) => (trip.id === id ? { ...trip, durationMs } : trip));
  }
  async list() {
    return this.trips;
  }
  async read(id: number) {
    return this.contents.get(id) ?? '';
  }
  async remove(id: number) {
    this.trips = this.trips.filter((trip) => trip.id !== id);
  }
}

let tripStore: FakeTripStore;
const shareFile = vi.fn(async () => {});

async function connect(source = new FakeSource(), catalogue = new FakeCatalogue()) {
  render(
    <App
      profile={TWINGO_60}
      createCarSource={() => source}
      createDemoSource={() => source}
      programCatalogue={catalogue}
      tripStore={tripStore}
      shareFile={shareFile}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Connecter' }));
  return source;
}

// Le bouton retour du téléphone fait pareil : il change l'adresse.
async function goTo(screenName: string) {
  await act(async () => {
    window.location.hash = screenName;
    await new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
  });
}

const say = (source: FakeSource, rpm: number, litLamps: number, ...facts: CarFact[]) =>
  act(() => {
    source.listener.onReply({ atMs: performance.now(), raw: '41 0C', facts: [{ kind: 'rpm', rpm }, ...facts] });
    source.listener.onReading({ kind: 'rpm', rpm, litLamps });
  });
const measure = (name: MeasureName, value: number): CarFact => ({ kind: 'measure', name, value });

beforeEach(() => {
  window.location.hash = '';
  tripStore = new FakeTripStore();
  shareFile.mockClear();
});

// jsdom n'affiche pas les fenêtres <dialog>.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

describe('Connexion', () => {
  it('choisir un mode suffit pour se connecter', async () => {
    const source = new FakeSource();
    source.start = vi.fn(source.start.bind(source));
    render(
      <App
        profile={TWINGO_60}
        createCarSource={() => source}
        createDemoSource={() => source}
        programCatalogue={new FakeCatalogue()}
        tripStore={tripStore}
        shareFile={shareFile}
      />,
    );
    await userEvent.click(screen.getByRole('link', { name: 'Sport' }));
    expect(await screen.findByRole('img', { name: 'Régime inconnu' })).toBeTruthy();
    expect(source.start).toHaveBeenCalledOnce();
  });

  it('dit que le moteur est muet sans parler de panne Bluetooth', async () => {
    const source = await connect();
    await goTo('sport');
    act(() => source.listener.onReading({ kind: 'engine-silent' }));
    expect(screen.getByRole('status').textContent).toContain('J’attends le moteur');
    expect(screen.getByRole('img', { name: 'Régime inconnu' })).toBeTruthy();
  });

  it('efface les valeurs après une seconde de silence', async () => {
    const source = await connect();
    await goTo('route');
    say(source, 2920, 0, measure('speed', 80));
    expect(screen.getByRole('img', { name: '80 kilomètres par heure' })).toBeTruthy();
    expect(await screen.findByRole('img', { name: 'Vitesse inconnue' }, { timeout: 1500 })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('je me reconnecte');
  });

  it('explique un échec et permet de réessayer', async () => {
    const source = new FakeSource();
    source.refusal = new TachometerError('no-device');
    await connect(source);
    expect(screen.getByRole('status').textContent).toContain('Aucun appareil choisi');
    expect(screen.getByRole('button', { name: 'Connecter' })).toBeTruthy();
    await goTo('sport');
    expect(screen.getByRole('button', { name: 'Connecter' })).toBeTruthy();
  });

  it('coupe la source quand on arrête', async () => {
    const source = await connect();
    await userEvent.click(screen.getByRole('button', { name: 'Arrêter' }));
    expect(source.isStopped).toBe(true);
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 3000, litLamps: 0 }));
    expect(screen.getByRole('status').textContent).toBe('Pas connectée');
  });
});

describe('Sport', () => {
  it('affiche le régime, le rapport, et les voyants décidés par l’ESP32', async () => {
    const source = await connect();
    await goTo('sport');
    say(source, 2920, 2, measure('speed', 58));
    expect(screen.getByRole('img', { name: '2920 tours par minute' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '2 voyants allumés sur 6' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Rapport 3' })).toBeTruthy();
    say(source, 5600, 6, measure('speed', 112));
    expect(screen.getByRole('img', { name: 'Passe la vitesse' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Passe la 4' })).toBeTruthy();
  });

  it('ne propose rien après le dernier rapport', async () => {
    const source = await connect();
    await goTo('sport');
    say(source, 5000, 6, measure('speed', 175));
    expect(screen.getByRole('img', { name: 'Rapport 5' })).toBeTruthy();
  });

  it('marche encore avec un programme qui ne donne que le régime', async () => {
    const source = await connect();
    await goTo('sport');
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 1726, litLamps: 0 }));
    expect(screen.getByRole('img', { name: '1730 tours par minute' })).toBeTruthy();
    expect(screen.queryByText(/km\/h/)).toBeNull();
    await goTo('route');
    expect(screen.getByRole('status').textContent).toContain('ne donne que le régime');
  });

  it('prévient quand le moteur chauffe trop', async () => {
    const source = await connect();
    await goTo('sport');
    say(source, 2920, 0, measure('coolantTemperature', 112));
    expect(screen.getByRole('alert').textContent).toContain('112\u00a0°C');
  });
});

describe('Route', () => {
  it('propose le rapport suivant à allure stable', async () => {
    const source = await connect();
    await goTo('route');
    say(source, 2920, 0, measure('speed', 80), measure('engineLoad', 34));
    expect(screen.getByRole('img', { name: 'Rapport 4' })).toBeTruthy();
    expect(screen.getByText('Passe la 5')).toBeTruthy();
  });
});

describe('Diagnostic', () => {
  it('explique un défaut et les conditions où il est apparu', async () => {
    const source = await connect();
    await goTo('diagnostic');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Défauts pas encore lus');
    say(source, 850, 0, { kind: 'faults', codes: ['P0130'] }, { kind: 'at-fault', conditions: { rpm: 2280, speed: 80 } });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Un défaut enregistré');

    await goTo('defaut/P0130');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sonde à oxygène, signal anormal');
    expect(screen.getByText('2280')).toBeTruthy();
    expect(screen.getByText('Le connecteur de la sonde')).toBeTruthy();
  });

  it('dit quand il n’y a aucun défaut', async () => {
    const source = await connect();
    await goTo('diagnostic');
    say(source, 850, 0, { kind: 'faults', codes: [] });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aucun défaut');
  });

  it('ne montre que les mesures que la voiture donne, et le journal', async () => {
    const source = await connect();
    await goTo('mesures');
    say(source, 850, 0, measure('learnedFuelCorrection', -2.34));
    expect(screen.getByText('−2,3')).toBeTruthy();
    expect(screen.queryByText('Batterie')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Voir les octets échangés' }));
    expect(await screen.findByText('reveil 200 ms')).toBeTruthy();
  });
});

describe('Voyants', () => {
  it('change les réglages gardés par l’ESP32', async () => {
    const source = await connect();
    await goTo('reglages');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Test à l’arrêt' }));
    expect(source.board.shiftSettings.saved?.profile).toBe('standstill-test');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ménager le moteur froid' }));
    expect(source.board.shiftSettings.saved?.protectsColdEngine).toBe(false);

    await goTo('sport');
    say(source, 850, 0);
    expect(screen.getByRole('status').textContent).toContain('test à l’arrêt');
  });

  it('règle le régime où passer la vitesse, même en appuyant vite', async () => {
    const source = await connect();
    await goTo('reglages');
    const raise = await screen.findByRole('button', { name: 'Monter de 100 tours' });
    await userEvent.tripleClick(raise);
    expect(source.board.shiftSettings.saved?.shiftRpm).toBe(5800);
    expect(await screen.findByRole('img', { name: '5800 tours par minute' })).toBeTruthy();
  });

  it('ne propose que les réglages que connaît le programme en place', async () => {
    const source = new FakeSource();
    source.board.shiftSettings.saved = { profile: 'road', shiftRpm: null, protectsColdEngine: null };
    await connect(source);
    await goTo('reglages');
    expect(await screen.findByRole('checkbox', { name: 'Test à l’arrêt' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Ménager le moteur froid' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Monter de 100 tours' })).toBeNull();
  });

  it('garde l’ancien réglage si la liaison est coupée', async () => {
    const source = await connect();
    source.board.shiftSettings.isLinkCut = true;
    await goTo('reglages');
    await userEvent.click(await screen.findByRole('button', { name: 'Monter de 100 tours' }));
    expect(screen.getByRole('alert').textContent).toContain('pas passé');
    expect(screen.getByRole('img', { name: '5500 tours par minute' })).toBeTruthy();
  });

  it('ne propose rien quand le programme en place n’a pas de réglage', async () => {
    const source = new FakeSource();
    source.board.shiftSettings.saved = null;
    await connect(source);
    await goTo('reglages');
    expect(await screen.findByRole('button', { name: 'Mettre à jour voiture' })).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describe('Trajets', () => {
  it('enregistre tout seul, puis envoie ou supprime', async () => {
    const source = await connect();
    say(source, 850, 0);
    await goTo('reglages');
    expect(await screen.findByText(/en cours/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Envoyer le trajet/ }));
    expect(shareFile).toHaveBeenCalledWith(
      expect.stringMatching(/^twingo-.*\.csv$/),
      expect.stringContaining('# twingo-tacho trajet 1'),
    );
    expect(screen.queryByRole('button', { name: /Supprimer le trajet/ })).toBeNull(); // il s'écrit encore

    await goTo('modes');
    await userEvent.click(screen.getByRole('button', { name: 'Arrêter' }));
    await goTo('reglages');
    await userEvent.click(await screen.findByRole('button', { name: /Supprimer le trajet/ }));
    expect(await screen.findByText(/Aucun pour l’instant/)).toBeTruthy();
  });

  it('n’enregistre pas la démo', async () => {
    const source = await connect();
    await userEvent.click(screen.getByRole('button', { name: 'Arrêter' }));
    await userEvent.click(screen.getByRole('button', { name: 'Démo' }));
    say(source, 850, 0);
    await goTo('reglages');
    expect(await screen.findByText(/Aucun pour l’instant/)).toBeTruthy();
  });
});

describe('Mise à jour', () => {
  it('annonce une nouvelle version, suit l’envoi et confirme', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('link', { name: 'Mise à jour' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mettre à jour voiture' }));

    const installer = source.board.programInstaller;
    act(() => installer.options.onStep({ kind: 'waiting-for-button' }));
    expect(screen.getByText('Appuie sur le bouton BOOT de l’ESP32')).toBeTruthy();
    act(() => installer.options.onStep({ kind: 'sending', progress: 0.42 }));
    expect(screen.getByText(/Envoi : 42 %/)).toBeTruthy();

    await act(async () => installer.finish({ name: 'voiture', version: 'v2' }));
    expect(screen.getByText(/C’est installé/)).toBeTruthy();
    await goTo('modes');
    expect(screen.getByRole('link', { name: 'Réglages' })).toBeTruthy(); // plus rien à proposer
  });

  it('permet de changer de programme', async () => {
    const source = new FakeSource();
    source.board.programInstaller.installed = { name: 'voiture', version: 'v2' };
    await connect(source);
    await userEvent.click(await screen.findByRole('link', { name: 'Réglages' }));
    expect(await screen.findByText('En place')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Installer table' })).toBeTruthy();
  });

  it('dit que l’ancien programme est revenu', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('link', { name: 'Mise à jour' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mettre à jour voiture' }));
    await act(async () => source.board.programInstaller.finish({ name: 'voiture', version: 'v1' }));
    expect(screen.getByRole('alert').textContent).toContain('avec l’ancien programme');
  });

  it('explique un échec et permet de réessayer', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('link', { name: 'Mise à jour' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mettre à jour voiture' }));
    await act(async () => source.board.programInstaller.fail(new InstallError('button-not-pressed')));
    expect(screen.getByRole('alert').textContent).toContain('BOOT');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(screen.getByRole('button', { name: 'Mettre à jour voiture' })).toBeTruthy();
  });

  it('explique qu’un vieux programme doit passer une dernière fois par l’USB', async () => {
    const source = new FakeSource();
    source.board.programInstaller.installed = null;
    await connect(source);
    await userEvent.click(await screen.findByRole('link', { name: 'Réglages' }));
    expect(await screen.findByText(/câble\s+USB/)).toBeTruthy();
  });
});
