export type LampColor = 'green' | 'orange' | 'red';

export interface Engine {
  name: string;
  /** Le régime où passer la vitesse, tant que l'ESP32 n'a pas dit le sien */
  shiftRpm: number;
  lampColors: readonly LampColor[];
}

// Les seuils ne sont pas ici : c'est l'ESP32 qui décide du nombre de voyants,
// pour que les LED et le téléphone ne se contredisent jamais.
export const TWINGO_60: Engine = {
  name: 'Twingo 1.2 60 ch',
  shiftRpm: 5000, // elle coupe à 5500
  lampColors: ['green', 'green', 'green', 'orange', 'orange', 'red'],
};

const MARGIN_ABOVE_SHIFT_RPM = 500;

/** Le bout de l'échelle : un millier entier, avec un peu de place après le changement de vitesse. */
export function scaleMaxRpm(shiftRpm: number): number {
  return Math.ceil((shiftRpm + MARGIN_ABOVE_SHIFT_RPM) / 1000) * 1000;
}
