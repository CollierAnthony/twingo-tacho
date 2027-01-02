import type { CarProfile } from './carProfile';
import type { CarFact, CarReply, FaultConditions } from './carReply';
import { litresPer100Km, litresPerHour } from './fuelConsumption';
import { engagedGear } from './gearbox';
import type { MeasureName, Measures } from './measure';

export interface Faults {
  /** null tant que la voiture ne l'a pas dit */
  isWarningLampOn: boolean | null;
  codes: readonly string[];
  conditions: FaultConditions;
}

// Ce qu'on sait de la voiture en ce moment.
export interface CarState {
  measures: Measures;
  gear: number | null;
  /** Lissé : la valeur brute saute sans arrêt */
  litresPer100Km: number | null;
  /** null tant que la voiture n'a rien dit des défauts */
  faults: Faults | null;
  readingsPerSecond: number | null;
  /** Depuis la connexion */
  highestRpm: number;

  // De quoi calculer la suite.
  rpm: number;
  gearAtMs: number;
  faultsAtMs: number;
  consumptionAtMs: number;
  replyTimes: readonly number[];
}

export const UNKNOWN_CAR: CarState = {
  measures: {},
  gear: null,
  litresPer100Km: null,
  faults: null,
  readingsPerSecond: null,
  highestRpm: 0,
  rpm: 0,
  gearAtMs: 0,
  faultsAtMs: 0,
  consumptionAtMs: 0,
  replyTimes: [],
};

// Le temps de changer de rapport, et de relire la vitesse : on garde l'ancien à l'écran.
const GEAR_MEMORY_MS = 2500;
// Au-delà, ce n'est plus la suite de la même lecture des défauts.
const SAME_FAULT_READING_MS = 5000;
const CONSUMPTION_SMOOTHING_MS = 8000;
const RATE_SAMPLE_COUNT = 40;
const USUAL_AIR_TEMPERATURE = 20;

export function observe(state: CarState, reply: CarReply, profile: CarProfile): CarState {
  const known = reply.facts.reduce((current, fact) => learn(current, fact, reply.atMs), state);
  const replyTimes = [...known.replyTimes, reply.atMs].slice(-RATE_SAMPLE_COUNT);
  const learned = { ...known, replyTimes, readingsPerSecond: rateOf(replyTimes) };
  return withConsumption(withGear(learned, reply, profile), reply, profile);
}

/** Moteur coupé : les mesures ne valent plus rien, le reste est toujours vrai. */
export function forgetMeasures(state: CarState): CarState {
  const { faults, faultsAtMs, highestRpm } = state;
  return { ...UNKNOWN_CAR, faults, faultsAtMs, highestRpm };
}

function learn(state: CarState, fact: CarFact, atMs: number): CarState {
  const faults = state.faults ?? { isWarningLampOn: null, codes: [], conditions: {} };
  switch (fact.kind) {
    case 'rpm':
      return { ...state, rpm: fact.rpm, highestRpm: Math.max(state.highestRpm, fact.rpm) };
    case 'measure':
      return { ...state, measures: { ...state.measures, [fact.name]: fact.value } };
    case 'fault-summary':
      // Un nombre de défauts sans leurs codes n'apprend rien : on attend la liste.
      if (fact.faultCount > 0 && !state.faults) return state;
      return {
        ...state,
        faults: fact.faultCount === 0
          ? { isWarningLampOn: fact.isWarningLampOn, codes: [], conditions: {} }
          : { ...faults, isWarningLampOn: fact.isWarningLampOn },
      };
    case 'faults': {
      // Trois défauts par réponse : les suivants arrivent juste derrière.
      const isContinued = atMs - state.faultsAtMs < SAME_FAULT_READING_MS;
      const codes = [...new Set([...(isContinued ? faults.codes : []), ...fact.codes])];
      return { ...state, faults: { ...faults, codes }, faultsAtMs: atMs };
    }
    case 'at-fault':
      return { ...state, faults: { ...faults, conditions: { ...faults.conditions, ...fact.conditions } } };
  }
}

function withGear(state: CarState, reply: CarReply, profile: CarProfile): CarState {
  const { atMs } = reply;
  const { speed } = state.measures;
  // Seulement quand la vitesse vient d'arriver : en pleine accélération, celle d'il y a une
  // seconde et le régime de maintenant donneraient un faux rapport.
  const gear =
    speed !== undefined && carries(reply, 'speed') ? engagedGear(profile.kmhPer1000Rpm, state.rpm, speed) : null;
  if (gear !== null) return { ...state, gear, gearAtMs: atMs };
  return atMs - state.gearAtMs > GEAR_MEMORY_MS ? { ...state, gear: null } : state;
}

function withConsumption(state: CarState, reply: CarReply, profile: CarProfile): CarState {
  const { speed, intakePressure, intakeAirTemperature = USUAL_AIR_TEMPERATURE } = state.measures;
  if (!carries(reply, 'intakePressure') || speed === undefined || intakePressure === undefined) return state;

  const hourly = litresPerHour(profile.displacementInLitres, {
    rpm: state.rpm,
    pressureInKPa: intakePressure,
    airTemperature: intakeAirTemperature,
  });
  const latest = litresPer100Km(hourly, speed);
  if (latest === null || state.litresPer100Km === null) {
    return { ...state, litresPer100Km: latest, consumptionAtMs: reply.atMs };
  }
  const weight = Math.min(1, (reply.atMs - state.consumptionAtMs) / CONSUMPTION_SMOOTHING_MS);
  const smoothed = state.litresPer100Km + (latest - state.litresPer100Km) * weight;
  return { ...state, litresPer100Km: smoothed, consumptionAtMs: reply.atMs };
}

function carries(reply: CarReply, name: MeasureName): boolean {
  return reply.facts.some((fact) => fact.kind === 'measure' && fact.name === name);
}

function rateOf(times: readonly number[]): number | null {
  const first = times[0];
  const last = times.at(-1);
  if (first === undefined || last === undefined || last - first < 1000) return null;
  return ((times.length - 1) / (last - first)) * 1000;
}
