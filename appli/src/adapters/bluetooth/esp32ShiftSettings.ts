import type { ShiftProfile, ShiftSettings } from '../../domain/shiftSettings';
import type { Esp32Connection } from './esp32Connection';
import { COMMANDS, DESCRIPTION } from './gattProfile';
import { decodeDeviceDescription, encodeShiftProfileChoice } from './maintenanceMessages';

export class Esp32ShiftSettings implements ShiftSettings {
  constructor(private readonly connection: Esp32Connection) {}

  async readProfile(): Promise<ShiftProfile | null> {
    if (!(await this.connection.has(DESCRIPTION.service))) return null;
    return decodeDeviceDescription(await this.connection.readText(DESCRIPTION)).shiftProfile;
  }

  chooseProfile(profile: ShiftProfile): Promise<void> {
    return this.connection.write(COMMANDS, encodeShiftProfileChoice(profile));
  }
}
