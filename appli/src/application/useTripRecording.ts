import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CarReply } from '../domain/carReply';
import type { Trip, TripStore } from '../domain/trip';
import { TripRecorder } from './tripRecorder';

const SAVE_INTERVAL_MS = 5000;

export type ShareFile = (name: string, content: string) => Promise<void>;

export interface RecordedTrip extends Trip {
  isOngoing: boolean;
}

export interface TripRecording {
  record(reply: CarReply): void;
  finish(): void;
  /** null tant qu'ils n'ont pas été relus */
  trips: readonly RecordedTrip[] | null;
  /** Le téléphone refuse d'écrire, ou n'a plus de place */
  hasFailed: boolean;
  refresh(): Promise<void>;
  share(trip: Trip): Promise<void>;
  remove(trip: Trip): Promise<void>;
}

export function useTripRecording(store: TripStore, shareFile: ShareFile): TripRecording {
  const recorder = useMemo(() => new TripRecorder(store), [store]);
  const [trips, setTrips] = useState<readonly RecordedTrip[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const attempt = useCallback(async (operation: () => Promise<void>) => {
    try {
      await operation();
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, []);

  useEffect(() => {
    const save = () => void attempt(() => recorder.save());
    const timer = setInterval(save, SAVE_INTERVAL_MS);
    // Android peut fermer une appli en arrière-plan sans prévenir davantage.
    document.addEventListener('visibilitychange', save);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', save);
      recorder.finish();
    };
  }, [recorder, attempt]);

  const record = useCallback((reply: CarReply) => recorder.record(reply), [recorder]);
  const finish = useCallback(() => recorder.finish(), [recorder]);

  const refresh = useCallback(
    () =>
      attempt(async () => {
        await recorder.save();
        const ongoingId = await recorder.currentTripId();
        setTrips((await store.list()).map((trip) => ({ ...trip, isOngoing: trip.id === ongoingId })));
      }),
    [recorder, store, attempt],
  );

  const share = useCallback(
    (trip: Trip) =>
      attempt(async () => {
        await recorder.save();
        await shareFile(fileNameOf(trip), await store.read(trip.id));
      }),
    [recorder, store, shareFile, attempt],
  );

  const remove = useCallback(
    async (trip: Trip) => {
      await attempt(() => store.remove(trip.id));
      await refresh();
    },
    [store, attempt, refresh],
  );

  return { record, finish, trips, hasFailed, refresh, share, remove };
}

function fileNameOf({ startedAt }: Trip): string {
  const [year, month, day, hours, minutes] = [
    startedAt.getFullYear(),
    startedAt.getMonth() + 1,
    startedAt.getDate(),
    startedAt.getHours(),
    startedAt.getMinutes(),
  ].map((part) => String(part).padStart(2, '0'));
  return `twingo-${year}-${month}-${day}-${hours}h${minutes}.csv`;
}
