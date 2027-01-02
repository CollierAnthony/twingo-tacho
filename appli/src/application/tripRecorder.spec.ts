import type { CarFact } from '../domain/carReply';
import type { TripStore } from '../domain/trip';
import { TripRecorder } from './tripRecorder';

class FakeTripStore implements TripStore {
  contents: string[][] = [];
  durations: number[] = [];
  async create() {
    this.durations.push(0);
    return this.contents.push([]) - 1;
  }
  async append(id: number, lines: readonly string[], durationMs: number) {
    this.contents[id]?.push(...lines);
    this.durations[id] = durationMs;
  }
  async list() {
    return [];
  }
  async read() {
    return '';
  }
  async remove() {}
}

const reply = (atMs: number, raw: string, ...facts: CarFact[]) => ({ atMs, raw, facts });
const rpm = (value: number): CarFact => ({ kind: 'rpm', rpm: value });
const START = new Date('2027-01-02T14:05:00Z');

describe('TripRecorder', () => {
  it('commence quand le moteur tourne et garde les réponses telles quelles', async () => {
    const store = new FakeTripStore();
    const recorder = new TripRecorder(store, () => START);
    recorder.record(reply(4000, '41 0C 00 00', rpm(0)));
    recorder.record(reply(5000, '41 0C 0D 48', rpm(850)));
    recorder.record(reply(5125.4, '41 2F 80'));
    await recorder.save();
    recorder.record(reply(5250, '41 0D 00'));
    await recorder.save();
    await recorder.save();
    expect(store.contents).toEqual([
      [
        '# twingo-tacho trajet 1',
        '# 2027-01-02T14:05:00.000Z',
        '# ms;réponse du calculateur',
        '0;41 0C 0D 48',
        '125;41 2F 80',
        '250;41 0D 00',
      ],
    ]);
    expect(store.durations).toEqual([250]);
  });

  it('garde le même trajet après un calage, et en ouvre un autre après un plein', async () => {
    const store = new FakeTripStore();
    const recorder = new TripRecorder(store, () => START);
    recorder.record(reply(0, 'a', rpm(850)));
    recorder.record(reply(20_000, 'b', rpm(850)));
    recorder.record(reply(400_000, 'c', rpm(850)));
    await recorder.save();
    await vi.waitFor(() => expect(store.contents.map((lines) => lines.slice(3))).toEqual([['0;a', '20000;b'], ['0;c']]));
  });
});
