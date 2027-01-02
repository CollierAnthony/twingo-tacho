#include "bluetooth_maintenance.h"

#include <Arduino.h>
#include <BLE2902.h>

#include "bluetooth_server.h"
#include "maintenance_messages.h"

namespace {

// Les mêmes identifiants sont dans l'appli (gattProfile.ts).
constexpr char SERVICE_UUID[] = "b7e20001-3c5d-4f6a-9e21-54574e474f31";
constexpr char DESCRIPTION_UUID[] = "b7e20002-3c5d-4f6a-9e21-54574e474f31";
constexpr char COMMANDS_UUID[] = "b7e20003-3c5d-4f6a-9e21-54574e474f31";
constexpr char PROGRAM_DATA_UUID[] = "b7e20004-3c5d-4f6a-9e21-54574e474f31";

// Pendant une mise à jour, on demande au téléphone de nous parler plus souvent :
// toutes les 15 à 30 ms (en unités de 1,25 ms), et 5 s de patience (en unités de 10 ms).
constexpr uint16_t FAST_MIN_INTERVAL = 12;
constexpr uint16_t FAST_MAX_INTERVAL = 24;
constexpr uint16_t NO_LATENCY = 0;
constexpr uint16_t LINK_TIMEOUT = 500;

class Commands : public BLECharacteristicCallbacks {
 public:
  Commands(FirmwareUpdate& update, std::atomic<ShiftSettings>& shiftSettings, BLEServer& server)
      : update(update), shiftSettings(shiftSettings), server(server) {}

  void onWrite(BLECharacteristic* characteristic, esp_ble_gatts_cb_param_t* param) override {
    const auto command = decodeMaintenanceCommand(characteristic->getData(), characteristic->getLength());
    if (!command) {
      return;
    }
    switch (command->kind) {
      case MaintenanceCommand::Kind::RequestUpdate:
        server.requestConnParams(param->write.bda, FAST_MIN_INTERVAL, FAST_MAX_INTERVAL, NO_LATENCY, LINK_TIMEOUT);
        update.request(param->write.conn_id, command->programSize, millis());
        break;
      case MaintenanceCommand::Kind::CancelUpdate:
        update.cancel(param->write.conn_id);
        break;
      case MaintenanceCommand::Kind::ChooseShiftProfile:
        change([&](ShiftSettings& settings) { settings.profile = command->shiftProfile; });
        break;
      case MaintenanceCommand::Kind::ChooseShiftRpm:
        change([&](ShiftSettings& settings) { settings.shiftRpm = command->shiftRpm; });
        break;
      case MaintenanceCommand::Kind::ChooseColdProtection:
        change([&](ShiftSettings& settings) { settings.protectsColdEngine = command->protectsColdEngine; });
        break;
    }
  }

 private:
  // Le Bluetooth est seul à écrire ce réglage : rien ne s'intercale entre la lecture et l'écriture.
  template <typename Change>
  void change(Change apply) {
    ShiftSettings settings = shiftSettings;
    apply(settings);
    shiftSettings = settings;
  }

  FirmwareUpdate& update;
  std::atomic<ShiftSettings>& shiftSettings;
  BLEServer& server;
};

// La bibliothèque accuse réception après cet appel. L'appli n'envoie donc le
// morceau suivant qu'une fois celui-ci écrit : rien ne peut déborder.
class ProgramData : public BLECharacteristicCallbacks {
 public:
  explicit ProgramData(FirmwareUpdate& update) : update(update) {}

  void onWrite(BLECharacteristic* characteristic, esp_ble_gatts_cb_param_t* param) override {
    update.receive(param->write.conn_id, characteristic->getData(), characteristic->getLength(), millis());
  }

 private:
  FirmwareUpdate& update;
};

}  // namespace

void BluetoothMaintenance::addTo(BLEServer& server) {
  BLEService* service = server.createService(SERVICE_UUID);

  service->createCharacteristic(DESCRIPTION_UUID, BLECharacteristic::PROPERTY_READ)
      ->setCallbacks(new TextOnDemand([this] {
        onDescriptionRead();
        return describeDevice(programName, programVersion, shiftSettings);
      }));

  commands = service->createCharacteristic(
      COMMANDS_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY);
  commands->addDescriptor(new BLE2902());
  commands->setCallbacks(new Commands(update, shiftSettings, server));

  service->createCharacteristic(PROGRAM_DATA_UUID, BLECharacteristic::PROPERTY_WRITE)
      ->setCallbacks(new ProgramData(update));

  service->start();
}

void BluetoothMaintenance::publish(const UpdateStatus& status) {
  const auto frame = encodeUpdateStatus(status);
  commands->setValue(frame.data(), frame.size());
  commands->notify();
}
