// Estimation : ces calculateurs ne donnent pas la consommation. On déduit l'air avalé du
// régime, de la pression d'admission et de la température, puis l'essence qui va avec.

const AIR_GAS_CONSTANT = 0.287; // kPa·L/(g·K)
const AIR_TO_FUEL = 14.7;
const PETROL_GRAMS_PER_LITRE = 745;
// Part du cylindre qui se remplit vraiment. À recaler sur un plein : litres à la pompe contre estimation.
const FILLING = 0.8;
const MIN_SPEED_KMH = 10;

interface Intake {
  rpm: number;
  pressureInKPa: number;
  airTemperature: number;
}

export function litresPerHour(displacementInLitres: number, { rpm, pressureInKPa, airTemperature }: Intake): number {
  const litresOfAirPerMinute = (rpm / 2) * displacementInLitres * FILLING;
  const gramsPerLitre = pressureInKPa / (AIR_GAS_CONSTANT * (airTemperature + 273.15));
  const fuelGramsPerHour = (litresOfAirPerMinute * 60 * gramsPerLitre) / AIR_TO_FUEL;
  return fuelGramsPerHour / PETROL_GRAMS_PER_LITRE;
}

/** null à l'arrêt ou presque : diviser par zéro ne dirait rien d'utile. */
export function litresPer100Km(hourly: number, speed: number): number | null {
  return speed < MIN_SPEED_KMH ? null : (hourly / speed) * 100;
}
