#include "bluetooth_maintenance.h"

#include <Arduino.h>
#include <BLE2902.h>

#include "bluetooth_server.h"
#include "update_messages.h"

namespace {

// Les mêmes identifiants sont dans l'appli (gattProfile.ts).
constexpr char SERVICE_UUID[] = "b7e20001-3c5d-4f6a-9e21-54574e474f31";
constexpr char PROGRAM_UUID[] = "b7e20002-3c5d-4f6a-9e21-54574e474f31";
constexpr char UPDATE_CONTROL_UUID[] = "b7e20003-3c5d-4f6a-9e21-54574e474f31";
constexpr char UPDATE_DATA_UUID[] = "b7e20004-3c5d-4f6a-9e21-54574e474f31";

// Pendant une mise à jour, on demande au téléphone de nous parler plus souvent :
// toutes les 15 à 30 ms (en unités de 1,25 ms), et 5 s de patience (en unités de 10 ms).
constexpr uint16_t FAST_MIN_INTERVAL = 12;
constexpr uint16_t FAST_MAX_INTERVAL = 24;
constexpr uint16_t NO_LATENCY = 0;
constexpr uint16_t LINK_TIMEOUT = 500;

class UpdateControl : public BLECharacteristicCallbacks {
 public:
  UpdateControl(FirmwareUpdate& update, BLEServer& server) : update(update), server(server) {}

  void onWrite(BLECharacteristic* characteristic, esp_ble_gatts_cb_param_t* param) override {
    const auto command = decodeUpdateCommand(characteristic->getData(), characteristic->getLength());
    if (!command) {
      return;
    }
    if (command->kind == UpdateCommand::Kind::Cancel) {
      update.cancel(param->write.conn_id);
      return;
    }
    server.requestConnParams(param->write.bda, FAST_MIN_INTERVAL, FAST_MAX_INTERVAL, NO_LATENCY, LINK_TIMEOUT);
    update.request(param->write.conn_id, command->size, millis());
  }

 private:
  FirmwareUpdate& update;
  BLEServer& server;
};

// La bibliothèque accuse réception après cet appel. L'appli n'envoie donc le
// morceau suivant qu'une fois celui-ci écrit : rien ne peut déborder.
class UpdateData : public BLECharacteristicCallbacks {
 public:
  explicit UpdateData(FirmwareUpdate& update) : update(update) {}

  void onWrite(BLECharacteristic* characteristic, esp_ble_gatts_cb_param_t* param) override {
    update.receive(param->write.conn_id, characteristic->getData(), characteristic->getLength(), millis());
  }

 private:
  FirmwareUpdate& update;
};

}  // namespace

void BluetoothMaintenance::addTo(BLEServer& server) {
  BLEService* service = server.createService(SERVICE_UUID);

  service->createCharacteristic(PROGRAM_UUID, BLECharacteristic::PROPERTY_READ)
      ->setCallbacks(new TextOnDemand([this] {
        onProgramRead();
        return programDescription;
      }));

  control = service->createCharacteristic(
      UPDATE_CONTROL_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY);
  control->addDescriptor(new BLE2902());
  control->setCallbacks(new UpdateControl(update, server));

  service->createCharacteristic(UPDATE_DATA_UUID, BLECharacteristic::PROPERTY_WRITE)
      ->setCallbacks(new UpdateData(update));

  service->start();
}

void BluetoothMaintenance::publish(const UpdateStatus& status) {
  const auto frame = encodeUpdateStatus(status);
  control->setValue(frame.data(), frame.size());
  control->notify();
}
