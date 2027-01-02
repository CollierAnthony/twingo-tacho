import type { ReactNode } from 'react';
import type { CarProfile } from '../../domain/carProfile';
import type { CarState } from '../../domain/carState';
import { economicalGear } from '../../domain/gearbox';
import { formatNumber, formatRpm } from '../measureFormat';
import { SevenSegmentDisplay } from '../SevenSegmentDisplay';
import { WaterGauge } from '../WaterGauge';

interface Props {
  profile: CarProfile;
  car: CarState;
  rpm: number | null;
  notice: ReactNode;
}

export function RoadScreen({ profile, car: { measures, gear, litresPer100Km }, rpm, notice }: Props) {
  const { speed, engineLoad, coolantTemperature } = measures;
  const suggestedGear =
    gear !== null && speed !== undefined && engineLoad !== undefined
      ? economicalGear(profile.kmhPer1000Rpm, gear, speed, engineLoad)
      : null;

  return (
    <main className="screen road">
      <SevenSegmentDisplay
        className="road__speed"
        digits={3}
        text={speed === undefined ? '--' : formatNumber(speed)}
        label={speed === undefined ? 'Vitesse inconnue' : `${formatNumber(speed)} kilomètres par heure`}
      />
      <div className="road__caption">
        <span className="road__unit">km/h</span>
        {rpm !== null && <span className="road__rpm">{formatRpm(rpm)} tr/min</span>}
      </div>

      <div className="road__side">
        {notice}
        {gear !== null && (
          <div className="road__gear">
            <SevenSegmentDisplay className="road__gear-digit" digits={1} text={String(gear)} label={`Rapport ${gear}`} />
            {suggestedGear && (
              <p className="road__advice">
                <svg className="road__arrow" viewBox="0 0 34 28" aria-hidden="true">
                  <path d="M2 14H28M18 4 29 14 18 24" />
                </svg>
                Passe la {suggestedGear}
              </p>
            )}
          </div>
        )}
        {coolantTemperature !== undefined && (
          <WaterGauge celsius={coolantTemperature} tooHotCelsius={profile.tooHotCelsius} />
        )}
        {litresPer100Km !== null && (
          <p className="road__consumption">
            Conso estimée
            <span>
              <strong>{formatNumber(litresPer100Km, 1)}</strong> L/100
            </span>
          </p>
        )}
      </div>

      <a className="button road__leave" href="#modes">
        Changer de mode
      </a>
    </main>
  );
}
