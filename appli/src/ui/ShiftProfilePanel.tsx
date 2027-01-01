import type { ShiftProfileChoice } from '../application/useShiftProfile';
import type { ShiftProfile } from '../domain/shiftSettings';

const PROFILES: readonly { profile: ShiftProfile; name: string; description: string }[] = [
  { profile: 'road', name: 'Route', description: 'Ils annoncent quand passer la vitesse.' },
  {
    profile: 'standstill-test',
    name: 'Test à l’arrêt',
    description: 'Ils s’allument à bas régime, pour les vérifier sans faire hurler le moteur.',
  },
];

export function ShiftProfilePanel({ choice: { current, hasFailed, choose } }: { choice: ShiftProfileChoice }) {
  return (
    <fieldset className="shift-profiles">
      <legend className="modal__section-title">Voyants</legend>
      {PROFILES.map(({ profile, name, description }) => (
        <label key={profile} className="shift-profiles__item">
          <input
            type="radio"
            name="shift-profile"
            aria-label={name}
            checked={profile === current}
            onChange={() => void choose(profile)}
          />
          <span>
            <strong>{name}</strong>
            <span className="shift-profiles__description">{description}</span>
          </span>
        </label>
      ))}
      {hasFailed && <p role="alert">Le réglage n’est pas passé : la liaison avec l’ESP32 est coupée. Réessaie.</p>}
    </fieldset>
  );
}
