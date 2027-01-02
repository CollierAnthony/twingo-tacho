import type { InstallStep } from '../../domain/programInstaller';
import { Esp32TachometerSource } from './esp32TachometerSource';
import { FakeEsp32 } from './fakeEsp32';

const BINARY = Uint8Array.from({ length: 1200 }, (_, index) => index % 251);

async function connect() {
  const esp32 = new FakeEsp32();
  vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => esp32 } });
  const source = new Esp32TachometerSource();
  await source.start({ onReading: () => {}, onReply: () => {}, onFailure: () => {} });
  return { esp32, installer: source.board.programInstaller };
}

describe('Esp32ProgramInstaller', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('dit quel programme tourne', async () => {
    const { installer } = await connect();
    await expect(installer.readInstalledProgram()).resolves.toEqual({ name: 'voiture', version: 'v1' });
  });

  it('reconnaît un programme d’avant les mises à jour sans fil', async () => {
    const { esp32, installer } = await connect();
    esp32.hasMaintenance = false;
    await expect(installer.readInstalledProgram()).resolves.toBeNull();
  });

  it('attend le bouton, envoie tout, puis relit la version après le redémarrage', async () => {
    const { esp32, installer } = await connect();
    const steps: InstallStep[] = [];
    const installing = installer.install(BINARY, {
      onStep: (step) => steps.push(step),
      signal: new AbortController().signal,
    });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(steps).toEqual([{ kind: 'waiting-for-button' }]);
    expect(esp32.received).toEqual([]);

    esp32.pressBoot();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(installing).resolves.toEqual({ name: 'voiture', version: 'v2' });
    expect(esp32.received).toEqual([...BINARY]);
    expect(steps.at(-2)).toEqual({ kind: 'sending', progress: 1 });
    expect(steps.at(-1)).toEqual({ kind: 'restarting' });
  });

  it('explique un refus de l’ESP32', async () => {
    const { esp32, installer } = await connect();
    const installing = installer.install(BINARY, { onStep: () => {}, signal: new AbortController().signal });
    const refused = expect(installing).rejects.toMatchObject({ failure: 'button-not-pressed' });
    await vi.advanceTimersByTimeAsync(0);
    esp32.failUpdate(1);
    await refused;
  });

  it('signale une coupure, pendant l’attente comme pendant l’envoi', async () => {
    for (const cutDuringTransfer of [false, true]) {
      const { esp32, installer } = await connect();
      const installing = installer.install(BINARY, {
        onStep: (step) => {
          if (cutDuringTransfer && step.kind === 'sending' && step.progress > 0) esp32.dropLink();
        },
        signal: new AbortController().signal,
      });
      const interrupted = expect(installing).rejects.toMatchObject({ failure: 'interrupted' });
      await vi.advanceTimersByTimeAsync(0);
      if (cutDuringTransfer) esp32.pressBoot();
      else esp32.dropLink();
      await interrupted;
    }
  });

  it('ne confond pas un abandon de l’ESP32 avec une coupure', async () => {
    const { esp32, installer } = await connect();
    const installing = installer.install(BINARY, {
      onStep: (step) => {
        if (step.kind === 'sending' && step.progress > 0) esp32.failUpdate(3);
      },
      signal: new AbortController().signal,
    });
    const stalled = expect(installing).rejects.toMatchObject({ failure: 'stalled' });
    await vi.advanceTimersByTimeAsync(0);
    esp32.pressBoot();
    await stalled;
    expect(esp32.isConnected).toBe(true);
  });

  it('peut être annulé', async () => {
    const { esp32, installer } = await connect();
    const controller = new AbortController();
    const installing = installer.install(BINARY, { onStep: () => {}, signal: controller.signal });
    const cancelled = expect(installing).rejects.toMatchObject({ failure: 'cancelled' });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await cancelled;
    esp32.pressBoot(); // l'ESP32 a bien oublié la demande
    expect(esp32.received).toEqual([]);
  });

  it('abandonne si l’ESP32 ne revient pas', async () => {
    const { esp32, installer } = await connect();
    const installing = installer.install(BINARY, { onStep: () => {}, signal: new AbortController().signal });
    const lost = expect(installing).rejects.toMatchObject({ failure: 'not-reconnected' });
    await vi.advanceTimersByTimeAsync(0);
    esp32.refusals = Infinity;
    esp32.pressBoot();
    await vi.advanceTimersByTimeAsync(120_000);
    await lost;
  });
});
