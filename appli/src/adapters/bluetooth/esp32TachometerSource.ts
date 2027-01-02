import type { Board } from '../../domain/board';
import type { ExchangeLog, TachometerListener, TachometerSource } from '../../domain/tachometerSource';
import { readFacts } from '../obd/obdReplies';
import { Esp32Clock } from './esp32Clock';
import { Esp32Connection } from './esp32Connection';
import { Esp32ProgramInstaller } from './esp32ProgramInstaller';
import { Esp32ShiftSettings } from './esp32ShiftSettings';
import { LATEST_LOG, TACHOMETER, WAKE_UP_LOG } from './gattProfile';
import { decodeTachometerFrame } from './tachometerFrame';

export class Esp32TachometerSource implements TachometerSource {
  private listener: TachometerListener | null = null;
  private readonly clock = new Esp32Clock();

  private readonly connection = new Esp32Connection({
    onOpened: () => {
      this.clock.restart();
      return this.connection.subscribe(TACHOMETER, (frame) => this.receive(frame));
    },
    onLost: () => this.listener?.onFailure('link-lost'),
  });

  readonly board: Board = {
    programInstaller: new Esp32ProgramInstaller(this.connection),
    shiftSettings: new Esp32ShiftSettings(this.connection),
  };

  start(listener: TachometerListener): Promise<void> {
    this.listener = listener;
    return this.connection.open();
  }

  stop(): void {
    this.connection.close();
  }

  private receive(frame: DataView): void {
    const { reading, reply } = decodeTachometerFrame(frame);
    if (reply) {
      this.listener?.onReply({
        atMs: this.clock.toTimeline(reply.clockMs, performance.now()),
        raw: toHex(reply.bytes),
        facts: readFacts(reply.bytes),
      });
    }
    this.listener?.onReading(reading);
  }

  async readExchangeLog(): Promise<ExchangeLog> {
    return {
      wakeUp: await this.connection.readText(WAKE_UP_LOG),
      latest: await this.connection.readText(LATEST_LOG),
    };
  }
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}
