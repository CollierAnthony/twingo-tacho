import { decodeTachometerFrame } from './tachometerFrame';

const frame = (...bytes: number[]) => new DataView(Uint8Array.from(bytes).buffer);

describe('decodeTachometerFrame', () => {
  // Mêmes octets que dans test/host_test.cpp, côté ESP32.
  it('lit le régime et les voyants', () => {
    expect(decodeTachometerFrame(frame(1, 0xbe, 0x06, 3))).toEqual({ kind: 'rpm', rpm: 1726, litLamps: 3 });
  });

  it('distingue un moteur à 0 tr/min d’un moteur muet', () => {
    expect(decodeTachometerFrame(frame(1, 0, 0, 0))).toEqual({ kind: 'rpm', rpm: 0, litLamps: 0 });
    expect(decodeTachometerFrame(frame(0, 0, 0, 0))).toEqual({ kind: 'engine-silent' });
  });
});
