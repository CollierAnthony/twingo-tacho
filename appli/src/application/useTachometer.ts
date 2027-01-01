import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { ProgramInstaller } from '../domain/programInstaller';
import {
  type ExchangeLog,
  TachometerError,
  type TachometerFailure,
  type TachometerReading,
  type TachometerSource,
} from '../domain/tachometerSource';

const MAX_SILENCE_MS = 1000;

export type Tachometer =
  | { status: 'idle' }
  | { status: 'connecting' }
  | { status: 'running'; reading: TachometerReading; receivedAtMs: number }
  | { status: 'link-silent' }
  | { status: 'failed'; failure: TachometerFailure };

type Event =
  | { type: 'connecting' }
  | { type: 'received'; reading: TachometerReading; atMs: number }
  | { type: 'silence' }
  | { type: 'stopped' }
  | { type: 'failed'; failure: TachometerFailure };

function reduce(state: Tachometer, event: Event): Tachometer {
  switch (event.type) {
    case 'connecting':
      return { status: 'connecting' };
    case 'received':
      return { status: 'running', reading: event.reading, receivedAtMs: event.atMs };
    case 'silence':
      return state.status === 'running' ? { status: 'link-silent' } : state;
    case 'stopped':
      return { status: 'idle' };
    case 'failed':
      return { status: 'failed', failure: event.failure };
  }
}

export function useTachometer() {
  const [tachometer, dispatch] = useReducer(reduce, { status: 'idle' });
  const activeSource = useRef<TachometerSource | null>(null);
  // Disponible une fois connecté, et gardé pendant une coupure : une mise à jour en provoque une.
  const [programInstaller, setProgramInstaller] = useState<ProgramInstaller | null>(null);

  const release = useCallback(() => {
    activeSource.current?.stop();
    activeSource.current = null;
    setProgramInstaller(null);
  }, []);

  const start = useCallback(
    async (source: TachometerSource) => {
      release();
      activeSource.current = source;
      // Une source abandonnée peut encore parler : on ne l'écoute plus.
      const isActive = () => activeSource.current === source;
      const fail = (failure: TachometerFailure) => {
        if (!isActive()) return;
        release();
        dispatch({ type: 'failed', failure });
      };

      dispatch({ type: 'connecting' });
      try {
        await source.start({
          onReading: (reading) => {
            if (isActive()) dispatch({ type: 'received', reading, atMs: performance.now() });
          },
          onFailure: fail,
        });
        if (isActive()) setProgramInstaller(source.programInstaller);
      } catch (error) {
        if (!(error instanceof TachometerError)) throw error;
        fail(error.failure);
      }
    },
    [release],
  );

  const stop = useCallback(() => {
    release();
    dispatch({ type: 'stopped' });
  }, [release]);

  const readExchangeLog = useCallback(async (): Promise<ExchangeLog> => {
    if (!activeSource.current) throw new TachometerError('link-lost');
    return activeSource.current.readExchangeLog();
  }, []);

  // Mieux vaut ne rien afficher qu'un régime périmé.
  const receivedAtMs = tachometer.status === 'running' ? tachometer.receivedAtMs : null;
  useEffect(() => {
    if (receivedAtMs === null) return;
    const timer = setTimeout(() => dispatch({ type: 'silence' }), MAX_SILENCE_MS);
    return () => clearTimeout(timer);
  }, [receivedAtMs]);

  useEffect(() => release, [release]);

  return { tachometer, programInstaller, start, stop, readExchangeLog };
}
