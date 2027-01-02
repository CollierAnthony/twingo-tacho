import { TWINGO_60 } from './carProfile';
import { economicalGear, engagedGear } from './gearbox';

const RATIOS = TWINGO_60.kmhPer1000Rpm;

describe('engagedGear', () => {
  it.each([
    [2000, 16, 1],
    [3000, 43, 2],
    [2500, 50, 3],
    [2920, 80, 4],
    [3130, 110, 5],
  ])('retrouve le rapport à %i tr/min et %i km/h', (rpm, speed, gear) => {
    expect(engagedGear(RATIOS, rpm, speed)).toBe(gear);
  });

  it('se tait à l’arrêt, embrayage enfoncé, ou entre deux rapports', () => {
    expect(engagedGear(RATIOS, 850, 0)).toBeNull();
    expect(engagedGear(RATIOS, 850, 60)).toBeNull();
    expect(engagedGear(RATIOS, 3000, 32)).toBeNull();
  });
});

describe('economicalGear', () => {
  it('propose le rapport suivant quand le moteur gardera assez de tours', () => {
    expect(economicalGear(RATIOS, 4, 80, 34)).toBe(5);
    expect(economicalGear(RATIOS, 4, 50, 34)).toBeNull();
  });

  it('ne propose rien en pleine accélération, ni après le dernier rapport', () => {
    expect(economicalGear(RATIOS, 4, 80, 90)).toBeNull();
    expect(economicalGear(RATIOS, 5, 130, 40)).toBeNull();
  });
});
