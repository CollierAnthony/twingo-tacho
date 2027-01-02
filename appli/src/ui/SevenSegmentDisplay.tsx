const flat = (y: number) => `9,${y} 15,${y - 6} 45,${y - 6} 51,${y} 45,${y + 6} 15,${y + 6}`;
const tall = (x: number, y: number) =>
  `${x},${y} ${x + 6},${y + 6} ${x + 6},${y + 33} ${x},${y + 39} ${x - 6},${y + 33} ${x - 6},${y + 6}`;

const SEGMENTS = {
  a: flat(7),
  b: tall(53, 9),
  c: tall(53, 52),
  d: flat(93),
  e: tall(7, 52),
  f: tall(7, 9),
  g: flat(50),
};

// Les lettres servent aux codes défaut : P0130, mais aussi U0100 ou P0A1F.
const LIT_SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  A: 'abcefg',
  B: 'cdefg',
  C: 'adef',
  D: 'bcdeg',
  E: 'adefg',
  F: 'aefg',
  P: 'abefg',
  U: 'bcdef',
};

const DIGIT_WIDTH = 60;
const DIGIT_PITCH = 72;

interface Props {
  text: string;
  digits: number;
  /** Sans lui, l'afficheur est décoratif */
  label?: string;
  className?: string;
}

export function SevenSegmentDisplay({ text, digits, label, className = '' }: Props) {
  const accessibility = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };

  return (
    <svg
      className={`seven-segment ${className}`}
      viewBox={`0 0 ${(digits - 1) * DIGIT_PITCH + DIGIT_WIDTH} 100`}
      {...accessibility}
    >
      {[...text.padStart(digits)].map((character, position) => (
        <g key={position} transform={`translate(${position * DIGIT_PITCH} 0)`}>
          {Object.entries(SEGMENTS).map(([name, points]) => {
            const isLit = LIT_SEGMENTS[character]?.includes(name) ?? false;
            return (
              <polygon
                key={name}
                className={`seven-segment__bar${isLit ? ' seven-segment__bar--lit' : ''}`}
                points={points}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}
