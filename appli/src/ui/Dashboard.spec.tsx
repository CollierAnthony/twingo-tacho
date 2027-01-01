import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TWINGO_60 } from '../domain/engine';
import type { PublishedProgram } from '../domain/program';
import { InstallError, type InstallOptions, type ProgramCatalogue, type ProgramInstaller } from '../domain/programInstaller';
import type { ShiftProfile, ShiftSettings, ShiftSettingsStore } from '../domain/shiftSettings';
import { TachometerError, type TachometerListener, type TachometerSource } from '../domain/tachometerSource';
import { Dashboard } from './Dashboard';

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
  saved: ShiftSettings | null = { profile: 'road', shiftRpm: 5500 };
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

async function connect(source = new FakeSource(), catalogue = new FakeCatalogue()) {
  render(
    <Dashboard
      engine={TWINGO_60}
      createCarSource={() => source}
      createDemoSource={() => source}
      programCatalogue={catalogue}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Connecter' }));
  return source;
}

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

describe('Dashboard', () => {
  it('affiche le régime et les voyants décidés par l’ESP32', async () => {
    const source = await connect();
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 1726, litLamps: 2 }));
    expect(screen.getByRole('img', { name: '1730 tours par minute' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '2 voyants allumés sur 6' })).toBeTruthy();
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 5600, litLamps: 6 }));
    expect(screen.getByRole('img', { name: 'Passe la vitesse' })).toBeTruthy();
  });

  it('dit que le moteur est muet sans parler de panne Bluetooth', async () => {
    const source = await connect();
    act(() => source.listener.onReading({ kind: 'engine-silent' }));
    expect(screen.getByRole('status').textContent).toContain('J’attends le moteur');
    expect(screen.getByRole('img', { name: 'Régime inconnu' })).toBeTruthy();
  });

  it('efface le régime après une seconde de silence', async () => {
    const source = await connect();
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 3000, litLamps: 0 }));
    expect(await screen.findByRole('img', { name: 'Régime inconnu' }, { timeout: 1500 })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('je me reconnecte');
  });

  it('explique un échec et permet de réessayer', async () => {
    const source = new FakeSource();
    source.refusal = new TachometerError('no-device');
    await connect(source);
    expect(screen.getByRole('status').textContent).toContain('Aucun appareil choisi');
    expect(screen.getByRole('button', { name: 'Connecter' })).toBeTruthy();
  });

  it('coupe la source quand on arrête', async () => {
    const source = await connect();
    await userEvent.click(screen.getByRole('button', { name: 'Arrêter' }));
    expect(source.isStopped).toBe(true);
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 3000, litLamps: 0 }));
    expect(screen.getByRole('img', { name: 'Régime inconnu' })).toBeTruthy();
  });
});

describe('Voyants', () => {
  it('change le réglage de l’ESP32 et rappelle le mode test', async () => {
    const source = await connect();
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 850, litLamps: 0 }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Route' }).checked).toBe(true);

    await userEvent.click(screen.getByRole('radio', { name: 'Test à l’arrêt' }));
    expect(source.board.shiftSettings.saved?.profile).toBe('standstill-test');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Test à l’arrêt' }).checked).toBe(true);
    act(() => source.listener.onReading({ kind: 'rpm', rpm: 850, litLamps: 0 }));
    expect(screen.getByRole('status').textContent).toContain('test à l’arrêt');
  });

  it('règle le régime où passer la vitesse, et l’échelle suit', async () => {
    const source = await connect();
    expect(screen.queryByText('8')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    const shiftRpm = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Passer la vitesse à' });
    expect(shiftRpm.value).toBe('5500');

    await userEvent.selectOptions(shiftRpm, '7000 tr/min');
    expect(source.board.shiftSettings.saved?.shiftRpm).toBe(7000);
    expect(shiftRpm.value).toBe('7000');
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('ne propose pas ce régime si le programme en place ne sait pas le régler', async () => {
    const source = new FakeSource();
    source.board.shiftSettings.saved = { profile: 'road', shiftRpm: null };
    await connect(source);
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    expect(screen.getByRole('radio', { name: 'Route' })).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('garde l’ancien réglage si la liaison est coupée', async () => {
    const source = await connect();
    source.board.shiftSettings.isLinkCut = true;
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Test à l’arrêt' }));
    expect(screen.getByRole('alert').textContent).toContain('pas passé');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Route' }).checked).toBe(true);
  });

  it('ne propose rien quand le programme en place ne sait pas en changer', async () => {
    const source = new FakeSource();
    source.board.shiftSettings.saved = null;
    await connect(source);
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('button', { name: 'Mettre à jour voiture' })).toBeTruthy();
  });
});

describe('Mise à jour', () => {
  it('annonce une nouvelle version, suit l’envoi et confirme', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour voiture' }));

    const installer = source.board.programInstaller;
    act(() => installer.options.onStep({ kind: 'waiting-for-button' }));
    expect(screen.getByText('Appuie sur le bouton BOOT de l’ESP32')).toBeTruthy();
    act(() => installer.options.onStep({ kind: 'sending', progress: 0.42 }));
    expect(screen.getByText(/Envoi : 42 %/)).toBeTruthy();

    await act(async () => installer.finish({ name: 'voiture', version: 'v2' }));
    expect(screen.getByText(/C’est installé/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.getByRole('button', { name: 'Réglages' })).toBeTruthy(); // plus rien à proposer
  });

  it('permet de changer de programme', async () => {
    const source = new FakeSource();
    source.board.programInstaller.installed = { name: 'voiture', version: 'v2' };
    await connect(source);
    await userEvent.click(await screen.findByRole('button', { name: 'Réglages' }));
    expect(screen.getByText('En place')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Installer table' })).toBeTruthy();
  });

  it('dit que l’ancien programme est revenu', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour voiture' }));
    await act(async () => source.board.programInstaller.finish({ name: 'voiture', version: 'v1' }));
    expect(screen.getByRole('alert').textContent).toContain('avec l’ancien programme');
  });

  it('explique un échec et permet de réessayer', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour voiture' }));
    await act(async () => source.board.programInstaller.fail(new InstallError('button-not-pressed')));
    expect(screen.getByRole('alert').textContent).toContain('BOOT');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(screen.getByRole('button', { name: 'Mettre à jour voiture' })).toBeTruthy();
  });

  it('explique qu’un vieux programme doit passer une dernière fois par l’USB', async () => {
    const source = new FakeSource();
    source.board.programInstaller.installed = null;
    await connect(source);
    await userEvent.click(await screen.findByRole('button', { name: 'Réglages' }));
    expect(screen.getByText(/câble\s+USB/)).toBeTruthy();
  });
});
