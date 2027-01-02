const BAR_COUNT = 48;

interface Props {
  rpm: number;
  shiftRpm: number;
  maxRpm: number;
}

// La rampe monte de plus en plus vite : on sent venir le changement de vitesse du coin de l'œil.
export function RpmBars({ rpm, shiftRpm, maxRpm }: Props) {
  const thousands = Array.from({ length: maxRpm / 1000 + 1 }, (_, index) => index);

  return (
    <div className="rpm-bars" aria-hidden="true">
      <div className="rpm-bars__ramp">
        {Array.from({ length: BAR_COUNT }, (_, index) => {
          const startRpm = (index / BAR_COUNT) * maxRpm;
          const classes = ['rpm-bars__bar'];
          if (startRpm >= shiftRpm) classes.push('rpm-bars__bar--late');
          if (startRpm < rpm) classes.push('rpm-bars__bar--filled');
          return (
            <span
              key={index}
              className={classes.join(' ')}
              style={{ height: `${14 + (index / (BAR_COUNT - 1)) ** 1.8 * 86}%` }}
            />
          );
        })}
      </div>
      <div className="rpm-bars__graduations">
        {thousands.map((thousand) => (
          <span key={thousand}>{thousand}</span>
        ))}
      </div>
    </div>
  );
}
