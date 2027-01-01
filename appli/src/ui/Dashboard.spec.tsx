import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TWINGO_60 } from '../domain/engine';
import type { PublishedProgram } from '../domain/program';
import { InstallError, type InstallOptions, type ProgramCatalogue, type ProgramInstaller } from '../domain/programInstaller';
import { TachometerError, type TachometerListener, type TachometerSource } from '../domain/tachometerSource';
import { Dashboard } from './Dashboard';

const published = (name: string, version: string): PublishedProgram => ({
  name,
  version,
  description: `Description de ${name}`,
  sizeInBytes: 4,
});

class FakeCatalogue implements ProgramCatalogue {
  programs = [published('voiture', 'v2'), published('voiture_arret', 'v2')];
  async list() {
    return this.programs;
  }
  async download() {
    return Uint8Array.of(0xe9);
  }
}

class FakeInstaller implements ProgramInstaller {
  installed: { name: string; version: string } | null = { name: 'voiture_arret', version: 'v1' };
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

class FakeSource implements TachometerSource {
  programInstaller = new FakeInstaller();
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

describe('Mise à jour', () => {
  it('annonce une nouvelle version, suit l’envoi et confirme', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour voiture_arret' }));

    const { programInstaller: installer } = source;
    act(() => installer.options.onStep({ kind: 'waiting-for-button' }));
    expect(screen.getByText('Appuie sur le bouton BOOT de l’ESP32')).toBeTruthy();
    act(() => installer.options.onStep({ kind: 'sending', progress: 0.42 }));
    expect(screen.getByText(/Envoi : 42 %/)).toBeTruthy();

    await act(async () => installer.finish({ name: 'voiture_arret', version: 'v2' }));
    expect(screen.getByText(/C’est installé/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.getByRole('button', { name: 'Programme' })).toBeTruthy(); // plus rien à proposer
  });

  it('permet de changer de programme', async () => {
    const source = new FakeSource();
    source.programInstaller.installed = { name: 'voiture_arret', version: 'v2' };
    await connect(source);
    await userEvent.click(await screen.findByRole('button', { name: 'Programme' }));
    expect(screen.getByText('En place')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Installer voiture' })).toBeTruthy();
  });

  it('dit que l’ancien programme est revenu', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour voiture_arret' }));
    await act(async () => source.programInstaller.finish({ name: 'voiture_arret', version: 'v1' }));
    expect(screen.getByRole('alert').textContent).toContain('avec l’ancien programme');
  });

  it('explique un échec et permet de réessayer', async () => {
    const source = await connect();
    await userEvent.click(await screen.findByRole('button', { name: 'Mise à jour' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour voiture_arret' }));
    await act(async () => source.programInstaller.fail(new InstallError('button-not-pressed')));
    expect(screen.getByRole('alert').textContent).toContain('BOOT');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(screen.getByRole('button', { name: 'Mettre à jour voiture_arret' })).toBeTruthy();
  });

  it('explique qu’un vieux programme doit passer une dernière fois par l’USB', async () => {
    const source = new FakeSource();
    source.programInstaller.installed = null;
    await connect(source);
    await userEvent.click(await screen.findByRole('button', { name: 'Programme' }));
    expect(screen.getByText(/câble\s+USB/)).toBeTruthy();
  });
});
