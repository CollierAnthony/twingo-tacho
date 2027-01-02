import type { CarReply } from '../../domain/carReply';
import type { TachometerFailure, TachometerReading } from '../../domain/tachometerSource';
import { Esp32TachometerSource } from './esp32TachometerSource';
import { FakeEsp32 } from './fakeEsp32';

function setup(requestDevice: () => Promise<unknown>) {
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } });
  const readings: TachometerReading[] = [];
  const replies: CarReply[] = [];
  const failures: TachometerFailure[] = [];
  const source = new Esp32TachometerSource();
  const listener = {
    onReading: (reading: TachometerReading) => readings.push(reading),
    onReply: (reply: CarReply) => replies.push(reply),
    onFailure: (failure: TachometerFailure) => failures.push(failure),
  };
  return { source, listener, readings, replies, failures };
}

describe('Esp32TachometerSource', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('transmet les régimes et relit le journal', async () => {
    const esp32 = new FakeEsp32();
    const { source, listener, readings } = setup(async () => esp32);
    await source.start(listener);
    esp32.sendTachometer(1, 0xbe, 0x06, 3);
    expect(readings).toEqual([{ kind: 'rpm', rpm: 1726, litLamps: 3 }]);
    await expect(source.readExchangeLog()).resolves.toEqual({ wakeUp: 'reveil 200 ms', latest: ' >C2 <C2' });
  });

  it('transmet la réponse de la voiture, brute et traduite', async () => {
    const esp32 = new FakeEsp32();
    const { source, listener, replies } = setup(async () => esp32);
    await source.start(listener);
    esp32.sendTachometer(1, 0xbe, 0x06, 3, 0x45, 0x23, 0x41, 0x0d, 0x50);
    expect(replies).toEqual([
      { atMs: expect.any(Number), raw: '41 0D 50', facts: [{ kind: 'measure', name: 'speed', value: 80 }] },
    ]);
  });

  it('insiste quand les premières connexions échouent', async () => {
    const esp32 = new FakeEsp32();
    esp32.refusals = 2;
    const { source, listener } = setup(async () => esp32);
    const started = source.start(listener);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(started).resolves.toBeUndefined();
  });

  it('abandonne si l’ESP32 refuse toujours', async () => {
    const esp32 = new FakeEsp32();
    esp32.refusals = Infinity;
    const { source, listener } = setup(async () => esp32);
    const started = expect(source.start(listener)).rejects.toMatchObject({ failure: 'unreachable' });
    await vi.advanceTimersByTimeAsync(60_000);
    await started;
  });

  it('se reconnecte après un redémarrage de l’ESP32', async () => {
    const esp32 = new FakeEsp32();
    const { source, listener, readings, failures } = setup(async () => esp32);
    await source.start(listener);
    esp32.refusals = 3;
    esp32.dropLink();
    await vi.advanceTimersByTimeAsync(10_000);
    esp32.sendTachometer(1, 0x52, 0x03, 0);
    expect(readings).toEqual([{ kind: 'rpm', rpm: 850, litLamps: 0 }]);
    expect(failures).toEqual([]);
  });

  it('signale une liaison définitivement perdue', async () => {
    const esp32 = new FakeEsp32();
    const { source, listener, failures } = setup(async () => esp32);
    await source.start(listener);
    esp32.refusals = Infinity;
    esp32.dropLink();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(failures).toEqual(['link-lost']);
  });

  it('ne se reconnecte pas après un arrêt volontaire', async () => {
    const esp32 = new FakeEsp32();
    const { source, listener, failures } = setup(async () => esp32);
    await source.start(listener);
    source.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(esp32.isConnected).toBe(false);
    expect(failures).toEqual([]);
  });

  it('distingue « rien choisi » de « Bluetooth interdit »', async () => {
    const refuse = (name: string) => async () => Promise.reject(new DOMException('', name));
    const cancelled = setup(refuse('NotFoundError'));
    await expect(cancelled.source.start(cancelled.listener)).rejects.toMatchObject({ failure: 'no-device' });
    const forbidden = setup(refuse('SecurityError'));
    await expect(forbidden.source.start(forbidden.listener)).rejects.toMatchObject({ failure: 'unsupported' });
  });
});
