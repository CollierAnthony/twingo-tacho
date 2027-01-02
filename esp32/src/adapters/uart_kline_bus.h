#pragma once

#include <Arduino.h>

#include "../domain/exchange_log.h"
#include "../domain/kline_bus.h"

// Ce qui adapte le 3,3 V de l'ESP32 au 12 V du fil K.
enum class KLineStage {
  TwoTransistors,  // sur la breadboard
  L9637D,          // la puce du boîtier
};

// Pilote le fil K avec le port série n° 2 de l'ESP32. Chaque transistor inverse le
// signal, donc on demande au port série de l'inverser aussi : les deux inversions
// s'annulent. Le L9637D n'inverse rien.
class UartKLineBus : public KLineBus {
 public:
  UartKLineBus(uint8_t rxPin, uint8_t txPin, ExchangeLog& log) : rxPin(rxPin), txPin(txPin), log(log) {}

  void begin(KLineStage stage);

  void holdLow(uint32_t durationMs) override;
  void stayIdle(uint32_t durationMs) override;
  void send(uint8_t byte) override;
  int receive(uint32_t timeoutMs) override;
  void discardReceived() override;

 private:
  uint8_t rxPin;
  uint8_t txPin;
  ExchangeLog& log;
  bool isStageInverting = true;
  bool isWakingUp = false;
};
