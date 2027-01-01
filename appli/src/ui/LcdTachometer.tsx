import type { Engine } from '../domain/engine';
import { SevenSegmentDisplay } from './SevenSegmentDisplay';

const BAR_COUNT = 30;

interface Props {
  engine: Engine;
  rpm: number | null;
}

export function LcdTachometer({ engine, rpm }: Props) {
  const roundedRpm = rpm === null ? null : Math.round(rpm / 10) * 10; // le dernier chiffre danserait
  const filledBars = Math.round(((rpm ?? 0) / engine.maxRpm) * BAR_COUNT);
  const thousands = Array.from({ length: engine.maxRpm / 1000 + 1 }, (_, index) => index);

  return (
    <div className="lcd">
      <SevenSegmentDisplay
        text={roundedRpm === null ? '--' : String(roundedRpm)}
        digits={4}
        label={roundedRpm === null ? 'Régime inconnu' : `${roundedRpm} tours par minute`}
      />
      <div className="lcd__scale" aria-hidden="true">
        {Array.from({ length: BAR_COUNT }, (_, index) => (
          <span key={index} className={`lcd__bar${index < filledBars ? ' lcd__bar--filled' : ''}`} />
        ))}
      </div>
      <div className="lcd__graduations" aria-hidden="true">
        {thousands.map((thousand) => (
          <span key={thousand}>{thousand}</span>
        ))}
      </div>
      <p className="lcd__unit">tr/min × 1000</p>
    </div>
  );
}
