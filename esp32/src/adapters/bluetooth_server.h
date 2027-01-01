#pragma once

#include <BLEDevice.h>

#include <functional>
#include <string>

// Ce que partagent tous les services Bluetooth de l'ESP32.

BLEServer& openBluetoothServer(const char* deviceName);

// Rend l'ESP32 visible. L'appli le reconnaît à l'identifiant annoncé.
void startAdvertising(const char* serviceUuid);

bool isPhoneConnected();

// Va chercher le texte au moment où le téléphone le demande.
class TextOnDemand : public BLECharacteristicCallbacks {
 public:
  explicit TextOnDemand(std::function<std::string()> readText) : readText(std::move(readText)) {}

  void onRead(BLECharacteristic* characteristic) override { characteristic->setValue(readText().c_str()); }

 private:
  std::function<std::string()> readText;
};
