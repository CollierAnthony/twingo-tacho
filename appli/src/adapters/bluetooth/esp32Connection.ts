import { TachometerError } from '../../domain/tachometerSource';
import { ADVERTISED_SERVICE, type GattAddress, OTHER_SERVICES } from './gattProfile';

const MAX_ATTEMPTS = 10;
const PAUSE_BETWEEN_ATTEMPTS_MS = 1000;

export class NotConnectedError extends Error {
  constructor() {
    super('ESP32 non connecté');
    this.name = 'NotConnectedError';
  }
}

interface Listener {
  /** Appelé à chaque connexion, reconnexions comprises : c'est là qu'on s'abonne. */
  onOpened(): Promise<void>;
  /** La liaison est perdue, et toutes les tentatives ont échoué. */
  onLost(): void;
}

// La liaison avec l'ESP32, et sa reprise automatique. Les lectures et écritures
// passent une par une : Android refuse deux opérations Bluetooth en même temps.
export class Esp32Connection {
  private device: BluetoothDevice | null = null;
  private server: BluetoothRemoteGATTServer | null = null;
  private characteristics = new Map<string, BluetoothRemoteGATTCharacteristic>();
  private lastOperation: Promise<unknown> = Promise.resolve();
  private isReady = false;
  private isClosed = false;
  private readonly changes = new EventTarget();

  constructor(private readonly listener: Listener) {}

  async open(): Promise<void> {
    const device = await askForDevice();
    this.device = device;
    device.addEventListener('gattserverdisconnected', () => void this.reopen(device));
    const isOpened = await this.connect(device);
    if (!isOpened && !this.isClosed) throw new TachometerError('unreachable');
  }

  close(): void {
    this.isClosed = true;
    this.device?.gatt?.disconnect();
  }

  async has(service: string): Promise<boolean> {
    return this.inTurn(async () => {
      if (!this.server) throw new NotConnectedError();
      try {
        await this.server.getPrimaryService(service);
        return true;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') return false;
        throw error;
      }
    });
  }

  read(address: GattAddress): Promise<DataView> {
    return this.inTurn(async () => (await this.find(address)).readValue());
  }

  async readText(address: GattAddress): Promise<string> {
    return new TextDecoder().decode(await this.read(address));
  }

  /** Se termine quand l'ESP32 a accusé réception. */
  write(address: GattAddress, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    return this.inTurn(async () => (await this.find(address)).writeValueWithResponse(bytes));
  }

  subscribe(address: GattAddress, onValue: (value: DataView) => void): Promise<void> {
    return this.inTurn(async () => {
      const characteristic = await this.find(address);
      // Une affectation, pas un écouteur de plus : se réabonner remplace l'abonnement.
      characteristic.oncharacteristicvaluechanged = () => {
        if (characteristic.value) onValue(characteristic.value);
      };
      await characteristic.startNotifications();
    });
  }

  untilClosed(signal: AbortSignal): Promise<void> {
    return this.until(() => !this.isReady, signal);
  }

  untilOpened(signal: AbortSignal): Promise<void> {
    return this.until(() => this.isReady, signal);
  }

  // L'ESP32 redémarre quand le démarreur fait chuter la tension, et après une mise
  // à jour : la coupure est normale, et l'appli revient sans qu'on touche au téléphone.
  private async reopen(device: BluetoothDevice): Promise<void> {
    const wasReady = this.isReady;
    this.server = null;
    this.characteristics.clear();
    this.setReady(false);
    if (this.isClosed || !wasReady) return;

    const isOpened = await this.connect(device);
    if (!isOpened && !this.isClosed) this.listener.onLost();
  }

  // Sur Android, une première tentative échoue souvent sans raison visible.
  private async connect(device: BluetoothDevice): Promise<boolean> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !this.isClosed; attempt++) {
      try {
        this.server = (await device.gatt?.connect()) ?? null;
        await this.listener.onOpened();
        if (this.isClosed) device.gatt?.disconnect();
        this.setReady(!this.isClosed);
        return !this.isClosed;
      } catch {
        await pause(PAUSE_BETWEEN_ATTEMPTS_MS);
      }
    }
    return false;
  }

  private async find({ service, characteristic }: GattAddress): Promise<BluetoothRemoteGATTCharacteristic> {
    const known = this.characteristics.get(characteristic);
    if (known) return known;
    if (!this.server) throw new NotConnectedError();
    const found = await (await this.server.getPrimaryService(service)).getCharacteristic(characteristic);
    this.characteristics.set(characteristic, found);
    return found;
  }

  private inTurn<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.lastOperation.then(operation);
    this.lastOperation = result.catch(() => undefined); // un échec ne bloque pas les suivantes
    return result;
  }

  private setReady(isReady: boolean): void {
    this.isReady = isReady;
    this.changes.dispatchEvent(new Event('change'));
  }

  private until(isReached: () => boolean, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (!isReached() && !signal.aborted) return;
        this.changes.removeEventListener('change', check);
        signal.removeEventListener('abort', check);
        if (signal.aborted) reject(signal.reason);
        else resolve();
      };
      this.changes.addEventListener('change', check);
      signal.addEventListener('abort', check);
      check();
    });
  }
}

async function askForDevice(): Promise<BluetoothDevice> {
  if (!('bluetooth' in navigator)) throw new TachometerError('unsupported');
  try {
    return await navigator.bluetooth.requestDevice({
      filters: [{ services: [ADVERTISED_SERVICE] }],
      optionalServices: OTHER_SERVICES,
    });
  } catch (cause) {
    const isNothingChosen = cause instanceof DOMException && cause.name === 'NotFoundError';
    throw new TachometerError(isNothingChosen ? 'no-device' : 'unsupported', { cause });
  }
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
