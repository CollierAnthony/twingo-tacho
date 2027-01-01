#pragma once

#include <Arduino.h>

// Lit la tension de la batterie à travers un pont de résistances : 100 kΩ vers le 12 V,
// 10 kΩ vers la masse. La broche n'en voit donc qu'un onzième.
class BatteryVoltmeter {
 public:
  explicit BatteryVoltmeter(uint8_t pin) : pin(pin) {}

  uint32_t readMillivolts() const {
    constexpr uint32_t SAMPLES = 32;  // une mesure seule tremble de 0,1 V
    constexpr uint32_t DIVIDER = 11;
    uint32_t total = 0;
    for (uint32_t i = 0; i < SAMPLES; i++) {
      total += analogReadMilliVolts(pin);
    }
    return total * DIVIDER / SAMPLES;
  }

 private:
  uint8_t pin;
};
