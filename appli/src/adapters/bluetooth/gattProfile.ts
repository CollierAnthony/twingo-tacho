export interface GattAddress {
  service: string;
  characteristic: string;
}

const TACHOMETER_SERVICE = 'b7e10001-3c5d-4f6a-9e21-54574e474f31';
const MAINTENANCE_SERVICE = 'b7e20001-3c5d-4f6a-9e21-54574e474f31';

// C'est lui que l'ESP32 annonce, et qui le fait apparaître dans la liste.
export const ADVERTISED_SERVICE = TACHOMETER_SERVICE;
// Chrome ne donne accès qu'aux services demandés d'avance.
export const OTHER_SERVICES = [MAINTENANCE_SERVICE];

// Les mêmes identifiants sont dans le programme de l'ESP32
// (bluetooth_tachometer.cpp et bluetooth_maintenance.cpp).
export const TACHOMETER: GattAddress = {
  service: TACHOMETER_SERVICE,
  characteristic: 'b7e10002-3c5d-4f6a-9e21-54574e474f31',
};
export const WAKE_UP_LOG: GattAddress = {
  service: TACHOMETER_SERVICE,
  characteristic: 'b7e10003-3c5d-4f6a-9e21-54574e474f31',
};
export const LATEST_LOG: GattAddress = {
  service: TACHOMETER_SERVICE,
  characteristic: 'b7e10004-3c5d-4f6a-9e21-54574e474f31',
};
export const PROGRAM: GattAddress = {
  service: MAINTENANCE_SERVICE,
  characteristic: 'b7e20002-3c5d-4f6a-9e21-54574e474f31',
};
export const UPDATE_CONTROL: GattAddress = {
  service: MAINTENANCE_SERVICE,
  characteristic: 'b7e20003-3c5d-4f6a-9e21-54574e474f31',
};
export const UPDATE_DATA: GattAddress = {
  service: MAINTENANCE_SERVICE,
  characteristic: 'b7e20004-3c5d-4f6a-9e21-54574e474f31',
};
