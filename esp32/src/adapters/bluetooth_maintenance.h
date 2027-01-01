#pragma once

#include <BLEDevice.h>

#include <atomic>
#include <functional>
#include <string>

#include "../domain/firmware_update.h"
#include "../domain/shift_settings.h"

// Dit quel programme tourne, règle les voyants et reçoit le programme suivant.
// C'est le seul service où un appareil peut écrire. Installer un programme suit les
// règles de FirmwareUpdate ; régler les voyants est libre, car sans danger.
class BluetoothMaintenance {
 public:
  BluetoothMaintenance(FirmwareUpdate& update, std::atomic<ShiftSettings>& shiftSettings,
                       std::string programName, std::string programVersion, std::function<void()> onDescriptionRead)
      : update(update),
        shiftSettings(shiftSettings),
        programName(std::move(programName)),
        programVersion(std::move(programVersion)),
        onDescriptionRead(std::move(onDescriptionRead)) {}

  void addTo(BLEServer& server);
  void publish(const UpdateStatus& status);

 private:
  FirmwareUpdate& update;
  std::atomic<ShiftSettings>& shiftSettings;
  std::string programName;
  std::string programVersion;
  std::function<void()> onDescriptionRead;
  BLECharacteristic* commands = nullptr;
};
