import { useCallback, useEffect, useState } from 'react';
import type { Program } from '../domain/program';
import type { ShiftProfile, ShiftSettings } from '../domain/shiftSettings';

export interface ShiftProfileChoice {
  /** null tant qu'on ne le connaît pas, ou si le programme en place ne sait pas en changer */
  current: ShiftProfile | null;
  hasFailed: boolean;
  choose(profile: ShiftProfile): Promise<void>;
}

/**
 * @param settings ceux de l'ESP32 connecté, null sinon
 * @param installed le programme en place : en changer peut ajouter ou retirer ce réglage
 */
export function useShiftProfile(
  settings: ShiftSettings | null,
  installed: Program | null | undefined,
): ShiftProfileChoice {
  const [current, setCurrent] = useState<ShiftProfile | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!settings || !installed) return;
    let isCurrent = true;
    settings.readProfile().then(
      (profile) => isCurrent && setCurrent(profile),
      () => undefined, // liaison coupée pendant la lecture : on reste sans réponse
    );
    return () => {
      isCurrent = false;
      setCurrent(null);
      setHasFailed(false);
    };
  }, [settings, installed]);

  const choose = useCallback(
    async (profile: ShiftProfile) => {
      if (!settings) return;
      try {
        await settings.chooseProfile(profile);
        setCurrent(profile);
        setHasFailed(false);
      } catch {
        setHasFailed(true);
      }
    },
    [settings],
  );

  return { current, hasFailed, choose };
}
