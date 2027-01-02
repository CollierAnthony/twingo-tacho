import type { ReactNode } from 'react';
import type { CarState } from '../../domain/carState';
import { BackLink } from '../BackLink';
import { formatNumber } from '../measureFormat';
import { MeasureList } from '../MeasureList';
import { measureRows } from '../measureRows';

interface Props {
  car: CarState;
  rpm: number | null;
  notice: ReactNode;
  /** Absent quand il n'y a pas de carte à interroger */
  onShowLog?: (() => void) | undefined;
}

export function MeasuresScreen({ car: { measures, readingsPerSecond }, rpm, notice, onShowLog }: Props) {
  return (
    <main className="screen page measures">
      <BackLink />
      <h1 className="title title--small">Toutes les mesures</h1>
      {notice}
      {readingsPerSecond !== null && (
        <p className="text">La voiture donne {formatNumber(readingsPerSecond)} réponses par seconde.</p>
      )}
      <MeasureList rows={measureRows(rpm, measures)} />
      {onShowLog && (
        <button type="button" className="button button--outline page__bottom" onClick={onShowLog}>
          Voir les octets échangés
        </button>
      )}
    </main>
  );
}
