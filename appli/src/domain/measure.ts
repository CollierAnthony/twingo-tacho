// Ce qu'une voiture peut mesurer. Aucune ne donne tout : un écran ne suppose jamais
// qu'une mesure existe.
export type MeasureName =
  | 'speed'
  | 'engineLoad'
  | 'throttle'
  | 'coolantTemperature'
  | 'oilTemperature'
  | 'intakeAirTemperature'
  | 'intakePressure'
  | 'airFlow'
  | 'ignitionAdvance'
  | 'oxygenSensor'
  | 'immediateFuelCorrection'
  | 'learnedFuelCorrection'
  | 'fuelLevel'
  | 'voltage';

export type Measures = Readonly<Partial<Record<MeasureName, number>>>;
