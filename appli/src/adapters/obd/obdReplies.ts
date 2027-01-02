import type { CarFact } from '../../domain/carReply';
import type { MeasureName } from '../../domain/measure';

// Traduit les réponses de la norme OBD (SAE J1979) : `41 05 7B`, c'est 83 °C.

const CURRENT_DATA = 0x41;
const DATA_AT_FAULT = 0x42;
const STORED_FAULTS = 0x43;

const FAULT_SUMMARY = 0x01;
const ENGINE_RPM = 0x0c;

interface Formula {
  name: MeasureName;
  size: 1 | 2;
  read(a: number, b: number): number;
}

const percent = (a: number) => (a * 100) / 255;
const celsius = (a: number) => a - 40;
const correction = (a: number) => ((a - 128) * 100) / 128;

const FORMULAS: Record<number, Formula> = {
  0x04: { name: 'engineLoad', size: 1, read: percent },
  0x05: { name: 'coolantTemperature', size: 1, read: celsius },
  0x06: { name: 'immediateFuelCorrection', size: 1, read: correction },
  0x07: { name: 'learnedFuelCorrection', size: 1, read: correction },
  0x0b: { name: 'intakePressure', size: 1, read: (a) => a },
  0x0d: { name: 'speed', size: 1, read: (a) => a },
  0x0e: { name: 'ignitionAdvance', size: 1, read: (a) => a / 2 - 64 },
  0x0f: { name: 'intakeAirTemperature', size: 1, read: celsius },
  0x10: { name: 'airFlow', size: 2, read: (a, b) => (a * 256 + b) / 100 },
  0x11: { name: 'throttle', size: 1, read: percent },
  0x14: { name: 'oxygenSensor', size: 2, read: (a) => a / 200 },
  0x2f: { name: 'fuelLevel', size: 1, read: percent },
  0x42: { name: 'voltage', size: 2, read: (a, b) => (a * 256 + b) / 1000 },
  0x5c: { name: 'oilTemperature', size: 1, read: celsius },
};

/** Une liste vide si la réponse est inconnue ou trop courte. */
export function readFacts(reply: Uint8Array): CarFact[] {
  const [service, pid = 0] = reply;
  switch (service) {
    case CURRENT_DATA:
      return currentFacts(pid, reply.subarray(2));
    case DATA_AT_FAULT:
      // Un octet de plus que pour une mesure : le numéro de l'enregistrement.
      return currentFacts(pid, reply.subarray(3)).flatMap(asCondition);
    case STORED_FAULTS:
      return [{ kind: 'faults', codes: readFaultCodes(reply.subarray(1)) }];
    default:
      return [];
  }
}

function currentFacts(pid: number, [a, b = 0, ...rest]: Uint8Array): CarFact[] {
  if (a === undefined) return [];
  if (pid === ENGINE_RPM) return [{ kind: 'rpm', rpm: (a * 256 + b) / 4 }];
  if (pid === FAULT_SUMMARY) return [{ kind: 'fault-summary', faultCount: a & 0x7f, isWarningLampOn: a >= 0x80 }];
  const formula = FORMULAS[pid];
  return formula && rest.length === 0 ? [{ kind: 'measure', name: formula.name, value: formula.read(a, b) }] : [];
}

function asCondition(fact: CarFact): CarFact[] {
  if (fact.kind === 'rpm') return [{ kind: 'at-fault', conditions: { rpm: fact.rpm } }];
  if (fact.kind === 'measure') return [{ kind: 'at-fault', conditions: { [fact.name]: fact.value } }];
  return [];
}

// Deux octets par code : `01 30` donne P0130. Des zéros comblent les places vides.
function readFaultCodes(bytes: Uint8Array): string[] {
  const codes: string[] = [];
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = ((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0);
    if (code === 0) continue;
    codes.push('PCBU'.charAt(code >> 14) + (code & 0x3fff).toString(16).toUpperCase().padStart(4, '0'));
  }
  return codes;
}
