import { explainFault } from './faultCodes';

describe('explainFault', () => {
  it('explique les codes courants, cylindre compris', () => {
    expect(explainFault('P0130').title).toBe('Sonde à oxygène, signal anormal');
    expect(explainFault('P0303').title).toBe('Ratés d’allumage sur le cylindre 3');
  });

  it('donne la famille d’un code qu’il ne connaît pas, sans rien inventer', () => {
    expect(explainFault('P0399')).toEqual({ title: 'Allumage', checks: [] });
    expect(explainFault('P1234')).toEqual({ title: 'Défaut propre au constructeur', checks: [] });
  });
});
