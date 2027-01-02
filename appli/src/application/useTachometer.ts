import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Board } from '../domain/board';
import type { CarProfile } from '../domain/carProfile';
import type { CarReply } from '../domain/carReply';
import { type CarState, forgetMeasures, observe, UNKNOWN_CAR } from '../domain/carState';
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

type CarEvent = { type: 'replied'; reply: CarReply; profile: CarProfile } | { type: 'silence' } | { type: 'restarted' };

function reduceCar(car: CarState, event: CarEvent): CarState {
  switch (event.type) {
    case 'replied':
      return observe(car, event.reply, event.profile);
    case 'silence':
      return car.replyTimes.length === 0 ? car : forgetMeasures(car);
    case 'restarted':
      return UNKNOWN_CAR;
  }
}

export function useTachometer(profile: CarProfile) {
  const [tachometer, dispatch] = useReducer(reduce, { status: 'idle' });
  const [car, dispatchCar] = useReducer(reduceCar, UNKNOWN_CAR);
  const activeSource = useRef<TachometerSource | null>(null);
  // Disponible une fois connecté, et gardé pendant une coupure : une mise à jour en provoque une.
  const [board, setBoard] = useState<Board | null>(null);

  const release = useCallback(() => {
    activeSource.current?.stop();
    activeSource.current = null;
    setBoard(null);
  }, []);

  const start = useCallback(
    async (source: TachometerSource, onReply?: (reply: CarReply) => void) => {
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
      dispatchCar({ type: 'restarted' });
      try {
        await source.start({
          onReading: (reading) => {
            if (!isActive()) return;
            dispatch({ type: 'received', reading, atMs: performance.now() });
            if (reading.kind === 'engine-silent') dispatchCar({ type: 'silence' });
          },
          onReply: (reply) => {
            if (!isActive()) return;
            dispatchCar({ type: 'replied', reply, profile });
            onReply?.(reply);
          },
          onFailure: fail,
        });
        if (isActive()) setBoard(source.board);
      } catch (error) {
        if (!(error instanceof TachometerError)) throw error;
        fail(error.failure);
      }
    },
    [release, profile],
  );

  const stop = useCallback(() => {
    release();
    dispatch({ type: 'stopped' });
    dispatchCar({ type: 'restarted' });
  }, [release]);

  const readExchangeLog = useCallback(async (): Promise<ExchangeLog> => {
    if (!activeSource.current) throw new TachometerError('link-lost');
    return activeSource.current.readExchangeLog();
  }, []);

  // Mieux vaut ne rien afficher qu'un régime périmé.
  const receivedAtMs = tachometer.status === 'running' ? tachometer.receivedAtMs : null;
  useEffect(() => {
    if (receivedAtMs === null) return;
    const timer = setTimeout(() => {
      dispatch({ type: 'silence' });
      dispatchCar({ type: 'silence' });
    }, MAX_SILENCE_MS);
    return () => clearTimeout(timer);
  }, [receivedAtMs]);

  useEffect(() => release, [release]);

  return { tachometer, car, board, start, stop, readExchangeLog };
}
