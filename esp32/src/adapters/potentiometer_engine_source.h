#pragma once

#include <Arduino.h>

#include "../domain/engine_source.h"
#include "../domain/obd.h"

// Sur table : le potentiomètre joue le rôle du moteur. Il ne connaît que le régime,
// comme une voiture très discrète.
class PotentiometerEngineSource : public EngineSource {
 public:
  explicit PotentiometerEngineSource(uint8_t pin) : pin(pin) {}

  EngineReading read(uint32_t) override {
    const uint16_t rpm = map(analogRead(pin), 0, ADC_MAX, 0, MAX_RPM);
    const uint16_t quarters = rpm * 4;
    const Bytes reply = {obd::CURRENT_DATA + obd::REPLY_OFFSET, obd::ENGINE_RPM, static_cast<uint8_t>(quarters >> 8),
                         static_cast<uint8_t>(quarters & 0xFF)};
    return {EngineStatus::Ok, rpm, std::nullopt, {reply}};
  }

 private:
  static constexpr int ADC_MAX = 4095;
  static constexpr int MAX_RPM = 6000;

  uint8_t pin;
};
