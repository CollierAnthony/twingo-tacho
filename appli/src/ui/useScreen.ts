import { useEffect, useState } from 'react';

const SCREENS = ['modes', 'route', 'sport', 'diagnostic', 'defaut', 'mesures', 'reglages'] as const;
export type Screen = (typeof SCREENS)[number];

const readHash = () => {
  const [name, detail = ''] = window.location.hash.slice(1).split('/');
  return { screen: SCREENS.find((screen) => screen === name) ?? 'modes', detail };
};

/** L'écran suit l'adresse (`#sport`) : le bouton retour du téléphone marche tout seul. */
export function useScreen(): { screen: Screen; detail: string } {
  const [current, setCurrent] = useState(readHash);

  useEffect(() => {
    const follow = () => setCurrent(readHash());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  return current;
}
