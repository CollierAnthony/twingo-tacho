import { litresPer100Km, litresPerHour } from './fuelConsumption';

// Des ordres de grandeur connus pour un 1.2 essence : l'estimation doit tomber dedans.
describe('litresPerHour', () => {
  it('donne environ un demi-litre à l’heure au ralenti', () => {
    const hourly = litresPerHour(1.149, { rpm: 850, pressureInKPa: 34, airTemperature: 21 });
    expect(hourly).toBeGreaterThan(0.4);
    expect(hourly).toBeLessThan(1);
  });

  it('donne 4 à 7 L/100 km à 80 km/h', () => {
    const hourly = litresPerHour(1.149, { rpm: 2920, pressureInKPa: 50, airTemperature: 21 });
    expect(litresPer100Km(hourly, 80)).toBeGreaterThan(4);
    expect(litresPer100Km(hourly, 80)).toBeLessThan(7);
  });
});

it('ne divise pas par une vitesse nulle', () => {
  expect(litresPer100Km(0.6, 0)).toBeNull();
});
