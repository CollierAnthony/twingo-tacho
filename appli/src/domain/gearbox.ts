// À mi-chemin entre deux rapports voisins, on ne sait plus : mieux vaut se taire.
const TOLERANCE = 0.12;
const MIN_SPEED_KMH = 5;

/**
 * Le rapport engagé, ou null s'il n'y en a pas : embrayage enfoncé, point mort, voiture arrêtée.
 * En prise, la vitesse à 1000 tr/min ne dépend que du rapport.
 */
export function engagedGear(kmhPer1000Rpm: readonly number[], rpm: number, speed: number): number | null {
  if (speed < MIN_SPEED_KMH || rpm <= 0) return null;
  const ratio = (speed / rpm) * 1000;
  const gaps = kmhPer1000Rpm.map((expected) => Math.abs(Math.log(ratio / expected)));
  const closest = Math.min(...gaps);
  return closest <= TOLERANCE ? gaps.indexOf(closest) + 1 : null;
}

const MIN_COMFORTABLE_RPM = 1700;
const MAX_LIGHT_LOAD = 70;

/** Le rapport à passer pour consommer moins, ou null si l'actuel convient. */
export function economicalGear(
  kmhPer1000Rpm: readonly number[],
  gear: number,
  speed: number,
  engineLoad: number,
): number | null {
  const nextRatio = kmhPer1000Rpm[gear]; // le tableau part de 0, les rapports de 1
  if (nextRatio === undefined || engineLoad > MAX_LIGHT_LOAD) return null;
  return (speed / nextRatio) * 1000 >= MIN_COMFORTABLE_RPM ? gear + 1 : null;
}
