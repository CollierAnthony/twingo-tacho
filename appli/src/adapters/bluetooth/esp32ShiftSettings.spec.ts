import { Esp32TachometerSource } from './esp32TachometerSource';
import { FakeEsp32 } from './fakeEsp32';

async function connect() {
  const esp32 = new FakeEsp32();
  vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => esp32 } });
  const source = new Esp32TachometerSource();
  await source.start({ onReading: () => {}, onReply: () => {}, onFailure: () => {} });
  return { esp32, settings: source.board.shiftSettings };
}

describe('Esp32ShiftSettings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lit et change les réglages gardés par l’ESP32', async () => {
    const { settings } = await connect();
    await expect(settings.read()).resolves.toEqual({ profile: 'road', shiftRpm: 5500, protectsColdEngine: true });
    await settings.chooseProfile('standstill-test');
    await settings.chooseShiftRpm(7000);
    await settings.chooseColdProtection(false);
    await expect(settings.read()).resolves.toEqual({
      profile: 'standstill-test',
      shiftRpm: 7000,
      protectsColdEngine: false,
    });
  });

  it('reconnaît les programmes qui ont moins de réglages', async () => {
    const { esp32, settings } = await connect();
    esp32.coldProtection = null;
    await expect(settings.read()).resolves.toEqual({ profile: 'road', shiftRpm: 5500, protectsColdEngine: null });
    esp32.shiftRpm = null;
    await expect(settings.read()).resolves.toEqual({ profile: 'road', shiftRpm: null, protectsColdEngine: null });
    esp32.shiftProfile = null;
    await expect(settings.read()).resolves.toBeNull();
    esp32.hasMaintenance = false;
    await expect(settings.read()).resolves.toBeNull();
  });

  it('ignore un réglage inventé par un programme plus récent', async () => {
    const { esp32, settings } = await connect();
    esp32.shiftProfile = 7;
    await expect(settings.read()).resolves.toBeNull();
  });
});
