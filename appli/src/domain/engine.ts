export type LampColor = 'green' | 'orange' | 'red';

export interface Engine {
  name: string;
  maxRpm: number;
  lampColors: readonly LampColor[];
}

// Les seuils ne sont pas ici : c'est l'ESP32 qui décide du nombre de voyants,
// pour que les LED et le téléphone ne se contredisent jamais.
export const TWINGO_60: Engine = {
  name: 'Twingo 1.2 60 ch',
  maxRpm: 6000,
  lampColors: ['green', 'green', 'green', 'orange', 'orange', 'red'],
};
