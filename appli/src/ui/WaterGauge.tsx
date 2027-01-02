import { formatNumber } from './measureFormat';

const COLDEST = 30;
const HOTTEST = 125;
const positionOf = (celsius: number) => Math.min(1, Math.max(0, (celsius - COLDEST) / (HOTTEST - COLDEST))) * 100;

interface Props {
  celsius: number;
  tooHotCelsius: number;
}

export function WaterGauge({ celsius, tooHotCelsius }: Props) {
  return (
    <div className="water-gauge">
      <p className="water-gauge__value">
        Eau <strong>{formatNumber(celsius)} °C</strong>
      </p>
      <div className="water-gauge__track" aria-hidden="true">
        <div className="water-gauge__danger" style={{ left: `${positionOf(tooHotCelsius)}%` }} />
        <div className="water-gauge__fill" style={{ width: `${positionOf(celsius)}%` }} />
      </div>
      <p className="water-gauge__ends" aria-hidden="true">
        <span>Froid</span>
        <span>Trop chaud</span>
      </p>
    </div>
  );
}
