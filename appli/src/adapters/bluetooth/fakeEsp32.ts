import { COMMANDS, DESCRIPTION, LATEST_LOG, PROGRAM_DATA, TACHOMETER, WAKE_UP_LOG } from './gattProfile';

const view = (bytes: Iterable<number>) => new DataView(Uint8Array.from(bytes).buffer);
const WAITING = 1;
const RECEIVING = 2;
const INSTALLED = 3;
const FAILED = 4;

// Un ESP32 de poche, pour les tests : il refuse des connexions, coupe la liaison,
// reçoit des programmes et redémarre, comme le vrai.
export class FakeEsp32 extends EventTarget {
  refusals = 0;
  isConnected = false;
  program = 'voiture\nv1';
  shiftProfile: number | null = 0; // null : un programme d'avant ce réglage
  shiftRpm: number | null = 5500; // pareil
  coldProtection: number | null = 1; // pareil
  hasMaintenance = true;
  startsInto = 'voiture\nv2'; // ce qui tourne après une mise à jour
  received: number[] = [];

  private expectedBytes = 0;
  private phase = 0;
  private characteristics = new Map<string, FakeCharacteristic>();

  gatt = {
    connect: async () => {
      if (this.refusals > 0) {
        this.refusals--;
        throw new DOMException('GATT 133', 'NetworkError');
      }
      this.isConnected = true;
      this.characteristics = new Map();
      return {
        getPrimaryService: async (service: string) => {
          if (service === DESCRIPTION.service && !this.hasMaintenance) throw new DOMException('', 'NotFoundError');
          return { getCharacteristic: async (uuid: string) => this.characteristic(uuid) };
        },
      };
    },
    disconnect: () => this.dropLink(),
  };

  sendTachometer(...bytes: number[]) {
    this.characteristic(TACHOMETER.characteristic).notify(bytes);
  }

  pressBoot() {
    if (this.phase === WAITING) this.moveTo(RECEIVING);
  }

  failUpdate(reason: number) {
    this.moveTo(FAILED, reason);
  }

  dropLink() {
    if (!this.isConnected) return;
    this.isConnected = false;
    this.dispatchEvent(new Event('gattserverdisconnected'));
  }

  private characteristic(uuid: string): FakeCharacteristic {
    const known = this.characteristics.get(uuid);
    if (known) return known;
    const created = new FakeCharacteristic(
      () => this.read(uuid),
      (bytes) => this.write(uuid, bytes),
    );
    this.characteristics.set(uuid, created);
    return created;
  }

  private read(uuid: string): string {
    const texts: Record<string, string> = {
      [WAKE_UP_LOG.characteristic]: 'reveil 200 ms',
      [LATEST_LOG.characteristic]: ' >C2 <C2',
      [DESCRIPTION.characteristic]: [this.program, this.shiftProfile, this.shiftRpm, this.coldProtection]
        .filter((line) => line !== null)
        .join('\n'),
    };
    return texts[uuid] ?? '';
  }

  private write(uuid: string, bytes: Uint8Array) {
    if (!this.isConnected) throw new DOMException('', 'NetworkError');
    if (uuid === COMMANDS.characteristic) {
      if (bytes[0] === 2) return this.moveTo(0);
      if (bytes[0] === 3) {
        this.shiftProfile = bytes[1] ?? null;
        return;
      }
      if (bytes[0] === 4) {
        this.shiftRpm = view(bytes).getUint16(1, true);
        return;
      }
      if (bytes[0] === 5) {
        this.coldProtection = bytes[1] ?? null;
        return;
      }
      this.expectedBytes = view(bytes).getUint32(1, true);
      this.received = [];
      this.moveTo(WAITING);
    }
    if (uuid === PROGRAM_DATA.characteristic && this.phase === RECEIVING) {
      this.received.push(...bytes);
      if (this.received.length === this.expectedBytes) this.restart();
    }
  }

  private restart() {
    this.moveTo(INSTALLED);
    this.program = this.startsInto;
    setTimeout(() => this.dropLink(), 1000);
  }

  private moveTo(phase: number, failure = 0) {
    this.phase = phase;
    this.characteristic(COMMANDS.characteristic).notify([phase, failure]);
  }
}

class FakeCharacteristic {
  value: DataView | undefined;
  oncharacteristicvaluechanged: (() => void) | null = null;
  private isBusy = false;

  constructor(
    private readonly readText: () => string,
    private readonly onWrite: (bytes: Uint8Array) => void,
  ) {}

  async startNotifications() {}

  async readValue() {
    return this.alone(() => view(new TextEncoder().encode(this.readText())));
  }

  async writeValueWithResponse(bytes: Uint8Array) {
    return this.alone(() => this.onWrite(bytes));
  }

  notify(bytes: number[]) {
    this.value = view(bytes);
    this.oncharacteristicvaluechanged?.();
  }

  // Android refuse deux opérations en même temps.
  private async alone<T>(operation: () => T): Promise<T> {
    if (this.isBusy) throw new DOMException('GATT operation already in progress.', 'NetworkError');
    this.isBusy = true;
    await Promise.resolve();
    this.isBusy = false;
    return operation();
  }
}
