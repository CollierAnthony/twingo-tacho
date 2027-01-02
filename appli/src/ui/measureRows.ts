import type { Measures } from '../domain/measure';
import type { MeasureRow } from './MeasureList';
import { formatMeasure, formatRpm, MEASURE_FORMATS, MEASURE_NAMES } from './measureFormat';

/** Une ligne par mesure connue, le régime en premier. */
export function measureRows(rpm: number | null | undefined, measures: Measures): MeasureRow[] {
  const rows = MEASURE_NAMES.flatMap((name): MeasureRow[] => {
    const value = measures[name];
    const { label, unit } = MEASURE_FORMATS[name];
    return value === undefined ? [] : [{ label, value: formatMeasure(name, value), unit }];
  });
  return rpm == null ? rows : [{ label: 'Régime', value: formatRpm(rpm), unit: 'tr/min' }, ...rows];
}
