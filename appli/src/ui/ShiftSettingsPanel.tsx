import type { ShiftSettingsControl } from '../application/useShiftSettings';
import { SHIFT_RPM_CHOICES, type ShiftProfile, type ShiftSettings } from '../domain/shiftSettings';

const PROFILES: readonly { profile: ShiftProfile; name: string; description: string }[] = [
  { profile: 'road', name: 'Route', description: 'Ils annoncent quand passer la vitesse.' },
  {
    profile: 'standstill-test',
    name: 'Test à l’arrêt',
    description: 'Ils s’allument à bas régime, pour les vérifier sans faire hurler le moteur.',
  },
];

interface Props {
  settings: ShiftSettings;
  control: ShiftSettingsControl;
}

export function ShiftSettingsPanel({ settings, control: { hasFailed, chooseProfile, chooseShiftRpm } }: Props) {
  return (
    <fieldset className="shift-settings">
      <legend className="modal__section-title">Voyants</legend>
      {PROFILES.map(({ profile, name, description }) => (
        <label key={profile} className="shift-settings__profile">
          <input
            type="radio"
            name="shift-profile"
            aria-label={name}
            checked={profile === settings.profile}
            onChange={() => void chooseProfile(profile)}
          />
          <span>
            <strong>{name}</strong>
            <span className="shift-settings__description">{description}</span>
          </span>
        </label>
      ))}
      {settings.shiftRpm !== null && settings.profile === 'road' && (
        <label className="shift-settings__rpm">
          <span>
            <strong>Passer la vitesse à</strong>
            <span className="shift-settings__description">Environ 500 tr/min avant le rupteur de la voiture.</span>
          </span>
          <select
            className="shift-settings__select"
            aria-label="Passer la vitesse à"
            value={settings.shiftRpm}
            onChange={(event) => void chooseShiftRpm(Number(event.target.value))}
          >
            {SHIFT_RPM_CHOICES.map((rpm) => (
              <option key={rpm} value={rpm}>
                {rpm} tr/min
              </option>
            ))}
          </select>
        </label>
      )}
      {hasFailed && <p role="alert">Le réglage n’est pas passé : la liaison avec l’ESP32 est coupée. Réessaie.</p>}
    </fieldset>
  );
}
