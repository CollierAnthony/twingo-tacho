import { Esp32TachometerSource } from './esp32TachometerSource';
import { FakeEsp32 } from './fakeEsp32';

async function connect() {
  const esp32 = new FakeEsp32();
  vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => esp32 } });
  const source = new Esp32TachometerSource();
  await source.start({ onReading: () => {}, onFailure: () => {} });
  return { esp32, settings: source.board.shiftSettings };
}

describe('Esp32ShiftSettings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lit et change le réglage gardé par l’ESP32', async () => {
    const { settings } = await connect();
    await expect(settings.readProfile()).resolves.toBe('road');
    await settings.chooseProfile('standstill-test');
    await expect(settings.readProfile()).resolves.toBe('standstill-test');
  });

  it('reconnaît les programmes qui ne savent pas en changer', async () => {
    const { esp32, settings } = await connect();
    esp32.shiftProfile = null;
    await expect(settings.readProfile()).resolves.toBeNull();
    esp32.hasMaintenance = false;
    await expect(settings.readProfile()).resolves.toBeNull();
  });

  it('ignore un réglage inventé par un programme plus récent', async () => {
    const { esp32, settings } = await connect();
    esp32.shiftProfile = 7;
    await expect(settings.readProfile()).resolves.toBeNull();
  });
});
