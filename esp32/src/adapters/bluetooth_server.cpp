#include "bluetooth_server.h"

namespace {

constexpr uint16_t MAX_MTU = 517;

// L'annonce s'arrête à chaque connexion. On la relance pour qu'un deuxième
// appareil puisse trouver l'ESP32.
class StayVisible : public BLEServerCallbacks {
 public:
  void onConnect(BLEServer*) override { BLEDevice::startAdvertising(); }
};

}  // namespace

BLEServer& openBluetoothServer(const char* deviceName) {
  BLEDevice::init(deviceName);
  BLEDevice::setMTU(MAX_MTU);

  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new StayVisible());
  server->advertiseOnDisconnect(true);
  return *server;
}

void startAdvertising(const char* serviceUuid) {
  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(serviceUuid);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
}

bool isPhoneConnected() { return BLEDevice::getServer()->getConnectedCount() > 0; }
