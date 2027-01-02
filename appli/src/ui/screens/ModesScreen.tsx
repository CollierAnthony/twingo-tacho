import type { CarProfile } from '../../domain/carProfile';
import type { CarState } from '../../domain/carState';
import { formatNumber } from '../measureFormat';
import { SevenSegmentDisplay } from '../SevenSegmentDisplay';

const BAR_COUNT = 18;
const DECORATIVE_FILL = 13;

interface Props {
  profile: CarProfile;
  car: CarState;
  /** null si le régime est inconnu */
  rpmRatio: number | null;
  status: string;
  isStopped: boolean;
  isUpdateAvailable: boolean;
  onConnect(): void;
  onDemo(): void;
  onStop(): void;
}

export function ModesScreen({
  profile,
  car,
  rpmRatio,
  status,
  isStopped,
  isUpdateAvailable,
  onConnect,
  onDemo,
  onStop,
}: Props) {
  const { speed } = car.measures;
  const filledBars = rpmRatio === null ? DECORATIVE_FILL : Math.round(rpmRatio * BAR_COUNT);
  // Un seul geste pour partir : choisir un mode connecte aussi.
  const connectIfStopped = isStopped ? onConnect : undefined;

  return (
    <main className="screen modes">
      <header className="modes__header">
        <h1 className="modes__car">{profile.name}</h1>
        <p className={`modes__status${isStopped ? '' : ' modes__status--live'}`} role="status">
          {status}
        </p>
        <div className="modes__actions">
          {isStopped ? (
            <>
              <button type="button" className="button button--plain" onClick={onDemo}>
                Démo
              </button>
              <button type="button" className="button button--accent" onClick={onConnect}>
                Connecter
              </button>
            </>
          ) : (
            <button type="button" className="button button--plain" onClick={onStop}>
              Arrêter
            </button>
          )}
          <a className={`button ${isUpdateAvailable ? 'button--accent' : 'button--plain'}`} href="#reglages">
            {isUpdateAvailable ? 'Mise à jour' : 'Réglages'}
          </a>
        </div>
      </header>

      <nav className="modes__cards" aria-label="Modes">
        <a className="mode-card mode-card--road" href="#route" aria-label="Route" onClick={connectIfStopped}>
          <span className="mode-card__name">Route</span>
          <span className="mode-card__description">Vitesse, température, conso. L’essentiel, en grand.</span>
          <SevenSegmentDisplay
            className="mode-card__digits"
            digits={3}
            text={speed === undefined ? '--' : formatNumber(speed)}
          />
        </a>
        <a className="mode-card mode-card--sport" href="#sport" aria-label="Sport" onClick={connectIfStopped}>
          <span className="mode-card__name">Sport</span>
          <span className="mode-card__description">Régime, rapport engagé et signal pour passer la vitesse.</span>
          <span className="mode-card__ramp" aria-hidden="true">
            {Array.from({ length: BAR_COUNT }, (_, index) => (
              <span
                key={index}
                className={`mode-card__bar${index < filledBars ? ' mode-card__bar--filled' : ''}`}
                style={{ height: `${16 + (index / (BAR_COUNT - 1)) ** 1.8 * 84}%` }}
              />
            ))}
          </span>
        </a>
        <a
          className="mode-card mode-card--diagnostic"
          href="#diagnostic"
          aria-label="Diagnostic"
          onClick={connectIfStopped}
        >
          <span className="mode-card__name">Diagnostic</span>
          <span className="mode-card__description">Codes défaut et toutes les mesures du calculateur.</span>
          <SevenSegmentDisplay className="mode-card__digits" digits={5} text={car.faults?.codes[0] ?? '-----'} />
        </a>
      </nav>
    </main>
  );
}
