import type { ReactNode } from 'react';
import type { CarState, Faults } from '../../domain/carState';
import { explainFault } from '../../domain/faultCodes';
import type { MeasureName } from '../../domain/measure';
import { formatMeasure, formatRpm, MEASURE_FORMATS } from '../measureFormat';
import { SevenSegmentDisplay } from '../SevenSegmentDisplay';

// Les plus parlantes d'abord ; on montre les premières que la voiture donne.
const HIGHLIGHTS: readonly MeasureName[] = [
  'coolantTemperature',
  'engineLoad',
  'voltage',
  'intakePressure',
  'throttle',
  'speed',
];

interface Props {
  car: CarState;
  rpm: number | null;
  notice: ReactNode;
}

export function DiagnosticScreen({ car: { faults, measures }, rpm, notice }: Props) {
  const highlights = HIGHLIGHTS.filter((name) => measures[name] !== undefined).slice(0, 3);

  return (
    <main className="screen split diagnostic">
      <section className="split__main">
        <header className="split__header">
          <span className="split__title">Diagnostic</span>
          <a className="link" href="#modes">
            Changer de mode
          </a>
        </header>
        {faults ? <FaultSummary faults={faults} /> : <UnknownFaults />}
        {notice}
      </section>

      <section className="split__aside">
        <h2 className="heading">En ce moment</h2>
        <dl className="highlights">
          <Highlight label="Régime, tr/min" value={rpm === null ? '–' : formatRpm(rpm)} />
          {highlights.map((name) => (
            <Highlight
              key={name}
              label={`${MEASURE_FORMATS[name].label}, ${MEASURE_FORMATS[name].unit}`}
              value={formatMeasure(name, measures[name] ?? 0)}
            />
          ))}
        </dl>
        <a className="button button--outline split__bottom" href="#mesures">
          Toutes les mesures
        </a>
      </section>
    </main>
  );
}

function FaultSummary({ faults: { codes, isWarningLampOn } }: { faults: Faults }) {
  const lamp = isWarningLampOn === null ? '' : `Le voyant moteur est ${isWarningLampOn ? 'allumé' : 'éteint'}.`;
  const [first] = codes;

  if (!first) {
    return (
      <>
        <h1 className="title">Aucun défaut</h1>
        <p className="text">Le calculateur n’a rien enregistré. {lamp}</p>
      </>
    );
  }
  if (codes.length === 1) {
    return (
      <>
        <SevenSegmentDisplay className="diagnostic__code" digits={5} text={first} label={first} />
        <h1 className="title">Un défaut enregistré</h1>
        <p className="text">
          {explainFault(first).title}. {lamp}
        </p>
        <a className="button" href={`#defaut/${first}`}>
          Comprendre ce défaut
        </a>
      </>
    );
  }
  return (
    <>
      <h1 className="title">{codes.length} défauts enregistrés</h1>
      {lamp && <p className="text">{lamp}</p>}
      <ul className="fault-list">
        {codes.map((code) => (
          <li key={code}>
            <a className="fault-list__item" href={`#defaut/${code}`}>
              <strong>{code}</strong> {explainFault(code).title}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function UnknownFaults() {
  return (
    <>
      <h1 className="title">Défauts pas encore lus</h1>
      <p className="text">Ils se lisent tout seuls, moteur tournant ou simplement contact mis.</p>
    </>
  );
}

function Highlight({ label, value }: { label: string; value: string }) {
  return (
    <div className="highlights__item">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
