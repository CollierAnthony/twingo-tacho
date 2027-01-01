#pragma once

#include <Arduino.h>

#include "../domain/rpm_source.h"

// Sur table : le potentiomètre joue le rôle du moteur.
class PotentiometerRpmSource : public RpmSource {
 public:
  explicit PotentiometerRpmSource(uint8_t pin) : pin(pin) {}

  RpmReading read() override {
    const uint16_t rpm = map(analogRead(pin), 0, ADC_MAX, 0, MAX_RPM);
    return {RpmStatus::Ok, rpm};
  }

 private:
  static constexpr int ADC_MAX = 4095;
  static constexpr int MAX_RPM = 6000;

  uint8_t pin;
};
