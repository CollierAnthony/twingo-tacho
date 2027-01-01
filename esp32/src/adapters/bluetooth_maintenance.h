#pragma once

#include <BLEDevice.h>

#include <functional>
#include <string>

#include "../domain/firmware_update.h"

// Dit quel programme tourne, et reçoit le suivant. C'est le seul service où un
// appareil peut écrire : ce qu'il a le droit de faire est décidé par FirmwareUpdate.
class BluetoothMaintenance {
 public:
  BluetoothMaintenance(FirmwareUpdate& update, std::string programName, std::string programVersion,
                       std::function<void()> onProgramRead)
      : update(update),
        programDescription(std::move(programName) + "\n" + std::move(programVersion)),
        onProgramRead(std::move(onProgramRead)) {}

  void addTo(BLEServer& server);
  void publish(const UpdateStatus& status);

 private:
  FirmwareUpdate& update;
  std::string programDescription;
  std::function<void()> onProgramRead;
  BLECharacteristic* control = nullptr;
};
