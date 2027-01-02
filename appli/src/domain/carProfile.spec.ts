import { scaleMaxRpm } from './carProfile';

describe('scaleMaxRpm', () => {
  it.each([
    [5000, 6000],
    [5500, 6000],
    [5600, 7000],
    [7000, 8000],
    [9000, 10000],
  ])('laisse de la place après %i tr/min', (shiftRpm, expected) => {
    expect(scaleMaxRpm(shiftRpm)).toBe(expected);
  });
});
