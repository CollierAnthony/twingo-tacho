import type { ExchangeLog, TachometerListener, TachometerSource } from '../../domain/tachometerSource';
import { Esp32Connection } from './esp32Connection';
import { Esp32ProgramInstaller } from './esp32ProgramInstaller';
import { LATEST_LOG, TACHOMETER, WAKE_UP_LOG } from './gattProfile';
import { decodeTachometerFrame } from './tachometerFrame';

export class Esp32TachometerSource implements TachometerSource {
  private listener: TachometerListener | null = null;

  private readonly connection = new Esp32Connection({
    onOpened: () =>
      this.connection.subscribe(TACHOMETER, (frame) => this.listener?.onReading(decodeTachometerFrame(frame))),
    onLost: () => this.listener?.onFailure('link-lost'),
  });

  readonly programInstaller = new Esp32ProgramInstaller(this.connection);

  start(listener: TachometerListener): Promise<void> {
    this.listener = listener;
    return this.connection.open();
  }

  stop(): void {
    this.connection.close();
  }

  async readExchangeLog(): Promise<ExchangeLog> {
    return {
      wakeUp: await this.connection.readText(WAKE_UP_LOG),
      latest: await this.connection.readText(LATEST_LOG),
    };
  }
}
