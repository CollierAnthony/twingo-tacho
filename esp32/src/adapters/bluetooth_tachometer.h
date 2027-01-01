#pragma once

#include <BLEDevice.h>

#include "../domain/exchange_log.h"
#include "tachometer_frame.h"

// Publie le compte-tours et le journal. Tout est en lecture seule, et plusieurs
// appareils peuvent s'abonner en même temps.
class BluetoothTachometer {
 public:
  static constexpr char SERVICE_UUID[] = "b7e10001-3c5d-4f6a-9e21-54574e474f31";

  explicit BluetoothTachometer(const ExchangeLog& log) : log(log) {}

  void addTo(BLEServer& server);
  void publish(const TachometerFrame& frame);

 private:
  const ExchangeLog& log;
  BLECharacteristic* tachometer = nullptr;
};
