const SEGMENTS = {
  a: '12,4 48,4 42,12 18,12',
  b: '52,8 52,46 48,50 44,45 44,15',
  c: '52,92 52,54 48,50 44,55 44,85',
  d: '12,96 48,96 42,88 18,88',
  e: '8,92 8,54 12,50 16,55 16,85',
  f: '8,8 8,46 12,50 16,45 16,15',
  g: '14,50 18,46 42,46 46,50 42,54 18,54',
};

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
};

interface Props {
  text: string;
  digits: number;
  label: string;
}

export function SevenSegmentDisplay({ text, digits, label }: Props) {
  return (
    <svg className="seven-segment" viewBox={`0 0 ${digits * 60} 100`} role="img" aria-label={label}>
      {[...text.padStart(digits)].map((character, position) => (
        <g key={position} transform={`translate(${position * 60} 0)`}>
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
