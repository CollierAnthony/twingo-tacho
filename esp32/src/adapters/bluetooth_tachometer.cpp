#include "bluetooth_tachometer.h"

#include <BLE2902.h>

#include "bluetooth_server.h"

namespace {

// Les mêmes identifiants sont dans l'appli (gattProfile.ts).
// Si le format des messages change, changer aussi l'identifiant du service :
// une ancienne appli ne verra plus l'ESP32, au lieu d'afficher n'importe quoi.
constexpr char TACHOMETER_UUID[] = "b7e10002-3c5d-4f6a-9e21-54574e474f31";
constexpr char WAKE_UP_LOG_UUID[] = "b7e10003-3c5d-4f6a-9e21-54574e474f31";
constexpr char LATEST_LOG_UUID[] = "b7e10004-3c5d-4f6a-9e21-54574e474f31";

}  // namespace

void BluetoothTachometer::addTo(BLEServer& server) {
  BLEService* service = server.createService(SERVICE_UUID);

  tachometer = service->createCharacteristic(
      TACHOMETER_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  tachometer->addDescriptor(new BLE2902());  // c'est par lui que le téléphone s'abonne

  service->createCharacteristic(WAKE_UP_LOG_UUID, BLECharacteristic::PROPERTY_READ)
      ->setCallbacks(new TextOnDemand([this] { return log.wakeUpExchanges(); }));
  service->createCharacteristic(LATEST_LOG_UUID, BLECharacteristic::PROPERTY_READ)
      ->setCallbacks(new TextOnDemand([this] { return log.latestExchanges(); }));

  service->start();
}

void BluetoothTachometer::publish(const TachometerFrame& frame) {
  tachometer->setValue(frame.data(), frame.size());
  tachometer->notify();
}
