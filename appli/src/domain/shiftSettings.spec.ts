import { lampThresholds, type ShiftSettings } from './shiftSettings';

const road: ShiftSettings = { profile: 'road', shiftRpm: 5000, protectsColdEngine: true };

// Mêmes valeurs que dans test/host_test.cpp, côté ESP32.
describe('lampThresholds', () => {
  it('serre les voyants à l’approche du changement de vitesse', () => {
    expect(lampThresholds(road, 5000)).toEqual([3650, 4000, 4250, 4550, 4750, 5000]);
  });

  it('fait passer plus tôt quand le moteur est froid, jamais plus tard', () => {
    expect(lampThresholds(road, 5000, true).at(-1)).toBe(3500);
    expect(lampThresholds({ ...road, protectsColdEngine: false }, 5000, true).at(-1)).toBe(5000);
    expect(lampThresholds({ ...road, shiftRpm: 3200 }, 5000, true).at(-1)).toBe(3200);
  });

  it('s’allume à bas régime pour un test à l’arrêt', () => {
    expect(lampThresholds({ ...road, profile: 'standstill-test' }, 5000, true).at(-1)).toBe(3200);
  });
});
