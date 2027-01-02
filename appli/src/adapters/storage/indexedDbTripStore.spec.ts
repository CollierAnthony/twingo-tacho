import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { IndexedDbTripStore } from './indexedDbTripStore';

describe('IndexedDbTripStore', () => {
  beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it('recolle les morceaux d’un trajet dans l’ordre', async () => {
    const store = new IndexedDbTripStore();
    const first = await store.create(new Date('2027-01-02T14:00:00Z'));
    const second = await store.create(new Date('2027-01-02T15:00:00Z'));
    await store.append(first, ['0;41 0C 0D 48', '125;41 0D 00'], 125);
    await store.append(second, ['0;41 05 7B'], 0);
    await store.append(first, ['250;41 0C 0D 50'], 250);
    await expect(store.read(first)).resolves.toBe('0;41 0C 0D 48\n125;41 0D 00\n250;41 0C 0D 50\n');
    await expect(store.list()).resolves.toEqual([
      { id: second, startedAt: new Date('2027-01-02T15:00:00Z'), durationMs: 0 },
      { id: first, startedAt: new Date('2027-01-02T14:00:00Z'), durationMs: 250 },
    ]);
  });

  it('retrouve les trajets après une fermeture de l’appli', async () => {
    const id = await new IndexedDbTripStore().create(new Date());
    await expect(new IndexedDbTripStore().list()).resolves.toMatchObject([{ id }]);
  });

  it('oublie un trajet supprimé, même s’il continue de s’écrire', async () => {
    const store = new IndexedDbTripStore();
    const id = await store.create(new Date());
    await store.append(id, ['0;41 05 7B'], 0);
    await store.remove(id);
    await store.append(id, ['9;41 05 7B'], 9);
    await expect(store.list()).resolves.toEqual([]);
    await expect(store.read(id)).resolves.toBe('');
  });

  it('ne garde que les vingt derniers', async () => {
    const store = new IndexedDbTripStore();
    const first = await store.create(new Date());
    for (let i = 0; i < 20; i++) await store.create(new Date());
    const trips = await store.list();
    expect(trips).toHaveLength(20);
    expect(trips.map(({ id }) => id)).not.toContain(first);
  });
});
