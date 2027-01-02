// Les codes défaut communs à toutes les marques, en français. Les codes P1… sont propres
// à chaque constructeur : sans sa documentation, mieux vaut le dire que deviner.

export interface FaultExplanation {
  title: string;
  /** Quoi vérifier, du plus simple au plus coûteux. Vide si on n'a rien d'utile à dire. */
  checks: readonly string[];
}

const SENSOR = (sensor: string): readonly string[] => [`Le connecteur ${sensor}`, 'Le faisceau, fils coupés ou oxydés'];
const MISFIRE = ['Les bougies', 'Les fils ou la bobine d’allumage', 'L’injecteur du cylindre'];

const EXPLANATIONS: Record<string, FaultExplanation> = {
  P0105: { title: 'Capteur de pression d’admission, signal anormal', checks: [...SENSOR('du capteur'), 'Le petit tuyau de dépression'] },
  P0106: { title: 'Capteur de pression d’admission, valeur incohérente', checks: ['Une prise d’air', 'Le petit tuyau de dépression', 'Le capteur'] },
  P0107: { title: 'Capteur de pression d’admission, signal trop bas', checks: SENSOR('du capteur') },
  P0108: { title: 'Capteur de pression d’admission, signal trop haut', checks: [...SENSOR('du capteur'), 'Une prise d’air'] },
  P0110: { title: 'Sonde de température d’air, signal anormal', checks: SENSOR('de la sonde') },
  P0115: { title: 'Sonde de température d’eau, signal anormal', checks: SENSOR('de la sonde') },
  P0116: { title: 'Sonde de température d’eau, valeur incohérente', checks: ['Le niveau de liquide', 'Le thermostat', 'La sonde'] },
  P0117: { title: 'Sonde de température d’eau, signal trop bas', checks: SENSOR('de la sonde') },
  P0118: { title: 'Sonde de température d’eau, signal trop haut', checks: SENSOR('de la sonde') },
  P0120: { title: 'Capteur de position du papillon, signal anormal', checks: SENSOR('du capteur') },
  P0121: { title: 'Capteur de position du papillon, valeur incohérente', checks: ['Le boîtier papillon, encrassé', 'Le capteur'] },
  P0125: { title: 'Le moteur met trop longtemps à chauffer', checks: ['Le thermostat, bloqué ouvert', 'La sonde de température d’eau'] },
  P0128: { title: 'Le moteur reste trop froid', checks: ['Le thermostat, bloqué ouvert', 'Le niveau de liquide'] },
  P0130: { title: 'Sonde à oxygène, signal anormal', checks: ['Le connecteur de la sonde', 'Une fuite d’échappement avant la sonde', 'La sonde elle-même'] },
  P0131: { title: 'Sonde à oxygène, tension trop basse', checks: ['Une prise d’air', 'Le connecteur de la sonde', 'La sonde elle-même'] },
  P0132: { title: 'Sonde à oxygène, tension trop haute', checks: ['Un mélange trop riche', 'Le connecteur de la sonde', 'La sonde elle-même'] },
  P0133: { title: 'Sonde à oxygène, réaction trop lente', checks: ['La sonde, encrassée ou usée', 'Une fuite d’échappement avant la sonde'] },
  P0134: { title: 'Sonde à oxygène, aucune activité', checks: ['Le connecteur de la sonde', 'La sonde elle-même'] },
  P0135: { title: 'Sonde à oxygène, chauffage en panne', checks: ['Le fusible', 'Le connecteur de la sonde', 'La sonde elle-même'] },
  P0136: { title: 'Deuxième sonde à oxygène, signal anormal', checks: ['Le connecteur de la sonde', 'La sonde après le catalyseur'] },
  P0141: { title: 'Deuxième sonde à oxygène, chauffage en panne', checks: ['Le fusible', 'Le connecteur de la sonde', 'La sonde après le catalyseur'] },
  P0170: { title: 'Dosage de l’essence, correction anormale', checks: ['Une prise d’air', 'La pression d’essence', 'La sonde à oxygène'] },
  P0171: { title: 'Mélange trop pauvre', checks: ['Une prise d’air', 'Le filtre ou la pompe à essence', 'Les injecteurs'] },
  P0172: { title: 'Mélange trop riche', checks: ['Le filtre à air', 'Un injecteur qui fuit', 'La pression d’essence'] },
  P0300: { title: 'Ratés d’allumage sur plusieurs cylindres', checks: ['Les bougies', 'La bobine d’allumage', 'Une prise d’air', 'La pression d’essence'] },
  P0325: { title: 'Capteur de cliquetis, signal anormal', checks: SENSOR('du capteur') },
  P0335: { title: 'Capteur de vilebrequin, signal anormal', checks: [...SENSOR('du capteur'), 'La cible, sale ou abîmée'] },
  P0340: { title: 'Capteur d’arbre à cames, signal anormal', checks: SENSOR('du capteur') },
  P0420: { title: 'Catalyseur peu efficace', checks: ['Une fuite d’échappement', 'Les sondes à oxygène', 'Le catalyseur'] },
  P0443: { title: 'Purge des vapeurs d’essence, circuit en défaut', checks: SENSOR('de l’électrovanne') },
  P0500: { title: 'Capteur de vitesse, signal anormal', checks: SENSOR('du capteur') },
  P0505: { title: 'Régulation du ralenti en défaut', checks: ['Le boîtier papillon, encrassé', 'Le moteur de ralenti', 'Une prise d’air'] },
  P0506: { title: 'Ralenti trop bas', checks: ['Le boîtier papillon, encrassé', 'Le moteur de ralenti'] },
  P0507: { title: 'Ralenti trop haut', checks: ['Une prise d’air', 'Le moteur de ralenti'] },
  P0560: { title: 'Tension électrique anormale', checks: ['Les bornes de la batterie', 'La batterie', 'L’alternateur'] },
  P0562: { title: 'Tension électrique trop basse', checks: ['Les bornes de la batterie', 'La batterie', 'L’alternateur'] },
  P0563: { title: 'Tension électrique trop haute', checks: ['L’alternateur et son régulateur'] },
};

