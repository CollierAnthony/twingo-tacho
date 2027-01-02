export type LampColor = 'green' | 'orange' | 'red';

// Tout ce que l'appli sait d'une voiture en particulier. Les écrans ne supposent rien d'autre.
export interface CarProfile {
  name: string;
  /** Le régime où passer la vitesse, tant que l'ESP32 n'a pas dit le sien */
  shiftRpm: number;
  lampColors: readonly LampColor[];
  /** Vitesse à 1000 tr/min, rapport par rapport */
  kmhPer1000Rpm: readonly number[];
  displacementInLitres: number;
  /** Au-delà, le moteur est en danger */
  tooHotCelsius: number;
}

// Les seuils ne sont pas ici : c'est l'ESP32 qui décide du nombre de voyants,
// pour que les LED et le téléphone ne se contredisent jamais.
export const TWINGO_60: CarProfile = {
  name: 'Twingo',
  shiftRpm: 5000, // elle coupe à 5500
  lampColors: ['green', 'green', 'green', 'orange', 'orange', 'red'],
  kmhPer1000Rpm: [7.88, 14.23, 20.07, 27.43, 35.07], // à confirmer avec un trajet enregistré
  displacementInLitres: 1.149,
  tooHotCelsius: 110,
};

const MARGIN_ABOVE_SHIFT_RPM = 500;

/** Le bout de l'échelle : un millier entier, avec un peu de place après le changement de vitesse. */
export function scaleMaxRpm(shiftRpm: number): number {
  return Math.ceil((shiftRpm + MARGIN_ABOVE_SHIFT_RPM) / 1000) * 1000;
}
