import { useCallback, useEffect, useState } from 'react';
import type { Program } from '../domain/program';
import type { ShiftProfile, ShiftSettings, ShiftSettingsStore } from '../domain/shiftSettings';

export interface ShiftSettingsControl {
  /** null tant qu'on ne les connaît pas, ou si le programme en place n'en a pas */
  current: ShiftSettings | null;
  hasFailed: boolean;
  chooseProfile(profile: ShiftProfile): Promise<void>;
  chooseShiftRpm(rpm: number): Promise<void>;
  chooseColdProtection(isOn: boolean): Promise<void>;
}

/**
 * @param store celui de l'ESP32 connecté, null sinon
 * @param installed le programme en place : en changer peut ajouter ou retirer un réglage
 */
export function useShiftSettings(
  store: ShiftSettingsStore | null,
  installed: Program | null | undefined,
): ShiftSettingsControl {
  const [current, setCurrent] = useState<ShiftSettings | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!store || !installed) return;
    let isCurrent = true;
    store.read().then(
      (settings) => isCurrent && setCurrent(settings),
      () => undefined, // liaison coupée pendant la lecture : on reste sans réponse
    );
    return () => {
      isCurrent = false;
      setCurrent(null);
      setHasFailed(false);
    };
  }, [store, installed]);

  // L'écran ne change qu'une fois le réglage accepté par l'ESP32.
  const apply = useCallback(async (send: Promise<void>, change: Partial<ShiftSettings>) => {
    try {
      await send;
      setCurrent((settings) => settings && { ...settings, ...change });
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, []);

  const chooseProfile = useCallback(
    async (profile: ShiftProfile) => {
      if (store) await apply(store.chooseProfile(profile), { profile });
    },
    [store, apply],
  );

  const chooseShiftRpm = useCallback(
    async (shiftRpm: number) => {
      if (store) await apply(store.chooseShiftRpm(shiftRpm), { shiftRpm });
    },
    [store, apply],
  );

  const chooseColdProtection = useCallback(
    async (protectsColdEngine: boolean) => {
      if (store) await apply(store.chooseColdProtection(protectsColdEngine), { protectsColdEngine });
    },
    [store, apply],
  );

  return { current, hasFailed, chooseProfile, chooseShiftRpm, chooseColdProtection };
}
