import type { Trip, TripStore } from '../../domain/trip';

const DATABASE = 'twingo-tacho';
const TRIPS = 'trips';
const CHUNKS = 'chunks';
const CHUNKS_BY_TRIP = 'byTrip';
const KEPT_TRIPS = 20;

interface Chunk {
  tripId: number;
  text: string;
}

// Un trajet fait un mégaoctet à l'heure : trop pour localStorage. Il est écrit par morceaux,
// pour n'en perdre que quelques secondes si Android ferme l'appli.
export class IndexedDbTripStore implements TripStore {
  private database: Promise<IDBDatabase> | null = null;

  async create(startedAt: Date): Promise<number> {
    await this.removeOldest();
    const trip: Omit<Trip, 'id'> = { startedAt, durationMs: 0 };
    return this.run([TRIPS], 'readwrite', (trips) => trips(TRIPS).add(trip) as IDBRequest<number>);
  }

  async append(id: number, lines: readonly string[], durationMs: number): Promise<void> {
    const trip = await this.run<Trip | undefined>([TRIPS], 'readonly', (store) => store(TRIPS).get(id));
    if (!trip) return; // supprimé entre-temps
    await this.run([TRIPS, CHUNKS], 'readwrite', (store) => {
      store(TRIPS).put({ ...trip, durationMs });
      return store(CHUNKS).add({ tripId: id, text: `${lines.join('\n')}\n` } satisfies Chunk);
    });
  }

  async list(): Promise<Trip[]> {
    const trips = await this.run<Trip[]>([TRIPS], 'readonly', (store) => store(TRIPS).getAll());
    return trips.reverse(); // les numéros augmentent avec le temps
  }

  async read(id: number): Promise<string> {
    const chunks = await this.run<Chunk[]>([CHUNKS], 'readonly', (store) =>
      store(CHUNKS).index(CHUNKS_BY_TRIP).getAll(id),
    );
    return chunks.map(({ text }) => text).join('');
  }

  async remove(id: number): Promise<void> {
    const keys = await this.run([CHUNKS], 'readonly', (store) => store(CHUNKS).index(CHUNKS_BY_TRIP).getAllKeys(id));
    await this.run([TRIPS, CHUNKS], 'readwrite', (store) => {
      for (const key of keys) store(CHUNKS).delete(key);
      return store(TRIPS).delete(id);
    });
  }

  private async removeOldest(): Promise<void> {
    const trips = await this.list();
    for (const { id } of trips.slice(KEPT_TRIPS - 1)) await this.remove(id);
  }

  private async run<T>(
    stores: string[],
    mode: IDBTransactionMode,
    operate: (store: (name: string) => IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    this.database ??= openDatabase();
    const transaction = (await this.database).transaction(stores, mode);
    const request = operate((name) => transaction.objectStore(name));
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(TRIPS, { keyPath: 'id', autoIncrement: true });
      request.result.createObjectStore(CHUNKS, { autoIncrement: true }).createIndex(CHUNKS_BY_TRIP, 'tripId');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
