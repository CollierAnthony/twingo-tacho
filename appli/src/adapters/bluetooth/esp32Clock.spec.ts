import { Esp32Clock } from './esp32Clock';

describe('Esp32Clock', () => {
  it('garde les écarts de l’ESP32, même quand son horloge fait un tour', () => {
    const clock = new Esp32Clock();
    expect(clock.toTimeline(0xfff0, 1000)).toBe(1000);
    // Arrivé avec 50 ms de retard : c'est l'heure de l'ESP32 qui compte.
    expect(clock.toTimeline(0x0054, 1150)).toBe(1100);
  });

  it('se recale après un redémarrage ou un long silence', () => {
    const clock = new Esp32Clock();
    clock.toTimeline(5000, 1000);
    clock.restart();
    expect(clock.toTimeline(10, 9000)).toBe(9000);
    expect(clock.toTimeline(20, 200_000)).toBe(200_000);
  });
});
