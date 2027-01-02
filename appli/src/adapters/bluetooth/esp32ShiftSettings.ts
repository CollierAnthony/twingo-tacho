import type { ShiftProfile, ShiftSettings, ShiftSettingsStore } from '../../domain/shiftSettings';
import type { Esp32Connection } from './esp32Connection';
import { COMMANDS, DESCRIPTION } from './gattProfile';
import {
  decodeDeviceDescription,
  encodeColdProtectionChoice,
  encodeShiftProfileChoice,
  encodeShiftRpmChoice,
} from './maintenanceMessages';

export class Esp32ShiftSettings implements ShiftSettingsStore {
  constructor(private readonly connection: Esp32Connection) {}

  async read(): Promise<ShiftSettings | null> {
    if (!(await this.connection.has(DESCRIPTION.service))) return null;
    return decodeDeviceDescription(await this.connection.readText(DESCRIPTION)).shiftSettings;
  }

  chooseProfile(profile: ShiftProfile): Promise<void> {
    return this.connection.write(COMMANDS, encodeShiftProfileChoice(profile));
  }

  chooseShiftRpm(rpm: number): Promise<void> {
    return this.connection.write(COMMANDS, encodeShiftRpmChoice(rpm));
  }

  chooseColdProtection(isOn: boolean): Promise<void> {
    return this.connection.write(COMMANDS, encodeColdProtectionChoice(isOn));
  }
}
