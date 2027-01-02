export interface MeasureRow {
  label: string;
  value: string;
  unit: string;
}

export function MeasureList({ rows }: { rows: readonly MeasureRow[] }) {
  return (
    <dl className="measure-list">
      {rows.map(({ label, value, unit }) => (
        <div key={label} className="measure-list__row">
          <dt>{label}</dt>
          <dd>
            <strong>{value}</strong> {unit}
          </dd>
        </div>
      ))}
    </dl>
  );
}
