import { decodeTachometerFrame } from './tachometerFrame';

const frame = (...bytes: number[]) => new DataView(Uint8Array.from(bytes).buffer);

// Mêmes octets que dans test/host_test.cpp, côté ESP32.
describe('decodeTachometerFrame', () => {
  it('lit le régime et les voyants', () => {
    expect(decodeTachometerFrame(frame(1, 0xbe, 0x06, 3))).toEqual({
      reading: { kind: 'rpm', rpm: 1726, litLamps: 3 },
      reply: null,
    });
  });

  it('distingue un moteur à 0 tr/min d’un moteur muet', () => {
    expect(decodeTachometerFrame(frame(1, 0, 0, 0)).reading).toEqual({ kind: 'rpm', rpm: 0, litLamps: 0 });
    expect(decodeTachometerFrame(frame(0, 0, 0, 0)).reading).toEqual({ kind: 'engine-silent' });
  });

  it('détache la réponse de la voiture et son heure', () => {
    expect(decodeTachometerFrame(frame(1, 0xbe, 0x06, 3, 0x45, 0x23, 0x41, 0x0d, 0x50))).toEqual({
      reading: { kind: 'rpm', rpm: 1726, litLamps: 3 },
      reply: { clockMs: 0x2345, bytes: Uint8Array.of(0x41, 0x0d, 0x50) },
    });
  });
});
