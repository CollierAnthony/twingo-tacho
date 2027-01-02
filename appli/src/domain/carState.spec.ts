import { TWINGO_60 } from './carProfile';
import type { CarFact } from './carReply';
import { forgetMeasures, observe, UNKNOWN_CAR } from './carState';

const observeAll = (...replies: [atMs: number, ...facts: CarFact[]][]) =>
  replies.reduce((car, [atMs, ...facts]) => observe(car, { atMs, raw: '', facts }, TWINGO_60), UNKNOWN_CAR);

const rpm = (value: number): CarFact => ({ kind: 'rpm', rpm: value });
const speed = (value: number): CarFact => ({ kind: 'measure', name: 'speed', value });

describe('observe', () => {
  it('déduit le rapport engagé et le garde le temps d’en changer', () => {
    expect(observeAll([0, rpm(2920)], [100, speed(80)]).gear).toBe(4);
    expect(observeAll([0, rpm(2920)], [100, speed(80)], [1000, rpm(900)]).gear).toBe(4);
    expect(observeAll([0, rpm(2920)], [100, speed(80)], [4000, rpm(900)]).gear).toBeNull();
  });

  it('ne déduit pas un rapport d’une vitesse déjà ancienne', () => {
    // En troisième à fond : la vitesse date d'avant les 1000 tours gagnés depuis.
    expect(observeAll([0, rpm(3000)], [100, speed(60)], [1100, rpm(4200)]).gear).toBe(3);
  });

  it('compte les réponses par seconde', () => {
    const everyEighth = Array.from({ length: 17 }, (_, i): [number, CarFact] => [i * 125, rpm(850)]);
    expect(observeAll(...everyEighth).readingsPerSecond).toBeCloseTo(8);
  });

  it('réunit les défauts d’une même lecture et oublie ceux qui ont disparu', () => {
    const first: CarFact = { kind: 'faults', codes: ['P0130', 'P0171', 'P0300'] };
    const second: CarFact = { kind: 'faults', codes: ['P0505'] };
    expect(observeAll([0, first], [100, second]).faults?.codes).toEqual(['P0130', 'P0171', 'P0300', 'P0505']);
    expect(observeAll([0, first], [30_000, second]).faults?.codes).toEqual(['P0505']);
    expect(observeAll([0, first]).faults?.isWarningLampOn).toBeNull(); // pas encore dit
  });

  it('dit « aucun défaut » dès que la voiture en compte zéro', () => {
    const summary = (faultCount: number): CarFact => ({ kind: 'fault-summary', faultCount, isWarningLampOn: false });
    expect(observeAll([0, rpm(850)]).faults).toBeNull();
    expect(observeAll([0, summary(1)]).faults).toBeNull(); // on attend leurs codes
    expect(observeAll([0, summary(0)]).faults?.codes).toEqual([]);
  });

  it('estime la consommation une fois la vitesse et la pression connues', () => {
    const pressure: CarFact = { kind: 'measure', name: 'intakePressure', value: 50 };
    expect(observeAll([0, rpm(2920)], [100, pressure]).litresPer100Km).toBeNull();
    expect(observeAll([0, rpm(2920)], [100, speed(80)], [200, pressure]).litresPer100Km).toBeCloseTo(5.5, 0);
    expect(observeAll([0, rpm(850)], [100, speed(0)], [200, pressure]).litresPer100Km).toBeNull();
  });
});

it('oublie les mesures moteur coupé, pas les défauts ni le plus haut régime', () => {
  const car = forgetMeasures(observeAll([0, rpm(5480), speed(80)], [100, rpm(900), { kind: 'faults', codes: ['P0130'] }]));
  expect(car).toMatchObject({ measures: {}, gear: null, highestRpm: 5480, faults: { codes: ['P0130'] } });
});
