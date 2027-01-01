import type { Program } from '../../domain/program';
import {
  InstallError,
  type InstallOptions,
  type ProgramInstaller,
} from '../../domain/programInstaller';
import type { Esp32Connection } from './esp32Connection';
import { COMMANDS, DESCRIPTION, PROGRAM_DATA } from './gattProfile';
import {
  decodeDeviceDescription,
  decodeUpdateStatus,
  encodeUpdateCancel,
  encodeUpdateRequest,
  type UpdateStatus,
} from './maintenanceMessages';

// Avec les 7 octets d'en-tête, un morceau remplit exactement deux paquets radio de 251 octets.
const CHUNK_BYTES = 495;
const RESTART_TIMEOUT_MS = 90_000;

export class Esp32ProgramInstaller implements ProgramInstaller {
  constructor(private readonly connection: Esp32Connection) {}

  async readInstalledProgram(): Promise<Program | null> {
    if (!(await this.connection.has(DESCRIPTION.service))) return null;
    return decodeDeviceDescription(await this.connection.readText(DESCRIPTION)).program;
  }

  async install(binary: Uint8Array, { onStep, signal }: InstallOptions): Promise<Program | null> {
    try {
      await this.send(binary, { onStep, signal });
    } catch (error) {
      if (signal.aborted) {
        await this.connection.write(COMMANDS, encodeUpdateCancel()).catch(() => undefined);
        throw new InstallError('cancelled', { cause: error });
      }
      if (error instanceof InstallError) throw error;
      throw new InstallError('interrupted', { cause: error });
    }

    onStep({ kind: 'restarting' });
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), RESTART_TIMEOUT_MS);
    try {
      await this.connection.untilClosed(deadline.signal);
      await this.connection.untilOpened(deadline.signal);
      return await this.readInstalledProgram();
    } catch (error) {
      throw new InstallError('not-reconnected', { cause: error });
    } finally {
      clearTimeout(timer);
    }
  }

  private async send(binary: Uint8Array, { onStep, signal }: InstallOptions): Promise<void> {
    const status = new StatusFollower();
    // Une coupure pendant l'attente doit se voir tout de suite.
    const stopWatching = new AbortController();
    const linkCut = this.connection.untilClosed(stopWatching.signal);
    linkCut.catch(() => undefined);

    try {
      await this.connection.subscribe(COMMANDS, (frame) => status.update(decodeUpdateStatus(frame)));
      onStep({ kind: 'waiting-for-button' });
      await this.connection.write(COMMANDS, encodeUpdateRequest(binary.length));
      await Promise.race([
        status.reaches('receiving', signal),
        linkCut.then(() => {
          throw new InstallError('interrupted');
        }),
      ]);

      for (let offset = 0; offset < binary.length; offset += CHUNK_BYTES) {
        signal.throwIfAborted();
        status.throwIfFailed();
        onStep({ kind: 'sending', progress: offset / binary.length });
        await this.connection.write(PROGRAM_DATA, binary.slice(offset, offset + CHUNK_BYTES));
      }
      onStep({ kind: 'sending', progress: 1 });

      // Si l'ESP32 redémarre avant d'avoir pu le dire, la version lue ensuite tranchera.
      await Promise.race([status.reaches('installed', signal), linkCut]);
    } finally {
      stopWatching.abort();
    }
  }
}

// Retient la dernière étape annoncée par l'ESP32, et prévient quand une autre est atteinte.
class StatusFollower {
  private current: UpdateStatus = { phase: 'idle' };
  private readonly changes = new EventTarget();

  update(status: UpdateStatus): void {
    this.current = status;
    this.changes.dispatchEvent(new Event('change'));
  }

  throwIfFailed(): void {
    if (this.current.phase === 'failed') throw new InstallError(this.current.failure);
  }

  reaches(phase: UpdateStatus['phase'], signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const check = () => {
        const isOver = this.current.phase === phase || this.current.phase === 'failed' || signal.aborted;
        if (!isOver) return;
        this.changes.removeEventListener('change', check);
        signal.removeEventListener('abort', check);
        if (signal.aborted) reject(signal.reason);
        else if (this.current.phase === 'failed') reject(new InstallError(this.current.failure));
        else resolve();
      };
      this.changes.addEventListener('change', check);
      signal.addEventListener('abort', check);
      check();
    });
  }
}
