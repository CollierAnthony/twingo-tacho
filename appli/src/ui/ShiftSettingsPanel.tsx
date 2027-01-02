import { useState } from 'react';
import type { ShiftSettingsControl } from '../application/useShiftSettings';
import type { CarProfile } from '../domain/carProfile';
import {
  COLD_SHIFT_RPM,
  lampThresholds,
  MAX_SHIFT_RPM,
  MIN_SHIFT_RPM,
  SHIFT_RPM_STEP,
  type ShiftSettings,
  WARM_ENGINE_CELSIUS,
} from '../domain/shiftSettings';
import { formatRpm } from './measureFormat';
import { SevenSegmentDisplay } from './SevenSegmentDisplay';

interface ShiftRpmPanelProps {
  profile: CarProfile;
  settings: ShiftSettings;
  control: ShiftSettingsControl;
  highestRpm: number;
}

export function ShiftRpmPanel({ profile, settings, control, highestRpm }: ShiftRpmPanelProps) {
  // Affiché tout de suite : en appuyant vite, chaque appui part du dernier chiffre vu.
  const [requestedRpm, setRequestedRpm] = useState<number | null>(null);
  const shiftRpm = requestedRpm ?? settings.shiftRpm;
  const thresholds = lampThresholds({ ...settings, shiftRpm }, profile.shiftRpm);

  const choose = async (rpm: number) => {
    setRequestedRpm(rpm);
    await control.chooseShiftRpm(rpm);
    setRequestedRpm((latest) => (latest === rpm ? null : latest));
  };

  return (
    <section>
      <h1 className="title title--small">{shiftRpm === null ? 'Voyants' : 'Passer la vitesse à'}</h1>
      {shiftRpm !== null && (
        <>
          <div className="shift-rpm">
            <button
              type="button"
              className="shift-rpm__step"
              aria-label="Baisser de 100 tours"
              disabled={shiftRpm <= MIN_SHIFT_RPM}
              onClick={() => void choose(shiftRpm - SHIFT_RPM_STEP)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12H20" />
              </svg>
            </button>
            <SevenSegmentDisplay
              className="shift-rpm__digits"
              digits={4}
              text={String(shiftRpm)}
              label={`${shiftRpm} tours par minute`}
            />
            <button
              type="button"
              className="shift-rpm__step"
              aria-label="Monter de 100 tours"
              disabled={shiftRpm >= MAX_SHIFT_RPM}
              onClick={() => void choose(shiftRpm + SHIFT_RPM_STEP)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12H20M12 4V20" />
              </svg>
            </button>
          </div>
          <p className="text">
            Environ 500 tr/min avant le rupteur.
            {highestRpm > 0 && ` Plus haut régime vu depuis la connexion\u00a0: ${formatRpm(highestRpm)}.`}
          </p>
        </>
      )}
      <ol className="lamp-preview" aria-label="Régime de chaque voyant">
        {thresholds.map((threshold, index) => (
          <li key={threshold} className={`lamp-preview__lamp lamp-preview__lamp--${profile.lampColors[index]}`}>
            {threshold}
          </li>
        ))}
      </ol>
      {control.hasFailed && (
        <p className="text" role="alert">
          Le réglage n’est pas passé : la liaison avec l’ESP32 est coupée. Réessaie.
        </p>
      )}
    </section>
  );
}

export function ShiftOptions({ settings, control }: { settings: ShiftSettings; control: ShiftSettingsControl }) {
  return (
    <>
      {settings.protectsColdEngine !== null && (
        <Option
          name="Ménager le moteur froid"
          description={`Signal à ${COLD_SHIFT_RPM} tant que l’eau est sous ${WARM_ENGINE_CELSIUS}\u00a0°C`}
          isOn={settings.protectsColdEngine}
          onChange={(isOn) => void control.chooseColdProtection(isOn)}
        />
      )}
      <Option
        name="Test à l’arrêt"
        description={`Les voyants s’allument dès 1200\u00a0tr/min`}
        isOn={settings.profile === 'standstill-test'}
        onChange={(isOn) => void control.chooseProfile(isOn ? 'standstill-test' : 'road')}
      />
    </>
  );
}

interface OptionProps {
  name: string;
  description: string;
  isOn: boolean;
  onChange(isOn: boolean): void;
}

function Option({ name, description, isOn, onChange }: OptionProps) {
  return (
    <label className="option">
      <span>
        <strong className="option__name">{name}</strong>
        <span className="option__description">{description}</span>
      </span>
      <input
        type="checkbox"
        className="option__box"
        aria-label={name}
        checked={isOn}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