const NUMBERED: readonly [RegExp, (cylinder: string) => FaultExplanation][] = [
  [/^P020([1-9])$/, (n) => ({ title: `Injecteur du cylindre ${n}, circuit en défaut`, checks: SENSOR('de l’injecteur') })],
  [/^P030([1-9])$/, (n) => ({ title: `Ratés d’allumage sur le cylindre ${n}`, checks: MISFIRE })],
  [/^P035([1-9])$/, (n) => ({ title: `Bobine d’allumage ${n}, circuit en défaut`, checks: SENSOR('de la bobine') })],
];

const FAMILIES: readonly [RegExp, string][] = [
  [/^P0[0-2]/, 'Dosage de l’air et de l’essence'],
  [/^P03/, 'Allumage'],
  [/^P04/, 'Dépollution'],
  [/^P05/, 'Vitesse, ralenti ou alimentation électrique'],
  [/^P06/, 'Calculateur'],
  [/^P0[7-9]/, 'Boîte de vitesses'],
  [/^P/, 'Défaut propre au constructeur'],
  [/^C/, 'Châssis : freins ou direction'],
  [/^B/, 'Habitacle : airbags ou confort'],
  [/^U/, 'Communication entre calculateurs'],
];

export function explainFault(code: string): FaultExplanation {
  const known = EXPLANATIONS[code];
  if (known) return known;
  for (const [pattern, explain] of NUMBERED) {
    const cylinder = pattern.exec(code)?.[1];
    if (cylinder) return explain(cylinder);
  }
  const family = FAMILIES.find(([pattern]) => pattern.test(code))?.[1] ?? 'Défaut inconnu';
  return { title: family, checks: [] };
}
