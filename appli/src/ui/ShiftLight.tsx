import type { LampColor } from '../domain/carProfile';

interface Props {
  lampColors: readonly LampColor[];
  litLamps: number;
}

export function ShiftLight({ lampColors, litLamps }: Props) {
  const mustShift = litLamps >= lampColors.length;
  const label = mustShift ? 'Passe la vitesse' : `${litLamps} voyants allumés sur ${lampColors.length}`;

  return (
    <div className={`shift-light${mustShift ? ' shift-light--must-shift' : ''}`} role="img" aria-label={label}>
      {lampColors.map((color, index) => (
        <span
          key={index}
          className={`shift-light__lamp shift-light__lamp--${color}${index < litLamps ? ' shift-light__lamp--lit' : ''}`}
        />
      ))}
    </div>
  );
}
