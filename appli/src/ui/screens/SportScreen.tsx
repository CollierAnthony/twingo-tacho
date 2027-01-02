import type { ReactNode } from 'react';
import { type CarProfile, scaleMaxRpm } from '../../domain/carProfile';
import type { CarState } from '../../domain/carState';
import { formatNumber, formatRpm } from '../measureFormat';
import { RpmBars } from '../RpmBars';
import { SevenSegmentDisplay } from '../SevenSegmentDisplay';
import { ShiftLight } from '../ShiftLight';

interface Props {
  profile: CarProfile;
  car: CarState;
  /** null si le moteur est muet */
  rpm: number | null;
  litLamps: number;
  /** Le régime du signal en ce moment : plus bas quand le moteur est froid */
  shiftRpm: number;
  /** Le bout de l'échelle ne bouge pas quand le moteur chauffe */
  warmShiftRpm: number;
  isCold: boolean;
  notice: ReactNode;
}

export function SportScreen({ profile, car, rpm, litLamps, shiftRpm, warmShiftRpm, isCold, notice }: Props) {
  const mustShift = litLamps >= profile.lampColors.length;
  const { gear, measures } = car;
  const isLastGear = gear === profile.kmhPer1000Rpm.length;
  const nextGear = mustShift && gear !== null && !isLastGear ? gear + 1 : null;

  return (
    <main className={`screen sport${mustShift ? ' sport--must-shift' : ''}`}>
      <ShiftLight lampColors={profile.lampColors} litLamps={litLamps} />

      <div className="sport__gauge">
        <div className="sport__digits">
          <div>
            <SevenSegmentDisplay
              className="sport__rpm"
              digits={4}
              text={rpm === null ? '--' : formatRpm(rpm)}
              label={rpm === null ? 'Régime inconnu' : `${formatRpm(rpm)} tours par minute`}
            />
            <p className="sport__caption">tr/min</p>
          </div>
          {gear !== null && (
            <div>
              <div className="sport__gear">
                {nextGear && (
                  <svg className="sport__arrow" viewBox="0 0 40 84" aria-hidden="true">
                    <path d="M20 4 38 30H27V80H13V30H2Z" />
                  </svg>
                )}
                <SevenSegmentDisplay
                  className="sport__gear-digit"
                  digits={1}
                  text={String(nextGear ?? gear)}
                  label={nextGear ? `Passe la ${nextGear}` : `Rapport ${gear}`}
                />
              </div>
              <p className="sport__caption">{nextGear ? `Passe la ${nextGear}` : 'rapport'}</p>
            </div>
          )}
        </div>
        <RpmBars rpm={rpm ?? 0} shiftRpm={shiftRpm} maxRpm={scaleMaxRpm(warmShiftRpm)} />
      </div>

      <footer className="sport__footer">
        {notice ?? (
          <div className="sport__values">
            {measures.speed !== undefined && (
              <p className="sport__speed">
                <strong>{formatNumber(measures.speed)}</strong> km/h
              </p>
            )}
            {measures.engineLoad !== undefined && (
              <div className="sport__load">
                <p>
                  Charge <strong>{formatNumber(measures.engineLoad)} %</strong>
                </p>
                <div className="sport__load-track">
                  <div className="sport__load-fill" style={{ width: `${measures.engineLoad}%` }} />
                </div>
              </div>
            )}
            {measures.coolantTemperature !== undefined && (
              <p className="sport__water">
                Eau
                <strong>
                  {formatNumber(measures.coolantTemperature)} °C{isCold && ', froid'}
                </strong>
              </p>
            )}
          </div>
        )}
        <a className="button sport__leave" href="#modes">
          Changer de mode
        </a>
      </footer>
    </main>
  );
}
