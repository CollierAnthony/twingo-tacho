import { readFacts } from './obdReplies';

const reply = (hex: string) => Uint8Array.from(hex.split(' ').map((byte) => Number.parseInt(byte, 16)));

describe('readFacts', () => {
  it('lit le régime en quarts de tour', () => {
    expect(readFacts(reply('41 0C 1A F8'))).toEqual([{ kind: 'rpm', rpm: 1726 }]);
  });

  it.each([
    ['41 04 80', 'engineLoad', 50.2],
    ['41 05 7B', 'coolantTemperature', 83],
    ['41 05 14', 'coolantTemperature', -20],
    ['41 06 7A', 'immediateFuelCorrection', -4.7],
    ['41 0B 22', 'intakePressure', 34],
    ['41 0D 50', 'speed', 80],
    ['41 0E 90', 'ignitionAdvance', 8],
    ['41 11 1F', 'throttle', 12.2],
    ['41 14 5A FF', 'oxygenSensor', 0.45],
    ['41 42 37 78', 'voltage', 14.2],
  ])('traduit %s', (hex, name, value) => {
    expect(readFacts(reply(hex))).toEqual([{ kind: 'measure', name, value: expect.closeTo(value, 1) }]);
  });

  it('sépare le voyant moteur du nombre de défauts', () => {
    expect(readFacts(reply('41 01 82 07 65 04'))).toEqual([
      { kind: 'fault-summary', faultCount: 2, isWarningLampOn: true },
    ]);
  });

  it('nomme les défauts et ignore les places vides', () => {
    expect(readFacts(reply('43 01 30 41 23 00 00'))).toEqual([{ kind: 'faults', codes: ['P0130', 'C0123'] }]);
    expect(readFacts(reply('43 00 00 00 00 00 00'))).toEqual([{ kind: 'faults', codes: [] }]);
  });

  it('relit les conditions du défaut', () => {
    expect(readFacts(reply('42 0C 00 23 A0'))).toEqual([{ kind: 'at-fault', conditions: { rpm: 2280 } }]);
    expect(readFacts(reply('42 05 00 83'))).toEqual([{ kind: 'at-fault', conditions: { coolantTemperature: 91 } }]);
  });

  it('se tait devant ce qu’il ne connaît pas', () => {
    expect(readFacts(reply('41 00 98 1A 00 00'))).toEqual([]);
    expect(readFacts(reply('41 05'))).toEqual([]);
    expect(readFacts(reply('7F 01 12'))).toEqual([]);
  });
});
